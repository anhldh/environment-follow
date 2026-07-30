import { prisma } from "@/lib/prisma";
import { escapeHtml, sendTelegram } from "@/lib/telegram";
import { METRIC_INFO, isMetric, type Metric } from "@/lib/metrics";
import { OFFLINE_AFTER_MS } from "@/lib/device-status";
import { formatAge, formatClock, formatDuration, formatMetric } from "@/lib/format";

/**
 * Phai vuot nguong lien tuc bao lau moi ban tin. Mot nhip doc lech (cam bien
 * CO2 hay nhay khi vua bat) se tu het truoc khi den moc nay.
 *
 * Alert van duoc ghi vao DB ngay lap tuc de dashboard thay -- day chi la do
 * tre cua rieng Telegram.
 */
export const NOTIFY_AFTER_MS = 5 * 60_000;

export type AlertNotice = {
  deviceName: string;
  location: string | null;
  metric: Metric;
  kind: "BELOW_MIN" | "ABOVE_MAX";
  limitValue: number;
  peakValue: number;
  startedAt: string;
};

export function buildAlertMessage(notice: AlertNotice, now = new Date()) {
  const info = METRIC_INFO[notice.metric];
  const bound = notice.kind === "ABOVE_MAX" ? "vượt trần" : "xuống dưới sàn";

  const heading = notice.location
    ? `${escapeHtml(notice.deviceName)} · ${escapeHtml(notice.location)}`
    : escapeHtml(notice.deviceName);

  return [
    `⚠️ <b>${heading}</b>`,
    `${info.label} <b>${formatMetric(notice.metric, notice.peakValue)} ${info.unit}</b> ${bound} ${formatMetric(notice.metric, notice.limitValue)} ${info.unit}`,
    `Bắt đầu ${formatClock(notice.startedAt)}, đã ${formatDuration(notice.startedAt, now.toISOString())}`,
  ].join("\n");
}

export function buildOfflineMessage(device: {
  name: string;
  location: string | null;
  lastSeenAt: string;
  secondsSinceLastSeen: number;
}) {
  const heading = device.location
    ? `${escapeHtml(device.name)} · ${escapeHtml(device.location)}`
    : escapeHtml(device.name);

  return [
    `📡 <b>${heading}</b> mất kết nối`,
    `Bản tin cuối ${formatClock(device.lastSeenAt)} · ${formatAge(device.secondsSinceLastSeen)}`,
  ].join("\n");
}

/**
 * Gui tin cho cac dot vuot nguong da keo dai du lau ma chua duoc bao.
 *
 * Goi ca tu ingest (moi phut mot lan theo nhip ESP32, nen thuc chat ingest dong
 * vai scheduler cho phan nay) va tu route cron. Nho dieu kien notifiedAt = null
 * ma goi bao nhieu lan cung khong gui trung.
 */
export async function notifyDueAlerts(now = new Date()) {
  const dueAlerts = await prisma.alert.findMany({
    where: {
      resolvedAt: null,
      notifiedAt: null,
      startedAt: { lte: new Date(now.getTime() - NOTIFY_AFTER_MS) },
    },
    orderBy: { startedAt: "asc" },
    include: { device: { select: { name: true, location: true } } },
  });

  let sent = 0;

  for (const alert of dueAlerts) {
    if (!isMetric(alert.metric)) continue;

    const ok = await sendTelegram(
      buildAlertMessage(
        {
          deviceName: alert.device.name,
          location: alert.device.location,
          metric: alert.metric,
          kind: alert.kind === "BELOW_MIN" ? "BELOW_MIN" : "ABOVE_MAX",
          limitValue: alert.limitValue,
          peakValue: alert.peakValue,
          startedAt: alert.startedAt.toISOString(),
        },
        now,
      ),
    );

    // Gui that bai thi giu notifiedAt = null de lan chay sau thu lai.
    if (!ok) continue;

    await prisma.alert.update({
      where: { id: alert.id },
      data: { notifiedAt: new Date() },
    });
    sent++;
  }

  return { due: dueAlerts.length, sent };
}

/**
 * Bao cac thiet bi da ngung gui ban tin.
 *
 * Chi route cron goi duoc viec nay: ingest khong bao gio chay khi thiet bi im,
 * ma su vang mat mac dinh la thu duy nhat ingest khong nhin thay.
 */
export async function notifyOfflineDevices(now = new Date()) {
  const devices = await prisma.device.findMany({
    where: {
      offlineNotifiedAt: null,
      // lastSeenAt null = chua bao gio gui gi, khong coi la vua mat ket noi.
      lastSeenAt: { not: null, lt: new Date(now.getTime() - OFFLINE_AFTER_MS) },
    },
    select: { id: true, name: true, location: true, lastSeenAt: true },
  });

  let sent = 0;

  for (const device of devices) {
    const lastSeenAt = device.lastSeenAt!;

    const ok = await sendTelegram(
      buildOfflineMessage({
        name: device.name,
        location: device.location,
        lastSeenAt: lastSeenAt.toISOString(),
        secondsSinceLastSeen: Math.round(
          (now.getTime() - lastSeenAt.getTime()) / 1000,
        ),
      }),
    );

    if (!ok) continue;

    await prisma.device.update({
      where: { id: device.id },
      data: { offlineNotifiedAt: new Date() },
    });
    sent++;
  }

  return { offline: devices.length, sent };
}
