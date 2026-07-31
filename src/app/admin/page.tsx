import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { AdminDeviceList } from "@/components/admin/admin-device-list";

export const metadata = { title: "Cấu hình · Theo dõi môi trường" };

export default function AdminPage() {
  return (
    <AppShell>
      <PageHeader
        title="Cấu hình"
        description="Ngưỡng cảnh báo, API key và lịch sử cảnh báo. Khu vực này nằm sau Cloudflare Access."
      />
      <AdminDeviceList />
    </AppShell>
  );
}
