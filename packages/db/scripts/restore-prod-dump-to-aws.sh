#!/usr/bin/env bash
# Restore notario-ph-prod custom dump into the DATABASE_URL from packages/db/.env,
# then apply qsign gap migration + mobile repair. Run from a host that can reach RDS.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$ROOT/../.." && pwd)"
DUMP="${DUMP:-/home/icebell/notario-ph-prod-20261121.dump}"
ENV_FILE="${ENV_FILE:-$ROOT/.env}"

if [[ ! -f "$ENV_FILE" ]]; then
	echo "missing $ENV_FILE" >&2
	exit 1
fi
if [[ ! -f "$DUMP" ]]; then
	echo "missing dump: $DUMP" >&2
	exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${DATABASE_URL:-}" ]]; then
	echo "DATABASE_URL not set in $ENV_FILE" >&2
	exit 1
fi

# Resolve relative sslrootcert against packages/db
HOST="$(node -e 'const u=new URL(process.env.DATABASE_URL); process.stdout.write(u.hostname)')"
PORT="$(node -e 'const u=new URL(process.env.DATABASE_URL); process.stdout.write(u.port||"5432")')"
CERT="$(node -e 'const u=new URL(process.env.DATABASE_URL); process.stdout.write(u.searchParams.get("sslrootcert")||"")')"
if [[ -n "$CERT" && "$CERT" != /* ]]; then
	export DATABASE_URL="$(node -e '
		const u = new URL(process.env.DATABASE_URL)
		const path = require("node:path")
		u.searchParams.set("sslrootcert", path.resolve(process.env.ROOT, u.searchParams.get("sslrootcert")))
		process.stdout.write(u.toString())
	')"
fi
export ROOT

echo "==> TCP check $HOST:$PORT"
if ! nc -vz -w 8 "$HOST" "$PORT"; then
	echo "Cannot reach RDS. Open SG / use bastion or EC2 in the VPC, then re-run." >&2
	exit 1
fi

echo "==> psql ping"
psql "$DATABASE_URL" -c 'select current_database() as db, now() as now;'

echo "==> backup current RDS -> /tmp/rds-before-restore.dump"
pg_dump "$DATABASE_URL" -Fc --no-owner --no-acl -f /tmp/rds-before-restore.dump

echo "==> reset public schema"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "
	DROP SCHEMA IF EXISTS public CASCADE;
	CREATE SCHEMA public;
	GRANT ALL ON SCHEMA public TO CURRENT_USER;
	GRANT ALL ON SCHEMA public TO public;
"

echo "==> pg_restore $DUMP"
pg_restore \
	--no-owner --no-acl \
	--verbose \
	-d "$DATABASE_URL" \
	--exclude-schema=auth \
	--exclude-schema=storage \
	--exclude-schema=realtime \
	--exclude-schema=graphql \
	--exclude-schema=graphql_public \
	--exclude-schema=extensions \
	--exclude-schema=vault \
	--exclude-schema=pgbouncer \
	"$DUMP" 2>&1 | tee /tmp/restore-aws.log || true

echo "==> restore errors (filtered)"
grep -E 'ERROR|FATAL' /tmp/restore-aws.log | grep -vE 'already exists' | head -40 || true

echo "==> public table count"
psql "$DATABASE_URL" -c "
	SELECT count(*) AS public_tables
	FROM information_schema.tables
	WHERE table_schema='public' AND table_type='BASE TABLE';
"

echo "==> drizzle migrate"
cd "$REPO"
pnpm --filter @repo/db migrate

echo "==> prod_qsign_schema_gap"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
	-f "$ROOT/src/migrations/20261121120000_prod_qsign_schema_gap/migration.sql"

echo "==> mobile table repair"
pnpm --filter @repo/db db:repair-mobile-tables

echo "==> done"
psql "$DATABASE_URL" -c "\dt enp_signing_certificates"
psql "$DATABASE_URL" -c "\dt scp_enb_submit_schedule"
