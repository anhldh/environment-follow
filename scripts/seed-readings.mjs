/**
 * Sinh du lieu gia de xem dashboard truoc khi cam mach that.
 *
 *   node scripts/seed-readings.mjs <deviceId> [so_gio=48]
 *
 * Tao ban ghi moi phut, mo phong nhip sinh hoat: CO2 tang gio hanh chinh,
 * nhiet do theo chu ky ngay. Chay lai se ghi de dung khoang thoi gian do.
 */
import { DatabaseSync } from "node:sqlite";
import { loadEnv } from "./env.mjs";

const [deviceId, hoursArg] = process.argv.slice(2);
const hours = Number(hoursArg ?? 48);

if (!deviceId || !Number.isFinite(hours) || hours <= 0) {
  console.error("Cach dung: node scripts/seed-readings.mjs <deviceId> [so_gio]");
  process.exit(1);
}

loadEnv();
const db = new DatabaseSync(process.env.DATABASE_URL.slice("file:".length));
db.exec("PRAGMA foreign_keys = ON");

const exists = db.prepare('SELECT 1 FROM "Device" WHERE "id" = ?').get(deviceId);
if (!exists) {
  console.error(`Chua co device "${deviceId}". Chay create-device.mjs truoc.`);
  process.exit(1);
}

const iso = (ms) => new Date(ms).toISOString().replace("Z", "+00:00");
const noise = (amount) => (Math.random() - 0.5) * amount;

const insert = db.prepare(
  `INSERT INTO "Reading"
     ("deviceId","co2","co2Temp","co2Humidity","mainTemp","mainHumidity","rssi","recordedAt","receivedAt")
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
   ON CONFLICT("deviceId","recordedAt") DO UPDATE SET
     "co2" = excluded."co2",
     "co2Temp" = excluded."co2Temp",
     "co2Humidity" = excluded."co2Humidity",
     "mainTemp" = excluded."mainTemp",
     "mainHumidity" = excluded."mainHumidity",
     "rssi" = excluded."rssi"`,
);

const end = Math.floor(Date.now() / 60_000) * 60_000;
const total = Math.round(hours * 60);
let written = 0;

db.exec("BEGIN");
for (let i = total; i >= 0; i--) {
  const ms = end - i * 60_000;
  const date = new Date(ms);
  const hourOfDay = date.getHours() + date.getMinutes() / 60;

  // Gio hanh chinh -> nguoi trong phong -> CO2 tang
  const occupancy = hourOfDay > 8 && hourOfDay < 18 ? Math.sin(((hourOfDay - 8) / 10) * Math.PI) : 0;
  const co2 = 430 + occupancy * 900 + noise(60);

  // Nhiet do dinh khoang 15h
  const mainTemp = 26.5 + 2.5 * Math.sin(((hourOfDay - 9) / 24) * 2 * Math.PI) + noise(0.4);
  const mainHumidity = 66 - 8 * Math.sin(((hourOfDay - 9) / 24) * 2 * Math.PI) + noise(2);

  insert.run(
    deviceId,
    Math.round(co2 * 10) / 10,
    // Cam bien CO2 nam trong vo hop nen am hon vai do
    Math.round((mainTemp + 0.8 + noise(0.3)) * 10) / 10,
    Math.round((mainHumidity - 2 + noise(1.5)) * 10) / 10,
    Math.round(mainTemp * 10) / 10,
    Math.round(mainHumidity * 10) / 10,
    Math.round(-55 + noise(12)),
    iso(ms),
    iso(ms),
  );
  written++;
}

db.prepare('UPDATE "Device" SET "lastSeenAt" = ?, "updatedAt" = ? WHERE "id" = ?').run(
  iso(end),
  iso(Date.now()),
  deviceId,
);
db.exec("COMMIT");
db.close();

console.log(`Da ghi ${written} ban ghi cho ${deviceId} (${hours} gio gan nhat).`);
