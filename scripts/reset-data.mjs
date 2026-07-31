/**
 * Xoa du lieu test.
 *
 *   node scripts/reset-data.mjs --readings          # xoa Reading + Alert, giu Device + Threshold
 *   node scripts/reset-data.mjs --device esp32-s3-01  # chi so lieu cua mot thiet bi
 *   node scripts/reset-data.mjs --all               # xoa sach, ke ca Device va API key
 *
 * Bat buoc phai co flag: chay tran khong se khong xoa gi, de khong bao gio
 * mat du lieu vi mot lan go lenh thieu.
 */
import { DatabaseSync } from "node:sqlite";
import { loadEnv } from "./env.mjs";

const args = process.argv.slice(2);
const mode = args[0];
const deviceId = args[1];

const USAGE = `Cach dung:
  node scripts/reset-data.mjs --readings
  node scripts/reset-data.mjs --device <deviceId>
  node scripts/reset-data.mjs --all`;

if (!["--readings", "--device", "--all"].includes(mode)) {
  console.error(USAGE);
  process.exit(1);
}
if (mode === "--device" && !deviceId) {
  console.error("Thieu deviceId.\n" + USAGE);
  process.exit(1);
}

loadEnv();
const db = new DatabaseSync(process.env.DATABASE_URL.slice("file:".length));
db.exec("PRAGMA foreign_keys = ON");

const count = (table, where = "", params = []) =>
  db.prepare(`SELECT count(*) AS n FROM "${table}" ${where}`).get(...params).n;

const before = {
  Device: count("Device"),
  Reading: count("Reading"),
  Threshold: count("Threshold"),
  Alert: count("Alert"),
};
console.log("Truoc:", before);

db.exec("BEGIN");

if (mode === "--all") {
  // Xoa Device la du: Reading / Threshold / Alert deu cascade theo.
  db.prepare('DELETE FROM "Device"').run();
} else {
  const scope = mode === "--device" ? ' WHERE "deviceId" = ?' : "";
  const params = mode === "--device" ? [deviceId] : [];

  if (mode === "--device" && count("Device", 'WHERE "id" = ?', [deviceId]) === 0) {
    db.exec("ROLLBACK");
    console.error(`Khong co thiet bi "${deviceId}".`);
    process.exit(1);
  }

  db.prepare(`DELETE FROM "Alert"${scope}`).run(...params);
  db.prepare(`DELETE FROM "Reading"${scope}`).run(...params);

  // Khong xoa cai nay thi dashboard hien "Dang ket noi" kem mot bang trong,
  // va lan mat ket noi sap toi se khong duoc bao vi tuong da bao roi.
  db.prepare(
    `UPDATE "Device" SET "lastSeenAt" = NULL, "offlineNotifiedAt" = NULL${
      mode === "--device" ? ' WHERE "id" = ?' : ""
    }`,
  ).run(...params);
}

db.exec("COMMIT");

// Tra lai phan dia SQLite dang giu; khong VACUUM thi file khong nho lai.
db.exec("VACUUM");

console.log("Sau:  ", {
  Device: count("Device"),
  Reading: count("Reading"),
  Threshold: count("Threshold"),
  Alert: count("Alert"),
});

db.close();
console.log("Xong.");
