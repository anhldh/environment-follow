import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/devices/:deviceId/alerts?status=open|all&limit=50
 * Mac dinh chi tra ve cac dot canh bao dang mo.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> },
) {
  const { deviceId } = await params;
  const searchParams = new URL(request.url).searchParams;

  const status = searchParams.get("status") ?? "open";
  if (status !== "open" && status !== "all") {
    return NextResponse.json({ error: "status phai la open hoac all" }, { status: 400 });
  }

  const limit = Math.min(Number(searchParams.get("limit") ?? 50) || 50, 200);

  const alerts = await prisma.alert.findMany({
    where: { deviceId, ...(status === "open" ? { resolvedAt: null } : {}) },
    orderBy: { startedAt: "desc" },
    take: limit,
  });

  return NextResponse.json({ alerts });
}
