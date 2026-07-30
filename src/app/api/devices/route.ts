import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deviceStatus } from "@/lib/device-status";

export const dynamic = "force-dynamic";

/** GET /api/devices - danh sach device kem trang thai ket noi, cho dashboard chon. */
export async function GET() {
  const devices = await prisma.device.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, location: true, lastSeenAt: true },
  });

  const now = new Date();
  return NextResponse.json({
    devices: devices.map((device) => ({
      ...device,
      ...deviceStatus(device.lastSeenAt, now),
    })),
  });
}
