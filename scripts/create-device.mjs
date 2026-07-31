/**
 * Tao device va sinh API key cho ESP32.
 *
 *   node scripts/create-device.mjs <deviceId> "<ten>" ["<vi tri>"]
 *
 * API key tho chi in ra mot lan; DB chi luu SHA-256 cua no.
 * Chay lai voi cung deviceId se cap key moi va vo hieu key cu.
 *
 * Ghi truc tiep bang node:sqlite (khong qua Prisma) de script chay duoc
 * ma khong can buoc build TypeScript. Dinh dang thoi gian ISO-8601 duoc
 * chon cho khop voi cach Prisma adapter better-sqlite3 ghi cot DATETIME.
 */
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { loadEnv } from "./env.mjs";

const [deviceId, name, location] = process.argv.slice(2);

if (!deviceId || !name) {
  console.error('Cach dung: node scripts/create-device.mjs <deviceId> "<ten>" ["<vi tri>"]');
  process.exit(1);
}

loadEnv();
const url = process.env.DATABASE_URL;
if (!url?.startsWith("file:")) {
  console.error("DATABASE_URL phai co dang file:... (SQLite)");
  process.exit(1);
}

const apiKey = `esp_${randomBytes(24).toString("base64url")}`;
const apiKeyHash = createHash("sha256").update(apiKey).digest("hex");
const now = new Date().toISOString().replace("Z", "+00:00");

const db = new DatabaseSync(url.slice("file:".length));
db.exec("PRAGMA foreign_keys = ON");

db.prepare(
  `INSERT INTO "Device" ("id","name","location","apiKeyHash","createdAt","updatedAt")
   VALUES (?, ?, ?, ?, ?, ?)
   ON CONFLICT("id") DO UPDATE SET
     "name" = excluded."name",
     "location" = excluded."location",
     "apiKeyHash" = excluded."apiKeyHash",
     "updatedAt" = excluded."updatedAt"`,
).run(deviceId, name, location ?? null, apiKeyHash, now, now);

db.close();

console.log(`Device: ${deviceId} (${name})`);
console.log(`API key (chi hien thi mot lan): ${apiKey}`);
