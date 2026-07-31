/** Cac metric mot ban tin co the mang theo, dung chung cho validation + threshold + dashboard. */
export const METRICS = [
  "co2",
  "co2Temp",
  "co2Humidity",
  "mainTemp",
  "mainHumidity",
] as const;

export type Metric = (typeof METRICS)[number];

/**
 * Khoang gia tri kha di + don vi de hien thi.
 *
 * Muc dich cua min/max o day khong phai "gia tri nay tot hay xau" (viec do
 * thuoc Threshold) ma la "gia tri nay co the la so lieu that khong". Cam bien
 * loi thuong tra ra so canh: SCD30/SCD41 loi I2C hay tra 65535, firmware chua
 * doc kip thi con 0.
 */
export const METRIC_INFO: Record<
  Metric,
  {
    label: string;
    unit: string;
    min: number;
    max: number;
    /** true = ca hai dau mut cung bi coi la rac, khong chi phan ngoai khoang. */
    exclusive?: boolean;
  }
> = {
  // San 250 ppm: khong khi ngoai troi da khoang 420 ppm nen 0 ppm la bat kha thi.
  co2: { label: "CO2", unit: "ppm", min: 250, max: 40000 },
  co2Temp: { label: "Nhiet do (CO2)", unit: "°C", min: -40, max: 125 },
  // Do am dung 0% hoac 100% gan nhu luon la cam bien kich bien, khong phai
  // so lieu that -> dung bien exclusive.
  co2Humidity: { label: "Do am (CO2)", unit: "%", min: 0, max: 100, exclusive: true },
  mainTemp: { label: "Nhiet do", unit: "°C", min: -40, max: 125 },
  mainHumidity: { label: "Do am", unit: "%", min: 0, max: 100, exclusive: true },
};

export function isMetric(value: string): value is Metric {
  return (METRICS as readonly string[]).includes(value);
}
