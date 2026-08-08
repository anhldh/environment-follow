"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { METRICS, METRIC_INFO, type Metric } from "@/lib/metrics";
import { formatDateTime } from "@/lib/format";
import type {
  AutomationDto,
  TuyaSwitchDto,
  TuyaSwitchesResponse,
} from "@/lib/api-types";

type Draft = {
  metric: Metric;
  name: string;
  tuyaDeviceId: string;
  switchCode: string;
  onAbove: string;
  offBelow: string;
  sustainMinutes: string;
  enabled: boolean;
};

const NEW: Draft = {
  metric: "co2",
  name: "",
  tuyaDeviceId: "",
  switchCode: "switch_1",
  onAbove: "",
  offBelow: "",
  sustainMinutes: "5",
  enabled: true,
};

function toDraft(automation: AutomationDto): Draft {
  return {
    metric: automation.metric,
    name: automation.name,
    tuyaDeviceId: automation.tuyaDeviceId,
    switchCode: automation.switchCode,
    onAbove: String(automation.onAbove),
    offBelow: String(automation.offBelow),
    sustainMinutes: String(Math.round(automation.sustainMs / 60_000)),
    enabled: automation.enabled,
  };
}

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function AutomationForm({
  deviceId,
  automations,
  onSaved,
}: {
  deviceId: string;
  automations: AutomationDto[];
  onSaved: () => void;
}) {
  // null = khong mo form nao. 0 = dang them moi. >0 = dang sua id do.
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft>(NEW);
  const [switches, setSwitches] = useState<TuyaSwitchDto[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function open(automation: AutomationDto | null) {
    setEditingId(automation ? automation.id : 0);
    setDraft(automation ? toDraft(automation) : NEW);
    setSwitches(null);
    setError(null);
    setNotice(null);
  }

  const update = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

  function body() {
    return {
      deviceId,
      metric: draft.metric,
      name: draft.name.trim(),
      tuyaDeviceId: draft.tuyaDeviceId.trim(),
      switchCode: draft.switchCode.trim(),
      onAbove: Number(draft.onAbove),
      offBelow: Number(draft.offBelow),
      sustainMinutes: Number(draft.sustainMinutes),
      enabled: draft.enabled,
    };
  }

  async function call(url: string, method: string, payload: unknown) {
    const response = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json?.error ?? `HTTP ${response.status}`);
    return json;
  }

  async function save() {
    setBusy("save");
    setError(null);
    setNotice(null);
    try {
      if (editingId === 0) {
        await call("/api/admin/automations", "POST", body());
      } else {
        await call("/api/admin/automations", "PUT", { id: editingId, ...body() });
      }
      setEditingId(null);
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Lưu thất bại");
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: number, name: string) {
    if (!confirm(`Xoá hành động "${name}"?`)) return;
    setBusy(`delete-${id}`);
    setError(null);
    try {
      await call("/api/admin/automations", "DELETE", { id });
      if (editingId === id) setEditingId(null);
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Xoá thất bại");
    } finally {
      setBusy(null);
    }
  }

  /** Hoi Tuya xem thiet bi co nhung ma bat/tat nao. Khong duoc thi van go tay. */
  async function loadSwitches() {
    setBusy("switches");
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/admin/tuya?tuyaDeviceId=${encodeURIComponent(draft.tuyaDeviceId.trim())}`,
      );
      const json = (await response.json()) as TuyaSwitchesResponse & { error?: string };
      if (!response.ok) throw new Error(json.error ?? `HTTP ${response.status}`);

      setSwitches(json.switches);
      if (json.switches.length === 0) {
        setNotice("Thiết bị này không có lệnh bật/tắt nào. Kiểm tra lại Device ID.");
      } else if (!json.switches.some((item) => item.code === draft.switchCode)) {
        update({ switchCode: json.switches[0].code });
      }
    } catch (caught) {
      setError(
        `${caught instanceof Error ? caught.message : "Không lấy được"} — bạn vẫn có thể tự gõ mã công tắc.`,
      );
    } finally {
      setBusy(null);
    }
  }

  async function test(on: boolean) {
    setBusy(`test-${on}`);
    setError(null);
    setNotice(null);
    try {
      await call("/api/admin/tuya", "POST", {
        tuyaDeviceId: draft.tuyaDeviceId.trim(),
        switchCode: draft.switchCode.trim(),
        on,
      });
      setNotice(`Đã gửi lệnh ${on ? "BẬT" : "TẮT"}. Kiểm tra thiết bị xem có chạy không.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gửi lệnh thất bại");
    } finally {
      setBusy(null);
    }
  }

  const unit = METRIC_INFO[draft.metric].unit;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm font-medium">Hành động thông minh</CardTitle>
        {editingId === null ? (
          <Button size="sm" variant="outline" onClick={() => open(null)}>
            <Plus className="size-3.5" />
            Thêm
          </Button>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {automations.length === 0 && editingId === null ? (
          <p className="text-sm text-muted-foreground">
            Chưa có hành động nào. Ví dụ: CO2 vượt 1200 ppm liên tục 5 phút thì bật quạt
            thông gió, xuống dưới 900 ppm liên tục 5 phút thì tắt.
          </p>
        ) : null}

        {automations.map((automation) => (
          <div
            key={automation.id}
            className="flex flex-wrap items-center gap-3 border-b border-border pb-4 last:border-0 last:pb-0"
          >
            <div className="min-w-40 flex-1">
              <p className="text-sm font-medium">{automation.name}</p>
              <p className="text-xs text-muted-foreground">
                {METRIC_INFO[automation.metric].label} · bật &gt; {automation.onAbove}, tắt
                &lt; {automation.offBelow} {METRIC_INFO[automation.metric].unit} · duy trì{" "}
                {Math.round(automation.sustainMs / 60_000)} phút
              </p>
              {automation.lastError ? (
                <p className="text-xs text-destructive">{automation.lastError}</p>
              ) : automation.lastCommandAt ? (
                <p className="text-xs text-muted-foreground">
                  Lệnh cuối {formatDateTime(automation.lastCommandAt)}
                </p>
              ) : null}
            </div>

            <Badge variant={automation.isOn ? "default" : "secondary"}>
              {automation.isOn === null ? "chưa gửi lệnh" : automation.isOn ? "đang bật" : "đang tắt"}
            </Badge>

            {automation.enabled ? null : <Badge variant="outline">tạm dừng</Badge>}

            <Button size="sm" variant="outline" onClick={() => open(automation)}>
              Sửa
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy === `delete-${automation.id}`}
              onClick={() => remove(automation.id, automation.name)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}

        {editingId !== null ? (
          <div className="space-y-3 rounded-lg border border-border p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="auto-name" className="text-xs">
                  Tên
                </Label>
                <Input
                  id="auto-name"
                  placeholder="Quạt thông gió"
                  value={draft.name}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="auto-metric" className="text-xs">
                  Theo chỉ số
                </Label>
                <select
                  id="auto-metric"
                  className={selectClass}
                  value={draft.metric}
                  onChange={(event) => update({ metric: event.target.value as Metric })}
                >
                  {METRICS.map((metric) => (
                    <option key={metric} value={metric}>
                      {METRIC_INFO[metric].label} ({METRIC_INFO[metric].unit})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="auto-tuya" className="text-xs">
                Device ID trên Tuya
              </Label>
              <div className="flex gap-2">
                <Input
                  id="auto-tuya"
                  className="font-mono"
                  placeholder="bfa1b2c3d4e5f6..."
                  value={draft.tuyaDeviceId}
                  onChange={(event) => {
                    update({ tuyaDeviceId: event.target.value });
                    setSwitches(null);
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  disabled={busy === "switches" || draft.tuyaDeviceId.trim() === ""}
                  onClick={loadSwitches}
                >
                  {busy === "switches" ? "Đang tìm…" : "Lấy công tắc"}
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="auto-switch" className="text-xs">
                Mã công tắc
              </Label>
              {switches && switches.length > 0 ? (
                <select
                  id="auto-switch"
                  className={selectClass}
                  value={draft.switchCode}
                  onChange={(event) => update({ switchCode: event.target.value })}
                >
                  {switches.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.code} — {item.name}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  id="auto-switch"
                  className="font-mono"
                  placeholder="switch_1"
                  value={draft.switchCode}
                  onChange={(event) => update({ switchCode: event.target.value })}
                />
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="auto-on" className="text-xs">
                  Bật khi vượt ({unit})
                </Label>
                <Input
                  id="auto-on"
                  type="number"
                  inputMode="decimal"
                  placeholder="1200"
                  value={draft.onAbove}
                  onChange={(event) => update({ onAbove: event.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="auto-off" className="text-xs">
                  Tắt khi dưới ({unit})
                </Label>
                <Input
                  id="auto-off"
                  type="number"
                  inputMode="decimal"
                  placeholder="900"
                  value={draft.offBelow}
                  onChange={(event) => update({ offBelow: event.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="auto-sustain" className="text-xs">
                  Duy trì (phút)
                </Label>
                <Input
                  id="auto-sustain"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={120}
                  value={draft.sustainMinutes}
                  onChange={(event) => update({ sustainMinutes: event.target.value })}
                />
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Ngưỡng tắt phải nhỏ hơn ngưỡng bật. Khoảng giữa hai mốc là vùng giữ nguyên
              trạng thái — không có nó thì công tắc sẽ bật tắt liên tục mỗi khi số liệu đảo
              quanh một mốc. Ngưỡng này tách riêng, không liên quan tới ngưỡng cảnh báo ở trên.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Switch
                  id="auto-enabled"
                  checked={draft.enabled}
                  onCheckedChange={(checked: boolean) => update({ enabled: checked })}
                />
                <Label htmlFor="auto-enabled" className="text-xs">
                  Đang chạy
                </Label>
              </div>

              <div className="ml-auto flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy === "test-true" || draft.tuyaDeviceId.trim() === ""}
                  onClick={() => test(true)}
                >
                  Thử bật
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy === "test-false" || draft.tuyaDeviceId.trim() === ""}
                  onClick={() => test(false)}
                >
                  Thử tắt
                </Button>
                <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                  Huỷ
                </Button>
                <Button size="sm" disabled={busy === "save"} onClick={save}>
                  {busy === "save" ? "Đang lưu…" : "Lưu"}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
      </CardContent>
    </Card>
  );
}
