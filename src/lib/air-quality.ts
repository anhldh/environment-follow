/**
 * Phan muc CO2 trong nha theo cac nguong thuong dung:
 * duoi 800 ppm thong thoang, 800-1200 bat dau bi, tren 1200 nen mo cua.
 * Day chi la muc tham chieu de to mau, khong thay cho nguong canh bao
 * nguoi dung tu dat trong Threshold.
 */
export type Co2Level = "good" | "fair" | "poor";

export function co2Level(ppm: number | null | undefined): Co2Level | null {
  if (ppm === null || ppm === undefined || Number.isNaN(ppm)) return null;
  if (ppm < 800) return "good";
  if (ppm < 1200) return "fair";
  return "poor";
}

export const CO2_LEVEL_TEXT: Record<Co2Level, string> = {
  good: "text-success",
  fair: "text-warning",
  poor: "text-destructive",
};

export const CO2_LEVEL_LABEL: Record<Co2Level, string> = {
  good: "Thông thoáng",
  fair: "Hơi bí",
  poor: "Cần thông gió",
};
