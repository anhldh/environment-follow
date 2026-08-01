/**
 * Sao luu DB.
 *
 *   node scripts/backup.mjs [duong-dan-dich]
 *
 * Dung `VACUUM INTO` chu khong phai `cp` hay `cat`: SQLite co the dang ghi do
 * dang khi ta doc, va mot ban copy tho luc do se hong. VACUUM INTO tao ban sao
 * nhat quan ngay khi DB dang duoc ghi, va tien the don luon phan dia thua nen
 * file ket qua nho hon ban goc.
 */
import { statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { loadEnv } from "./env.mjs";

loadEnv();

const source = process.env.DATABASE_URL.slice("file:".length);
const target =
  process.argv[2] ?? `./backup-${new Date().toISOString().slice(0, 10)}.db`;

const db = new DatabaseSync(source, { readOnly: true });

// Tham so cua VACUUM INTO khong bind duoc, phai noi chuoi -> escape dau nhay.
db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
db.close();

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
console.log(`${source} (${mb(statSync(source).size)}) -> ${target} (${mb(statSync(target).size)})`);
