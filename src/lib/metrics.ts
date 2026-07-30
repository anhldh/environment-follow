/** Cac metric mot ban tin co the mang theo, dung chung cho validation + threshold + dashboard. */
export const METRICS = [
  "co2",
  "co2Temp",
  "co2Humidity",
  "mainTemp",
  "mainHumidity",
] as const;

export type Metric = (typeof METRICS)[number];

/** Khoang gia tri hop le (loai bo ban tin rac tu cam bien loi) + don vi de hien thi. */
export const METRIC_INFO: Record<
  Metric,
  { label: string; unit: string; min: number; max: number }
> = {
  co2: { label: "CO2", unit: "ppm", min: 0, max: 40000 },
  co2Temp: { label: "Nhiet do (CO2)", unit: "°C", min: -40, max: 125 },
  co2Humidity: { label: "Do am (CO2)", unit: "%", min: 0, max: 100 },
  mainTemp: { label: "Nhiet do", unit: "°C", min: -40, max: 125 },
  mainHumidity: { label: "Do am", unit: "%", min: 0, max: 100 },
};

export function isMetric(value: string): value is Metric {
  return (METRICS as readonly string[]).includes(value);
}
