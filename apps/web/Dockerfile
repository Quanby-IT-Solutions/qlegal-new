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
#
# Which front door this image is (`SET-3`): `notarioph` or `qlegal`. The brand decides the
# copy, the artwork and the colour tokens, and like every value here it is inlined at build
# time — so the two doors are two images, and setting it on a running container does nothing.
ARG NEXT_PUBLIC_BRAND=qlegal
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_NOTARIOPH_APP_URL
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_API_VERSION
ARG NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M
ARG NEXT_PUBLIC_ENABLE_LMS_INTEGRATION
ARG NEXT_PUBLIC_WS_ORIGIN
ARG NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID
ARG NEXT_PUBLIC_GA_MEASUREMENT_ID
ARG NEXT_PUBLIC_HIDE_SCHEDULE_TIMES
ARG NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID
ARG BACKEND_PROXY_ORIGIN=http://backend:3100

# Set as environment variables for the build process
ENV NEXT_PUBLIC_BRAND=$NEXT_PUBLIC_BRAND
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_NOTARIOPH_APP_URL=$NEXT_PUBLIC_NOTARIOPH_APP_URL
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_API_VERSION=$NEXT_PUBLIC_API_VERSION
ENV NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M=$NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M
ENV NEXT_PUBLIC_ENABLE_LMS_INTEGRATION=$NEXT_PUBLIC_ENABLE_LMS_INTEGRATION
ENV NEXT_PUBLIC_WS_ORIGIN=$NEXT_PUBLIC_WS_ORIGIN
ENV NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID=$NEXT_PUBLIC_HOME_DEMO_MUX_PLAYBACK_ID
ENV NEXT_PUBLIC_GA_MEASUREMENT_ID=$NEXT_PUBLIC_GA_MEASUREMENT_ID
ENV NEXT_PUBLIC_HIDE_SCHEDULE_TIMES=$NEXT_PUBLIC_HIDE_SCHEDULE_TIMES
ENV NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID=$NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID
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

EXPOSE 3001
CMD node apps/web/server.js
