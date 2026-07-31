import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateApiKey, hashApiKey } from "@/lib/api-key";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/devices/:deviceId/key — ADMIN. Xoay API key.
 *
 * Key cu mat hieu luc ngay lap tuc, nen thiet bi se bao 401 cho toi khi duoc
 * nap key moi. Sau 3 nhip im lang, job dinh ky se gui Telegram bao mat ket noi.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;

  const device = await prisma.device.findUnique({
    where: { id: deviceId },
    select: { id: true },
  });
  if (!device) {
    return NextResponse.json({ error: "Không tìm thấy thiết bị" }, { status: 404 });
  }

  const apiKey = generateApiKey();
  await prisma.device.update({
    where: { id: deviceId },
    data: { apiKeyHash: hashApiKey(apiKey) },
  });

  return NextResponse.json({ deviceId, apiKey });
}
