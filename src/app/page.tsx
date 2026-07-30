import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { DeviceGrid } from "@/components/device/device-grid";

export default function Home() {
  return (
    <AppShell>
      <PageHeader
        title="Thiết bị"
        description="Số liệu cập nhật mỗi 10 giây."
      />
      <DeviceGrid />
    </AppShell>
  );
}
