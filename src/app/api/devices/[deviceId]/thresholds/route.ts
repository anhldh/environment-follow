import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isMetric } from "@/lib/metrics";

export const dynamic = "force-dynamic";

/** GET /api/devices/:deviceId/thresholds */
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

/**
 * PUT /api/devices/:deviceId/thresholds
 * Body: { metric, min?, max?, enabled? } - tao moi hoac cap nhat nguong cua metric do.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body khong phai JSON" }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const metric = input.metric;
  if (typeof metric !== "string" || !isMetric(metric)) {
    return NextResponse.json({ error: "metric khong hop le" }, { status: 422 });
  }

  const readLimit = (raw: unknown, name: string) => {
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      throw new Error(`${name} phai la so huu han hoac null`);
    }
    return raw;
  };

  let min: number | null;
  let max: number | null;
  try {
    min = readLimit(input.min, "min");
    max = readLimit(input.max, "max");
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 422 });
  }

  if (min === null && max === null) {
    return NextResponse.json({ error: "Phai dat it nhat min hoac max" }, { status: 422 });
  }
  if (min !== null && max !== null && min > max) {
    return NextResponse.json({ error: "min khong duoc lon hon max" }, { status: 422 });
  }

  const enabled = typeof input.enabled === "boolean" ? input.enabled : true;

  const device = await prisma.device.findUnique({
    where: { id: deviceId },
    select: { id: true },
  });
  if (!device) {
    return NextResponse.json({ error: "Khong tim thay device" }, { status: 404 });
  }

  const threshold = await prisma.threshold.upsert({
    where: { deviceId_metric: { deviceId, metric } },
    create: { deviceId, metric, min, max, enabled },
    update: { min, max, enabled },
  });

  return NextResponse.json({ threshold });
}

/** DELETE /api/devices/:deviceId/thresholds?metric=co2 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;
  const metric = new URL(request.url).searchParams.get("metric");

  if (!metric || !isMetric(metric)) {
    return NextResponse.json({ error: "metric khong hop le" }, { status: 422 });
  }

  await prisma.threshold.deleteMany({ where: { deviceId, metric } });
  return NextResponse.json({ deleted: metric });
}
