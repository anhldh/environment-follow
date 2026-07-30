"use client";

import { useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/layout/page-header";
import { DeviceStatusBadge } from "@/components/device/device-status-badge";
import { RangePicker } from "@/components/device/range-picker";
import { ReadingChart } from "@/components/device/reading-chart";
import { MetricTile } from "@/components/metrics/metric-tile";
import { AlertTable } from "@/components/alerts/alert-table";
import { ThresholdForm } from "@/components/thresholds/threshold-form";
import { usePolling } from "@/hooks/use-polling";
import { useTimeAnchor } from "@/hooks/use-time-anchor";
import { METRICS, type Metric } from "@/lib/metrics";
import { DEFAULT_RANGE, buildReadingsUrl, getRangePreset, type RangeId } from "@/lib/ranges";
import { formatAge } from "@/lib/format";
import { OFFLINE_AFTER_MS } from "@/lib/device-status";
import type {
  AlertsResponse,
  LatestResponse,
  ReadingsResponse,
  ThresholdDto,
  ThresholdsResponse,
} from "@/lib/api-types";

/**
 * Tham chieu co dinh cho truong hop chua tai xong. Neu viet `?? []` ngay tai
 * cho dung thi moi lan render se ra mot mang moi, va ThresholdForm -- von so
 * sanh tham chieu de biet khi nao nap lai form -- se lap vo han.
 */
const NO_THRESHOLDS: ThresholdDto[] = [];

const CHART_GROUPS: { title: string; unit: string; metrics: Metric[] }[] = [
  { title: "CO2", unit: "ppm", metrics: ["co2"] },
  { title: "Nhiệt độ", unit: "°C", metrics: ["mainTemp", "co2Temp"] },
  { title: "Độ ẩm", unit: "%", metrics: ["mainHumidity", "co2Humidity"] },
];

export function DeviceDetail({ deviceId }: { deviceId: string }) {
  const [rangeId, setRangeId] = useState<RangeId>(DEFAULT_RANGE);
  const encoded = encodeURIComponent(deviceId);

  const anchorMs = useTimeAnchor();

  const latest = usePolling<LatestResponse>(`/api/devices/${encoded}/latest`, 10_000);
  // URL doi theo moc phut, nen bieu do tu lam moi moi phut ma khong can interval.
  const readings = usePolling<ReadingsResponse>(
    anchorMs === 0 ? null : buildReadingsUrl(deviceId, rangeId, anchorMs),
    0,
  );
  const alerts = usePolling<AlertsResponse>(
    `/api/devices/${encoded}/alerts?status=all&limit=50`,
    30_000,
  );
  // Nguong chi doi khi nguoi dung sua -> khong poll, tu refresh sau khi luu.
  const thresholds = usePolling<ThresholdsResponse>(
    `/api/devices/${encoded}/thresholds`,
    0,
  );

  if (latest.error && !latest.data) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-destructive">
          {latest.error}
        </CardContent>
      </Card>
    );
  }

  if (latest.isLoading || !latest.data) {
    return <Skeleton className="h-64 w-full" />;
  }

  const { device, reading, readingAgeSeconds, openAlerts } = latest.data;
  const breached = new Set(openAlerts.map((alert) => alert.metric));
  const stale = (readingAgeSeconds ?? 0) * 1000 > OFFLINE_AFTER_MS;
  const spanMs = getRangePreset(rangeId).spanMs;
  const points = readings.data?.points ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={device.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {device.location ? <span>{device.location}</span> : null}
            <span>·</span>
            <span>Số liệu {formatAge(readingAgeSeconds)}</span>
          </span>
        }
        actions={
          <>
            <DeviceStatusBadge
              online={device.online}
              secondsSinceLastSeen={device.secondsSinceLastSeen}
            />
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Tải lại"
              onClick={() => {
                latest.refresh();
                readings.refresh();
                alerts.refresh();
              }}
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {METRICS.map((metric) => (
            <MetricTile
              key={metric}
              metric={metric}
              value={reading?.[metric]}
              size="lg"
              breached={breached.has(metric)}
              stale={stale}
            />
          ))}
        </CardContent>
      </Card>

      {openAlerts.length > 0 ? (
        <Card className="border-destructive/40">
          <CardContent className="flex items-center gap-2 py-3 text-sm text-destructive">
            <AlertTriangle className="size-4 shrink-0" />
            Đang có {openAlerts.length} chỉ số vượt ngưỡng
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <RangePicker value={rangeId} onChange={setRangeId} />
        {readings.data?.truncated ? (
          <p className="text-xs text-muted-foreground">
            Đã chạm trần 50.000 bản ghi — biểu đồ chỉ hiển thị một phần khoảng thời gian.
          </p>
        ) : null}
      </div>

      {readings.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="space-y-4">
          {CHART_GROUPS.map((group) => (
            <ReadingChart
              key={group.title}
              title={group.title}
              unit={group.unit}
              metrics={group.metrics}
              points={points}
              thresholds={thresholds.data?.thresholds ?? NO_THRESHOLDS}
              spanMs={spanMs}
            />
          ))}
        </div>
      )}

      <AlertTable alerts={alerts.data?.alerts ?? []} title="Lịch sử cảnh báo" />

      <ThresholdForm
        deviceId={deviceId}
        thresholds={thresholds.data?.thresholds ?? NO_THRESHOLDS}
        onSaved={() => {
          thresholds.refresh();
          latest.refresh();
        }}
      />
    </div>
  );
}
