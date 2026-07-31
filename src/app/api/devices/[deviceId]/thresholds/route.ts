import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/devices/:deviceId/thresholds — PUBLIC.
 *
 * De public co chu dich: bieu do can duong tran/san de nguoi xem hieu duoc
 * "1420 ppm" la cao hay thap. Moi thao tac ghi da chuyen sang
 * /api/admin/thresholds, vi Cloudflare Access chan theo path chu khong theo
 * method -- de chung mot path thi khoa ghi se khoa luon ca doc.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;

  const thresholds = await prisma.threshold.findMany({
    where: { deviceId },
    orderBy: { metric: "asc" },
  });

  return NextResponse.json({ thresholds });
}
