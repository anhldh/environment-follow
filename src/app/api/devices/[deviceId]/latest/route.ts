import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deviceStatus } from "@/lib/device-status";

export const dynamic = "force-dynamic";

/**
 * GET /api/devices/:deviceId/latest — PUBLIC.
 *
 * Tra ve gia tri moi nhat, tuoi cua so lieu, va nguong dang dat.
 *
 * Truoc day endpoint nay con tra `openAlerts`. Da bo: lich su canh bao thuoc
 * nhom admin, con dashboard chi can nguong de tu doi chieu xem gia tri hien
 * tai co dang vuot khong (xem src/lib/breach.ts). Kem nguong o day de moi the
 * thiet bi ngoai trang chu chi ton mot request thay vi hai.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;

  const device = await prisma.device.findUnique({
    where: { id: deviceId },
    select: { id: true, name: true, location: true, lastSeenAt: true },
  });
  if (!device) {
    return NextResponse.json({ error: "Khong tim thay device" }, { status: 404 });
  }

  const now = new Date();
  const [reading, thresholds] = await Promise.all([
    prisma.reading.findFirst({
      where: { deviceId },
      orderBy: { recordedAt: "desc" },
    }),
    prisma.threshold.findMany({
      where: { deviceId },
      orderBy: { metric: "asc" },
    }),
  ]);

  return NextResponse.json({
    device: { ...device, ...deviceStatus(device.lastSeenAt, now) },
    reading,
    readingAgeSeconds: reading
      ? Math.round((now.getTime() - reading.recordedAt.getTime()) / 1000)
      : null,
    thresholds,
  });
}
