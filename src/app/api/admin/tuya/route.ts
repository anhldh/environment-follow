import { NextResponse } from "next/server";
import { isTuyaConfigured, listFunctions, setSwitch, tuyaConfigError } from "@/lib/tuya";

export const dynamic = "force-dynamic";

/**
 * Cau noi toi Tuya Cloud — ADMIN, sau Cloudflare Access.
 *
 * Chi phuc vu man hinh cau hinh, khong nam trong duong ingest:
 *
 * GET  ?tuyaDeviceId=      danh sach ma lenh cua thiet bi, de UI hien dropdown
 * POST { tuyaDeviceId, switchCode, on }   bam thu bat/tat
 *
 * Nut bam thu la thu duy nhat chung minh duoc ba thu cung dung mot luc: khoa
 * API, dung vung, va dung ma cong tac. Thieu no thi khi quat khong chay ban
 * khong biet sai o dau trong ba cai.
 */

export async function GET(request: Request) {
  if (!isTuyaConfigured()) {
    return NextResponse.json({ error: tuyaConfigError() }, { status: 503 });
  }

  const tuyaDeviceId = new URL(request.url).searchParams.get("tuyaDeviceId")?.trim();
  if (!tuyaDeviceId) {
    return NextResponse.json({ error: "Thiếu tuyaDeviceId" }, { status: 400 });
  }

  const result = await listFunctions(tuyaDeviceId);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  // Chi giu cac lenh bat/tat -- cac lenh khac (dem gio, che do) khong dung duoc
  // cho hanh dong chi co hai trang thai.
  const switches = result.data.functions.filter((fn) => fn.type === "Boolean");

  return NextResponse.json({ category: result.data.category, switches });
}

export async function POST(request: Request) {
  if (!isTuyaConfigured()) {
    return NextResponse.json({ error: tuyaConfigError() }, { status: 503 });
  }

  let input: Record<string, unknown>;
  try {
    input = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Body không phải JSON" }, { status: 400 });
  }

  const tuyaDeviceId = typeof input.tuyaDeviceId === "string" ? input.tuyaDeviceId.trim() : "";
  const switchCode = typeof input.switchCode === "string" ? input.switchCode.trim() : "";

  if (!tuyaDeviceId || !switchCode || typeof input.on !== "boolean") {
    return NextResponse.json(
      { error: "Cần tuyaDeviceId, switchCode và on (true/false)" },
      { status: 422 },
    );
  }

  const result = await setSwitch(tuyaDeviceId, switchCode, input.on);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  return NextResponse.json({ sent: input.on });
}
