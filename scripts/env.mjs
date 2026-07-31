/**
 * Nap .env neu co.
 *
 * Chay tren may dev thi doc file .env. Chay trong container thi KHONG co file
 * do (.dockerignore chan, va secret khong nen nam trong image) -- bien moi
 * truong den tu docker compose, nen thieu file la binh thuong chu khong phai loi.
 */
export function loadEnv() {
  try {
    process.loadEnvFile(".env");
  } catch {
    // Khong co .env -> dua vao bien moi truong san co cua tien trinh.
  }

  if (!process.env.DATABASE_URL) {
    console.error("Thieu DATABASE_URL (dat trong .env hoac bien moi truong).");
    process.exit(1);
  }
}
