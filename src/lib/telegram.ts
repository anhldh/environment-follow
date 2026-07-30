const TELEGRAM_API = "https://api.telegram.org";
const TIMEOUT_MS = 5_000;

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
      return false;
    }

    return true;
  } catch (caught) {
    console.error("[telegram] Gui that bai:", caught);
    return false;
  }
}
