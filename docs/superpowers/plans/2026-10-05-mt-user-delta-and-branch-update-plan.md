# MT User Delta And Branch Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Safely copy new QLegal and Notario source users into their respective MT databases, preserve the one-global-profile-per-Google-identity invariant, then update MT branches from `dev` and `notario.ph-redep` before rebuilding the merged backend database.

**Architecture:** Treat source/original databases as immutable dump-only inputs. Load source snapshots into dated staging schemas, compute deterministic deltas into the individual MT databases first, then update code branches and schemas, and only then rebuild/sync the merged integration database. Every database write happens against an MT target and inside explicit validation/transaction boundaries.

**Tech Stack:** PostgreSQL/Supabase, `pg_dump`/`pg_restore`/`psql`, Drizzle ORM, Better Auth, pnpm/Turborepo, Git worktrees.

**Spec:** `.ruler/mt-database-safety.md`, `AGENTS.md`, and conversation requirements from 2026-10-05.

## Global Constraints

- Do not commit raw database URLs, database passwords, Supabase credentials, or source connection strings.
- Source databases are read-only/dump-only: allowed operations are `pg_dump`, schema inspection, counts, and `SELECT` duplicate audits.
- Never set `DATABASE_URL` to `SOURCE_QLEGAL_DB_URL` or `SOURCE_NOTARIO_DB_URL`.
- Use `QLEGAL_MT_DATABASE_URL` only from `mt/qlegal-schema-foundation`.
- Use `NOTARIO_MT_DATABASE_URL` only from `mt/notario-schema-foundation`.
- Use `QLEGAL_MERGED_DATABASE_URL` only from `mt/qlegal-notario-merged-backend`.
- Run guarded MT schema commands only after confirming branch/database pairing: `pnpm db:assert:schema-target`, `pnpm db:generate:tenant`, review SQL, then `pnpm db:migrate:tenant`.
- Same Google identity across QLegal and Notario is valid and should become one `global_profiles` row with separate platform membership/profile rows.
- Bad duplicates are multiple active rows for the same `(global_profile_id, platform_id)`, multiple active rows for the same `(lower(email), platform_id)` unless explicitly justified, or one provider account linked to multiple global profiles.
- Import source deltas into individual MT databases before rebuilding/importing into the merged integration database.

## Review Focus

- Source DB credentials accidentally used as `DATABASE_URL`: Task 1 requires branch/env checks and source read-only validation before any DB command.
- Same Google account exists in both products: Task 3 tests/queries must prove it maps to one global profile and two platform rows, not two global humans.
- Email duplicates inside one platform: Task 3 duplicate audit must block import until resolved.
- Partial import or failed transaction: Task 4 requires transaction-scoped import and post-import validation before commit.
- Branch updates add new schema columns after user delta import: Task 6 runs schema generation/migration and reconciliation checks after merging upstream code.

---

## File Structure

- Create: `docs/superpowers/plans/2026-10-05-mt-user-delta-and-branch-update-plan.md`
  - Human/agent execution plan.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`
  - Execution ledger with exact branch names, target env var names, staging schema names, source snapshot timestamps, row counts, and validation results.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/00_duplicate_audits.sql`
  - Reusable duplicate/global-profile audit SQL.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/10_stage_source_snapshot.sql`
  - Staging schema setup notes and target-side restore preparation.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/20_qlegal_delta_preview.sql`
  - QLegal source-to-MT delta preview and conflict checks.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/21_notario_delta_preview.sql`
  - Notario source-to-MT delta preview and conflict checks.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/30_qlegal_delta_import.sql`
  - Transactional import for QLegal user deltas into `qlegalmt`.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/31_notario_delta_import.sql`
  - Transactional import for Notario user deltas into `notariomt`.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/40_merged_db_sync_preview.sql`
  - Preview checks before copying individual MT deltas into the merged DB.
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/41_merged_db_sync_import.sql`
  - Transactional sync into `qlegal-merged`.
- Modify as needed: `packages/db/src/schema.ts`
  - Only if branch updates from `dev` or `notario.ph-redep` require schema reconciliation.
- Modify as needed: `packages/db/src/migrations/*`
  - Only generated/reviewed MT migrations.
- Modify as needed: `packages/auth/src/*`, `apps/backend/src/*`, `apps/web/*`
  - Only if upstream branch merges conflict with current MT global-profile/platform logic.

## Task 1: Prepare Safe Execution Ledger And Environment Gates

**Files:**
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/00_duplicate_audits.sql`

**Interfaces:**
- Consumes: `.ruler/mt-database-safety.md` branch/env mapping.
- Produces: A run ledger and reusable audit SQL consumed by Tasks 2-8.

- [ ] **Step 1: Create the run directory and ledger**

Create `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md` with these fields:

```markdown
# MT User Delta Run YYYY-MM-DD

## Branch/DB Pairings

- qlegalmt branch:
- qlegalmt env var:
- notariomt branch:
- notariomt env var:
- merged branch:
- merged env var:
- source QLegal env var:
- source Notario env var:

## Source Snapshot Times

- QLegal source snapshot:
- Notario source snapshot:

## Staging Schemas

- QLegal:
- Notario:

## Validation Results

- Pre-import duplicate audit:
- QLegal delta preview:
- Notario delta preview:
- QLegal import:
- Notario import:
- Branch updates:
- Merged DB sync:
```

- [ ] **Step 2: Create duplicate audit SQL**

Create `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/00_duplicate_audits.sql` with these exact checks:

```sql
select lower(email) as email, platform_id, count(*) as active_user_count
from users
where deleted_at is null
group by lower(email), platform_id
having count(*) > 1;

select global_profile_id, platform_id, count(*) as active_user_count
from users
where deleted_at is null and global_profile_id is not null
group by global_profile_id, platform_id
having count(*) > 1;

select provider_id, account_id, count(distinct global_profile_id) as global_profile_count
from global_profile_accounts
group by provider_id, account_id
having count(distinct global_profile_id) > 1;

select lower(email) as email, array_agg(distinct platform_id order by platform_id) as platforms, count(*) as active_user_count
from users
where deleted_at is null
group by lower(email)
having count(*) > 1;
```

- [ ] **Step 3: Verify current branches**

Run from each worktree:

```bash
git branch --show-current
git status --short
```

Expected:
- QLegal MT worktree is on `mt/qlegal-schema-foundation`.
- Notario MT worktree is on `mt/notario-schema-foundation`.
- Merged backend worktree is on `mt/qlegal-notario-merged-backend`.
- Worktrees are clean or any dirty changes are explicitly documented in the ledger before continuing.

- [ ] **Step 4: Verify env var presence without printing secrets**

Run a shell check that prints only variable names and `present`/`missing`, never values:

```bash
for key in QLEGAL_MT_DATABASE_URL NOTARIO_MT_DATABASE_URL QLEGAL_MERGED_DATABASE_URL SOURCE_QLEGAL_DB_URL SOURCE_NOTARIO_DB_URL; do
  if [ -n "${!key:-}" ]; then
    printf '%s=present\n' "$key"
  else
    printf '%s=missing\n' "$key"
  fi
done
```

Expected: all five variables are `present`.

- [ ] **Step 5: Commit safety setup**

```bash
git add docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/00_duplicate_audits.sql
git commit -m "docs: add mt user delta run safety ledger"
```

Expected: commit succeeds without secrets.

## Task 2: Stage Source Snapshots Into Individual MT Databases

**Files:**
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/10_stage_source_snapshot.sql`
- Modify: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`

**Interfaces:**
- Consumes: Task 1 env gates and branch mapping.
- Produces: Dated staging schemas in `qlegalmt` and `notariomt` containing source snapshots for delta computation.

- [ ] **Step 1: Create staging schema names**

Use:

```text
stage_qlegal_YYYYMMDD
stage_notario_YYYYMMDD
```

Record both names in the ledger.

- [ ] **Step 2: Dump QLegal source with read-only options**

Run only against `SOURCE_QLEGAL_DB_URL`, with read-only options and no target writes:

```bash
PGOPTIONS="-c default_transaction_read_only=on" pg_dump "$SOURCE_QLEGAL_DB_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --schema=public \
  --file=/tmp/source-qlegal-YYYYMMDD.dump
```

Expected: dump file is created. No SQL writes are run against source.

- [ ] **Step 3: Dump Notario source with read-only options**

Run only against `SOURCE_NOTARIO_DB_URL`, with read-only options and no target writes:

```bash
PGOPTIONS="-c default_transaction_read_only=on" pg_dump "$SOURCE_NOTARIO_DB_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --schema=public \
  --file=/tmp/source-notario-YYYYMMDD.dump
```

Expected: dump file is created. No SQL writes are run against source.

- [ ] **Step 4: Restore QLegal dump into qlegalmt staging schema**

Set `DATABASE_URL` only from `QLEGAL_MT_DATABASE_URL`, then create and restore into `stage_qlegal_YYYYMMDD`.

Do not run `pg_restore --schema=public` directly into the MT database. That filters the source schema but does not remap it, so it can write to target `public`. Generate plain SQL first, rewrite it to the staging schema, review the rewritten SQL for any remaining `public.` targets, then apply it.

```bash
export DATABASE_URL="$QLEGAL_MT_DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'create schema if not exists stage_qlegal_YYYYMMDD;'
pg_restore --file=/tmp/source-qlegal-YYYYMMDD.sql --no-owner --no-privileges /tmp/source-qlegal-YYYYMMDD.dump
```

Create `/tmp/source-qlegal-YYYYMMDD.stage.sql` by rewriting schema-qualified references from `public` to `stage_qlegal_YYYYMMDD`. The rewrite must at minimum handle `public.` object qualifiers and `SET search_path = public, pg_catalog;`. Before applying, run:

```bash
rg -n 'public\.|search_path = public' /tmp/source-qlegal-YYYYMMDD.stage.sql
```

Expected: no matches except comments that are explicitly reviewed as harmless.

Then apply:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /tmp/source-qlegal-YYYYMMDD.stage.sql
```

Expected: source tables exist under `stage_qlegal_YYYYMMDD` in qlegalmt, not in source.

- [ ] **Step 5: Restore Notario dump into notariomt staging schema**

Set `DATABASE_URL` only from `NOTARIO_MT_DATABASE_URL`, then create and restore into `stage_notario_YYYYMMDD`.

Do not run `pg_restore --schema=public` directly into the MT database. Generate plain SQL first, rewrite it to the staging schema, review the rewritten SQL for any remaining `public.` targets, then apply it.

```bash
export DATABASE_URL="$NOTARIO_MT_DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'create schema if not exists stage_notario_YYYYMMDD;'
pg_restore --file=/tmp/source-notario-YYYYMMDD.sql --no-owner --no-privileges /tmp/source-notario-YYYYMMDD.dump
```

Create `/tmp/source-notario-YYYYMMDD.stage.sql` by rewriting schema-qualified references from `public` to `stage_notario_YYYYMMDD`. The rewrite must at minimum handle `public.` object qualifiers and `SET search_path = public, pg_catalog;`. Before applying, run:

```bash
rg -n 'public\.|search_path = public' /tmp/source-notario-YYYYMMDD.stage.sql
```

Expected: no matches except comments that are explicitly reviewed as harmless.

Then apply:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /tmp/source-notario-YYYYMMDD.stage.sql
```

Expected: source tables exist under `stage_notario_YYYYMMDD` in notariomt, not in source.

- [ ] **Step 6: Verify staging row counts**

Run count queries for at least:

```sql
select count(*) from stage_qlegal_YYYYMMDD.users;
select count(*) from stage_qlegal_YYYYMMDD.accounts;
select count(*) from stage_qlegal_YYYYMMDD.client_profiles;
select count(*) from stage_qlegal_YYYYMMDD.enp_profiles;
```

and corresponding `stage_notario_YYYYMMDD` tables.

Expected: counts are recorded in the ledger and are nonzero where source has data.

- [ ] **Step 7: Commit staging notes**

```bash
git add docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/10_stage_source_snapshot.sql
git commit -m "docs: record mt source staging process"
```

Expected: commit contains no dump files and no secrets.

## Task 3: Build Delta Preview And Duplicate Checks

**Files:**
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/20_qlegal_delta_preview.sql`
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/21_notario_delta_preview.sql`
- Modify: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`

**Interfaces:**
- Consumes: staging schemas from Task 2 and duplicate audit SQL from Task 1.
- Produces: reviewed delta counts and conflict lists consumed by Task 4.

- [ ] **Step 1: Write QLegal delta preview SQL**

Create `20_qlegal_delta_preview.sql` with queries that return:
- source users missing from qlegalmt by Google provider account;
- source users missing from qlegalmt by lower email when no provider account exists;
- source provider accounts that would link to an existing global profile;
- source provider accounts that would create a new global profile;
- conflicts where the same provider account maps to multiple target global profiles;
- conflicts where target already has more than one active `qlegal` user for the same email.

Use `platform_id = 'qlegal'` for all target checks.

- [ ] **Step 2: Write Notario delta preview SQL**

Create `21_notario_delta_preview.sql` with the same result sets as QLegal, but use `stage_notario_YYYYMMDD` and `platform_id = 'notarioph'`.

- [ ] **Step 3: Run duplicate audits on qlegalmt**

```bash
export DATABASE_URL="$QLEGAL_MT_DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/00_duplicate_audits.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/20_qlegal_delta_preview.sql
```

Expected:
- duplicate emails across platforms may appear in review output;
- duplicate rows inside `qlegal` are zero or explicitly documented;
- provider-account-to-multiple-global-profile conflicts are zero;
- delta counts are recorded.

- [ ] **Step 4: Run duplicate audits on notariomt**

```bash
export DATABASE_URL="$NOTARIO_MT_DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/00_duplicate_audits.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/21_notario_delta_preview.sql
```

Expected:
- duplicate emails across platforms may appear in review output;
- duplicate rows inside `notarioph` are zero or explicitly documented;
- provider-account-to-multiple-global-profile conflicts are zero;
- delta counts are recorded.

- [ ] **Step 5: Stop if conflicts exist**

If any bad duplicate/conflict query returns rows, do not import. Record the conflict rows in the ledger and create a separate repair plan.

Expected: Task 4 starts only when bad conflicts are zero or explicitly resolved.

- [ ] **Step 6: Commit delta preview SQL**

```bash
git add docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/20_qlegal_delta_preview.sql docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/21_notario_delta_preview.sql docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md
git commit -m "docs: add mt user delta previews"
```

Expected: commit succeeds with no secrets.

## Task 4: Import Source User Deltas Into Individual MT Databases

**Files:**
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/30_qlegal_delta_import.sql`
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/31_notario_delta_import.sql`
- Modify: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`

**Interfaces:**
- Consumes: zero-conflict delta previews from Task 3.
- Produces: qlegalmt and notariomt with current source users represented under global-profile invariants.

- [ ] **Step 1: Write QLegal transactional import SQL**

Create `30_qlegal_delta_import.sql` with:
- `begin;`
- preflight `select` counts matching Task 3 delta preview;
- inserts/upserts for missing `global_profiles`;
- inserts/upserts for missing `global_profile_accounts` using provider identity first;
- inserts for missing `users` with `platform_id = 'qlegal'`;
- inserts/upserts for required `client_profiles`, `enp_profiles`, `sub_orgs`, and dependent KYC rows needed for login/profile display;
- post-import duplicate audits from Task 1;
- final comment requiring manual `commit;` only after audits pass.

Do not import sessions by default.

- [ ] **Step 2: Write Notario transactional import SQL**

Create `31_notario_delta_import.sql` with the same structure as QLegal, but `platform_id = 'notarioph'`.

Do not import sessions by default.

- [ ] **Step 3: Run QLegal import in a transaction**

```bash
export DATABASE_URL="$QLEGAL_MT_DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/30_qlegal_delta_import.sql
```

Expected:
- preflight counts match Task 3;
- post-import bad duplicate audits return zero;
- if checks fail, `rollback;`;
- if checks pass, `commit;` and record inserted/updated counts.

- [ ] **Step 4: Run Notario import in a transaction**

```bash
export DATABASE_URL="$NOTARIO_MT_DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/31_notario_delta_import.sql
```

Expected:
- preflight counts match Task 3;
- post-import bad duplicate audits return zero;
- if checks fail, `rollback;`;
- if checks pass, `commit;` and record inserted/updated counts.

- [ ] **Step 5: Verify app-level login bootstrap on both MT databases**

For each MT branch:

```bash
export DATABASE_URL="$QLEGAL_MT_DATABASE_URL" # or NOTARIO_MT_DATABASE_URL on matching branch
pnpm --filter @repo/backend test -- auth-profile.tenant-bootstrap resolve-user-workspace
pnpm --filter @repo/auth test -- global-profile platform-context tenant-auth-adapter
```

Expected: tests pass.

- [ ] **Step 6: Commit import SQL and ledger**

```bash
git add docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/30_qlegal_delta_import.sql docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/31_notario_delta_import.sql docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md
git commit -m "docs: add mt user delta import scripts"
```

Expected: commit succeeds with no secrets.

## Task 5: Update QLegal MT Branch From `dev`

**Files:**
- Modify as needed: `packages/db/src/schema.ts`
- Modify as needed: `packages/db/src/migrations/*`
- Modify as needed: backend/auth/web files touched by upstream `dev`.
- Modify: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`

**Interfaces:**
- Consumes: qlegalmt user delta already imported from Task 4.
- Produces: `mt/qlegal-schema-foundation` updated with latest `origin/dev` while preserving MT/global-profile behavior.

- [ ] **Step 1: Fetch latest upstream**

```bash
git fetch origin dev
```

Expected: fetch succeeds.

- [ ] **Step 2: Merge `origin/dev` into QLegal MT branch**

From the QLegal MT worktree:

```bash
git branch --show-current
git merge origin/dev
```

Expected: branch is `mt/qlegal-schema-foundation`; merge either succeeds or conflicts are resolved preserving MT global-profile/platform logic.

- [ ] **Step 3: Run guarded schema generation**

```bash
export DATABASE_URL="$QLEGAL_MT_DATABASE_URL"
pnpm db:assert:schema-target
pnpm db:generate:tenant
```

Expected: guard passes and generated SQL is reviewed before migration.

- [ ] **Step 4: Apply QLegal MT migration**

```bash
export DATABASE_URL="$QLEGAL_MT_DATABASE_URL"
pnpm db:migrate:tenant
```

Expected: migration applies only to qlegalmt.

- [ ] **Step 5: Run post-merge duplicate audits and tests**

```bash
psql "$QLEGAL_MT_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/00_duplicate_audits.sql
pnpm --filter @repo/db test:platform-schema
pnpm --filter @repo/auth test -- global-profile platform-context tenant-auth-adapter
pnpm --filter @repo/backend test -- auth-profile.tenant-bootstrap resolve-user-workspace appointments.controller
```

Expected: audits have no bad duplicates; tests pass.

- [ ] **Step 6: Commit QLegal MT update**

```bash
git add .
git commit -m "chore: update qlegal mt from dev"
```

Expected: commit includes only intended merge/schema/test-support changes and no secrets.

## Task 6: Update Notario MT Branch From `notario.ph-redep`

**Files:**
- Modify as needed: `packages/db/src/schema.ts`
- Modify as needed: `packages/db/src/migrations/*`
- Modify as needed: backend/auth/web files touched by upstream `notario.ph-redep`.
- Modify: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`

**Interfaces:**
- Consumes: notariomt user delta already imported from Task 4.
- Produces: `mt/notario-schema-foundation` updated with latest `origin/notario.ph-redep` while preserving MT/global-profile behavior and Notario UI/theme behavior.

- [ ] **Step 1: Fetch latest upstream**

```bash
git fetch origin notario.ph-redep
```

Expected: fetch succeeds.

- [ ] **Step 2: Merge `origin/notario.ph-redep` into Notario MT branch**

From the Notario MT worktree:

```bash
git branch --show-current
git merge origin/notario.ph-redep
```

Expected: branch is `mt/notario-schema-foundation`; merge either succeeds or conflicts are resolved preserving MT global-profile/platform logic and Notario UI/theme changes.

- [ ] **Step 3: Run guarded schema generation**

```bash
export DATABASE_URL="$NOTARIO_MT_DATABASE_URL"
pnpm db:assert:schema-target
pnpm db:generate:tenant
```

Expected: guard passes and generated SQL is reviewed before migration.

- [ ] **Step 4: Apply Notario MT migration**

```bash
export DATABASE_URL="$NOTARIO_MT_DATABASE_URL"
pnpm db:migrate:tenant
```

Expected: migration applies only to notariomt.

- [ ] **Step 5: Run post-merge duplicate audits and tests**

```bash
psql "$NOTARIO_MT_DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/00_duplicate_audits.sql
pnpm --filter @repo/db test:platform-schema
pnpm --filter @repo/auth test -- global-profile platform-context tenant-auth-adapter
pnpm --filter @repo/backend test -- auth-profile.tenant-bootstrap resolve-user-workspace appointments.controller
```

Expected: audits have no bad duplicates; tests pass.

- [ ] **Step 6: Commit Notario MT update**

```bash
git add .
git commit -m "chore: update notario mt from notario.ph-redep"
```

Expected: commit includes only intended merge/schema/test-support changes and no secrets.

## Task 7: Sync Updated MT Data Into The Merged Integration Database

**Files:**
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/40_merged_db_sync_preview.sql`
- Create: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/41_merged_db_sync_import.sql`
- Modify: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`

**Interfaces:**
- Consumes: updated qlegalmt and notariomt databases from Tasks 5 and 6.
- Produces: `qlegal-merged` integration DB with both platform user deltas and current schemas.

- [ ] **Step 1: Update merged backend branch**

From merged backend worktree:

```bash
git branch --show-current
git fetch origin mt/qlegal-schema-foundation mt/notario-schema-foundation
git merge origin/mt/qlegal-schema-foundation
git merge origin/mt/notario-schema-foundation
```

Expected: branch is `mt/qlegal-notario-merged-backend`; merge conflicts are resolved preserving shared MT backend behavior.

- [ ] **Step 2: Apply/verify merged DB schema**

```bash
export DATABASE_URL="$QLEGAL_MERGED_DATABASE_URL"
pnpm db:assert:schema-target
pnpm db:generate:tenant
# review SQL
pnpm db:migrate:tenant
```

Expected: schema guard passes and migration applies only to merged DB.

- [ ] **Step 3: Stage qlegalmt and notariomt snapshots into merged DB**

Dump qlegalmt and notariomt, then restore into date-stamped schemas in `qlegal-merged`:

```text
stage_qlegalmt_YYYYMMDD
stage_notariomt_YYYYMMDD
```

Expected: merged DB contains staging schemas for both MT sources.

- [ ] **Step 4: Write merged DB sync preview**

Create `40_merged_db_sync_preview.sql` that checks:
- users present in qlegalmt staging but missing from merged `public`;
- users present in notariomt staging but missing from merged `public`;
- global profile/provider account conflicts;
- duplicate `(global_profile_id, platform_id)`;
- duplicate `(lower(email), platform_id)`;
- profile/sub-org foreign-key mismatch by platform.

- [ ] **Step 5: Run merged DB sync preview**

```bash
export DATABASE_URL="$QLEGAL_MERGED_DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/40_merged_db_sync_preview.sql
```

Expected: bad conflicts are zero and delta counts are recorded.

- [ ] **Step 6: Write merged DB transactional import**

Create `41_merged_db_sync_import.sql` with:
- `begin;`
- qlegal platform rows imported/upserted from `stage_qlegalmt_YYYYMMDD`;
- notarioph platform rows imported/upserted from `stage_notariomt_YYYYMMDD`;
- global profiles/provider accounts linked by provider identity first;
- no session import by default;
- duplicate audits before manual commit.

- [ ] **Step 7: Run merged DB import**

```bash
export DATABASE_URL="$QLEGAL_MERGED_DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/sql/41_merged_db_sync_import.sql
```

Expected:
- if checks fail, `rollback;`;
- if checks pass, `commit;`;
- ledger records inserted/updated counts.

- [ ] **Step 8: Run merged app verification**

```bash
pnpm --filter @repo/db test:platform-schema
pnpm --filter @repo/auth test -- global-profile platform-context tenant-auth-adapter
pnpm --filter @repo/backend test -- auth-profile.tenant-bootstrap resolve-user-workspace appointments.controller
```

Expected: tests pass.

- [ ] **Step 9: Commit merged sync SQL and branch update**

```bash
git add .
git commit -m "chore: sync mt user deltas into merged backend"
```

Expected: commit succeeds with no secrets.

## Task 8: Final Verification And Push

**Files:**
- Modify: `docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md`

**Interfaces:**
- Consumes: completed individual MT imports, branch updates, and merged DB sync.
- Produces: pushed branches and a run ledger with exact validation evidence.

- [ ] **Step 1: Run final duplicate audits on all three MT databases**

Run `00_duplicate_audits.sql` against:
- `QLEGAL_MT_DATABASE_URL`
- `NOTARIO_MT_DATABASE_URL`
- `QLEGAL_MERGED_DATABASE_URL`

Expected: no bad duplicates.

- [ ] **Step 2: Smoke test real user cases**

Manually verify or record API checks for:
- one new QLegal user imported from source;
- one new Notario user imported from source;
- one same-Google account that exists across both platforms.

Expected:
- `/api/v1/auth/get-session` works after login;
- `/api/v1/profile/bootstrap` returns the correct platform-scoped profile;
- identity/KYC status is platform scoped;
- same Google identity shares one global profile but separate platform profiles.

- [ ] **Step 3: Push branches**

```bash
git push origin mt/qlegal-schema-foundation
git push origin mt/notario-schema-foundation
git push origin mt/qlegal-notario-merged-backend
```

Expected: pushes succeed. If pre-push hooks fail, fix failures rather than bypassing unless the failure is an external interruption and focused verification is recorded in the ledger.

- [ ] **Step 4: Final ledger commit**

```bash
git add docs/superpowers/runs/YYYY-MM-DD-mt-user-delta/README.md
git commit -m "docs: record mt user delta verification"
```

Expected: final ledger records source snapshot times, staging schemas, import counts, test commands, and push results.

## Self-Review

- Spec coverage: The plan covers source read-only safety, per-branch database targeting, individual MT user delta import before merged DB sync, global profile dedupe, branch updates from `dev` and `notario.ph-redep`, and final verification.
- Step scan: Each task has concrete commands, expected results, and stop conditions. SQL bodies are intentionally specified by required result sets and invariants rather than fully scripted because table dependencies must be inspected at execution time.
- Type consistency: The plan uses the same env vars and platform IDs throughout: `QLEGAL_MT_DATABASE_URL`, `NOTARIO_MT_DATABASE_URL`, `QLEGAL_MERGED_DATABASE_URL`, `SOURCE_QLEGAL_DB_URL`, `SOURCE_NOTARIO_DB_URL`, `qlegal`, `notarioph`.
- Review Focus: The five likely failure modes are listed and tied to task checks.
- Proportion: The plan is long because the work is high-risk data migration; it avoids embedding raw credentials or a full SQL transcript.
