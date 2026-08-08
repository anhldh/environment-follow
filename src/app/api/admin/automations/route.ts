import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isMetric } from "@/lib/metrics";

export const dynamic = "force-dynamic";

/**
 * Hanh dong thong minh — ADMIN. Toan bo /api/admin/* nam sau Cloudflare Access.
 *
 * Khong co lop xac thuc rieng trong app, giong cac route admin khac: origin chi
 * vao duoc qua cloudflared tunnel. Bo tunnel thi PHAI them auth o day.
 *
 * Khac voi nguong canh bao, phan nay KHONG co ban public: nguong dieu khien va
 * ma cong tac Tuya khong nen lo cho nguoi xem dashboard.
 *
 * GET    ?deviceId=
 * POST   { deviceId, metric, name, tuyaDeviceId, switchCode, onAbove, offBelow, sustainMinutes?, enabled? }
 * PUT    { id, ...cac truong tren }
 * DELETE { id }
 */

const MIN_SUSTAIN_MINUTES = 1;
const MAX_SUSTAIN_MINUTES = 120;

type Draft = {
  metric: string;
  name: string;
  tuyaDeviceId: string;
  switchCode: string;
  onAbove: number;
  offBelow: number;
  sustainMs: number;
  enabled: boolean;
};

function parseDraft(input: Record<string, unknown>): Draft {
  if (typeof input.metric !== "string" || !isMetric(input.metric)) {
    throw new Error("metric không hợp lệ");
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name === "") throw new Error("Thiếu tên hành động");

  const tuyaDeviceId =
    typeof input.tuyaDeviceId === "string" ? input.tuyaDeviceId.trim() : "";
  if (tuyaDeviceId === "") throw new Error("Thiếu Device ID của thiết bị Tuya");

  const switchCode = typeof input.switchCode === "string" ? input.switchCode.trim() : "";
  if (switchCode === "") throw new Error("Thiếu mã công tắc");

  if (typeof input.onAbove !== "number" || !Number.isFinite(input.onAbove)) {
    throw new Error("onAbove phải là số hữu hạn");
  }
  if (typeof input.offBelow !== "number" || !Number.isFinite(input.offBelow)) {
    throw new Error("offBelow phải là số hữu hạn");
  }
  // Bang nhau cung khong duoc: het khoang tre thi cong tac se bat/tat lien tuc
  // moi khi so lieu dao quanh moc.
  if (input.offBelow >= input.onAbove) {
    throw new Error("Ngưỡng tắt phải nhỏ hơn ngưỡng bật");
  }

  const minutes = input.sustainMinutes === undefined ? 5 : input.sustainMinutes;
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) {
    throw new Error("sustainMinutes phải là số");
  }
  if (minutes < MIN_SUSTAIN_MINUTES || minutes > MAX_SUSTAIN_MINUTES) {
    throw new Error(`sustainMinutes phải từ ${MIN_SUSTAIN_MINUTES} đến ${MAX_SUSTAIN_MINUTES}`);
  }

  return {
    metric: input.metric,
    name,
    tuyaDeviceId,
    switchCode,
    onAbove: input.onAbove,
    offBelow: input.offBelow,
    sustainMs: Math.round(minutes * 60_000),
    enabled: typeof input.enabled === "boolean" ? input.enabled : true,
  };
}

async function readBody(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    throw new Error("Body không phải JSON");
  }
}

export async function GET(request: Request) {
  const deviceId = new URL(request.url).searchParams.get("deviceId");
  if (!deviceId) {
    return NextResponse.json({ error: "Thiếu deviceId" }, { status: 400 });
  }

  const automations = await prisma.automation.findMany({
    where: { deviceId },
    orderBy: { id: "asc" },
  });

  return NextResponse.json({ automations });
}

export async function POST(request: Request) {
  let input: Record<string, unknown>;
  let draft: Draft;
  try {
    input = await readBody(request);
    draft = parseDraft(input);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 422 });
  }

  if (typeof input.deviceId !== "string" || input.deviceId === "") {
    return NextResponse.json({ error: "Thiếu deviceId" }, { status: 422 });
  }

  const device = await prisma.device.findUnique({
    where: { id: input.deviceId },
    select: { id: true },
  });
  if (!device) {
    return NextResponse.json({ error: "Không tìm thấy thiết bị" }, { status: 404 });
  }

  const automation = await prisma.automation.create({
    data: { deviceId: device.id, ...draft },
  });

  return NextResponse.json({ automation }, { status: 201 });
}

export async function PUT(request: Request) {
  let input: Record<string, unknown>;
  let draft: Draft;
  try {
    input = await readBody(request);
    draft = parseDraft(input);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 422 });
  }

  if (typeof input.id !== "number") {
    return NextResponse.json({ error: "Thiếu id" }, { status: 422 });
  }

  const existing = await prisma.automation.findUnique({ where: { id: input.id } });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy hành động" }, { status: 404 });
  }

  // Doi cong tac / thiet bi dich = trang thai da nho khong con noi ve cai gi,
  // xoa di de lan danh gia sau gui lai lenh thay vi tuong la dang dung roi.
  const retarget =
    existing.tuyaDeviceId !== draft.tuyaDeviceId || existing.switchCode !== draft.switchCode;

  const automation = await prisma.automation.update({
    where: { id: input.id },
    data: {
      ...draft,
      pendingOnSince: null,
      pendingOffSince: null,
      ...(retarget ? { isOn: null, lastError: null } : {}),
    },
  });

  return NextResponse.json({ automation });
}

export async function DELETE(request: Request) {
  let input: Record<string, unknown>;
  try {
    input = await readBody(request);
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 422 });
  }

  if (typeof input.id !== "number") {
    return NextResponse.json({ error: "Thiếu id" }, { status: 422 });
  }

  // deleteMany: xoa mot hanh dong khong con ton tai khong phai loi.
  await prisma.automation.deleteMany({ where: { id: input.id } });

  return NextResponse.json({ deleted: input.id });
}
