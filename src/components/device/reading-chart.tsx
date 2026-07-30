"use client";

import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { METRIC_INFO, type Metric } from "@/lib/metrics";
import { METRIC_COLOR } from "@/lib/metric-colors";
import { formatAxisTick, formatDateTime } from "@/lib/format";
import type { PointDto, ThresholdDto } from "@/lib/api-types";

export function ReadingChart({
  title,
  unit,
  metrics,
  points,
  thresholds,
  spanMs,
}: {
  title: string;
  unit: string;
  metrics: Metric[];
  points: PointDto[];
  thresholds: ThresholdDto[];
  spanMs: number;
}) {
  const uid = useId().replace(/:/g, "");

  const config = Object.fromEntries(
    metrics.map((metric) => [
      metric,
      { label: METRIC_INFO[metric].label, color: METRIC_COLOR[metric] },
    ]),
  ) as ChartConfig;

  // Nhieu duong chong nhau thi nen nhat di, khong se doc thanh mot vung bun.
  const fillOpacity = metrics.length > 1 ? 0.08 : 0.18;

  // Chi ve duong nguong cua cac metric dang hien tren bieu do nay.
  const limitLines = thresholds
    .filter((threshold) => threshold.enabled && metrics.includes(threshold.metric))
    .flatMap((threshold) =>
      (["min", "max"] as const)
        .filter((bound) => threshold[bound] !== null)
        .map((bound) => ({
          key: `${threshold.id}-${bound}`,
          value: threshold[bound] as number,
          label: bound === "max" ? "trần" : "sàn",
        })),
    );

  const hasData = points.some((point) =>
    metrics.some((metric) => point[metric] !== undefined),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium">
          {title}
          <span className="ml-1 text-xs font-normal text-muted-foreground">({unit})</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!hasData ? (
          <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
            Không có dữ liệu trong khoảng đã chọn
          </div>
        ) : (
          <ChartContainer config={config} className="h-[240px] w-full">
            <AreaChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
              <defs>
                {metrics.map((metric) => (
                  <linearGradient
                    key={metric}
                    id={`${uid}-${metric}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={`var(--color-${metric})`}
                      stopOpacity={fillOpacity}
                    />
                    <stop
                      offset="100%"
                      stopColor={`var(--color-${metric})`}
                      stopOpacity={0}
                    />
                  </linearGradient>
                ))}
              </defs>

              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="t"
                tickLine={false}
                axisLine={false}
                minTickGap={48}
                tickMargin={8}
                tickFormatter={(value: string) => formatAxisTick(value, spanMs)}
              />
              <YAxis
                width={44}
                tickLine={false}
                axisLine={false}
                tickCount={5}
                domain={["auto", "auto"]}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, payload) =>
                      formatDateTime(payload?.[0]?.payload?.t ?? null)
                    }
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />

              {limitLines.map((line) => (
                <ReferenceLine
                  key={line.key}
                  y={line.value}
                  stroke="var(--destructive)"
                  strokeDasharray="5 4"
                  strokeOpacity={0.65}
                  label={{
                    value: line.label,
                    position: "insideTopRight",
                    fontSize: 10,
                    fill: "var(--destructive)",
                  }}
                />
              ))}

              {metrics.map((metric) => (
                <Area
                  key={metric}
                  dataKey={metric}
                  type="monotone"
                  stroke={`var(--color-${metric})`}
                  strokeWidth={2}
                  fill={`url(#${uid}-${metric})`}
                  dot={false}
                  activeDot={{ r: 3 }}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
