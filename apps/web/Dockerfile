# ========================================
# Base Stage
# ========================================
FROM node:22-alpine AS base
RUN apk update
RUN apk add --no-cache libc6-compat
RUN npm install -g pnpm@10.27.0
WORKDIR /app

# ========================================
# Prepare Stage - Prune workspace
# ========================================
FROM base AS prepare
RUN npm install -g turbo
COPY . .
# Generate pruned workspace with pruned lockfile for target workspace
RUN turbo prune @repo/web --docker

# ========================================
# Builder Stage
# ========================================
FROM base AS builder

# Build-time arguments for Next.js public environment variables
# These get inlined into the JavaScript bundle during build
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_PLATFORM_ID
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_API_VERSION
ARG NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M
ARG NEXT_PUBLIC_ENABLE_LMS_INTEGRATION
ARG NEXT_PUBLIC_WS_ORIGIN
ARG NEXT_PUBLIC_GA_MEASUREMENT_ID
ARG NEXT_PUBLIC_HIDE_SCHEDULE_TIMES
# 3200, not 3100: `4cc183caa` moved the backend's port across the codebase, and
# docker-compose, docker-compose.production.yml and the backend's own .env.example all
# agree on it. A proxy pointed at the old port reaches nothing.
ARG BACKEND_PROXY_ORIGIN=http://backend:3200

# Set as environment variables for the build process
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_PLATFORM_ID=$NEXT_PUBLIC_PLATFORM_ID
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_API_VERSION=$NEXT_PUBLIC_API_VERSION
ENV NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M=$NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M
ENV NEXT_PUBLIC_ENABLE_LMS_INTEGRATION=$NEXT_PUBLIC_ENABLE_LMS_INTEGRATION
ENV NEXT_PUBLIC_WS_ORIGIN=$NEXT_PUBLIC_WS_ORIGIN
ENV NEXT_PUBLIC_GA_MEASUREMENT_ID=$NEXT_PUBLIC_GA_MEASUREMENT_ID
ENV NEXT_PUBLIC_HIDE_SCHEDULE_TIMES=$NEXT_PUBLIC_HIDE_SCHEDULE_TIMES
ENV BACKEND_PROXY_ORIGIN=$BACKEND_PROXY_ORIGIN

# First install the dependencies (as they change less often)
COPY --from=prepare /app/out/json/ .
COPY --from=prepare /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --frozen-lockfile
# Build the project
COPY --from=prepare /app/out/full/ .
RUN pnpm --filter @repo/web build

# ========================================
# Runner Stage - Minimal production image
# ========================================
FROM base AS runner
# Don't run production as root for security reasons
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs
USER nextjs

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/app/building-your-application/deploying#minimal-usage
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

EXPOSE 3201
CMD node apps/web/server.js
