import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { notifyDueAlerts, notifyOfflineDevices } from "@/lib/notify";
import { isTelegramConfigured, telegramCircuitState } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/**
 * Job dinh ky — ADMIN.
 *
 * Nam duoi /api/admin/* nen tu duoc Cloudflare Access che chan them mot lop.
 * Cron chay ngay tren VPS goi vao 127.0.0.1 nen khong di qua Cloudflare, khong
 * bi Access hoi gi -- va CRON_SECRET van la lop bao ve o tang ung dung.
 *
 * Nhan ca GET va POST de doi noi deploy khong phai viet lai (Vercel Cron gui
 * GET, crontab thuong dung POST).
 *
 * Viec duy nhat chi cho nay lam duoc ma ingest khong: phat hien thiet bi da
 * ngung gui. Phan canh bao nguong goi lai o day chi de chac chan, khong trung
 * vi da co cot notifiedAt.
 */
function authorize(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return { ok: false as const, status: 500, error: "Chưa đặt CRON_SECRET" };

  const provided = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false as const, status: 401, error: "Không được phép" };
  }

  return { ok: true as const };
}

async function run() {
  const now = new Date();
  const alerts = await notifyDueAlerts(now);
  const devices = await notifyOfflineDevices(now);

  return NextResponse.json({
    ranAt: now.toISOString(),
    telegram: {
      configured: isTelegramConfigured(),
      // `open: true` = da that bai lien tiep nen dang tam ngung goi.
      circuit: telegramCircuitState(),
    },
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
