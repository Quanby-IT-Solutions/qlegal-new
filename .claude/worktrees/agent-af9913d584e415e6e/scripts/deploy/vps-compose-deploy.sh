#!/usr/bin/env bash
set -euo pipefail

ENVIRONMENT="${ENVIRONMENT:-}"
APP_DIR="${APP_DIR:-/opt/qlegal-new}"
GIT_REMOTE="${GIT_REMOTE:-origin}"
GIT_REF="${GIT_REF:-}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
PULL_IMAGES="${PULL_IMAGES:-true}"

if [[ -z "$ENVIRONMENT" ]]; then
	echo "ENVIRONMENT is required: staging or production" >&2
	exit 2
fi

case "$ENVIRONMENT" in
	staging)
		DEFAULT_REF="staging"
		COMPOSE_FILE="docker-compose.staging.yml"
		;;
	production)
		DEFAULT_REF="production"
		COMPOSE_FILE="docker-compose.production.yml"
		;;
	*)
		echo "Unsupported ENVIRONMENT: $ENVIRONMENT" >&2
		exit 2
		;;
esac

GIT_REF="${GIT_REF:-$DEFAULT_REF}"

cd "$APP_DIR"

git fetch --prune "$GIT_REMOTE"
git checkout --force "$GIT_REF"
git reset --hard "$GIT_REMOTE/$GIT_REF"

# Avoid serving or building against stale host artifacts after redeploys.
rm -rf apps/web/.next apps/backend/dist .next .turbo .cache

export IMAGE_TAG

if [[ "$PULL_IMAGES" == "true" ]]; then
	docker compose --env-file .env -f "$COMPOSE_FILE" pull
fi

docker compose --env-file .env -f "$COMPOSE_FILE" up -d --remove-orphans
docker compose --env-file .env -f "$COMPOSE_FILE" ps
