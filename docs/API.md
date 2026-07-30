# API

## Khởi tạo

```bash
pnpm prisma migrate dev --name redesign_readings_thresholds_alerts
pnpm prisma generate

# Tạo device + API key (key thô chỉ in ra một lần)
node scripts/create-device.mjs esp32-s3-01 "Phòng làm việc" "Tầng 2"
```

## Ingest (ESP32 → server)

`POST /api/ingest` — header `x-api-key: <key>`

```json
{
  "recordedAt": "2026-07-30T10:00:00Z",
  "co2": 812.4,
  "co2Temp": 27.1,
  "co2Humidity": 61.2,
  "mainTemp": 26.8,
  "mainHumidity": 62.0,
  "rssi": -58
}
```

- Mọi metric đều tùy chọn, nhưng phải có ít nhất một giá trị — một cảm biến chết không chặn cả bản tin.
- `recordedAt` nhận chuỗi ISO hoặc epoch seconds. Bỏ trống thì lấy giờ server, làm tròn xuống giây.
- Idempotent theo `(deviceId, recordedAt)`: retry cùng mốc thời gian ghi đè, không tạo bản trùng. **Nếu ESP32 không có NTP thì hãy tự gửi một `recordedAt` ổn định khi retry**, nếu không mỗi lần retry sẽ là một bản ghi mới.
- Trả `201 { id, recordedAt, alerts: { opened, resolved } }`.
- `401` key sai, `422` dữ liệu ngoài khoảng hợp lệ.

`GET /api/ingest` — kiểm tra key và đồng bộ giờ trước khi bắt đầu gửi.

## Dashboard (không cần auth — chỉ dành cho mạng nội bộ)

| Endpoint | Dùng cho |
|---|---|
| `GET /api/devices` | Danh sách device + trạng thái online |
| `GET /api/devices/:id/latest` | Giá trị mới nhất, `readingAgeSeconds`, alert đang mở |
| `GET /api/devices/:id/readings?from&to&bucket=raw\|5m\|15m\|hour\|day` | Biểu đồ; mặc định 24h, raw |
| `GET /api/devices/:id/alerts?status=open\|all&limit=` | Lịch sử cảnh báo |
| `GET \| PUT \| DELETE /api/devices/:id/thresholds` | Cấu hình ngưỡng |

Đặt ngưỡng:

```bash
curl -X PUT localhost:3000/api/devices/esp32-s3-01/thresholds \
  -H 'content-type: application/json' \
  -d '{"metric":"co2","max":1000}'
```

`points` luôn có dạng `{ t, count, <metric> }`; với `bucket=hour|day` thì `<metric>` là trung bình và có thêm `<metric>Min` / `<metric>Max`, nên biểu đồ vẽ cùng một key ở mọi mức zoom.

## Thông báo Telegram

### Cấu hình

```bash
# .env
TELEGRAM_BOT_TOKEN=123456:AAF...     # @BotFather -> /newbot
TELEGRAM_CHAT_ID=-1001234567890      # nhắn cho bot rồi mở
                                     # api.telegram.org/bot<token>/getUpdates
CRON_SECRET=...                      # openssl rand -hex 32
TZ=Asia/Ho_Chi_Minh                  # VPS thường chạy UTC
```

Bỏ trống token thì hệ thống chạy bình thường, chỉ không gửi tin (có log cảnh báo). Không có đường nào để Telegram làm hỏng việc ghi số liệu.

### Gửi khi nào

**Vượt ngưỡng** — chỉ gửi khi vượt liên tục ≥ 5 phút (`NOTIFY_AFTER_MS` trong `src/lib/notify.ts`), và đúng một tin cho mỗi đợt nhờ cột `Alert.notifiedAt`. Alert vẫn ghi vào DB ngay lập tức để dashboard thấy — độ trễ 5 phút chỉ áp cho Telegram.

Vì ESP32 gửi mỗi phút, `POST /api/ingest` tự đóng vai scheduler cho phần này. **Không cần cron.**

**Thiết bị mất kết nối** — quá 3 phút không có bản tin. Việc này thì ingest không làm được (thiết bị im thì ingest không chạy), nên bắt buộc phải có job định kỳ. `Device.offlineNotifiedAt` đảm bảo mỗi lần ngắt chỉ một tin; nó được xoá về null khi thiết bị gửi lại.

Gửi thất bại (Telegram sập, token sai) thì `notifiedAt` giữ nguyên null nên lần chạy sau tự thử lại.

Chưa gửi tin khi hết vượt ngưỡng và chưa có bản tổng hợp hàng ngày.

### Job định kỳ

`POST` hoặc `GET /api/cron/check` với header `Authorization: Bearer $CRON_SECRET`. Nhận cả hai method để chỗ nào gọi cũng được.

```bash
# VPS — crontab -e, mỗi 2 phút.
# Gọi localhost chứ không qua domain public: không đi qua Cloudflare nên
# không vướng Access, và không cần TLS.
*/2 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" \
  http://127.0.0.1:3000/api/cron/check > /dev/null
```

Trên Vercel thì khai báo trong `vercel.json` (Vercel Cron tự gửi GET kèm header `Authorization: Bearer $CRON_SECRET`); trên Cloudflare Workers thì dùng `scheduled` handler gọi `fetch`.

**Lưu ý về nơi deploy:** SQLite qua `better-sqlite3` cần ổ đĩa ghi được và chạy native module, nên chỉ sống được trên VPS hoặc Render (có persistent disk). Vercel có filesystem chỉ đọc và Cloudflare Workers không chạy native module — muốn dùng hai chỗ đó thì phải đổi datasource sang Postgres hoặc Turso trước.

## Đưa lên VPS sau Cloudflare Access

Access chặn theo hostname: request không có JWT hợp lệ bị chuyển sang trang đăng nhập. Với dashboard thì đúng ý, nhưng nó cũng chặn luôn **hai bên gọi không phải trình duyệt**:

| Bên gọi | Cách xử lý |
|---|---|
| Dashboard (trình duyệt) | Policy `Allow` theo email của bạn — mặc định |
| ESP32 → `POST /api/ingest` | Policy riêng cho đúng path này: `Bypass` (dựa vào `x-api-key` sẵn có) hoặc `Service Auth` + service token |
| Cron | Gọi `http://127.0.0.1:3000` ngay trên VPS, không qua Cloudflare |

Nếu chọn `Service Auth` thì ESP32 gửi thêm hai header `CF-Access-Client-Id` và `CF-Access-Client-Secret`. Lưu ý action phải là `Service Auth`, không phải `Allow` — `Allow` vẫn đòi đăng nhập IdP.

`Bypass` đơn giản hơn và không phải nhúng thêm secret vào firmware; lúc đó `x-api-key` là lớp bảo vệ duy nhất của `/api/ingest`, nên nhớ đặt policy đúng path đó, đừng để lọt cả tiền tố `/api/`.

### Bịt đường đi tắt

Access chỉ bảo vệ traffic **đi qua** Cloudflare. Nếu IP của VPS còn nhận kết nối trực tiếp thì bỏ qua Access là xong. Hai cách bịt:

- **`cloudflared` tunnel** — không mở port nào ra ngoài, mọi thứ buộc phải qua Cloudflare. Gọn nhất.
- Hoặc bind app vào `127.0.0.1`, reverse proxy phía trước, firewall chỉ cho dải IP Cloudflare vào 443.

### Vài điểm dễ sụp

- ESP32 phải nói được **HTTPS** khi gọi qua domain. Cloudflare không cho HTTP đi tiếp.
- Access trả **302 kèm HTML** khi chưa xác thực, không phải lỗi 4xx. Firmware không kiểm status code sẽ tưởng gửi thành công. Log status của mọi lần POST.
- Đặt **rate limit** của Cloudflare cho path đã `Bypass` (ví dụ 10 req/phút mỗi IP) vì nó là cửa duy nhất còn mở.
- `PUT`/`DELETE /api/devices/:id/thresholds` hiện **không có auth riêng** — chúng dựa hoàn toàn vào Access. Đây là chỗ Access chịu tải thật, nếu policy cấu hình sai thì ngưỡng cảnh báo bị sửa được từ ngoài.

## Kiểm thử

### Chạy một lệnh

```bash
pnpm dev                        # terminal 1
node scripts/smoke-test.mjs     # terminal 2
```

Script tự tạo device tạm `__smoketest__`, chạy 24 kịch bản (auth, validate, idempotency, mở/cập nhật/đóng alert, các endpoint query), rồi xoá device — không đụng dữ liệu thật.

### Có dữ liệu để nhìn dashboard

```bash
node scripts/create-device.mjs esp32-s3-01 "Phòng làm việc" "Tầng 2"
node scripts/seed-readings.mjs esp32-s3-01 48
```

Sinh 48 giờ dữ liệu giả theo nhịp sinh hoạt (CO2 tăng giờ hành chính, nhiệt độ theo chu kỳ ngày). Chạy lại sẽ ghi đè, không nhân bản.

### Postman

Tạo environment với `baseUrl = http://localhost:3000` và `apiKey = <key từ create-device>`.

**1. Kiểm tra key** — `GET {{baseUrl}}/api/ingest`, header `x-api-key: {{apiKey}}`. Trả về `deviceId` và `serverTime`.

**2. Gửi số liệu** — `POST {{baseUrl}}/api/ingest`, header `x-api-key: {{apiKey}}` và `Content-Type: application/json`:

```json
{ "co2": 1200, "co2Temp": 27.4, "co2Humidity": 60, "mainTemp": 26.6, "mainHumidity": 62, "rssi": -57 }
```

Bỏ `recordedAt` thì server lấy giờ của nó — tiện khi thử tay.

**3. Kích cảnh báo** — đặt ngưỡng rồi gửi giá trị vượt:

```
PUT  {{baseUrl}}/api/devices/esp32-s3-01/thresholds
     { "metric": "co2", "max": 1000 }

POST {{baseUrl}}/api/ingest        → { "co2": 1400 }
```

Response của bước POST sẽ có `"alerts": { "opened": ["co2"], "resolved": [] }`. Gửi tiếp `{ "co2": 600 }` sẽ thấy `resolved`.

**4. Xem lại** — `GET {{baseUrl}}/api/devices/esp32-s3-01/latest` và `.../alerts?status=all`.

Các mã lỗi để thử: sai `x-api-key` → 401, body `{}` → 422, `{"co2": 99999}` → 422, `?bucket=week` → 400.

## Ghi chú thiết kế

- **Device offline** khi quá 3 phút không có bản tin (3 nhịp gửi) — sửa ở `src/lib/device-status.ts`.
- **Alert là một đợt vượt ngưỡng** (`startedAt` → `resolvedAt`), không phải mỗi lần đọc. Với nhịp 1 phút, cách kia sẽ sinh 60 bản ghi/giờ khi vượt ngưỡng kéo dài.
- **Gom nhóm tính bằng JavaScript**, không có bảng tổng hợp riêng. Prisma lưu DateTime của SQLite dạng chuỗi ISO nên `strftime` dễ vỡ, còn ở mức ≤ 50k bản ghi (~35 ngày dữ liệu thô) thì gom trong bộ nhớ chỉ tốn vài ms. Nếu sau này giữ dữ liệu nhiều tháng và thấy chậm, thêm bảng tổng hợp cập nhật lúc ingest.
- Query trả `truncated: true` khi chạm trần 50k bản ghi — lúc đó thu hẹp khoảng hoặc dùng bucket thô hơn.
- **Mỗi khoảng thời gian tự chọn độ mịn** để biểu đồ luôn ở mức ~60–170 điểm, không vẽ từng phút:

  | Khoảng | Bucket | Số điểm |
  |---|---|---|
  | 1 giờ | raw | 60 |
  | 6 giờ | 5m | 72 |
  | 24 giờ | 15m | 96 |
  | 7 ngày | hour | 168 |
  | 30 ngày | day | 30 |
