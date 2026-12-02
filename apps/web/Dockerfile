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
ARG NEXT_PUBLIC_GUIDED_UPLOAD
ARG NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID
# T-015 Super Admin notarized document editor nav/routes; off unless "true".
ARG NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED=false
# Sentry DSN/environment are public and inlined like every NEXT_PUBLIC_ var above.
# SENTRY_RELEASE should be the git commit SHA (turbo prune strips .git, so pass it in).
# The auth token is a BuildKit secret (never an ARG — ARGs persist in image history):
#   docker build --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
#                --build-arg SENTRY_RELEASE=$(git rev-parse HEAD) ...
# Without the secret, the build succeeds and source-map upload is skipped.
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT
ARG SENTRY_RELEASE
ARG SENTRY_ORG
ARG SENTRY_PROJECT=qlegal-web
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
ENV NEXT_PUBLIC_GUIDED_UPLOAD=$NEXT_PUBLIC_GUIDED_UPLOAD
ENV NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID=$NEXT_PUBLIC_NOTARIO_DEMO_MUX_PLAYBACK_ID
ENV NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED=$NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED
ENV NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_PUBLIC_SENTRY_ENVIRONMENT=$NEXT_PUBLIC_SENTRY_ENVIRONMENT
ENV SENTRY_RELEASE=$SENTRY_RELEASE
ENV SENTRY_ORG=$SENTRY_ORG
ENV SENTRY_PROJECT=$SENTRY_PROJECT
ENV BACKEND_PROXY_ORIGIN=$BACKEND_PROXY_ORIGIN

# First install the dependencies (as they change less often)
COPY --from=prepare /app/out/json/ .
COPY --from=prepare /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --frozen-lockfile
# Build the project. The Sentry auth token is read from a BuildKit secret so it
# never lands in image history; absent secret → source-map upload skipped.
COPY --from=prepare /app/out/full/ .
RUN --mount=type=secret,id=sentry_auth_token \
	sh -c 'export SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)"; pnpm --filter @repo/web build'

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
