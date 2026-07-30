import { cn } from "@/lib/utils";
import { METRIC_INFO, type Metric } from "@/lib/metrics";
import { METRIC_COLOR } from "@/lib/metric-colors";
import { formatMetric } from "@/lib/format";
import { CO2_LEVEL_LABEL, CO2_LEVEL_TEXT, co2Level } from "@/lib/air-quality";

export function MetricTile({
  metric,
  value,
  size = "default",
  breached = false,
  stale = false,
  label,
}: {
  metric: Metric;
  value: number | null | undefined;
  size?: "default" | "lg";
  /** Dang vuot nguong nguoi dung dat -> to mau canh bao. */
  breached?: boolean;
  /** So lieu qua cu -> lam mo de khong tuong nham la gia tri hien tai. */
  stale?: boolean;
  label?: string;
}) {
  const info = METRIC_INFO[metric];
  const level = metric === "co2" ? co2Level(value) : null;

  // Vuot nguong nguoi dung dat thi uu tien hon muc CO2 tham chieu.
  const valueClass = breached
    ? "text-destructive"
    : level
      ? CO2_LEVEL_TEXT[level]
      : "text-foreground";

  return (
    <div className={cn("space-y-0.5", stale && "opacity-45")}>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span
          aria-hidden
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: METRIC_COLOR[metric] }}
        />
        {label ?? info.label}
      </p>

      <p
        className={cn(
          "font-semibold tabular-nums",
          size === "lg" ? "text-3xl" : "text-xl",
          valueClass,
        )}
      >
        {formatMetric(metric, value)}
        <span className="ml-1 text-xs font-normal text-muted-foreground">
          {info.unit}
        </span>
      </p>

      {level && size === "lg" ? (
        <p className={cn("text-xs", CO2_LEVEL_TEXT[level])}>{CO2_LEVEL_LABEL[level]}</p>
      ) : null}
    </div>
  );
}
