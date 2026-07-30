import { METRICS, METRIC_INFO, type Metric } from "@/lib/metrics";

export type IngestPayload = {
  recordedAt: Date;
  rssi: number | null;
} & Record<Metric, number | null>;

export type ParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: string[] };

function parseNumberField(
  raw: unknown,
  name: string,
  min: number,
  max: number,
  errors: string[],
): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    errors.push(`${name}: phai la so huu han`);
    return null;
  }
  if (raw < min || raw > max) {
    errors.push(`${name}: ${raw} nam ngoai khoang hop le [${min}, ${max}]`);
    return null;
  }
  return raw;
}

/**
 * Validate ban tin tu ESP32.
 * - Tat ca metric deu tuy chon, nhung phai co it nhat mot gia tri.
 * - `recordedAt` tuy chon (ESP32 chua co NTP thi bo qua) -> lay gio server,
 *   lam tron xuong giay de retry cung giay khong tao ban ghi trung.
 */
export function parseIngestPayload(body: unknown): ParseResult<IngestPayload> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, errors: ["Body phai la mot JSON object"] };
  }

  const input = body as Record<string, unknown>;
  const errors: string[] = [];

  let recordedAt: Date;
  if (input.recordedAt === undefined || input.recordedAt === null) {
    recordedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
  } else if (
    typeof input.recordedAt === "string" ||
    typeof input.recordedAt === "number"
  ) {
    // number = epoch seconds (ESP32 thuong dung time_t)
    recordedAt =
      typeof input.recordedAt === "number"
        ? new Date(input.recordedAt * 1000)
        : new Date(input.recordedAt);
    if (Number.isNaN(recordedAt.getTime())) {
      errors.push("recordedAt: khong parse duoc thanh thoi gian");
      recordedAt = new Date();
    }
  } else {
    errors.push("recordedAt: phai la chuoi ISO hoac epoch seconds");
    recordedAt = new Date();
  }

  const values = {} as Record<Metric, number | null>;
  for (const metric of METRICS) {
    const { min, max } = METRIC_INFO[metric];
    values[metric] = parseNumberField(input[metric], metric, min, max, errors);
  }

  const rssi = parseNumberField(input.rssi, "rssi", -120, 0, errors);

  if (errors.length > 0) return { ok: false, errors };

  if (METRICS.every((m) => values[m] === null)) {
    return { ok: false, errors: ["Ban tin phai co it nhat mot gia tri do"] };
  }

  return { ok: true, data: { ...values, recordedAt, rssi } };
}
