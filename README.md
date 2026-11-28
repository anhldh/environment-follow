# Theo dõi môi trường

Dashboard theo dõi CO2, nhiệt độ và độ ẩm từ mạch ESP32-S3, kèm cảnh báo Telegram khi vượt ngưỡng hoặc khi thiết bị mất kết nối, và tự bật/tắt công tắc Tuya theo số liệu.

Số liệu công khai, phần cấu hình nằm sau Cloudflare Access.

## Kiến trúc

```
ESP32-S3  ──HTTPS──►  Cloudflare  ──tunnel──►  ┌─ app (Next.js) ──► SQLite (volume)
 SHT31 + SCD30         Access                  │      │
 1 bản tin/phút                                │      ├──► Telegram
                                               │      └──► LAN ──► ổ cắm Tuya
                                               ├─ cloudflared
 Trình duyệt  ────────►                        └─ cron (mỗi 2 phút)
```

App nghe ở `127.0.0.1:3000` trong mạng nội bộ của Docker và **không mở cổng nào ra ngoài** — `cloudflared` là đường duy nhất vào.

| Đường dẫn                 | Ai vào được                 |
| ------------------------- | --------------------------- |
| `/`, `/devices/[id]`      | Công khai                   |
| `/api/devices/**`         | Công khai — số liệu, ngưỡng |
| `/api/ingest`             | `x-api-key` của thiết bị    |
| `/admin`, `/api/admin/**` | Cloudflare Access           |

## Stack

Next.js 16 · Prisma 7 + SQLite (better-sqlite3) · Tailwind v4 + shadcn/ui (base-nova, Base UI) · Recharts · Docker Compose + cloudflared

## Chạy ở máy

```bash
pnpm install
cp .env.example .env          # điền CRON_SECRET, còn lại tùy chọn
pnpm prisma migrate dev
pnpm prisma generate

node scripts/create-device.mjs esp32-s3-01 "Phòng làm việc" "Tầng 2"
node scripts/seed-readings.mjs esp32-s3-01 48    # 48 giờ dữ liệu giả

pnpm dev
```

Mở http://localhost:3000. Cấu hình ngưỡng ở http://localhost:3000/admin (ở local chưa có Access nên vào thẳng).

Kiểm tra toàn bộ API:

```bash
node scripts/smoke-test.mjs        # cần dev server đang chạy
node scripts/test-automation.mjs   # máy trạng thái bật/tắt, không cần gì cả
```

## Triển khai

```bash
cp .env.example .env.production   # Docker đọc file này. Điền cả TUNNEL_TOKEN, TUYA_LOCAL_*
docker compose up -d --build
docker compose logs -f app
```

Ba service: `app`, `cloudflared`, `cron`. SQLite nằm trên named volume `db` tại `/data/dev.db`, rebuild image không mất dữ liệu.

Các bước cấu hình Cloudflare (tunnel, public hostname trỏ vào `app:3000`, Access application cho `/admin` và `/api/admin`) xem [docs/API.md](docs/API.md#triển-khai-vps--cloudflared-tunnel--access).

## Scripts

| Lệnh                                                  | Việc                                                  |
| ----------------------------------------------------- | ----------------------------------------------------- |
| `create-device.mjs <id> "<tên>" ["<vị trí>"]`         | Tạo thiết bị, in API key một lần                      |
| `seed-readings.mjs <id> [giờ]`                        | Sinh dữ liệu giả để xem dashboard                     |
| `smoke-test.mjs`                                      | 60+ case end-to-end, tự dọn sau khi chạy              |
| `reset-data.mjs --readings \| --device <id> \| --all` | Xoá dữ liệu test                                      |
| `sql.mjs "<SQL>"`                                     | Chạy SQL, mặc định chỉ đọc. Thêm `--write` để cho ghi |
| `backup.mjs [đích]`                                   | Bản chụp nhất quán bằng `VACUUM INTO`                 |

Chạy trong Docker thì thêm tiền tố `docker compose exec app`.

## Cấu trúc

```
src/app/
  page.tsx                    trang chủ — chỉ compose
  devices/[deviceId]/         chi tiết công khai
  admin/                      cấu hình, sau Access
  api/devices/**              đọc, công khai
  api/admin/**                ghi, sau Access
  api/ingest/                 ESP32 gửi số liệu
src/components/
  layout/ ui/ device/ metrics/ alerts/ thresholds/ admin/
src/lib/
  metrics.ts                  danh sách chỉ số, khoảng khả dĩ, đơn vị
  validation.ts               kiểm bản tin từ ESP32
  alerts.ts                   máy trạng thái đóng/mở đợt cảnh báo
  notify.ts                   quyết định khi nào gửi, soạn nội dung
  telegram.ts                 gửi tin, có ngắt mạch
  automation-rules.ts         luật bật/tắt, hàm thuần, không import gì
  automation.ts               áp luật lên DB rồi gọi tuya-local
  tuya-local.ts               bật/tắt ổ cắm qua LAN (giao thức 3.5), không bao giờ throw
  tuya.ts                     ký request Tuya Cloud, chỉ còn cho dropdown ở admin
  readings.ts                 truy vấn + gộp nhóm theo thời gian
  breach.ts                   đối chiếu giá trị hiện tại với ngưỡng
```

Chi tiết API, khoảng giá trị hợp lệ, cấu hình Cloudflare và cách kiểm thử: [docs/API.md](docs/API.md).
