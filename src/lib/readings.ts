import { prisma } from "@/lib/prisma";
import { METRICS, type Metric } from "@/lib/metrics";

export const BUCKETS = ["raw", "5m", "15m", "hour", "day"] as const;
export type Bucket = (typeof BUCKETS)[number];

/**
 * Tran so ban ghi tho doc len moi lan query. Voi nhip 1 ban tin/phut thi
 * 50k ban ghi ~ 35 ngay, du cho khoang dai nhat tren dashboard (30 ngay).
 */
const MAX_ROWS = 50_000;

const BUCKET_MS: Record<Exclude<Bucket, "raw">, number> = {
  "5m": 300_000,
  "15m": 900_000,
  hour: 3_600_000,
  day: 86_400_000,
};

export type RangeQuery = { from: Date; to: Date; bucket: Bucket };

export function parseRange(searchParams: URLSearchParams): RangeQuery | { error: string } {
  const to = searchParams.has("to") ? new Date(searchParams.get("to")!) : new Date();
  if (Number.isNaN(to.getTime())) return { error: "to: thoi gian khong hop le" };

  const from = searchParams.has("from")
    ? new Date(searchParams.get("from")!)
    : new Date(to.getTime() - 24 * 3_600_000);
  if (Number.isNaN(from.getTime())) return { error: "from: thoi gian khong hop le" };
  if (from >= to) return { error: "from phai truoc to" };

  const bucketParam = searchParams.get("bucket") ?? "raw";
  if (!(BUCKETS as readonly string[]).includes(bucketParam)) {
    return { error: `bucket phai la mot trong: ${BUCKETS.join(", ")}` };
  }

  return { from, to, bucket: bucketParam as Bucket };
}

type RawRow = {
  recordedAt: Date;
} & Record<Metric, number | null>;

/** Diem tren bieu do: `<metric>` la gia tri (hoac trung binh khi gom nhom). */
export type Point = {
  t: string;
  count: number;
} & Partial<Record<Metric | `${Metric}Min` | `${Metric}Max`, number>>;

/**
 * Gom nhom bang JavaScript thay vi SQL: SQLite luu DateTime duoi dang so ms nen
 * strftime can ep kieu de vo, con voi khoi luong o day (<= MAX_ROWS) thi gom
 * nhom trong bo nho chi ton vai ms. Neu sau nay du lieu lon hon nhieu thi
 * thay bang mot bang tong hop duoc cap nhat luc ingest.
 */
function bucketize(rows: RawRow[], sizeMs: number): Point[] {
  const groups = new Map<number, RawRow[]>();
  for (const row of rows) {
    const key = Math.floor(row.recordedAt.getTime() / sizeMs) * sizeMs;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([key, group]) => {
      const point: Point = { t: new Date(key).toISOString(), count: group.length };
      for (const metric of METRICS) {
        const values = group
          .map((r) => r[metric])
          .filter((v): v is number => v !== null);
        if (values.length === 0) continue;
        point[metric] = values.reduce((a, b) => a + b, 0) / values.length;
        point[`${metric}Min`] = Math.min(...values);
        point[`${metric}Max`] = Math.max(...values);
      }
      return point;
    });
}

export async function getReadingPoints(deviceId: string, range: RangeQuery) {
  const rows = (await prisma.reading.findMany({
    where: { deviceId, recordedAt: { gte: range.from, lte: range.to } },
    orderBy: { recordedAt: "asc" },
    take: MAX_ROWS,
    select: {
      recordedAt: true,
      co2: true,
      co2Temp: true,
      co2Humidity: true,
      mainTemp: true,
      mainHumidity: true,
    },
  })) as RawRow[];

  const truncated = rows.length === MAX_ROWS;

  if (range.bucket === "raw") {
    const points: Point[] = rows.map((row) => {
      const point: Point = { t: row.recordedAt.toISOString(), count: 1 };
      for (const metric of METRICS) {
        if (row[metric] !== null) point[metric] = row[metric]!;
      }
      return point;
    });
    return { points, truncated };
  }

  return { points: bucketize(rows, BUCKET_MS[range.bucket]), truncated };
}
