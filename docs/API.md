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

- Mọi metric đều tùy chọn, chỉ cần **ít nhất một giá trị khả dĩ**. Chưa gắn cảm biến CO2 thì gửi `{"mainTemp":26.6,"mainHumidity":62}` là đủ.
- `recordedAt` nhận chuỗi ISO hoặc epoch seconds. Bỏ trống thì lấy giờ server, làm tròn xuống giây.
- Idempotent theo `(deviceId, recordedAt)`: retry cùng mốc thời gian ghi đè, không tạo bản trùng. **Nếu ESP32 không có NTP thì hãy tự gửi một `recordedAt` ổn định khi retry**, nếu không mỗi lần retry sẽ là một bản ghi mới.
- Trả `201 { id, recordedAt, rejected, alerts, notified }`.
- `401` key sai, `400` body không phải JSON, `422` không còn giá trị nào dùng được.

### Một cảm biến lỗi không làm mất cảm biến khác

Field nào sai kiểu hoặc trả số không khả dĩ thì **chỉ field đó bị bỏ**, phần còn lại vẫn được lưu, và danh sách bị bỏ trả về trong `rejected`:

```json
POST { "mainTemp": 26.6, "mainHumidity": 62, "co2": 65535 }

201 {
  "id": 1234,
  "rejected": ["co2: 65535 không khả dĩ (mong đợi từ 250–40000)"],
  "alerts": { "opened": [], "resolved": [] }
}
```

Nhiệt độ và độ ẩm vào DB bình thường, `co2` lưu `NULL`. **Firmware nên log `rejected`** — server trả 201 nhưng đó là dấu hiệu cảm biến đang lỗi.

Chỉ khi *không còn giá trị nào* dùng được thì mới `422`.

Khoảng khả dĩ ở `src/lib/metrics.ts`, mục đích là loại số canh của cảm biến lỗi chứ không phải đánh giá tốt/xấu (việc đó thuộc ngưỡng cảnh báo):

| Metric | Khả dĩ | Vì sao |
|---|---|---|
| `co2` | 250–40000 ppm | Ngoài trời đã ~420 ppm nên 0 ppm là bất khả thi; SCD30 lỗi I2C hay trả 65535 |
| `co2Temp`, `mainTemp` | −40–125 °C | Đúng dải của SHT31 |
| `co2Humidity`, `mainHumidity` | 0–100 %, **không tính hai đầu** | Đúng 0% hoặc 100% gần như luôn là cảm biến kịch biên |
| `rssi` | −120–0 dBm | |

Lưu ý cho firmware: **bỏ hẳn key ra khỏi JSON** khi đọc lỗi, đừng gửi `0`. Với `co2` thì 0 đã bị chặn, nhưng `mainTemp: 0` là 0 °C hoàn toàn hợp lệ — server không có cách nào biết đó là số rác.

Alert của một metric **không** tự đóng khi bản tin thiếu metric đó: vắng số liệu không phải bằng chứng là đã hết vượt ngưỡng.

`GET /api/ingest` — kiểm tra key và đồng bộ giờ trước khi bắt đầu gửi.

## Public — không cần auth

Ai có link cũng xem được. Cloudflare Access không cấu hình gì cho nhóm này.

| Endpoint | Dùng cho |
|---|---|
| `GET /api/devices` | Danh sách device + trạng thái online |
| `GET /api/devices/:id/latest` | Giá trị mới nhất, `readingAgeSeconds`, ngưỡng đang đặt |
| `GET /api/devices/:id/readings?from&to&bucket=raw\|5m\|15m\|hour\|day` | Biểu đồ |
| `GET /api/devices/:id/thresholds` | Đường trần/sàn trên biểu đồ |

Trang `/` và `/devices/[id]` thuộc nhóm này.

`latest` **không** trả lịch sử cảnh báo. Dashboard tô đỏ ô số bằng cách tự đối chiếu giá trị hiện tại với ngưỡng (`src/lib/breach.ts`) — kết quả còn đúng thời điểm hơn, vì `Alert` chỉ mở sau khi vượt đủ lâu còn đây là "ngay bây giờ đang vượt".

`points` luôn có dạng `{ t, count, <metric> }`; với bucket gộp thì `<metric>` là trung bình và có thêm `<metric>Min` / `<metric>Max`, nên biểu đồ vẽ cùng một key ở mọi mức zoom.

## Admin — sau Cloudflare Access

| Endpoint | Dùng cho |
|---|---|
| `PUT \| DELETE /api/admin/thresholds` | Đặt / gỡ ngưỡng, `deviceId` nằm trong body |
| `GET /api/admin/alerts?deviceId=&status=open\|all&limit=` | Lịch sử cảnh báo |
| `GET \| POST \| PUT \| DELETE /api/admin/automations` | Hành động thông minh (bật/tắt công tắc Tuya theo ngưỡng) |
| `GET \| POST /api/admin/tuya` | Danh sách mã công tắc của một thiết bị Tuya, và nút bấm thử |
| `POST /api/admin/devices` | Tạo thiết bị, trả `apiKey` một lần duy nhất |
| `POST /api/admin/devices/:id/key` | Xoay API key |
| `GET /api/admin/devices/:id` | Thiết bị + số bản ghi hiện có |
| `DELETE /api/admin/devices/:id` | Xoá vĩnh viễn, body `{ confirm: "DELETE", name }` |
| `GET \| POST /api/admin/cron/check` | Job định kỳ, thêm `CRON_SECRET` |

Trang `/admin` và `/admin/devices/[id]` thuộc nhóm này.

```bash
curl -X PUT localhost:3000/api/admin/thresholds \
  -H 'content-type: application/json' \
  -d '{"deviceId":"esp32-s3-01","metric":"co2","max":1000}'
```

**Vì sao ghi và đọc ngưỡng lại nằm ở hai path khác nhau:** Cloudflare Access chặn theo path, không theo method. Nếu `GET` và `PUT` chung một path thì khoá ghi sẽ khoá luôn đọc, và biểu đồ public mất đường trần/sàn.

Các route `/api/admin/*` **không có lớp xác thực riêng trong app**. Chúng dựa hoàn toàn vào Access, và điều đó chỉ an toàn vì origin chỉ vào được qua `cloudflared` tunnel — không tồn tại đường nào tới VPS mà không đi qua Cloudflare trước. **Nếu sau này bỏ tunnel và mở port thật ra internet thì phải thêm auth ở đây.**

## Hành động thông minh (điều khiển thiết bị Tuya)

Tự bật / tắt một công tắc Tuya theo số liệu cảm biến. Ví dụ: CO2 vượt 1200 ppm liên tục 5 phút thì bật quạt thông gió, xuống dưới 900 ppm liên tục 5 phút thì tắt.

Cấu hình ở `/admin/devices/[id]`, mục **Hành động thông minh**. Không có endpoint public nào — ngưỡng điều khiển và mã công tắc chỉ admin thấy.

### Cấu hình

Lệnh bật/tắt đi **thẳng qua LAN** tới ổ cắm (`src/lib/tuya-local.ts`), không qua Tuya Cloud. Máy chạy app phải cùng mạng LAN với ổ cắm.

```bash
# .env.production
TUYA_LOCAL_IP=192.168.1.13      # đặt IP cố định cho MAC của ổ cắm ở router
TUYA_LOCAL_KEY='...'            # 16 ký tự, bọc nháy đơn vì key hay có dấu #
```

- **Chỉ cho một ổ cắm.** Mọi hành động đều gửi tới `TUYA_LOCAL_IP`, bất kể `tuyaDeviceId` trong DB.
- **Chỉ giao thức 3.5**, bản mà ổ cắm hiện tại dùng. Ổ cắm làm ngơ mọi bản tin 3.3 / 3.4.
- **`local_key` chỉ lấy được qua cloud** (`GET /v2.0/cloud/thing/{device_id}`, trường `local_key`), nhưng chỉ cần lấy một lần. Key **đổi khi xoá ổ cắm khỏi app Tuya rồi ghép lại** — lúc đó lệnh báo "không trả lời bắt tay", vì sai key thì ổ cắm im lặng chứ không báo lỗi.
- Mã công tắc đổi sang số DP theo quy ước của Tuya: `switch_N` là DP `N`. Mã khác thì báo lỗi ngay.

Bỏ trống thì app chạy bình thường, chỉ không bật/tắt được.

Tuya Cloud giờ **chỉ còn dùng cho nút "Lấy công tắc"** (bên dưới), và là tuỳ chọn:

```bash
TUYA_ACCESS_ID=...          # iot.tuya.com -> Cloud -> Development -> project -> Overview
TUYA_ACCESS_SECRET=...
TUYA_REGION=sg              # cn | us | ueaz | eu | weaz | in | sg
```

Vùng phải đúng data center mà tài khoản app Tuya đăng ký, không phải nơi bạn đang ngồi. Sai vùng thì Tuya trả `1106 permission deny` chứ không nói là sai vùng.

### Máy trạng thái

| Vùng | Điều kiện | Hành động |
|---|---|---|
| trên `onAbove` | duy trì liên tục ≥ `sustainMs` | bật |
| giữa hai mốc | — | **giữ nguyên trạng thái**, xoá bộ đếm |
| dưới `offBelow` | duy trì liên tục ≥ `sustainMs` | tắt |

Ba điểm dễ mất khi sửa lại, đều nằm ở `src/lib/automation-rules.ts`:

- **Chỉ ra lệnh khi đổi trạng thái.** `Automation.isOn` nhớ trạng thái của lệnh gần nhất gửi thành công. Không có nó thì mỗi bản tin ESP32 (1 phút/lần) là một lần gửi lệnh tới ổ cắm — và nếu bạn tắt quạt bằng app Tuya thì phút sau nó tự bật lại.
- **Hai mốc phải lệch nhau** (`offBelow < onAbove`, server ép). Khoảng giữa là vùng giữ nguyên. Chung một mốc thì số liệu dao quanh mốc đó sẽ làm quạt bật tắt liên tục.
- **Rơi vào vùng giữa là mất tính liên tục** → bộ đếm bị xoá, lần vượt sau đếm lại từ đầu. Giống cách `Alert` đóng khi hết vượt ngưỡng.

**Ngưỡng này tách hẳn khỏi `Threshold`.** `Threshold` là ngưỡng cảnh báo, được phơi ra API public để vẽ lên biểu đồ, và chỉ có một cặp min/max. Dùng chung sẽ khiến sửa ngưỡng cảnh báo âm thầm đổi hành vi của quạt, và làm lộ ngưỡng điều khiển.

### Chạy ở đâu

Chỉ trong `POST /api/ingest`, **không** trong cron: cron không có số liệu mới, mà điều khiển theo số liệu cũ thì tệ hơn là không điều khiển. Hệ quả: **thiết bị mất kết nối thì công tắc đóng băng ở trạng thái hiện tại** — nếu quạt đang bật, nó bật mãi cho tới khi ESP32 gửi lại. Cảnh báo Telegram "mất kết nối" vẫn báo cho bạn biết.

Response của ingest có thêm khoá `automations`:

```json
{ "automations": { "acted": [{ "id": 1, "name": "Quạt thông gió", "on": true, "ok": true }] } }
```

### Khi lệnh thất bại

`isOn` giữ nguyên nên lần ingest sau thử lại ngay, và lý do được ghi vào `Automation.lastError` để giao diện hiện ra — thay vì để bạn nhìn cái quạt đứng im mà không biết vì sao. Xoá về null khi gửi được.

Không có ngắt mạch như `telegram.ts`, có chủ ý: `setSwitch` chỉ được gọi khi **đổi** trạng thái, nên lúc chạy bình thường đường ingest không tốn lần gọi mạng nào. Chỉ khi ổ cắm không trả lời đúng lúc đang cần đổi trạng thái thì mỗi bản tin mới phải chờ thêm tối đa 4 giây (`TIMEOUT_MS`). Lúc bình thường một lệnh qua LAN mất khoảng 0,1–0,3 giây. Nếu về sau thấy ingest chậm thật thì phải thêm ngắt mạch.

### Chọn mã công tắc

Nút **Lấy công tắc** gọi `GET /api/admin/tuya?tuyaDeviceId=...` → Tuya **Cloud** `/v1.0/iot-03/devices/{id}/functions`, lọc lấy các lệnh kiểu `Boolean` rồi đổ vào dropdown. Gọi không được (chưa cấu hình khoá cloud, hết hạn, sai vùng, sai Device ID) thì ô đó tự quay về dạng gõ tay.

Nút **Thử bật / Thử tắt** gửi lệnh ngay **qua LAN**, đúng đường mà hành động tự động dùng (`POST /api/admin/tuya` với `{ switchCode, on }`). Đây là thứ duy nhất chứng minh được ba thứ cùng đúng một lúc: IP, `local_key`, và mã công tắc.

### Kiểm thử

```bash
node scripts/test-automation.mjs
```

14 case cho máy trạng thái — không cần dev server, DB hay tài khoản Tuya. Script import thẳng `src/lib/automation-rules.ts` (Node ≥ 22.6 tự bóc kiểu khỏi `.ts`) nên không có bản chép nào để lệch.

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

### Ngắt mạch

Sau **3 lần thất bại liên tiếp**, `sendTelegram` ngừng gọi mạng trong 10 phút rồi thử lại một lần. Lý do: `sendTelegram` nằm ngay trong đường ingest, mà một lần timeout tốn 5 giây — dài hơn timeout HTTP mặc định của ESP32, thiết bị sẽ tưởng thất bại rồi retry trong khi server đã lưu xong.

Chuyện này rất dễ gặp khi dev ở Việt Nam: **`api.telegram.org` bị các ISP trong nước chặn từ 5/2025**, nên `pnpm dev` ở nhà sẽ luôn `ETIMEDOUT` dù token đúng. App Telegram trên điện thoại vẫn chạy vì nó dùng đường khác. VPS đặt ở nước ngoài thì không ảnh hưởng.

Trạng thái ngắt mạch xem được trong response của `/api/admin/cron/check`:

```json
{ "telegram": { "configured": true,
                "circuit": { "open": true, "consecutiveFailures": 3,
                             "retryAt": "2026-07-31T08:12:00.000Z" } } }
```

Chưa gửi tin khi hết vượt ngưỡng và chưa có bản tổng hợp hàng ngày.

### Job định kỳ

`POST` hoặc `GET /api/admin/cron/check` với header `Authorization: Bearer $CRON_SECRET`.

```bash
# VPS — crontab -e, mỗi 2 phút.
# Gọi 127.0.0.1 chứ không qua domain: không đi qua Cloudflare nên không vướng
# Access, không cần TLS. CRON_SECRET vẫn là lớp bảo vệ ở tầng ứng dụng.
*/2 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" \
  http://127.0.0.1:3000/api/admin/cron/check > /dev/null
```

Route nằm dưới `/api/admin/*` nên với người gọi từ ngoài, Access chặn trước khi tới được bước kiểm `CRON_SECRET`. Cron gọi localhost thì không bị ảnh hưởng.

## Triển khai: VPS + cloudflared tunnel + Access

App nghe ở `127.0.0.1:3000`, không mở port nào ra internet. `cloudflared` mở một kết nối đi ra tới Cloudflare, và đó là đường duy nhất vào.

> `cloudflared` **không tự đóng cửa IP**. Nếu app vẫn `listen 0.0.0.0:3000` và firewall vẫn cho vào thì gõ thẳng `ip:3000` vẫn vào được, tunnel chạy song song chẳng liên quan. Phải bind vào `127.0.0.1` hoặc chặn 3000 bằng ufw.

### Cấu hình Access

Chỉ cần **một** application, phủ đúng phần admin:

| Application | Path | Policy |
|---|---|---|
| Admin | `env.domain.com/admin` và `env.domain.com/api/admin/*` | `Allow` — email của bạn |
| Ingest | `env.domain.com/api/ingest` | `Bypass` |

Phần còn lại của hostname không khai báo application nào → tự động public.

`Bypass` cho ingest nghĩa là ESP32 không cần credential Cloudflare nào, cứ gọi kèm `x-api-key` như thường. Nếu muốn hai lớp thì đổi thành `Service Auth` + service token, ESP32 gửi thêm `CF-Access-Client-Id` và `CF-Access-Client-Secret` — hai chuỗi tĩnh tạo một lần, không phải OAuth token cần refresh. Lưu ý action phải là `Service Auth`, `Allow` sẽ vẫn đòi đăng nhập IdP.

### Vài điểm dễ sụp

- ESP32 phải nói được **HTTPS** — Cloudflare không cho HTTP đi tiếp. Nếu kiểm chứng chỉ tử tế thì đồng hồ phải đúng, tức cần NTP (mà bạn cũng đang cần NTP cho `recordedAt`).
- Access trả **302 kèm HTML** khi chưa xác thực, không phải lỗi 4xx. Firmware kiểu `if (httpCode > 0) success` sẽ báo thành công trong khi chẳng có gì được lưu. Log status của mọi lần POST.
- Đặt **rate limit** của Cloudflare cho `/api/ingest` (khoảng 10 req/phút mỗi IP) — nó là cửa duy nhất còn mở ra internet. Cân nhắc thêm một rule rộng hơn cho `/api/*` vì các route đọc giờ đã public.
- Dashboard public làm lộ **tên và vị trí thiết bị** qua `GET /api/devices`. Đặt tên chung chung nếu thấy phiền.
- Ngưỡng là public nên người xem suy ra được lúc nào vượt, dù lịch sử cảnh báo đã giấu.

### Nếu bỏ tunnel

SQLite qua `better-sqlite3` cần ổ đĩa ghi được và chạy được native module, nên chỉ sống trên VPS hoặc Render có persistent disk — Vercel filesystem chỉ đọc, Cloudflare Workers không chạy native module. Đổi sang hai chỗ đó thì phải chuyển datasource sang Postgres hoặc Turso trước, **và phải thêm auth cho `/api/admin/*`** vì lúc đó origin không còn được tunnel che nữa.

## Docker

```bash
# .env.production cần có: CRON_SECRET, TUNNEL_TOKEN, TELEGRAM_*, TUYA_LOCAL_*, TZ
docker compose up -d --build
docker compose logs -f app
```

Docker đọc **`.env.production`**, còn `.env` chỉ dành cho `pnpm dev` và script chạy ngoài container. Cả 3 service dùng `env_file: .env.production` nên **thêm biến mới chỉ cần sửa file đó**, không phải khai báo lại trong compose.

Compose chỉ tự đọc file tên `.env` để điền `${...}`, nên `docker-compose.yml` **cố ý không dùng `${...}` nào** — gõ `docker compose ...` như thường, không cần `--env-file`. Những việc `${...}` từng làm đã chuyển chỗ:

| Biến | Xử lý ở đâu |
|---|---|
| `DATABASE_URL` | Khối `environment` của `app` ghi đè thành `/data/dev.db` (`environment` thắng `env_file`). File env trỏ `./dev.db` cho script chạy ngoài container; không ghi đè thì DB rơi vào lớp ghi của image và bay sạch mỗi lần rebuild |
| `TZ` | Default `Asia/Ho_Chi_Minh` nằm ở `ENV` trong Dockerfile; giá trị trong file env vẫn thắng. VPS thường chạy UTC, thiếu là tin Telegram lệch 7 tiếng |
| `CRON_SECRET` | `docker-entrypoint.sh` kiểm, thiếu thì `app` dừng ngay với thông báo rõ ràng. Không kiểm thì app vẫn khởi động, chỉ là route cron âm thầm trả 500 |

Đánh đổi: `cloudflared` và `cron` cũng nhìn thấy mọi biến (`TUYA_*`, `TELEGRAM_*`). Cùng một host, cùng một người quản trị nên chấp nhận được.

Ba service:

| Service | Việc |
|---|---|
| `app` | Next.js. Entrypoint chạy `prisma migrate deploy` rồi mới mở cổng |
| `cloudflared` | Tunnel. Public hostname trong Zero Trust dashboard trỏ vào `http://app:3000` |
| `cron` | Vòng lặp `sleep 120` gọi `/api/admin/cron/check` qua mạng nội bộ |

**`app` không khai báo `ports`.** Đây chính là thay cho việc bind `127.0.0.1` — Docker không mở cổng nào ra host, nên không có cách nào gọi `ip:3000` từ ngoài. `cloudflared` là đường duy nhất vào. Muốn gỡ lỗi trực tiếp trên VPS thì bỏ comment hai dòng `ports` trong compose.

SQLite nằm trên named volume `db` tại `/data/dev.db`, **không nằm trong image** — rebuild image không mất dữ liệu.

## Xem và sao lưu dữ liệu

SQLite là một file chứ không phải server, nên không có host/port để cắm DataGrip vào như Postgres. Ba cách:

### Chạy SQL ngay trong container

```bash
docker compose exec app node scripts/sql.mjs "SELECT id, name, lastSeenAt FROM Device"
docker compose exec app node scripts/sql.mjs "SELECT count(*) AS n FROM Reading"
docker compose exec app node scripts/sql.mjs "SELECT name FROM sqlite_master WHERE type='table'"
```

Mặc định mở **chỉ đọc** — gõ nhầm `DELETE` thiếu `WHERE` thì SQLite chặn. Muốn ghi phải nói rõ:

```bash
docker compose exec app node scripts/sql.mjs --write "UPDATE Device SET name = '...' WHERE id = '...'"
```

### Tải một bản chụp về máy rồi mở bằng DataGrip / TablePlus / DBeaver

```bash
docker compose exec app node scripts/backup.mjs /data/snapshot.db
docker compose cp app:/data/snapshot.db ./local.db
```

Rồi mở `local.db` bằng driver SQLite. Đây là bản chụp rời — sửa trong đó không ảnh hưởng tới production, nên dùng để xem và thử truy vấn thì rất thoải mái.

### Prisma Studio (chỉ tiện khi chạy ở máy)

```bash
pnpm prisma studio
```

Giao diện web hiểu sẵn schema, sửa dữ liệu trực tiếp được. Trên VPS thì phải mở cổng nên không dùng — mà mở cổng là phá đúng tính chất "chỉ vào được qua tunnel".

### Sao lưu

```bash
docker compose exec app node scripts/backup.mjs /data/backup.db
docker compose cp app:/data/backup.db ./backup-$(date +%F).db
```

**Đừng dùng `cp` hay `cat` để sao lưu.** SQLite có thể đang ghi dở ngay lúc đó và bản copy thô sẽ hỏng. `backup.mjs` dùng `VACUUM INTO` — tạo bản sao nhất quán ngay khi DB đang được ghi, tiện thể dọn phần đĩa thừa.

Tự động hoá thì thêm một dòng cron trên VPS.

### Vài chỗ đã tính trước

- `node_modules` **cài lại trong container**, không copy từ máy dev: `better_sqlite3.node` build trên macOS sẽ báo `invalid ELF header` khi chạy trong Linux. `.dockerignore` chặn cả `node_modules` và `generated` để chắc chắn.
- `allowBuilds` trong `pnpm-workspace.yaml` là thứ cho phép `better-sqlite3` compile và `@prisma/engines` tải schema engine bản Linux. Xoá là image build xong nhưng chạy sẽ chết.
- `migrate deploy` chứ không phải `migrate dev`: nó chỉ áp migration chưa ghi nhận, khởi lại container bao nhiêu lần cũng an toàn, và không bao giờ tự reset dữ liệu.
- Healthcheck đánh vào `/api/health` — endpoint này `count()` thật trong DB, không chỉ kiểm tra cổng đã mở. `cloudflared` và `cron` chờ `service_healthy` mới khởi động.
- Nếu gặp lỗi quyền ghi `/data` lần đầu: `docker compose run --rm -u root app chown -R node:node /data`.

## Xoá thiết bị

Trang `/admin/devices/[id]` có khu vực nguy hiểm ở cuối, cần gõ đúng hai ô: chữ `DELETE` và tên thiết bị. **Cả hai được kiểm ở server**, không phải chỉ vô hiệu hoá nút bên client.

Xoá thiết bị là xoá luôn số liệu, ngưỡng và cảnh báo của nó. Đây là chủ đích: `Device.id` do người dùng tự đặt, nên nếu giữ lại số liệu mồ côi thì ngày nào tạo lại device trùng id, đống số liệu cũ sẽ tự dính vào board mới mà không ai biết. Muốn giữ thì sao lưu file DB trước.

Route xoá tường minh từng bảng trong một transaction thay vì dựa vào `ON DELETE CASCADE`: **SQLite mặc định tắt kiểm tra khoá ngoại** và adapter better-sqlite3 của Prisma không set `PRAGMA foreign_keys`. Nếu nó đang tắt thật thì cascade im lặng không chạy — đúng cái kết cục mà màn hình xác nhận vừa hứa là sẽ dọn sạch. Endpoint xoá ngưỡng cũng vậy.

## Xoá dữ liệu test

```bash
node scripts/reset-data.mjs --readings            # xoá Reading + Alert, giữ Device + ngưỡng
node scripts/reset-data.mjs --device esp32-s3-01  # chỉ số liệu của một thiết bị
node scripts/reset-data.mjs --all                 # xoá sạch, kể cả Device và API key
```

Chạy trần không sẽ không xoá gì — bắt buộc có flag. Trong Docker thì `docker compose exec app node scripts/reset-data.mjs --readings`.

Script cũng đặt lại `lastSeenAt` và `offlineNotifiedAt`: không làm vậy thì dashboard hiện "Đang kết nối" kèm một bảng trống, và lần mất kết nối sắp tới sẽ không được báo vì hệ thống tưởng đã báo rồi. Cuối cùng nó `VACUUM` để file co lại thật (SQLite không tự trả phần đĩa đã cấp).

## Không commit `dev.db`

`.gitignore` đã chặn `*.db` và các file `-wal`/`-shm`. Nếu file đã bị track từ trước thì `.gitignore` vô tác dụng, phải gỡ khỏi index:

```bash
git rm --cached dev.db
git commit -m "chore: bỏ theo dõi dev.db"
```

Schema là `prisma/migrations` — đó mới là thứ cần trong git. Dữ liệu thì mỗi môi trường tự giữ riêng.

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
