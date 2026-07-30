import { METRIC_INFO, type Metric } from "@/lib/metrics";

const DECIMALS: Record<Metric, number> = {
  co2: 0,
  co2Temp: 1,
  co2Humidity: 0,
  mainTemp: 1,
  mainHumidity: 0,
};

export function formatMetric(metric: Metric, value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toFixed(DECIMALS[metric]);
}

export function metricUnit(metric: Metric) {
  return METRIC_INFO[metric].unit;
}

/** "12 giây trước" / "3 phút trước" / "2 giờ trước" */
export function formatAge(seconds: number | null | undefined) {
  if (seconds === null || seconds === undefined) return "chưa có dữ liệu";
  if (seconds < 5) return "vừa xong";
  if (seconds < 60) return `${seconds} giây trước`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.round(hours / 24)} ngày trước`;
}

/** Chi gio:phut. Dung cho tin nhan, noi da co "da 6 phut" lam ngu canh ngay. */
export function formatClock(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Nhan truc X: khoang ngan hien gio:phut, khoang dai hien ngay/thang. */
export function formatAxisTick(iso: string, spanMs: number) {
  const date = new Date(iso);
  if (spanMs <= 48 * 3_600_000) {
    return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

export function formatDuration(fromIso: string, toIso: string | null) {
  const end = toIso ? new Date(toIso).getTime() : Date.now();
  const minutes = Math.max(1, Math.round((end - new Date(fromIso).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}
