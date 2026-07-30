"use client";

import { useId } from "react";
import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";

import type { Metric } from "@/lib/metrics";
import { METRIC_COLOR } from "@/lib/metric-colors";
import type { PointDto } from "@/lib/api-types";

/**
 * Bieu do mini trong the device: chi ve hinh dang xu huong, khong truc, khong
 * tooltip -- chi tiet de dinh trang /devices/[id].
 */
export function Sparkline({
  points,
  metric,
  color,
  height = 44,
}: {
  points: PointDto[];
  metric: Metric;
  color?: string;
  height?: number;
}) {
  const stroke = color ?? METRIC_COLOR[metric];
  const gradientId = useId().replace(/:/g, "");
  const data = points.filter((point) => point[metric] !== undefined);

  if (data.length < 2) {
    return (
      <div
        style={{ height }}
        className="flex items-center text-xs text-muted-foreground"
      >
        Chưa đủ dữ liệu
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity={0.3} />
            <stop offset="100%" stopColor={stroke} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis hide domain={["dataMin", "dataMax"]} />
        <Area
          dataKey={metric}
          type="monotone"
          stroke={stroke}
          strokeWidth={1.5}
          fill={`url(#${gradientId})`}
          isAnimationActive={false}
          connectNulls
          dot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
