import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { notifyDueAlerts, notifyOfflineDevices } from "@/lib/notify";
import { isTelegramConfigured } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/**
 * Job dinh ky. Nhan ca GET va POST vi moi noi goi mot kieu:
 *
 *   VPS / Raspberry Pi   crontab: curl -H "Authorization: Bearer $CRON_SECRET" ...
 *   Vercel Cron          gui GET, tu kem header Authorization: Bearer $CRON_SECRET
 *   Cloudflare Worker    fetch() theo scheduled handler
 *
 * Nho vay chon noi deploy sau cung duoc, khong phai viet lai gi.
 *
 * Viec duy nhat chi cho nay lam duoc ma ingest khong: phat hien thiet bi da
 * ngung gui. Phan canh bao nguong goi lai o day chi de chac chan, khong trung
 * vi da co cot notifiedAt.
 */
function authorize(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return { ok: false as const, status: 500, error: "Chua dat CRON_SECRET" };

  const provided = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false as const, status: 401, error: "Khong duoc phep" };
  }

  return { ok: true as const };
}

async function run() {
  const now = new Date();
  const [alerts, devices] = [
    await notifyDueAlerts(now),
    await notifyOfflineDevices(now),
  ];

  return NextResponse.json({
    ranAt: now.toISOString(),
    telegramConfigured: isTelegramConfigured(),
    alerts,
    devices,
  });
}

export async function GET(request: Request) {
  const auth = authorize(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return run();
}

export async function POST(request: Request) {
  const auth = authorize(request);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return run();
}
