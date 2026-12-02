# ========================================
# Base Stage
# ========================================
FROM node:22-alpine AS base
RUN apk update
# ghostscript: PDF/A-2b conversion at seal (QSIGN_PDFA_ENABLED; GHOSTSCRIPT_PATH overrides).
# Ghostscript is AGPL-3.0; it runs unmodified as a separate process, never linked.
RUN apk add --no-cache libc6-compat qpdf ghostscript wget
RUN npm install -g pnpm@10.27.0
WORKDIR /app

# ========================================
# Prepare Stage - Prune workspace
# ========================================
FROM base AS prepare
RUN npm install -g turbo
COPY . .
# Generate pruned workspace with pruned lockfile for target workspace
RUN turbo prune @repo/backend --docker

# ========================================
# Builder Stage
# ========================================
FROM base AS builder
# Sentry release = deployed commit SHA (turbo prune strips .git, so pass it in):
#   docker build --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
#                --build-arg SENTRY_RELEASE=$(git rev-parse HEAD) ...
# Without the secret, the build succeeds and source-map upload is skipped.
ARG SENTRY_RELEASE
ARG SENTRY_ORG
ARG SENTRY_PROJECT=qlegal-backend
ENV SENTRY_RELEASE=$SENTRY_RELEASE
ENV SENTRY_ORG=$SENTRY_ORG
ENV SENTRY_PROJECT=$SENTRY_PROJECT
# First install dependencies (as they change less often)
COPY --from=prepare /app/out/json/ .
COPY --from=prepare /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --frozen-lockfile
# Build all workspace packages first, then backend (skip lint/typecheck in Docker)
COPY --from=prepare /app/out/full/ .
ENV TURBO_FORCE_BUILD=1
RUN pnpm run build
# Upload backend source maps when the token secret is provided, then strip .map
# files so they never ship in the runner image.
RUN --mount=type=secret,id=sentry_auth_token \
	sh -c 'SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)"; \
		if [ -n "$SENTRY_AUTH_TOKEN" ] && [ -n "$SENTRY_RELEASE" ]; then \
			export SENTRY_AUTH_TOKEN; \
			cd apps/backend && pnpm sentry:sourcemaps; \
		else echo "Sentry token/release not provided; skipping source-map upload"; fi' \
	&& find apps/backend/dist -name '*.js.map' -delete

# ========================================
# Runner Stage - Minimal production image
# ========================================
FROM base AS runner
# Don't run production as root for security reasons
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nodejs
USER nodejs

# Copy built application
COPY --from=builder --chown=nodejs:nodejs /app/apps/backend/dist ./apps/backend/dist
# PDF/A assets: the sRGB ICC profile for the OutputIntent
COPY --from=builder --chown=nodejs:nodejs /app/apps/backend/assets ./apps/backend/assets
# Copy package files needed for runtime
COPY --from=prepare --chown=nodejs:nodejs /app/out/json/apps/backend/package.json ./apps/backend/package.json
# Copy production dependencies (needed for runtime)
COPY --from=builder --chown=nodejs:nodejs /app/apps/backend/node_modules ./apps/backend/node_modules
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
# Copy packages with their compiled dist folders
COPY --from=builder --chown=nodejs:nodejs /app/packages ./packages

EXPOSE 3000 3100
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:${PORT:-3000}/api/v1/health/live || exit 1
CMD node apps/backend/dist/main.js
