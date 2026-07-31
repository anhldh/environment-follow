"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiKeyReveal } from "@/components/admin/api-key-reveal";
import type { RotateKeyResponse } from "@/lib/api-types";

export function RotateKeyCard({ deviceId }: { deviceId: string }) {
  const [rotating, setRotating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function rotate() {
    setRotating(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/admin/devices/${encodeURIComponent(deviceId)}/key`,
        { method: "POST" },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`);

      setApiKey((body as RotateKeyResponse).apiKey);
      setConfirming(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Xoay key thất bại");
    } finally {
      setRotating(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium">API key</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {apiKey ? <ApiKeyReveal apiKey={apiKey} /> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        {confirming ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Key cũ mất hiệu lực ngay. Thiết bị sẽ báo 401 cho tới khi bạn nạp key mới
              vào firmware, và sau vài phút sẽ có tin Telegram báo mất kết nối.
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="destructive" disabled={rotating} onClick={rotate}>
                {rotating ? "Đang xoay…" : "Vẫn xoay"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                Thôi
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
            Xoay key mới
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
