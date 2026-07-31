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
import { usePolling } from "@/hooks/use-polling";
import { useTimeAnchor } from "@/hooks/use-time-anchor";
import { METRICS, METRIC_INFO, type Metric } from "@/lib/metrics";
import { DEFAULT_RANGE, buildReadingsUrl, getRangePreset, type RangeId } from "@/lib/ranges";
import { breachedMetrics } from "@/lib/breach";
import { formatAge } from "@/lib/format";
import { OFFLINE_AFTER_MS } from "@/lib/device-status";
import type { LatestResponse, ReadingsResponse, ThresholdDto } from "@/lib/api-types";

const CHART_GROUPS: { title: string; unit: string; metrics: Metric[] }[] = [
  { title: "CO2", unit: "ppm", metrics: ["co2"] },
  { title: "Nhiệt độ", unit: "°C", metrics: ["mainTemp", "co2Temp"] },
  { title: "Độ ẩm", unit: "%", metrics: ["mainHumidity", "co2Humidity"] },
];

const NO_THRESHOLDS: ThresholdDto[] = [];

/**
 * Trang chi tiet — PUBLIC.
 *
 * Khong co form nguong va khong co lich su canh bao: hai thu do nam trong
 * /admin, sau Cloudflare Access. Cai o lai la nguong (public) de ve duong
 * tran/san tren bieu do va to do o so khi gia tri hien tai dang vuot.
 */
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

  const { device, reading, readingAgeSeconds } = latest.data;
  const thresholds = latest.data.thresholds ?? NO_THRESHOLDS;
  const breached = breachedMetrics(reading, thresholds);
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

      {breached.size > 0 && !stale ? (
        <Card className="border-destructive/40">
          <CardContent className="flex items-center gap-2 py-3 text-sm text-destructive">
            <AlertTriangle className="size-4 shrink-0" />
            Đang vượt ngưỡng:{" "}
            {[...breached].map((metric) => METRIC_INFO[metric].label).join(", ")}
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
              thresholds={thresholds}
              spanMs={spanMs}
            />
          ))}
        </div>
      )}
    </div>
  );
}
