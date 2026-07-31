"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DeviceStatusBadge } from "@/components/device/device-status-badge";
import { CreateDeviceForm } from "@/components/admin/create-device-form";
import { usePolling } from "@/hooks/use-polling";
import type { DevicesResponse } from "@/lib/api-types";

export function AdminDeviceList() {
  const { data, error, isLoading, refresh } = usePolling<DevicesResponse>(
    "/api/devices",
    30_000,
  );

  const devices = data?.devices ?? [];

  return (
    <div className="space-y-6">
      <CreateDeviceForm onCreated={refresh} />

      {isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : error && !data ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-destructive">
            {error}
          </CardContent>
        </Card>
      ) : devices.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Chưa có thiết bị nào.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {devices.map((device) => (
              <Link
                key={device.id}
                href={`/admin/devices/${encodeURIComponent(device.id)}`}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{device.name}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {device.id}
                    {device.location ? ` · ${device.location}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <DeviceStatusBadge
                    online={device.online}
                    secondsSinceLastSeen={device.secondsSinceLastSeen}
                  />
                  <ChevronRight className="size-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
