import { AppShell } from "@/components/layout/app-shell";
import { DeviceDetail } from "@/components/device/device-detail";

export default async function DevicePage({
  params,
}: {
  params: Promise<{ deviceId: string }>;
}) {
  const { deviceId } = await params;

  return (
    <AppShell>
      <DeviceDetail deviceId={deviceId} />
    </AppShell>
  );
}
