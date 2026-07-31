import { METRICS, METRIC_INFO, type Metric } from "@/lib/metrics";

export type IngestPayload = {
  recordedAt: Date;
  rssi: number | null;
} & Record<Metric, number | null>;

export type ParseResult<T> =
  | {
      ok: true;
      data: T;
      /** Cac field da bi bo, kem ly do -- tra ve de firmware log lai duoc. */
      rejected: string[];
    }
  | { ok: false; errors: string[] };

type NumberField = {
  min: number;
  max: number;
  exclusive?: boolean;
};

/**
 * Doc mot truong so. Sai kieu hoac ngoai khoang thi tra null va ghi vao
 * `rejected` -- KHONG lam that bai ca ban tin.
 */
function readNumber(
  raw: unknown,
  name: string,
  field: NumberField,
  rejected: string[],
): number | null {
  if (raw === undefined || raw === null) return null;

  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    rejected.push(`${name}: không phải số hữu hạn`);
    return null;
  }

  const { min, max, exclusive } = field;
  const tooLow = exclusive ? raw <= min : raw < min;
  const tooHigh = exclusive ? raw >= max : raw > max;

  if (tooLow || tooHigh) {
    rejected.push(
      `${name}: ${raw} không khả dĩ (mong đợi ${exclusive ? "trong khoảng" : "từ"} ${min}–${max})`,
    );
    return null;
  }

  return raw;
}

/**
 * Validate ban tin tu ESP32.
 *
 * Nguyen tac: MOT cam bien loi khong duoc lam mat so lieu cua cam bien khac.
 * Field nao sai kieu hoac tra so canh (65535, -999, 0 ppm...) thi bi bo rieng
 * field do, phan con lai van duoc luu, va danh sach bi bo duoc tra ve trong
 * `rejected` de firmware biet ma log.
 *
 * Chi tu choi ca ban tin khi khong con gi dung duoc:
 *  - body khong phai object
 *  - khong con mot gia tri do nao hop le sau khi da bo cac field xau
 *
 * `recordedAt` tuy chon (ESP32 chua co NTP thi bo qua) -> lay gio server, lam
 * tron xuong giay de retry cung giay khong tao ban ghi trung.
 */
export function parseIngestPayload(body: unknown): ParseResult<IngestPayload> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, errors: ["Body phải là một JSON object"] };
  }

  const input = body as Record<string, unknown>;
  const rejected: string[] = [];

  const serverNow = () => new Date(Math.floor(Date.now() / 1000) * 1000);
  let recordedAt: Date;

  if (input.recordedAt === undefined || input.recordedAt === null) {
    recordedAt = serverNow();
  } else if (
    typeof input.recordedAt === "string" ||
    typeof input.recordedAt === "number"
  ) {
    // number = epoch seconds (ESP32 thuong dung time_t)
    const parsed =
      typeof input.recordedAt === "number"
        ? new Date(input.recordedAt * 1000)
        : new Date(input.recordedAt);

    if (Number.isNaN(parsed.getTime())) {
      rejected.push("recordedAt: không parse được, đã dùng giờ server");
      recordedAt = serverNow();
    } else {
      recordedAt = parsed;
    }
  } else {
    rejected.push("recordedAt: phải là chuỗi ISO hoặc epoch seconds");
    recordedAt = serverNow();
  }

  const values = {} as Record<Metric, number | null>;
  for (const metric of METRICS) {
    values[metric] = readNumber(input[metric], metric, METRIC_INFO[metric], rejected);
  }

  const rssi = readNumber(input.rssi, "rssi", { min: -120, max: 0 }, rejected);

  if (METRICS.every((metric) => values[metric] === null)) {
    return {
      ok: false,
      errors: [
        "Bản tin phải có ít nhất một giá trị đo khả dĩ",
        ...rejected,
      ],
    };
  }

  return { ok: true, data: { ...values, recordedAt, rssi }, rejected };
}
