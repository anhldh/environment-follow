import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { connect } from "node:net";
import type { TuyaResult } from "@/lib/tuya";

/**
 * Bat / tat o cam Tuya qua mang LAN, khong qua Tuya Cloud.
 *
 * Chi noi giao thuc 3.5 -- ban ma o cam hien tai dung (da do: no lam ngo moi
 * ban tin 3.3 / 3.4). Moi lan ra lenh la mot ket noi TCP moi toi cong 6668:
 *
 *   -> 3   nonce cua ta                         ma bang local_key
 *   <- 4   nonce cua o cam + HMAC(nonce cua ta) o cam chung minh no co cung key
 *   -> 5   HMAC(nonce cua o cam)                ta chung minh lai
 *   -> 13  lenh bat/tat                         ma bang khoa phien
 *   <- 13  retcode 0                            da nhan lenh
 *
 * Mot khung tin: 00006699 | 0000 | seq | cmd | do dai | iv(12) | AES-128-GCM | tag(16) | 00009966
 * AAD cua GCM la 14 byte header ngay sau prefix. Ban tin o cam gui ve luon mo
 * dau bang 4 byte retcode.
 *
 * Moi cau hinh nam trong env va chi cho MOT o cam: moi hanh dong deu gui toi
 * TUYA_LOCAL_IP, bat ke tuyaDeviceId trong DB.
 *
 * Giao keo giong tuya.ts: KHONG BAO GIO throw, vi duoc goi ngay trong duong
 * ingest. Loi tra ve { ok: false, error }, ESP32 van nhan 201.
 */

const PORT = 6668;

/**
 * Giu 4 giay nhu ban cloud: ngan hon timeout HTTP cua ESP32. Lenh chi gui khi
 * trang thai DOI nen luc binh thuong ingest khong phai cho.
 */
const TIMEOUT_MS = 4_000;

const PREFIX = 0x6699;
const SUFFIX = 0x9966;
const HEADER_LEN = 18;

const CMD_NEG_START = 3;
const CMD_NEG_RESP = 4;
const CMD_NEG_FINISH = 5;
const CMD_CONTROL = 13;

/** Lenh 13 mo dau bang phien ban giao thuc + 12 byte 0. */
const VERSION_HEADER = Buffer.concat([Buffer.from("3.5"), Buffer.alloc(12)]);

function readConfig(): { ip: string; key: Buffer } | { error: string } {
  const ip = process.env.TUYA_LOCAL_IP?.trim();
  const key = process.env.TUYA_LOCAL_KEY;

  if (!ip || !key) return { error: "Chưa đặt TUYA_LOCAL_IP / TUYA_LOCAL_KEY trong file env" };
  if (key.length !== 16) {
    return {
      error: `TUYA_LOCAL_KEY phải dài 16 ký tự, đang là ${key.length}. Key có dấu # thì phải bọc trong nháy đơn.`,
    };
  }

  return { ip, key: Buffer.from(key, "latin1") };
}

/** Ly do chua dieu khien duoc, de UI noi ro thay vi chi bao loi chung. */
export function tuyaLocalConfigError(): string | null {
  const config = readConfig();
  return "error" in config ? config.error : null;
}

/**
 * Ma lenh -> so DP. Cloud nhan ten ("switch_1") con LAN chi nhan so ("1").
 * Theo bo lenh chuan cua Tuya cho o cam / cong tac, switch_N la DP N -- o cam
 * hien tai da kiem: switch_1 = DP 1.
 */
function dpFor(code: string) {
  return /^switch_(\d+)$/.exec(code)?.[1] ?? null;
}

const hmac = (key: Buffer, data: Buffer) => createHmac("sha256", key).update(data).digest();

function encodeFrame(seq: number, cmd: number, payload: Buffer, key: Buffer) {
  const header = Buffer.alloc(HEADER_LEN);
  header.writeUInt32BE(PREFIX, 0);
  header.writeUInt32BE(seq, 6);
  header.writeUInt32BE(cmd, 10);
  header.writeUInt32BE(12 + payload.length + 16, 14);

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-128-gcm", key, iv);
  cipher.setAAD(header.subarray(4));
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);

  const suffix = Buffer.alloc(4);
  suffix.writeUInt32BE(SUFFIX);

  return Buffer.concat([header, iv, encrypted, cipher.getAuthTag(), suffix]);
}

/** Giai ma mot khung tin da tach du. Sai khoa thi GCM throw -- ben goi bat. */
function decodeFrame(frame: Buffer, key: Buffer) {
  const end = HEADER_LEN + frame.readUInt32BE(14);
  const decipher = createDecipheriv("aes-128-gcm", key, frame.subarray(HEADER_LEN, HEADER_LEN + 12));
  decipher.setAAD(frame.subarray(4, HEADER_LEN));
  decipher.setAuthTag(frame.subarray(end - 16, end));
  const plain = Buffer.concat([decipher.update(frame.subarray(HEADER_LEN + 12, end - 16)), decipher.final()]);

  return { cmd: frame.readUInt32BE(10), retcode: plain.readUInt32BE(0), payload: plain.subarray(4) };
}

/** Khoa phien = AES-GCM(local_key, iv = 12 byte dau nonce cua ta) cua (nonce ta XOR nonce o cam), bo tag. */
function deriveSessionKey(key: Buffer, localNonce: Buffer, remoteNonce: Buffer) {
  const mixed = Buffer.from(localNonce.map((byte, i) => byte ^ remoteNonce[i]));
  const cipher = createCipheriv("aes-128-gcm", key, localNonce.subarray(0, 12));
  return Buffer.concat([cipher.update(mixed), cipher.final()]);
}

/** Bat / tat mot cong tac cua o cam. */
export async function setSwitch(code: string, on: boolean): Promise<TuyaResult<true>> {
  const config = readConfig();
  if ("error" in config) return { ok: false, error: config.error };

  const dp = dpFor(code);
  if (!dp) {
    return { ok: false, error: `Không biết số DP của mã "${code}". Điều khiển qua LAN chỉ hiểu switch_1, switch_2, ...` };
  }

  const { ip, key } = config;
  // 16 ky tu ASCII, giong cac client khac van gui.
  const localNonce = Buffer.from(randomBytes(8).toString("hex"));

  return new Promise((resolve) => {
    let seq = 0;
    let session: Buffer | null = null;
    let pending = Buffer.alloc(0);
    let done = false;

    const socket = connect(PORT, ip);

    const finish = (result: TuyaResult<true>) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(result);
    };
    const fail = (error: string) => finish({ ok: false, error });
    const send = (cmd: number, payload: Buffer, withKey: Buffer) =>
      socket.write(encodeFrame(++seq, cmd, payload, withKey));

    // Sai local_key thi o cam khong giai ma duoc ban tin dau va IM LANG, khong
    // bao loi -- nen het gio luc bat tay gan nhu luon la sai key.
    const timer = setTimeout(
      () =>
        fail(
          session
            ? "Ổ cắm không xác nhận lệnh"
            : `Ổ cắm ${ip} không trả lời bắt tay. Thường là sai TUYA_LOCAL_KEY (ghép lại ổ cắm trong app thì key đổi)`,
        ),
      TIMEOUT_MS,
    );

    const handle = (frame: Buffer) => {
      let message: ReturnType<typeof decodeFrame>;
      try {
        message = decodeFrame(frame, session ?? key);
      } catch {
        return fail("Không giải mã được phản hồi của ổ cắm");
      }

      if (!session) {
        if (message.cmd !== CMD_NEG_RESP) return;
        const remoteNonce = message.payload.subarray(0, 16);
        if (!message.payload.subarray(16, 48).equals(hmac(key, localNonce))) {
          return fail("Ổ cắm không xác nhận được TUYA_LOCAL_KEY");
        }
        send(CMD_NEG_FINISH, hmac(key, remoteNonce), key);
        session = deriveSessionKey(key, localNonce, remoteNonce);

        const body = JSON.stringify({ protocol: 5, t: Math.floor(Date.now() / 1000), data: { dps: { [dp]: on } } });
        send(CMD_CONTROL, Buffer.concat([VERSION_HEADER, Buffer.from(body)]), session);
        return;
      }

      // O cam day trang thai moi (cmd 8) truoc khi xac nhan -- chi doi cmd 13.
      if (message.cmd !== CMD_CONTROL) return;
      if (message.retcode !== 0) return fail(`Ổ cắm từ chối lệnh (mã ${message.retcode})`);
      finish({ ok: true, data: true });
    };

    socket.on("connect", () => send(CMD_NEG_START, localNonce, key));
    socket.on("error", (error) => fail(`Không kết nối được ổ cắm ${ip}: ${error.message}`));
    socket.on("close", () => fail("Ổ cắm đóng kết nối giữa chừng"));
    socket.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      // TCP cat / gop khung tin tuy y: chi xu ly khi da nhan du mot khung.
      while (!done && pending.length >= HEADER_LEN) {
        if (pending.readUInt32BE(0) !== PREFIX) return fail("Ổ cắm không trả lời bằng giao thức 3.5");
        const total = HEADER_LEN + pending.readUInt32BE(14) + 4;
        if (pending.length < total) return;
        const frame = pending.subarray(0, total);
        pending = pending.subarray(total);
        handle(frame);
      }
    });
  });
}
