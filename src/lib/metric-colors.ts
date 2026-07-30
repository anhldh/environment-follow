import type { Metric } from "@/lib/metrics";

/** Mau co dinh cho tung metric de sparkline, chart va legend luon khop nhau. */
export const METRIC_COLOR: Record<Metric, string> = {
  co2: "var(--chart-1)",
  mainTemp: "var(--chart-2)",
  co2Temp: "var(--chart-3)",
  mainHumidity: "var(--chart-4)",
  co2Humidity: "var(--chart-5)",
};
