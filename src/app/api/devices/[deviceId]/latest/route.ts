import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deviceStatus } from "@/lib/device-status";

export const dynamic = "force-dynamic";

/**
 * GET /api/devices/:deviceId/latest
 * Gia tri moi nhat + tuoi cua so lieu, de dashboard giu hien thi khi chua co
 * ban tin moi va van bao duoc la du lieu da cu.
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
  const [reading, openAlerts] = await Promise.all([
    prisma.reading.findFirst({
      where: { deviceId },
      orderBy: { recordedAt: "desc" },
    }),
    prisma.alert.findMany({
      where: { deviceId, resolvedAt: null },
      orderBy: { startedAt: "desc" },
    }),
  ]);

  return NextResponse.json({
    device: { ...device, ...deviceStatus(device.lastSeenAt, now) },
    reading,
    readingAgeSeconds: reading
      ? Math.round((now.getTime() - reading.recordedAt.getTime()) / 1000)
      : null,
    openAlerts,
  });
}
