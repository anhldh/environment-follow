#!/bin/sh
set -e

# Thieu CRON_SECRET thi app van khoi dong, chi la route cron am tham tra 500 --
# kieu hong ma phai vai ngay sau moi phat hien. Dung ngay o day cho ro.
: "${CRON_SECRET:?can dat CRON_SECRET trong .env.production}"

# Ap dung migration truoc khi mo cong. `migrate deploy` chi chay nhung
# migration chua duoc ghi nhan nen khoi lai container bao nhieu lan cung an
# toan; no cung khong bao gio tu xoa du lieu nhu `migrate dev`.
echo "[entrypoint] prisma migrate deploy..."
pnpm prisma migrate deploy

echo "[entrypoint] next start"
exec pnpm start
