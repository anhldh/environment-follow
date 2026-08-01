/**
 * Chay SQL truc tiep tren DB. Tien khi DB nam trong container va khong co
 * cong nao mo ra ngoai de cam DataGrip vao.
 *
 *   node scripts/sql.mjs "SELECT count(*) FROM Reading"
 *   node scripts/sql.mjs --write "UPDATE Device SET name = 'x' WHERE id = 'y'"
 *
 * Mac dinh mo o che do CHI DOC -- go nham mot cau UPDATE thieu WHERE thi
 * SQLite tu chan chu khong phai hy vong minh go dung. Muon ghi thi phai noi ro.
 */
import { DatabaseSync } from "node:sqlite";
import { loadEnv } from "./env.mjs";

const args = process.argv.slice(2);
const write = args[0] === "--write";
const sql = (write ? args[1] : args[0])?.trim();

if (!sql) {
  console.error(`Cach dung:
  node scripts/sql.mjs "<cau SQL>"
  node scripts/sql.mjs --write "<cau SQL>"

Vi du:
  node scripts/sql.mjs "SELECT id, name, lastSeenAt FROM Device"
  node scripts/sql.mjs "SELECT count(*) AS n FROM Reading WHERE deviceId = 'esp32-s3-01'"
  node scripts/sql.mjs "SELECT name FROM sqlite_master WHERE type = 'table'"`);
  process.exit(1);
}

loadEnv();

const db = new DatabaseSync(process.env.DATABASE_URL.slice("file:".length), {
  readOnly: !write,
});
db.exec("PRAGMA foreign_keys = ON");

const MAX_PRINT = 50;

// Phan loai theo tu khoa dau cau. Khong dua vao viec .all() nem loi voi cau
// ghi -- no khong nem, chi tra ve mang rong, nen INSERT/UPDATE se bao nham la
// "khong co dong nao" trong khi thuc te da doi du lieu.
const returnsRows = /^\s*(select|with|pragma|explain|values)\b/i.test(sql);

try {
  const statement = db.prepare(sql);

  if (!returnsRows) {
    const result = statement.run();
    console.log(`Xong. ${result.changes} dòng bị ảnh hưởng.`);
    db.close();
    process.exit(0);
  }

  const rows = statement.all();

  if (rows.length === 0) {
    console.log("(khong co dong nao)");
  } else {
    console.table(rows.slice(0, MAX_PRINT));
    if (rows.length > MAX_PRINT) {
      console.log(`... hien ${MAX_PRINT}/${rows.length} dong. Them LIMIT de xem gon hon.`);
    } else {
      console.log(`${rows.length} dong.`);
    }
  }
} catch (error) {
  console.error(`Loi SQL: ${error.message}`);
  process.exitCode = 1;
} finally {
  db.close();
}
