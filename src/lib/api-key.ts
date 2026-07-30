import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

/** Sinh API key tho cho mot device. Chi hien thi mot lan, DB chi luu hash. */
export function generateApiKey(): string {
  return `esp_${randomBytes(24).toString("base64url")}`;
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/**
 * Xac thuc device tu header `x-api-key`.
 * Tra ve null neu thieu key hoac khong khop.
 */
export async function authenticateDevice(request: Request) {
  const key = request.headers.get("x-api-key");
  if (!key) return null;

  const device = await prisma.device.findUnique({
    where: { apiKeyHash: hashApiKey(key) },
  });
  if (!device?.apiKeyHash) return null;

  // findUnique da la so sanh chinh xac; buoc nay chi de thoi gian phan hoi
  // khong phu thuoc vao do dai phan trung khop cua hash.
  const a = Buffer.from(device.apiKeyHash);
  const b = Buffer.from(hashApiKey(key));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  return device;
}
