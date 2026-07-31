import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/health — PUBLIC. Dung cho healthcheck cua docker compose.
 *
 * Co danh vao DB that: neu chi tra 200 ma khong doc duoc SQLite thi container
 * van bao khoe trong luc ingest dang 500.
 */
export async function GET() {
  try {
    const devices = await prisma.device.count();
    return NextResponse.json({ ok: true, devices });
  } catch (caught) {
    console.error("[health] Khong doc duoc DB:", caught);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
