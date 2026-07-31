"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { METRICS, METRIC_INFO, type Metric } from "@/lib/metrics";
import type { ThresholdDto } from "@/lib/api-types";

type Draft = { min: string; max: string; enabled: boolean };

const EMPTY: Draft = { min: "", max: "", enabled: true };

function toDrafts(thresholds: ThresholdDto[]): Record<Metric, Draft> {
  const drafts = {} as Record<Metric, Draft>;
  for (const metric of METRICS) {
    const existing = thresholds.find((threshold) => threshold.metric === metric);
    drafts[metric] = existing
      ? {
          min: existing.min === null ? "" : String(existing.min),
          max: existing.max === null ? "" : String(existing.max),
          enabled: existing.enabled,
        }
      : { ...EMPTY };
  }
  return drafts;
}

export function ThresholdForm({
  deviceId,
  thresholds,
  onSaved,
}: {
  deviceId: string;
  thresholds: ThresholdDto[];
  onSaved: () => void;
}) {
  const [drafts, setDrafts] = useState<Record<Metric, Draft>>(() => toDrafts(thresholds));
  const [savingMetric, setSavingMetric] = useState<Metric | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Nap lai form khi server tra ve danh sach moi (sau khi luu hoac doi device).
  // Dieu chinh state ngay trong luc render thay vi trong useEffect: React se
  // render lai truoc khi ve man hinh, khong tao them mot luot commit thua.
  const [syncedFrom, setSyncedFrom] = useState(thresholds);
  if (thresholds !== syncedFrom) {
    setSyncedFrom(thresholds);
    setDrafts(toDrafts(thresholds));
  }

  const update = (metric: Metric, patch: Partial<Draft>) =>
    setDrafts((current) => ({ ...current, [metric]: { ...current[metric], ...patch } }));

  async function save(metric: Metric) {
    const draft = drafts[metric];
    setSavingMetric(metric);
    setError(null);

    try {
      // Ghi nguong nam duoi /api/admin/* -> sau Cloudflare Access.
      const isEmpty = draft.min.trim() === "" && draft.max.trim() === "";

      // Xoa het ca hai o = go nguong cho metric nay.
      const response = await fetch("/api/admin/thresholds", {
        method: isEmpty ? "DELETE" : "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          isEmpty
            ? { deviceId, metric }
            : {
                deviceId,
                metric,
                min: draft.min.trim() === "" ? null : Number(draft.min),
                max: draft.max.trim() === "" ? null : Number(draft.max),
                enabled: draft.enabled,
              },
        ),
      });

      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`);
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Lưu thất bại");
    } finally {
      setSavingMetric(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium">Ngưỡng cảnh báo</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        {METRICS.map((metric) => {
          const info = METRIC_INFO[metric];
          const draft = drafts[metric];

          return (
            <div
              key={metric}
              className="flex flex-wrap items-end gap-3 border-b border-border pb-4 last:border-0 last:pb-0"
            >
              <div className="min-w-32 flex-1">
                <p className="text-sm font-medium">{info.label}</p>
                <p className="text-xs text-muted-foreground">{info.unit}</p>
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${metric}-min`} className="text-xs">
                  Sàn
                </Label>
                <Input
                  id={`${metric}-min`}
                  type="number"
                  inputMode="decimal"
                  className="h-8 w-24"
                  placeholder="—"
                  value={draft.min}
                  onChange={(event) => update(metric, { min: event.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`${metric}-max`} className="text-xs">
                  Trần
                </Label>
                <Input
                  id={`${metric}-max`}
                  type="number"
                  inputMode="decimal"
                  className="h-8 w-24"
                  placeholder="—"
                  value={draft.max}
                  onChange={(event) => update(metric, { max: event.target.value })}
                />
              </div>

              <div className="flex items-center gap-2 pb-1">
                <Switch
                  id={`${metric}-enabled`}
                  checked={draft.enabled}
                  onCheckedChange={(checked: boolean) =>
                    update(metric, { enabled: checked })
                  }
                />
                <Label htmlFor={`${metric}-enabled`} className="text-xs">
                  Bật
                </Label>
              </div>

              <Button
                size="sm"
                variant="outline"
                disabled={savingMetric === metric}
                onClick={() => save(metric)}
              >
                {savingMetric === metric ? "Đang lưu…" : "Lưu"}
              </Button>
            </div>
          );
        })}

        <p className="text-xs text-muted-foreground">
          Để trống cả sàn và trần rồi bấm Lưu để gỡ ngưỡng của chỉ số đó.
        </p>
      </CardContent>
    </Card>
  );
}
