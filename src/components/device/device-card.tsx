"use client";

import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { MetricTile } from "@/components/metrics/metric-tile";
import { DeviceStatusBadge } from "@/components/device/device-status-badge";
import { Sparkline } from "@/components/device/sparkline";
import { usePolling } from "@/hooks/use-polling";
import { useTimeAnchor } from "@/hooks/use-time-anchor";
import { buildReadingsUrl } from "@/lib/ranges";
import { formatAge } from "@/lib/format";
import { OFFLINE_AFTER_MS } from "@/lib/device-status";
import type { DeviceSummary, LatestResponse, ReadingsResponse } from "@/lib/api-types";
import type { Metric } from "@/lib/metrics";

const SUMMARY_METRICS: Metric[] = ["co2", "mainTemp", "mainHumidity"];

export function DeviceCard({ device }: { device: DeviceSummary }) {
  const latest = usePolling<LatestResponse>(
    `/api/devices/${encodeURIComponent(device.id)}/latest`,
    10_000,
  );

  // Sparkline chi can doi moi phut: moc thoi gian nhay -> URL doi -> fetch lai.
  const anchorMs = useTimeAnchor();
  const history = usePolling<ReadingsResponse>(
    anchorMs === 0 ? null : buildReadingsUrl(device.id, "6h", anchorMs),
    0,
  );

  const reading = latest.data?.reading;
  const openAlerts = latest.data?.openAlerts ?? [];
  const breached = new Set(openAlerts.map((alert) => alert.metric));
  const stale = (latest.data?.readingAgeSeconds ?? 0) * 1000 > OFFLINE_AFTER_MS;

  return (
    <Card className="transition-colors hover:border-ring/40">
      <CardHeader className="gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="truncate text-base">{device.name}</CardTitle>
            {device.location ? (
              <p className="truncate text-xs text-muted-foreground">{device.location}</p>
            ) : null}
          </div>
          <DeviceStatusBadge
            online={device.online}
            secondsSinceLastSeen={device.secondsSinceLastSeen}
          />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {latest.isLoading ? (
          <Skeleton className="h-14 w-full" />
        ) : (
          <div className="grid grid-cols-3 gap-3">
            {SUMMARY_METRICS.map((metric) => (
              <MetricTile
                key={metric}
                metric={metric}
                value={reading?.[metric]}
                breached={breached.has(metric)}
                stale={stale}
              />
            ))}
          </div>
        )}

        {history.isLoading ? (
          <Skeleton className="h-11 w-full" />
        ) : (
          <Sparkline points={history.data?.points ?? []} metric="co2" />
        )}

        {openAlerts.length > 0 ? (
          <Badge variant="destructive" className="gap-1.5">
            <AlertTriangle className="size-3" />
            {openAlerts.length} cảnh báo đang mở
          </Badge>
        ) : null}

        <Separator />

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{formatAge(latest.data?.readingAgeSeconds ?? null)}</span>
          <Link
            href={`/devices/${encodeURIComponent(device.id)}`}
            className="inline-flex items-center gap-0.5 text-foreground hover:underline"
          >
            Chi tiết
            <ChevronRight className="size-3" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
