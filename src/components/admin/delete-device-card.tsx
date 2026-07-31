"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateTime } from "@/lib/format";
import type { DeviceSummaryResponse } from "@/lib/api-types";

const CONFIRM_WORD = "DELETE";

export function DeleteDeviceCard({ summary }: { summary: DeviceSummaryResponse }) {
  const router = useRouter();
  const [confirmWord, setConfirmWord] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { device, counts, firstReadingAt, lastReadingAt } = summary;
  const ready = confirmWord === CONFIRM_WORD && confirmName === device.name;

  async function remove() {
    setDeleting(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/admin/devices/${encodeURIComponent(device.id)}`,
        {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ confirm: confirmWord, name: confirmName }),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`);

      router.push("/admin");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Xoá thất bại");
      setDeleting(false);
    }
  }

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-destructive">
          <AlertTriangle className="size-4" />
          Khu vực nguy hiểm
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-1 text-sm">
          <p>
            Xoá thiết bị sẽ xoá vĩnh viễn{" "}
            <strong className="tabular-nums">
              {counts.readings.toLocaleString("vi-VN")}
            </strong>{" "}
            bản ghi số liệu,{" "}
            <strong className="tabular-nums">{counts.thresholds}</strong> ngưỡng và{" "}
            <strong className="tabular-nums">{counts.alerts}</strong> cảnh báo.
          </p>
          {firstReadingAt ? (
            <p className="text-xs text-muted-foreground">
              Số liệu từ {formatDateTime(firstReadingAt)} đến{" "}
              {formatDateTime(lastReadingAt)}. Không hoàn tác được — muốn giữ thì sao
              lưu file DB trước.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Thiết bị này chưa có số liệu nào.
            </p>
          )}
        </div>

        <div className="space-y-1">
          <Label htmlFor="confirm-word" className="text-xs">
            Gõ <code className="font-mono">{CONFIRM_WORD}</code> để xác nhận
          </Label>
          <Input
            id="confirm-word"
            className="h-8 max-w-xs font-mono"
            autoComplete="off"
            value={confirmWord}
            onChange={(event) => setConfirmWord(event.target.value)}
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="confirm-name" className="text-xs">
            Gõ tên thiết bị <code className="font-mono">{device.name}</code>
          </Label>
          <Input
            id="confirm-name"
            className="h-8 max-w-xs"
            autoComplete="off"
            value={confirmName}
            onChange={(event) => setConfirmName(event.target.value)}
          />
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <Button size="sm" variant="destructive" disabled={!ready || deleting} onClick={remove}>
          {deleting ? "Đang xoá…" : "Xoá vĩnh viễn thiết bị này"}
        </Button>
      </CardContent>
    </Card>
  );
}
