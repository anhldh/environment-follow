"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/layout/page-header";
import { ThresholdForm } from "@/components/thresholds/threshold-form";
import { AlertTable } from "@/components/alerts/alert-table";
import { RotateKeyCard } from "@/components/admin/rotate-key-card";
import { DeleteDeviceCard } from "@/components/admin/delete-device-card";
import { usePolling } from "@/hooks/use-polling";
import type {
  AlertsResponse,
  DeviceSummaryResponse,
  ThresholdDto,
  ThresholdsResponse,
} from "@/lib/api-types";

const NO_THRESHOLDS: ThresholdDto[] = [];

export function AdminDeviceSettings({ deviceId }: { deviceId: string }) {
  const encoded = encodeURIComponent(deviceId);

  // Khong poll: day la man hinh cau hinh, du lieu chi doi khi nguoi dung sua.
  const summary = usePolling<DeviceSummaryResponse>(`/api/admin/devices/${encoded}`, 0);
  const thresholds = usePolling<ThresholdsResponse>(
    `/api/devices/${encoded}/thresholds`,
    0,
  );
  const alerts = usePolling<AlertsResponse>(
    `/api/admin/alerts?deviceId=${encoded}&status=all&limit=50`,
    30_000,
  );

  if (summary.error && !summary.data) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-destructive">
          {summary.error}
        </CardContent>
      </Card>
    );
  }

  if (summary.isLoading || !summary.data) {
    return <Skeleton className="h-64 w-full" />;
  }

  const { device } = summary.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={device.name}
        description={
          <span className="font-mono text-xs">
            {device.id}
            {device.location ? ` · ${device.location}` : ""}
          </span>
        }
        actions={
          <>
            <Link href="/admin" className={cn(buttonVariants({ size: "sm", variant: "ghost" }))}>
              <ArrowLeft className="size-3.5" />
              Danh sách
            </Link>
            <Link
              href={`/devices/${encoded}`}
              className={cn(buttonVariants({ size: "sm", variant: "outline" }))}
            >
              Xem biểu đồ
              <ExternalLink className="size-3.5" />
            </Link>
          </>
        }
      />

      <ThresholdForm
        deviceId={deviceId}
        thresholds={thresholds.data?.thresholds ?? NO_THRESHOLDS}
        onSaved={() => {
          thresholds.refresh();
          alerts.refresh();
        }}
      />

      <AlertTable alerts={alerts.data?.alerts ?? []} title="Lịch sử cảnh báo" />

      <RotateKeyCard deviceId={deviceId} />

      <DeleteDeviceCard summary={summary.data} />
    </div>
  );
}
