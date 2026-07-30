import { prisma } from "@/lib/prisma";
import { isMetric, type Metric } from "@/lib/metrics";

export type AlertKind = "BELOW_MIN" | "ABOVE_MAX";

type Breach = { kind: AlertKind; limitValue: number };

function detectBreach(
  value: number,
  min: number | null,
  max: number | null,
): Breach | null {
  if (min !== null && value < min) return { kind: "BELOW_MIN", limitValue: min };
  if (max !== null && value > max) return { kind: "ABOVE_MAX", limitValue: max };
  return null;
}

function isWorse(kind: AlertKind, value: number, peak: number): boolean {
  return kind === "BELOW_MIN" ? value < peak : value > peak;
}

/**
 * Doi chieu mot lan doc voi cac nguong dang bat, roi mo / cap nhat / dong alert.
 *
 * Chay sau khi da luu Reading va khong nam trong transaction: neu buoc nay loi,
 * lan ingest ke tiep se tinh lai tu dau tu trang thai hien tai nen tu phuc hoi.
 */
export async function evaluateThresholds(
  deviceId: string,
  values: Partial<Record<Metric, number | null>>,
  at: Date,
) {
  const [thresholds, openAlerts] = await Promise.all([
    prisma.threshold.findMany({ where: { deviceId, enabled: true } }),
    prisma.alert.findMany({ where: { deviceId, resolvedAt: null } }),
  ]);

  const opened: string[] = [];
  const resolved: string[] = [];

  for (const threshold of thresholds) {
    if (!isMetric(threshold.metric)) continue;

    const value = values[threshold.metric];
    // Khong co so lieu cho metric nay -> giu nguyen trang thai alert.
    if (value === null || value === undefined) continue;

    const open = openAlerts.find((a) => a.metric === threshold.metric);
    const breach = detectBreach(value, threshold.min, threshold.max);

    if (!breach) {
      if (open) {
        await prisma.alert.update({
          where: { id: open.id },
          data: { resolvedAt: at, resolvedValue: value },
        });
        resolved.push(threshold.metric);
      }
      continue;
    }

    if (open && open.kind === breach.kind) {
      if (isWorse(breach.kind, value, open.peakValue)) {
        await prisma.alert.update({
          where: { id: open.id },
          data: { peakValue: value },
        });
      }
      continue;
    }

    // Doi chieu vuot nguong (vd tu ABOVE_MAX sang BELOW_MIN) -> dong dot cu.
    if (open) {
      await prisma.alert.update({
        where: { id: open.id },
        data: { resolvedAt: at, resolvedValue: value },
      });
      resolved.push(threshold.metric);
    }

    await prisma.alert.create({
      data: {
        deviceId,
        thresholdId: threshold.id,
        metric: threshold.metric,
        kind: breach.kind,
        limitValue: breach.limitValue,
        triggerValue: value,
        peakValue: value,
        startedAt: at,
      },
    });
    opened.push(threshold.metric);
  }

  return { opened, resolved };
}
