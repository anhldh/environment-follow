#!/bin/sh
set -e

# Ap dung migration truoc khi mo cong. `migrate deploy` chi chay nhung
# migration chua duoc ghi nhan nen khoi lai container bao nhieu lan cung an
# toan; no cung khong bao gio tu xoa du lieu nhu `migrate dev`.
echo "[entrypoint] prisma migrate deploy..."
pnpm prisma migrate deploy

echo "[entrypoint] next start"
exec pnpm start
