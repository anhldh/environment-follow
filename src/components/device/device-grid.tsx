"use client";

import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DeviceCard } from "@/components/device/device-card";
import { usePolling } from "@/hooks/use-polling";
import type { DevicesResponse } from "@/lib/api-types";

export function DeviceGrid() {
  const { data, error, isLoading } = usePolling<DevicesResponse>("/api/devices", 10_000);

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} className="h-64 w-full" />
        ))}
      </div>
    );
  }

  if (error && !data) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-destructive">
          Không tải được danh sách thiết bị: {error}
        </CardContent>
      </Card>
    );
  }

  const devices = data?.devices ?? [];

  if (devices.length === 0) {
    return (
      <Card>
        <CardContent className="space-y-2 py-8 text-center">
          <p className="text-sm text-muted-foreground">Chưa có thiết bị nào.</p>
          <Link
            href="/admin"
            className="inline-block text-sm text-primary hover:underline"
          >
            Thêm thiết bị trong trang cấu hình
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {devices.map((device) => (
        <DeviceCard key={device.id} device={device} />
      ))}
    </div>
  );
}
