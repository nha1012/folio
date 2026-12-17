# Multi-stage ARM64 + AMD64 compatible hardened Dockerfile for Folio
FROM node:22-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV DATABASE_PATH=/data/folio.db

# Create unprivileged non-root user with no login shell and no home directory
RUN groupadd --system --gid 1001 folio && \
    useradd --system --uid 1001 --gid 1001 --no-create-home --shell /usr/sbin/nologin folio && \
    mkdir -p /data && \
    chown 1001:1001 /data && \
    chmod 700 /data

# Application files are owned by root and read-only for the non-root runtime user
COPY --from=builder --chown=root:root /app/.next/standalone ./
COPY --from=builder --chown=root:root /app/.next/static ./.next/static
COPY --from=builder --chown=root:root /app/public ./public
COPY --from=builder --chown=root:root /app/preview-server.mjs ./preview-server.mjs
RUN chmod -R a-w /app

# Enforce numeric non-root UID:GID
USER 1001:1001
EXPOSE 3000 3001

CMD ["node", "server.js"]
