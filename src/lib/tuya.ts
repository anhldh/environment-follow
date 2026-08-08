import { createHash, createHmac, randomUUID } from "node:crypto";

/**
 * Client toi thieu cho Tuya Cloud OpenAPI: chi du de doc danh sach lenh cua mot
 * thiet bi va bat / tat mot cong tac.
 *
 * Viet tay thay vi dung @tuya/tuya-connector-nodejs: phan kho duy nhat la thuat
 * toan ky, va no gon hon ca doan code cau hinh SDK.
 *
 * Giao keo giong het telegram.ts va vi cung mot ly do: cac ham o day duoc goi
 * ngay trong duong ingest, nen chung KHONG BAO GIO throw. Loi tra ve duoi dang
 * { ok: false, error } de ben goi tu quyet dinh, con ESP32 van nhan 201 va so
 * lieu van duoc luu du Tuya co sap hay khong.
 */

/**
 * 4 giay, ngan hon timeout HTTP mac dinh cua ESP32.
 *
 * Khong co ngat mach nhu telegram.ts, va co chu y: setSwitch chi duoc goi khi
 * trang thai DOI, nen luc chay binh thuong duong ingest khong ton mot lan goi
 * mang nao. Chi khi Tuya sap dung luc dang can doi trang thai thi moi ban tin
 * moi phai cho them 4 giay -- chap nhan duoc, va no tu het khi Tuya song lai.
 * Neu sau nay thay ingest cham that thi buoc phai them ngat mach.
 */
const TIMEOUT_MS = 4_000;

/** Ma vung tren Tuya Developer Platform -> endpoint. */
const ENDPOINTS: Record<string, string> = {
  cn: "https://openapi.tuyacn.com",
  us: "https://openapi.tuyaus.com",
  ueaz: "https://openapi-ueaz.tuyaus.com",
  eu: "https://openapi.tuyaeu.com",
  weaz: "https://openapi-weaz.tuyaeu.com",
  in: "https://openapi.tuyain.com",
  sg: "https://openapi-sg.iotbing.com",
};

export type TuyaResult<T> = { ok: true; data: T } | { ok: false; error: string };

function readConfig() {
  const accessId = process.env.TUYA_ACCESS_ID;
  const accessSecret = process.env.TUYA_ACCESS_SECRET;
  const region = (process.env.TUYA_REGION ?? "us").toLowerCase();

  if (!accessId || !accessSecret) return null;

  const baseUrl = ENDPOINTS[region];
  if (!baseUrl) return null;

  return { accessId, accessSecret, baseUrl, region };
}

export function isTuyaConfigured() {
  return readConfig() !== null;
}

/** Ly do chua cau hinh duoc, de UI noi ro thay vi chi bao "tat". */
export function tuyaConfigError(): string | null {
  if (!process.env.TUYA_ACCESS_ID || !process.env.TUYA_ACCESS_SECRET) {
    return "Chưa đặt TUYA_ACCESS_ID / TUYA_ACCESS_SECRET trong .env";
  }
  const region = (process.env.TUYA_REGION ?? "us").toLowerCase();
  if (!ENDPOINTS[region]) {
    return `TUYA_REGION="${region}" không hợp lệ. Nhận: ${Object.keys(ENDPOINTS).join(", ")}`;
  }
  return null;
}

const EMPTY_BODY_SHA256 = createHash("sha256").update("").digest("hex");

/**
 * stringToSign = METHOD \n sha256(body) \n <header ky> \n path?query
 *
 * Khong dung Signature-Headers (la truong tuy chon) nen phan header rong, va
 * theo dung tai lieu thi cho do van phai co mot dong trong. Bo dong nay di la
 * chu ky sai ma Tuya chi tra ve 1004 "sign invalid", khong noi thieu cai gi.
 */
function buildSign(
  secret: string,
  parts: {
    accessId: string;
    accessToken: string;
    t: string;
    nonce: string;
    method: string;
    body: string;
    path: string;
  },
) {
  const bodyHash = parts.body === "" ? EMPTY_BODY_SHA256 : createHash("sha256").update(parts.body).digest("hex");
  const stringToSign = `${parts.method}\n${bodyHash}\n\n${parts.path}`;
  const str = `${parts.accessId}${parts.accessToken}${parts.t}${parts.nonce}${stringToSign}`;
  return createHmac("sha256", secret).update(str).digest("hex").toUpperCase();
}

/**
 * Token song 2 tieng. Cache trong bo nho tien trinh, xin lai truoc han 5 phut.
 *
 * Nhieu instance thi moi instance giu token rieng -- Tuya cho phep, va deploy
 * hien tai chi co mot container.
 */
let cachedToken: { value: string; expiresAt: number } | null = null;

async function request<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  accessToken = "",
): Promise<TuyaResult<T>> {
  const config = readConfig();
  if (!config) return { ok: false, error: tuyaConfigError() ?? "Chưa cấu hình Tuya" };

  const payload = body === undefined ? "" : JSON.stringify(body);
  const t = Date.now().toString();
  const nonce = randomUUID();

  const sign = buildSign(config.accessSecret, {
    accessId: config.accessId,
    accessToken,
    t,
    nonce,
    method,
    body: payload,
    path,
  });

  try {
    const response = await fetch(`${config.baseUrl}${path}`, {
      method,
      headers: {
        client_id: config.accessId,
        sign,
        sign_method: "HMAC-SHA256",
        t,
        nonce,
        ...(accessToken ? { access_token: accessToken } : {}),
        ...(payload ? { "content-type": "application/json" } : {}),
      },
      body: payload || undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      return { ok: false, error: `Tuya HTTP ${response.status}` };
    }

    const json = (await response.json()) as {
      success?: boolean;
      code?: number;
      msg?: string;
      result?: T;
    };

    // Tuya tra 200 ca khi that bai; success/code moi la thu phai doc.
    if (!json.success) {
      return { ok: false, error: `Tuya ${json.code ?? "?"}: ${json.msg ?? "không rõ lỗi"}` };
    }

    return { ok: true, data: json.result as T };
  } catch (caught) {
    const reason = caught instanceof Error ? caught.message : String(caught);
    return { ok: false, error: `Không gọi được Tuya: ${reason}` };
  }
}

async function getToken(): Promise<TuyaResult<string>> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return { ok: true, data: cachedToken.value };
  }

  const result = await request<{ access_token: string; expire_time: number }>(
    "GET",
    "/v1.0/token?grant_type=1",
  );
  if (!result.ok) return result;

  cachedToken = {
    value: result.data.access_token,
    expiresAt: Date.now() + (result.data.expire_time - 300) * 1000,
  };

  return { ok: true, data: cachedToken.value };
}

/** Goi API nghiep vu: tu lay token, va thu lai mot lan neu token het han som. */
async function authed<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<TuyaResult<T>> {
  const token = await getToken();
  if (!token.ok) return token;

  const first = await request<T>(method, path, body, token.data);
  // 1010 = token invalid. Xay ra khi token bi thu hoi som hoac dong ho lech.
  if (first.ok || !first.error.includes("1010")) return first;

  cachedToken = null;
  const retryToken = await getToken();
  if (!retryToken.ok) return retryToken;
  return request<T>(method, path, body, retryToken.data);
}

export type TuyaFunction = { code: string; name: string; type: string; values: string };

/**
 * Tap lenh cua mot thiet bi. Dung de UI hien dropdown thay vi bat nguoi dung
 * doan ma cong tac: go nham "switch_1" trong khi thiet bi dung "switch" thi
 * Tuya van tra success, quat khong nhuc nhich, va khong co gi de lan ra.
 */
export async function listFunctions(tuyaDeviceId: string) {
  return authed<{ category: string; functions: TuyaFunction[] }>(
    "GET",
    `/v1.0/iot-03/devices/${encodeURIComponent(tuyaDeviceId)}/functions`,
  );
}

/** Bat / tat mot cong tac. */
export async function setSwitch(tuyaDeviceId: string, code: string, on: boolean) {
  return authed<boolean>(
    "POST",
    `/v1.0/iot-03/devices/${encodeURIComponent(tuyaDeviceId)}/commands`,
    { commands: [{ code, value: on }] },
  );
}
