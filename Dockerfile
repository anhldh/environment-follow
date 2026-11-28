# Debian slim chu khong phai Alpine: engine cua Prisma va better-sqlite3 chay
# on dinh hon voi glibc, do phai xu ly bien the musl.
FROM node:22-bookworm-slim AS base
RUN npm install -g pnpm@10
WORKDIR /app

# ---------------------------------------------------------------------------
# deps — cai dependency VA build native module cho dung kien truc container.
# Day la ly do khong copy node_modules tu may dev vao: better_sqlite3.node
# build tren macOS se bao "invalid ELF header" khi chay trong Linux.
# ---------------------------------------------------------------------------
FROM base AS deps
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# allowBuilds trong pnpm-workspace.yaml cho phep better-sqlite3 compile va
# @prisma/engines tai schema engine ban Linux.
RUN pnpm install --frozen-lockfile

# ---------------------------------------------------------------------------
# builder — sinh Prisma client roi build Next.
# ---------------------------------------------------------------------------
FROM deps AS builder
# Build khong cham vao DB that, nhung prisma.config.ts doc bien nay nen phai co.
ENV DATABASE_URL=file:/tmp/build.db
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN pnpm prisma generate && pnpm build

# ---------------------------------------------------------------------------
# runner
# ---------------------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL=file:/data/dev.db
# Mac dinh khi .env.production khong dat TZ: VPS thuong chay UTC, thieu la tin
# Telegram lech 7 tieng. Bien trong env_file van thang gia tri nay.
ENV TZ=Asia/Ho_Chi_Minh

# curl cho healthcheck cua compose; openssl cho engine cua Prisma.
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# node_modules lay tu deps (da co native module ban Linux), khong cai lai nen
# runner khong can python3/make/g++.
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/generated ./generated
COPY --chown=node:node public ./public
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node package.json next.config.ts prisma.config.ts ./
COPY --chown=node:node docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# SQLite phai nam tren volume, khong nam trong image -- rebuild image la mat
# sach du lieu. Tao san va chown de volume ke thua quyen cua user node.
RUN mkdir -p /data && chown -R node:node /data
VOLUME ["/data"]

USER node
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
