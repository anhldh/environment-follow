import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getReadingPoints, parseRange } from "@/lib/readings";

export const dynamic = "force-dynamic";

/**
 * GET /api/devices/:deviceId/readings?from=&to=&bucket=raw|hour|day
 * Mac dinh: 24 gio gan nhat, du lieu tho.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;

  const range = parseRange(new URL(request.url).searchParams);
  if ("error" in range) {
    return NextResponse.json({ error: range.error }, { status: 400 });
  }

  const device = await prisma.device.findUnique({
    where: { id: deviceId },
    select: { id: true },
  });
  if (!device) {
    return NextResponse.json({ error: "Khong tim thay device" }, { status: 404 });
  }

  const { points, truncated } = await getReadingPoints(deviceId, range);

  return NextResponse.json({
    deviceId,
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    bucket: range.bucket,
    // true = da cham tran so ban ghi, hay thu hep khoang hoac dung bucket=hour
    truncated,
    points,
  });
}
