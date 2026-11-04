#!/usr/bin/env bash
set -Eeuo pipefail

ENVIRONMENT="${ENVIRONMENT:-staging}"
WORKTREE="${WORKTREE:-/home/ubuntu/stg-qlegal.quanbyai.com/qlegal-new}"
BRANCH="${BRANCH:-staging}"
WEB_PROCESS="${WEB_PROCESS:-stg-qlegal-quanbyai-web}"
API_PROCESS="${API_PROCESS:-stg-qlegal-quanbyai-api}"
LOG_FILE="${LOG_FILE:-/var/log/stg-qlegal.quanbyai.com.log}"
LOCK_FILE="${LOCK_FILE:-/tmp/qlegal-${ENVIRONMENT}-deploy.lock}"

exec > >(tee -a "$LOG_FILE") 2>&1
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
	echo "[$(date -Is)] [deploy-$ENVIRONMENT] another deploy is already running"
	exit 1
fi

log() {
	echo "[$(date -Is)] [deploy-$ENVIRONMENT] $*"
}

require_command() {
	if ! command -v "$1" >/dev/null 2>&1; then
		log "missing required command: $1"
		exit 127
	fi
}

log "===== starting ====="

export PATH="/usr/bin:/usr/local/bin:/bin:$PATH"

require_command git
require_command pnpm
require_command pm2

cd "$WORKTREE"

log "fetching origin/$BRANCH"
git fetch --quiet --prune origin "$BRANCH"

OLD_SHA=$(git rev-parse HEAD)
git reset --hard "origin/$BRANCH"
NEW_SHA=$(git rev-parse HEAD)
log "$OLD_SHA -> $NEW_SHA"

if [[ "$OLD_SHA" == "$NEW_SHA" ]]; then
	log "no new commits; reinstalling/building anyway for consistency"
fi

# next start and next build share apps/web/.next. If the live server is still
# up, PM2 restarts it while this build is compiling and the new process removes
# or recreates .next. Next then fails with ENOENT on required-server-files.json.
log "stopping $WEB_PROCESS so the build owns apps/web/.next"
pm2 stop "$WEB_PROCESS"

log "removing stale build/cache artifacts"
rm -rf apps/web/.next apps/backend/dist .next .turbo .cache

log "pnpm install --frozen-lockfile"
pnpm install --frozen-lockfile

# Sentry release = deployed commit. Source maps upload during the web build only when
# SENTRY_AUTH_TOKEN is exported in this script's environment (this script does not
# source the host .env) — without it the builds are identical minus upload.
export SENTRY_RELEASE="$NEW_SHA"

log "pnpm turbo run build --filter=@repo/web --filter=@repo/backend --force"
pnpm turbo run build --filter=@repo/web --filter=@repo/backend --force

if [[ -n "${SENTRY_AUTH_TOKEN:-}" ]]; then
	log "uploading backend source maps to Sentry (release $NEW_SHA)"
	(cd apps/backend && pnpm sentry:sourcemaps) || log "backend source-map upload failed (non-fatal)"
else
	log "SENTRY_AUTH_TOKEN not set; skipping backend source-map upload"
fi

log "pm2 restart $WEB_PROCESS --update-env"
pm2 restart "$WEB_PROCESS" --update-env

log "pm2 reload $API_PROCESS --update-env"
pm2 reload "$API_PROCESS" --update-env

pm2 save --force >/dev/null
log "===== done $NEW_SHA ====="
