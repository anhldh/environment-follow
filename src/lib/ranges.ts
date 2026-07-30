import type { Bucket } from "@/lib/readings";

/**
 * Cac khoang thoi gian dung tren dashboard. `bucket` chon san sao cho so diem
 * ve bieu do luon o muc vai tram, khong doc het du lieu tho cua ca thang.
 */
export const RANGE_PRESETS = [
  { id: "1h", label: "1 giờ", spanMs: 3_600_000, bucket: "raw" },
  { id: "6h", label: "6 giờ", spanMs: 6 * 3_600_000, bucket: "5m" },
  { id: "24h", label: "24 giờ", spanMs: 24 * 3_600_000, bucket: "15m" },
  { id: "7d", label: "7 ngày", spanMs: 7 * 86_400_000, bucket: "hour" },
  { id: "30d", label: "30 ngày", spanMs: 30 * 86_400_000, bucket: "day" },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  spanMs: number;
  bucket: Bucket;
}>;

export type RangeId = (typeof RANGE_PRESETS)[number]["id"];

export const DEFAULT_RANGE: RangeId = "24h";

export function getRangePreset(id: RangeId) {
  return RANGE_PRESETS.find((preset) => preset.id === id) ?? RANGE_PRESETS[2];
}

/**
 * Dung URL query cho endpoint readings.
 * `anchorMs` duoc lam tron xuong phut de URL on dinh giua cac lan poll --
 * neu khong, moi lan render lai se ra mot URL khac va fetch lien tuc.
 */
export function buildReadingsUrl(deviceId: string, rangeId: RangeId, anchorMs: number) {
  const preset = getRangePreset(rangeId);
  const to = new Date(Math.floor(anchorMs / 60_000) * 60_000);
  const from = new Date(to.getTime() - preset.spanMs);

  const params = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
    bucket: preset.bucket,
  });

  return `/api/devices/${encodeURIComponent(deviceId)}/readings?${params}`;
}
