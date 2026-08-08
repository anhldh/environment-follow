import { prisma } from "@/lib/prisma";
import { isMetric, type Metric } from "@/lib/metrics";
import { setSwitch } from "@/lib/tuya";
import { decide } from "@/lib/automation-rules";

/**
 * Hanh dong thong minh: doi chieu mot lan doc voi cac quy tac dang bat, roi
 * bat / tat cong tac Tuya.
 *
 * File nay chi lam phan doc/ghi DB va goi mang. Toan bo luat nam o
 * automation-rules.ts va duoc kiem chung boi scripts/test-automation.mjs.
 */

export type AutomationAction = {
  id: number;
  name: string;
  on: boolean;
  ok: boolean;
  error?: string;
};

/**
 * Chay sau khi da luu Reading va khong nam trong transaction: loi o day thi lan
 * ingest ke tiep tinh lai tu trang thai hien tai nen tu phuc hoi.
 */
export async function evaluateAutomations(
  deviceId: string,
  values: Partial<Record<Metric, number | null>>,
  at: Date,
): Promise<{ acted: AutomationAction[] }> {
  const rules = await prisma.automation.findMany({ where: { deviceId, enabled: true } });

  const acted: AutomationAction[] = [];

  for (const rule of rules) {
    if (!isMetric(rule.metric)) continue;

    const value = values[rule.metric];
    // Khong co so lieu cho metric nay -> giu nguyen moi thu, ke ca bo dem.
    // Vang so lieu khong phai bang chung la dieu kien da het.
    if (value === null || value === undefined) continue;

    const decision = decide(rule, value, at);

    if (decision.kind === "hold") continue;

    if (decision.kind === "clearPending") {
      await prisma.automation.update({
        where: { id: rule.id },
        data: { pendingOnSince: null, pendingOffSince: null },
      });
      continue;
    }

    if (decision.kind === "startPending") {
      await prisma.automation.update({
        where: { id: rule.id },
        data: decision.on
          ? { pendingOnSince: at, pendingOffSince: null }
          : { pendingOffSince: at, pendingOnSince: null },
      });
      continue;
    }

    const result = await setSwitch(rule.tuyaDeviceId, rule.switchCode, decision.on);

    if (!result.ok) {
      // Giu nguyen isOn va bo dem: lan ingest sau se thu lai ngay, vi dieu kien
      // van con thoa man va da qua sustainMs.
      await prisma.automation.update({
        where: { id: rule.id },
        data: { lastError: result.error, lastCommandAt: new Date() },
      });
      acted.push({ id: rule.id, name: rule.name, on: decision.on, ok: false, error: result.error });
      continue;
    }

    await prisma.automation.update({
      where: { id: rule.id },
      data: {
        isOn: decision.on,
        lastCommandAt: new Date(),
        lastError: null,
        pendingOnSince: null,
        pendingOffSince: null,
      },
    });
    acted.push({ id: rule.id, name: rule.name, on: decision.on, ok: true });
  }

  return { acted };
}
