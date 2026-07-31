"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiKeyReveal } from "@/components/admin/api-key-reveal";
import type { CreateDeviceResponse } from "@/lib/api-types";

export function CreateDeviceForm({ onCreated }: { onCreated: () => void }) {
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreateDeviceResponse | null>(null);

  async function submit() {
    setSaving(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/devices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, name, location }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error ?? `HTTP ${response.status}`);

      setCreated(body as CreateDeviceResponse);
      setId("");
      setName("");
      setLocation("");
      onCreated();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Tạo thất bại");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium">Thêm thiết bị</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {created ? <ApiKeyReveal apiKey={created.apiKey} /> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="device-id" className="text-xs">
              ID
            </Label>
            <Input
              id="device-id"
              className="h-8 w-44"
              placeholder="esp32-s3-01"
              value={id}
              onChange={(event) => setId(event.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="device-name" className="text-xs">
              Tên
            </Label>
            <Input
              id="device-name"
              className="h-8 w-48"
              placeholder="Phòng làm việc"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="device-location" className="text-xs">
              Vị trí
            </Label>
            <Input
              id="device-location"
              className="h-8 w-40"
              placeholder="Tầng 2"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
            />
          </div>

          <Button size="sm" disabled={saving || !id.trim() || !name.trim()} onClick={submit}>
            {saving ? "Đang tạo…" : "Tạo"}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          ID là chuỗi thiết bị tự xưng, chỉ gồm chữ, số và <code>. _ -</code>. Không đổi
          được sau khi tạo.
        </p>
      </CardContent>
    </Card>
  );
}
