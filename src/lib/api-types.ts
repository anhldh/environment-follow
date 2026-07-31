import type { Metric } from "@/lib/metrics";
import type { Bucket } from "@/lib/readings";

/** Kieu tra ve cua API sau khi qua JSON: Date da thanh chuoi ISO. */

export type DeviceSummary = {
  id: string;
  name: string;
  location: string | null;
  lastSeenAt: string | null;
  online: boolean;
  secondsSinceLastSeen: number | null;
};

export type ReadingDto = {
  id: number;
  deviceId: string;
  recordedAt: string;
  receivedAt: string;
  rssi: number | null;
} & Record<Metric, number | null>;

export type AlertKind = "BELOW_MIN" | "ABOVE_MAX";

export type AlertDto = {
  id: number;
  deviceId: string;
  thresholdId: number;
  metric: Metric;
  kind: AlertKind;
  limitValue: number;
  triggerValue: number;
  peakValue: number;
  startedAt: string;
  resolvedAt: string | null;
  resolvedValue: number | null;
};

export type ThresholdDto = {
  id: number;
  deviceId: string;
  metric: Metric;
  min: number | null;
  max: number | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type PointDto = { t: string; count: number } & {
  [K in Metric | `${Metric}Min` | `${Metric}Max`]?: number;
};

export type DevicesResponse = { devices: DeviceSummary[] };

export type LatestResponse = {
  device: DeviceSummary;
  reading: ReadingDto | null;
  readingAgeSeconds: number | null;
  /** Nguong public, de client tu doi chieu thay vi doc lich su Alert. */
  thresholds: ThresholdDto[];
};

export type CreateDeviceResponse = {
  device: { id: string; name: string; location: string | null; createdAt: string };
  /** Chi tra ve dung mot lan, DB khong luu ban tho. */
  apiKey: string;
};

export type RotateKeyResponse = { deviceId: string; apiKey: string };

export type DeviceSummaryResponse = {
  device: {
    id: string;
    name: string;
    location: string | null;
    createdAt: string;
    lastSeenAt: string | null;
  };
  counts: { readings: number; thresholds: number; alerts: number };
  firstReadingAt: string | null;
  lastReadingAt: string | null;
};

export type ReadingsResponse = {
  deviceId: string;
  from: string;
  to: string;
  bucket: Bucket;
  truncated: boolean;
  points: PointDto[];
};

export type AlertsResponse = { alerts: AlertDto[] };
export type ThresholdsResponse = { thresholds: ThresholdDto[] };
