/**
 * Luat cua hanh dong thong minh, tach rieng va KHONG import gi.
 *
 * Nho vay scripts/test-automation.mjs import thang duoc file nay (Node >= 22.6
 * tu boc kieu khoi .ts) va kiem chung toan bo luat ma khong can DB, dev server
 * hay tai khoan Tuya. Neu de chung trong automation.ts thi test se keo theo ca
 * Prisma va alias "@/", luc do chi con cach chep lai luat sang file test --
 * ma ban chep se am tham lech di ngay lan sua luat dau tien.
 */

export type RuleState = {
  /** Vuot len tren moc nay lien tuc >= sustainMs -> BAT. */
  onAbove: number;
  /** Xuong duoi moc nay lien tuc >= sustainMs -> TAT. Luon < onAbove. */
  offBelow: number;
  sustainMs: number;
  /** Trang thai cua lenh gui thanh cong gan nhat. null = chua tung gui. */
  isOn: boolean | null;
  pendingOnSince: Date | null;
  pendingOffSince: Date | null;
};

export type Decision =
  /** Dang o dung trang thai, hoac chua dem du gio. Khong ghi gi. */
  | { kind: "hold" }
  /** Dut quang hoac da dat trang thai -> xoa bo dem. */
  | { kind: "clearPending" }
  /** Bat dau dem gio cho mot huong. */
  | { kind: "startPending"; on: boolean }
  /** Da duy tri du lau -> ra lenh. */
  | { kind: "command"; on: boolean };

/**
 * Ba tinh chat quan trong, deu de mat neu viet lai:
 *
 * 1. CHI RA LENH KHI DOI TRANG THAI. isOn nho trang thai cua lenh gan nhat gui
 *    thanh cong. Khong co no thi moi ban tin cua ESP32 (1 phut mot) la mot lan
 *    goi API Tuya, va neu ban tat quat bang app Tuya thi phut sau no tu bat lai.
 *
 * 2. HAI MOC LECH NHAU. Khoang giua onAbove va offBelow la vung giu nguyen
 *    trang thai. Chung mot moc thi so lieu dao quanh moc do se lam quat bat tat
 *    lien tuc.
 *
 * 3. PHAI DUY TRI LIEN TUC. Roi vao vung giua hai moc thi bo dem duoc xoa --
 *    dut quang tinh la khong con lien tuc, giong cach Alert dong khi het vuot.
 */
export function decide(rule: RuleState, value: number, now: Date): Decision {
  // null = dang o vung giua hai moc.
  const target = value > rule.onAbove ? true : value < rule.offBelow ? false : null;

  const hasPending = rule.pendingOnSince !== null || rule.pendingOffSince !== null;

  // Trong vung giu nguyen, hoac da o dung trang thai roi -> khong con gi de dem.
  if (target === null || rule.isOn === target) {
    return hasPending ? { kind: "clearPending" } : { kind: "hold" };
  }

  const since = target ? rule.pendingOnSince : rule.pendingOffSince;
  if (!since) return { kind: "startPending", on: target };

  if (now.getTime() - since.getTime() < rule.sustainMs) return { kind: "hold" };

  return { kind: "command", on: target };
}
