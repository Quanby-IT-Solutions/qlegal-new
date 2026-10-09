#!/usr/bin/env bash
set -Eeuo pipefail

ENVIRONMENT="${ENVIRONMENT:-staging}"
WORKTREE="${WORKTREE:-/home/ubuntu/stg-qlegal.quanbyai.com/qlegal-new}"
BRANCH="${BRANCH:-staging}"
WEB_PROCESS="${WEB_PROCESS:-stg-qlegal-quanbyai-web}"
API_PROCESS="${API_PROCESS:-stg-qlegal-quanbyai-api}"
LOG_FILE="${LOG_FILE:-/var/log/stg-qlegal.quanbyai.com.log}"
LOCK_FILE="${LOCK_FILE:-/tmp/qlegal-${ENVIRONMENT}-deploy.lock}"

if ! { mkdir -p "$(dirname "$LOG_FILE")" && touch "$LOG_FILE"; } 2>/dev/null; then
	LOG_FALLBACK_FROM="$LOG_FILE"
	LOG_FILE="${HOME:-/tmp}/qlegal-${ENVIRONMENT}.log"
	if ! touch "$LOG_FILE" 2>/dev/null; then
		LOG_FILE="/tmp/qlegal-${ENVIRONMENT}.log"
		touch "$LOG_FILE"
	fi
fi

exec > >(tee -a "$LOG_FILE") 2>&1
if [[ -n "${LOG_FALLBACK_FROM:-}" ]]; then
	echo "[$(date -Is)] [deploy-$ENVIRONMENT] log file $LOG_FALLBACK_FROM is not writable; using $LOG_FILE"
fi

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

log "removing stale build/cache artifacts"
rm -rf apps/web/.next apps/backend/dist .next .turbo .cache

log "pnpm install --frozen-lockfile"
pnpm install --frozen-lockfile

log "pnpm turbo run build --filter=@repo/web --filter=@repo/backend --force"
pnpm turbo run build --filter=@repo/web --filter=@repo/backend --force

log "pm2 reload $WEB_PROCESS --update-env"
pm2 reload "$WEB_PROCESS" --update-env

log "pm2 reload $API_PROCESS --update-env"
pm2 reload "$API_PROCESS" --update-env

pm2 save --force >/dev/null
log "===== done $NEW_SHA ====="
