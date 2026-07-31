import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function loadSummary(deviceId: string) {
  const device = await prisma.device.findUnique({
    where: { id: deviceId },
    select: { id: true, name: true, location: true, createdAt: true, lastSeenAt: true },
  });
  if (!device) return null;

  const [readings, thresholds, alerts, oldest, newest] = await Promise.all([
    prisma.reading.count({ where: { deviceId } }),
    prisma.threshold.count({ where: { deviceId } }),
    prisma.alert.count({ where: { deviceId } }),
    prisma.reading.findFirst({
      where: { deviceId },
      orderBy: { recordedAt: "asc" },
      select: { recordedAt: true },
    }),
    prisma.reading.findFirst({
      where: { deviceId },
      orderBy: { recordedAt: "desc" },
      select: { recordedAt: true },
    }),
  ]);

  return {
    device,
    counts: { readings, thresholds, alerts },
    firstReadingAt: oldest?.recordedAt ?? null,
    lastReadingAt: newest?.recordedAt ?? null,
  };
}

/**
 * GET /api/admin/devices/:deviceId — ADMIN.
 * Kem so ban ghi de man hinh xoa noi duoc chinh xac se mat nhung gi.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;

  const summary = await loadSummary(deviceId);
  if (!summary) {
    return NextResponse.json({ error: "Không tìm thấy thiết bị" }, { status: 404 });
  }

  return NextResponse.json(summary);
}

/**
 * DELETE /api/admin/devices/:deviceId — ADMIN.
 * Body: { confirm: "DELETE", name: "<đúng tên thiết bị>" }
 *
 * Xoa vinh vien: Reading / Threshold / Alert deu cascade theo. Co chu dich --
 * neu giu lai so lieu mo coi thi ngay nao tao lai device trung id, dong so lieu
 * cu se tu dinh vao board moi ma khong ai biet.
 *
 * Hai o xac nhan duoc kiem o SERVER chu khong chi vo hieu hoa nut ben client:
 * chan client tu che khong phai la mot lop bao ve.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body không phải JSON" }, { status: 400 });
  }

  const input = body as Record<string, unknown>;

  const summary = await loadSummary(deviceId);
  if (!summary) {
    return NextResponse.json({ error: "Không tìm thấy thiết bị" }, { status: 404 });
  }

  if (input.confirm !== "DELETE") {
    return NextResponse.json(
      { error: 'Ô xác nhận thứ nhất phải là "DELETE"' },
      { status: 422 },
    );
  }

  if (input.name !== summary.device.name) {
    return NextResponse.json(
      { error: "Tên thiết bị không khớp" },
      { status: 422 },
    );
  }

  // Xoa tuong minh thay vi dua vao ON DELETE CASCADE.
  //
  // SQLite mac dinh TAT kiem tra khoa ngoai, va adapter better-sqlite3 cua
  // Prisma khong set PRAGMA foreign_keys. Neu no dang tat that thi cascade
  // khong chay, va ta se de lai dung dong du lieu mo coi ma man hinh nay canh
  // bao la se bi xoa -- roi ngay nao tao lai device trung id thi chung tu dinh
  // vao board moi. Xoa tay thi dung ca hai truong hop.
  //
  // Thu tu: con truoc, cha sau (dung ke ca khi khoa ngoai dang bat).
  await prisma.$transaction([
    prisma.alert.deleteMany({ where: { deviceId } }),
    prisma.threshold.deleteMany({ where: { deviceId } }),
    prisma.reading.deleteMany({ where: { deviceId } }),
    prisma.device.delete({ where: { id: deviceId } }),
  ]);

  return NextResponse.json({ deleted: deviceId, removed: summary.counts });
}
