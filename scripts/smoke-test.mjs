/**
 * Test end-to-end toan bo API voi dev server dang chay.
 *
 *   pnpm dev            # terminal 1
 *   node scripts/smoke-test.mjs        # terminal 2
 *
 * Tao mot device tam `__smoketest__`, chay het cac kich ban, roi xoa device
 * (cascade don sach reading/threshold/alert) nen khong dong cham du lieu that.
 */
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const DEVICE_ID = "__smoketest__";

process.loadEnvFile(".env");
const db = new DatabaseSync(process.env.DATABASE_URL.slice("file:".length));
db.exec("PRAGMA foreign_keys = ON");

const apiKey = `esp_${randomBytes(24).toString("base64url")}`;
const now = new Date().toISOString().replace("Z", "+00:00");

db.prepare('DELETE FROM "Device" WHERE "id" = ?').run(DEVICE_ID);
db.prepare(
  `INSERT INTO "Device" ("id","name","location","apiKeyHash","createdAt","updatedAt")
   VALUES (?,?,?,?,?,?)`,
).run(
  DEVICE_ID,
  "Smoke test",
  null,
  createHash("sha256").update(apiKey).digest("hex"),
  now,
  now,
);

let passed = 0;
let failed = 0;

function check(name, condition, detail) {
  if (condition) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name}${detail ? ` -> ${JSON.stringify(detail)}` : ""}`);
  }
}

const api = (path, init = {}) =>
  fetch(`${BASE}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
  });

const ingest = (body, key = apiKey) =>
  api("/api/ingest", { method: "POST", headers: { "x-api-key": key }, body: JSON.stringify(body) });

// Moc thoi gian co dinh de kiem tra idempotency
const t0 = new Date(Math.floor(Date.now() / 1000) * 1000);
const at = (offsetMinutes) =>
  new Date(t0.getTime() + offsetMinutes * 60_000).toISOString();

try {
  console.log(`\n[auth]`);
  {
    const res = await ingest({ co2: 500 }, "sai-key");
    check("key sai -> 401", res.status === 401, res.status);
  }
  {
    const res = await fetch(`${BASE}/api/ingest`, { headers: { "x-api-key": apiKey } });
    const body = await res.json();
    check("GET /api/ingest tra ve deviceId", body.deviceId === DEVICE_ID, body);
  }

  console.log(`\n[validate]`);
  {
    const res = await ingest({});
    check("payload rong -> 422", res.status === 422, res.status);
  }
  {
    const res = await ingest({ co2: 99999 });
    check("gia tri ngoai khoang -> 422", res.status === 422, res.status);
  }
  {
    const res = await ingest({ co2: "500" });
    check("kieu sai -> 422", res.status === 422, res.status);
  }

  console.log(`\n[ingest]`);
  {
    const res = await ingest({
      recordedAt: at(0),
      co2: 620,
      co2Temp: 27.4,
      co2Humidity: 60,
      mainTemp: 26.6,
      mainHumidity: 62,
      rssi: -57,
    });
    const body = await res.json();
    check("ban tin day du -> 201", res.status === 201, body);
  }
  {
    const res = await ingest({ recordedAt: at(0), co2: 640 });
    check("gui lai cung recordedAt -> 201 (upsert)", res.status === 201);

    const list = await (
      await api(
        `/api/devices/${DEVICE_ID}/readings?from=${encodeURIComponent(at(-1))}&to=${encodeURIComponent(at(1))}`,
      )
    ).json();
    check("khong tao ban trung", list.points.length === 1, list.points);
    check("gia tri da duoc ghi de", list.points[0]?.co2 === 640, list.points[0]);
  }
  {
    const res = await ingest({ recordedAt: at(1), mainTemp: 26.9 });
    check("chi mot cam bien -> van nhan", res.status === 201);
  }

  console.log(`\n[threshold + alert]`);
  {
    const res = await api(`/api/devices/${DEVICE_ID}/thresholds`, {
      method: "PUT",
      body: JSON.stringify({ metric: "co2", max: 1000 }),
    });
    check("dat nguong co2 max=1000", res.ok, res.status);
  }
  {
    const res = await api(`/api/devices/${DEVICE_ID}/thresholds`, {
      method: "PUT",
      body: JSON.stringify({ metric: "co2", min: 2000, max: 1000 }),
    });
    check("min > max -> 422", res.status === 422, res.status);
  }
  {
    const body = await (await ingest({ recordedAt: at(2), co2: 1200 })).json();
    check("vuot nguong -> mo alert", body.alerts?.opened?.includes("co2"), body.alerts);
  }
  {
    const body = await (await ingest({ recordedAt: at(3), co2: 1500 })).json();
    check("van vuot -> khong mo alert thu hai", body.alerts?.opened?.length === 0, body.alerts);

    const { alerts } = await (
      await api(`/api/devices/${DEVICE_ID}/alerts?status=open`)
    ).json();
    check("chi co 1 alert dang mo", alerts.length === 1, alerts.length);
    check("peakValue cap nhat len 1500", alerts[0]?.peakValue === 1500, alerts[0]);
  }
  {
    const body = await (await ingest({ recordedAt: at(4), co2: 700 })).json();
    check("ve duoi nguong -> dong alert", body.alerts?.resolved?.includes("co2"), body.alerts);

    const open = await (await api(`/api/devices/${DEVICE_ID}/alerts?status=open`)).json();
    check("khong con alert mo", open.alerts.length === 0, open.alerts);

    const all = await (await api(`/api/devices/${DEVICE_ID}/alerts?status=all`)).json();
    check("lich su van giu alert da dong", all.alerts.length === 1, all.alerts.length);
  }
  {
    const body = await (await ingest({ recordedAt: at(5), mainTemp: 26.5 })).json();
    check(
      "ban tin thieu co2 -> khong dung toi alert co2",
      body.alerts?.opened?.length === 0 && body.alerts?.resolved?.length === 0,
      body.alerts,
    );
  }

  console.log(`\n[thong bao telegram]`);
  {
    await api(`/api/devices/${DEVICE_ID}/thresholds`, {
      method: "PUT",
      body: JSON.stringify({ metric: "mainTemp", max: 30 }),
    });

    // Vua vuot nguong -> alert co nhung chua den luot gui.
    const fresh = await (await ingest({ recordedAt: at(6), mainTemp: 35 })).json();
    check("alert vua mo -> chua vao dien gui", fresh.notified?.due === 0, fresh.notified);

    const open = await (await api(`/api/devices/${DEVICE_ID}/alerts?status=open`)).json();
    const alert = open.alerts.find((a) => a.metric === "mainTemp");
    check("alert van ghi vao DB ngay", alert !== undefined, open.alerts);
    check("notifiedAt con null", alert?.notifiedAt === null, alert);

    // Dong dot cu roi mo mot dot moi voi moc thoi gian lui 10 phut,
    // gia lap truong hop da vuot nguong lien tuc du lau.
    await ingest({ recordedAt: at(7), mainTemp: 25 });

    const sustained = await (
      await ingest({ recordedAt: new Date(Date.now() - 10 * 60_000).toISOString(), mainTemp: 35 })
    ).json();
    check("vuot qua 5 phut -> vao dien gui", sustained.notified?.due >= 1, sustained.notified);

    if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
      check("da gui duoc tin that", sustained.notified?.sent >= 1, sustained.notified);
      console.log("       (kiem tra Telegram xem co tin khong)");
    } else {
      check("chua cau hinh token -> khong gui, khong loi", sustained.notified?.sent === 0, sustained.notified);
      console.log("       (dat TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID de test gui that)");
    }

    await api(`/api/devices/${DEVICE_ID}/thresholds?metric=mainTemp`, { method: "DELETE" });
  }

  console.log(`\n[cron]`);
  {
    const res = await api("/api/cron/check", { method: "POST" });
    if (process.env.CRON_SECRET) {
      check("khong co header -> 401", res.status === 401, res.status);
      const ok = await api("/api/cron/check", {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      });
      check("dung secret -> 200", ok.status === 200, ok.status);
    } else {
      check("chua dat CRON_SECRET -> 500 kem thong bao", res.status === 500, res.status);
      console.log("       (dat CRON_SECRET de test job dinh ky)");
    }
  }

  console.log(`\n[query]`);
  {
    const body = await (await api(`/api/devices/${DEVICE_ID}/latest`)).json();
    check("latest tra ve reading", body.reading !== null, body);
    check("latest co readingAgeSeconds", typeof body.readingAgeSeconds === "number", body);
    check("device online", body.device?.online === true, body.device);
  }
  {
    const body = await (
      await api(
        `/api/devices/${DEVICE_ID}/readings?from=${encodeURIComponent(at(-1))}&to=${encodeURIComponent(at(10))}&bucket=hour`,
      )
    ).json();
    check("bucket=hour gom ve 1 diem", body.points.length === 1, body.points);
    check("co co2Min/co2Max", body.points[0]?.co2Max === 1500, body.points[0]);
  }
  {
    const res = await api(`/api/devices/${DEVICE_ID}/readings?bucket=week`);
    check("bucket la -> 400", res.status === 400, res.status);
  }
  {
    const res = await api(`/api/devices/khong-ton-tai/latest`);
    check("device khong ton tai -> 404", res.status === 404, res.status);
  }
  {
    const res = await api(`/api/devices/${DEVICE_ID}/thresholds?metric=co2`, {
      method: "DELETE",
    });
    check("xoa nguong", res.ok, res.status);
  }
} finally {
  db.prepare('DELETE FROM "Device" WHERE "id" = ?').run(DEVICE_ID);
  db.close();
}

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed === 0 ? 0 : 1);
