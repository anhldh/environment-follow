import { AppShell } from "@/components/layout/app-shell";
import { AdminDeviceSettings } from "@/components/admin/admin-device-settings";

export const metadata = { title: "Cấu hình thiết bị · Theo dõi môi trường" };

export default async function AdminDevicePage({
  params,
}: {
  params: Promise<{ deviceId: string }>;
}) {
  const { deviceId } = await params;

  return (
    <AppShell>
      <AdminDeviceSettings deviceId={deviceId} />
    </AppShell>
  );
}
