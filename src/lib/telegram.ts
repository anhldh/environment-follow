const TELEGRAM_API = "https://api.telegram.org";
const TIMEOUT_MS = 5_000;

/**
 * Ngat mach.
 *
 * Telegram bi chan tai Viet Nam tu 5/2025 nen tu mang trong nuoc, moi lan goi
 * deu ket thuc bang ETIMEDOUT sau 5 giay. Ma sendTelegram duoc goi ngay trong
 * duong ingest, nen khong co co che nay thi moi ban tin cua ESP32 se cho them
 * 5 giay -- dai hon ca timeout HTTP mac dinh cua thiet bi, no se tuong that
 * bai roi retry trong khi server da luu xong.
 *
 * Sau 3 lan that bai lien tiep thi nghi 10 phut, het gio thu lai mot lan.
 * Cung dung khi Telegram sap tam thoi, khong rieng chuyen bi chan.
 *
 * Trang thai nam trong bo nho tien trinh: dev server hot-reload se reset, va
 * neu chay nhieu instance thi moi instance dem rieng. Deu chap nhan duoc.
 */
const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 10 * 60_000;

let consecutiveFailures = 0;
let circuitOpenUntil = 0;

function recordSuccess() {
  if (consecutiveFailures > 0) {
    console.info(`[telegram] Gui lai duoc sau ${consecutiveFailures} lan that bai.`);
  }
  consecutiveFailures = 0;
  circuitOpenUntil = 0;
}

function recordFailure() {
  consecutiveFailures += 1;
  if (consecutiveFailures >= FAILURE_THRESHOLD) {
    circuitOpenUntil = Date.now() + COOLDOWN_MS;
    console.warn(
      `[telegram] That bai ${consecutiveFailures} lan lien tiep, tam ngung goi ${
        COOLDOWN_MS / 60_000
      } phut.`,
    );
  }
}

/** Trang thai ngat mach, de route cron bao cao ra ngoai khi can go loi. */
export function telegramCircuitState() {
  return {
    open: Date.now() < circuitOpenUntil,
    consecutiveFailures,
    retryAt: circuitOpenUntil > 0 ? new Date(circuitOpenUntil).toISOString() : null,
  };
}

function readConfig() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return null;
  return { token, chatId };
}

export function isTelegramConfigured() {
  return readConfig() !== null;
}

/** Ten thiet bi do nguoi dung dat, phai escape truoc khi nhet vao parse_mode HTML. */
export function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Gui mot tin nhan Telegram.
 *
 * Khong bao gio throw: ham nay duoc goi tu trong duong ingest, Telegram sap
 * hay token sai thi ESP32 van phai nhan duoc 201 va so lieu van phai duoc luu.
 * Tra ve false de ben goi biet ma chua danh dau la da gui, lan sau thu lai.
 */
export async function sendTelegram(text: string): Promise<boolean> {
  const config = readConfig();

  if (!config) {
    console.warn(
      "[telegram] Chua dat TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID, bo qua thong bao.",
    );
    return false;
  }

  // Mach dang ngat -> ve ngay, khong ton 5 giay cho timeout.
  if (Date.now() < circuitOpenUntil) return false;

  try {
    const response = await fetch(`${TELEGRAM_API}/bot${config.token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: config.chatId,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      console.error(`[telegram] HTTP ${response.status}: ${await response.text()}`);
      recordFailure();
      return false;
    }

    recordSuccess();
    return true;
  } catch (caught) {
    console.error("[telegram] Gui that bai:", caught);
    recordFailure();
    return false;
  }
}
