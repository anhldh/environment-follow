/**
 * Kiem chung may trang thai cua hanh dong thong minh.
 *
 *   node scripts/test-automation.mjs
 *
 * Khong can dev server, khong can DB, khong goi Tuya: `decide` la ham thuan va
 * automation-rules.ts khong import gi. Node >= 22.6 tu boc kieu khoi .ts nen
 * import duoc thang file nguon -- khong co ban chep nao de lech.
 */
import { decide } from "../src/lib/automation-rules.ts";

let passed = 0;
let failed = 0;

function check(label, actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) {
    passed++;
    console.log(`  ok   ${label}`);
  } else {
    failed++;
    console.log(`  FAIL ${label}\n       mong đợi ${b}\n       nhận    ${a}`);
  }
}

const T0 = new Date("2026-08-08T10:00:00Z");
const at = (minutes) => new Date(T0.getTime() + minutes * 60_000);

/** Quy tac mau: CO2 > 1200 bật, < 900 tắt, duy trì 5 phút. */
const base = {
  onAbove: 1200,
  offBelow: 900,
  sustainMs: 5 * 60_000,
  isOn: null,
  pendingOnSince: null,
  pendingOffSince: null,
};

console.log("\nBật");
check("vượt lần đầu -> bắt đầu đếm", decide(base, 1300, T0), {
  kind: "startPending",
  on: true,
});
check(
  "mới 4 phút -> chưa ra lệnh",
  decide({ ...base, pendingOnSince: T0 }, 1300, at(4)),
  { kind: "hold" },
);
check(
  "đủ 5 phút -> ra lệnh bật",
  decide({ ...base, pendingOnSince: T0 }, 1300, at(5)),
  { kind: "command", on: true },
);

console.log("\nKhông gửi lệnh lặp");
check(
  "đã bật, vẫn cao -> không làm gì",
  decide({ ...base, isOn: true }, 1300, at(30)),
  { kind: "hold" },
);
check(
  "đã bật, vẫn cao, còn bộ đếm thừa -> chỉ xoá bộ đếm",
  decide({ ...base, isOn: true, pendingOnSince: T0 }, 1300, at(30)),
  { kind: "clearPending" },
);

console.log("\nVùng giữ nguyên (900–1200)");
check(
  "rơi vào vùng giữa khi đang đếm -> xoá bộ đếm, đếm lại từ đầu",
  decide({ ...base, pendingOnSince: T0 }, 1000, at(3)),
  { kind: "clearPending" },
);
check(
  "đang bật, rơi vào vùng giữa -> giữ nguyên, KHÔNG tắt",
  decide({ ...base, isOn: true }, 1000, at(3)),
  { kind: "hold" },
);
check("đúng bằng ngưỡng bật -> chưa tính là vượt", decide(base, 1200, T0), {
  kind: "hold",
});

console.log("\nTắt");
check(
  "đang bật, xuống dưới 900 -> bắt đầu đếm",
  decide({ ...base, isOn: true }, 800, T0),
  { kind: "startPending", on: false },
);
check(
  "đang bật, mới 4 phút -> chưa tắt",
  decide({ ...base, isOn: true, pendingOffSince: T0 }, 800, at(4)),
  { kind: "hold" },
);
check(
  "đang bật, đủ 5 phút -> ra lệnh tắt",
  decide({ ...base, isOn: true, pendingOffSince: T0 }, 800, at(5)),
  { kind: "command", on: false },
);
check(
  "đang tắt sẵn, xuống thấp -> không gửi lệnh tắt lần nữa",
  decide({ ...base, isOn: false }, 800, at(5)),
  { kind: "hold" },
);

console.log("\nĐảo chiều giữa chừng");
check(
  "đang đếm để tắt thì CO2 vọt lên -> chuyển sang đếm để bật, tính lại từ đầu",
  decide({ ...base, isOn: true, pendingOffSince: T0 }, 1300, at(3)),
  { kind: "clearPending" },
);
check(
  "chưa từng gửi lệnh, xuống thấp -> vẫn đếm để tắt (isOn null khác false)",
  decide(base, 800, T0),
  { kind: "startPending", on: false },
);

console.log(`\n${passed} qua, ${failed} hỏng\n`);
process.exit(failed === 0 ? 0 : 1);
