import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isMetric } from "@/lib/metrics";

export const dynamic = "force-dynamic";

/**
 * Ghi nguong — ADMIN. Toan bo /api/admin/* nam sau Cloudflare Access.
 *
 * Khong co lop xac thuc rieng trong app: origin chi vao duoc qua cloudflared
 * tunnel nen khong ton tai duong nao toi day ma khong di qua Access truoc.
 * Neu sau nay bo tunnel (mo port that ra internet) thi PHAI them auth o day.
 *
 * PUT    body { deviceId, metric, min?, max?, enabled? }
 * DELETE body { deviceId, metric }
 */

function readLimit(raw: unknown, name: string) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    throw new Error(`${name} phải là số hữu hạn hoặc null`);
  }
  return raw;
}

async function readTarget(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new Error("Body không phải JSON");
  }

  const input = body as Record<string, unknown>;

  if (typeof input.deviceId !== "string" || input.deviceId === "") {
    throw new Error("Thiếu deviceId");
  }
  if (typeof input.metric !== "string" || !isMetric(input.metric)) {
    throw new Error("metric không hợp lệ");
  }

  return { deviceId: input.deviceId, metric: input.metric, input };
}

export async function PUT(request: Request) {
  let target;
  try {
    target = await readTarget(request);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 422 });
  }

  const { deviceId, metric, input } = target;

  let min: number | null;
  let max: number | null;
  try {
    min = readLimit(input.min, "min");
    max = readLimit(input.max, "max");
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 422 });
  }

  if (min === null && max === null) {
    return NextResponse.json({ error: "Phải đặt ít nhất sàn hoặc trần" }, { status: 422 });
  }
  if (min !== null && max !== null && min > max) {
    return NextResponse.json({ error: "Sàn không được lớn hơn trần" }, { status: 422 });
  }

  const device = await prisma.device.findUnique({
    where: { id: deviceId },
    select: { id: true },
  });
  if (!device) {
    return NextResponse.json({ error: "Không tìm thấy thiết bị" }, { status: 404 });
  }

  const enabled = typeof input.enabled === "boolean" ? input.enabled : true;

  const threshold = await prisma.threshold.upsert({
    where: { deviceId_metric: { deviceId, metric } },
    create: { deviceId, metric, min, max, enabled },
    update: { min, max, enabled },
  });

  return NextResponse.json({ threshold });
}

export async function DELETE(request: Request) {
  let target;
  try {
    target = await readTarget(request);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 422 });
  }

  // Xoa alert cua nguong nay tuong minh, khong dua vao ON DELETE CASCADE:
  // SQLite mac dinh tat kiem tra khoa ngoai nen cascade co the khong chay, de
  // lai nhung alert tro toi mot Threshold khong con ton tai -- chung se nam
  // mai trong lich su va khong bao gio duoc dong.
  //
  // deleteMany thay vi delete: xoa mot nguong khong ton tai khong phai loi.
  await prisma.$transaction([
    prisma.alert.deleteMany({
      where: { deviceId: target.deviceId, metric: target.metric },
    }),
    prisma.threshold.deleteMany({
      where: { deviceId: target.deviceId, metric: target.metric },
    }),
  ]);

  return NextResponse.json({ deleted: target.metric });
}
