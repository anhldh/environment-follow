import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/alerts?deviceId=&status=open|all&limit= — ADMIN.
 *
 * Lich su canh bao khong public: no cho biet phong bi vao nhung luc nao,
 * suy ra duoc gio giac sinh hoat.
 */
export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;

  const deviceId = searchParams.get("deviceId");
  const status = searchParams.get("status") ?? "open";
  if (status !== "open" && status !== "all") {
    return NextResponse.json({ error: "status phải là open hoặc all" }, { status: 400 });
  }

  const limit = Math.min(Number(searchParams.get("limit") ?? 50) || 50, 200);

  const alerts = await prisma.alert.findMany({
    where: {
      ...(deviceId ? { deviceId } : {}),
      ...(status === "open" ? { resolvedAt: null } : {}),
    },
    orderBy: { startedAt: "desc" },
    take: limit,
  });

  return NextResponse.json({ alerts });
}
