import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateApiKey, hashApiKey } from "@/lib/api-key";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/devices — ADMIN. Tao thiet bi va sinh API key.
 * Body: { id, name, location? }
 *
 * `apiKey` tho chi xuat hien trong response nay, DB chi giu SHA-256.
 * Mat thi xoay key moi chu khong doc lai duoc.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body không phải JSON" }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const id = typeof input.id === "string" ? input.id.trim() : "";
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const location =
    typeof input.location === "string" && input.location.trim() !== ""
      ? input.location.trim()
      : null;

  if (!id || !name) {
    return NextResponse.json({ error: "Cần có id và tên thiết bị" }, { status: 422 });
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(id)) {
    return NextResponse.json(
      { error: "id chỉ gồm chữ, số và các ký tự . _ -" },
      { status: 422 },
    );
  }

  const existing = await prisma.device.findUnique({ where: { id }, select: { id: true } });
  if (existing) {
    return NextResponse.json({ error: `Đã có thiết bị id "${id}"` }, { status: 409 });
  }

  const apiKey = generateApiKey();
  const device = await prisma.device.create({
    data: { id, name, location, apiKeyHash: hashApiKey(apiKey) },
    select: { id: true, name: true, location: true, createdAt: true },
  });

  return NextResponse.json({ device, apiKey }, { status: 201 });
}
