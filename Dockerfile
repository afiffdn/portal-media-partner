# ==============================================================================
# PORTAL MEDIA PARTNER KOTA PALU — Production Multi-Stage Dockerfile
# Base: Node.js 22 LTS (Debian slim) — dukungan bawaan node:sqlite tanpa compile C++
# ==============================================================================

# 1. Build frontend (Vite SPA) & backend bundle (esbuild ESM)
FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install --no-audit --no-fund; fi

COPY . .
RUN npm run build

# 2. Install production-only dependencies
FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev --no-audit --no-fund; fi \
  && npm cache clean --force

# 3. Hardened non-root runtime image
FROM node:22-bookworm-slim AS runner
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends curl tini ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/data \
    LPJ_PRIVATE_STORAGE_DIR=/app/storage/private/lpj \
    BACKUP_DIR=/app/backups

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server
COPY --from=builder /app/package.json ./package.json

RUN mkdir -p /app/data /app/storage/private/lpj /app/backups \
  && chown -R node:node /app/data /app/storage /app/backups \
  && chmod 750 /app/data /app/storage /app/storage/private/lpj /app/backups

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist-server/server.mjs"]
