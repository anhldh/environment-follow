import type { Metric } from "@/lib/metrics";
import type { ThresholdDto } from "@/lib/api-types";

/**
 * Cac metric dang nam ngoai nguong tai thoi diem doc.
 *
 * Dashboard public dung ham nay thay cho danh sach Alert dang mo: Alert la
 * lich su, ma lich su thi chi admin duoc xem. Nguong va gia tri hien tai deu
 * public nen client tu doi chieu duoc, va ket qua con dung thoi diem hon --
 * Alert chi mo sau khi vuot du lau, con day la "ngay bay gio dang vuot".
 */
export function breachedMetrics(
  reading: Partial<Record<Metric, number | null>> | null | undefined,
  thresholds: ThresholdDto[],
): Set<Metric> {
  const breached = new Set<Metric>();
  if (!reading) return breached;

  for (const threshold of thresholds) {
    if (!threshold.enabled) continue;

    const value = reading[threshold.metric];
    if (value === null || value === undefined) continue;

    const belowMin = threshold.min !== null && value < threshold.min;
    const aboveMax = threshold.max !== null && value > threshold.max;
    if (belowMin || aboveMax) breached.add(threshold.metric);
  }

  return breached;
}
