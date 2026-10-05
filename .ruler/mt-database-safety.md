---
description: Multitenancy branch/database safety rules for QLegal + Notario merge work
globs: ["**/*"]
alwaysApply: true
---

# MT Database Safety Rule

## Rule: Never Guess The Database For A Branch

Before running any database command, migration, seed, dump, restore, SQL script, or app server for multitenancy work, identify the current branch and the intended database target. If the branch/database pairing is unclear, stop and ask.

### Branch To Database Mapping

Use environment variable names only. Do not paste raw database URLs, passwords, or Supabase credentials into committed files, docs, command history notes, or agent responses.

| Purpose | Branch | Required database env var | Write access |
| ------- | ------ | ------------------------- | ------------ |
| Merged backend integration DB | `mt/qlegal-notario-merged-backend` | `QLEGAL_MERGED_DATABASE_URL` | Allowed only for merge/integration work |
| QLegal MT branch DB | `mt/qlegal-schema-foundation` | `QLEGAL_MT_DATABASE_URL` | Allowed for QLegal MT schema/app work |
| Notario MT branch DB | `mt/notario-schema-foundation` | `NOTARIO_MT_DATABASE_URL` | Allowed for Notario MT schema/app work |
| Current QLegal source/original DB | any branch | `SOURCE_QLEGAL_DB_URL` | Dump/read only |
| Current Notario source/original DB | any branch | `SOURCE_NOTARIO_DB_URL` | Dump/read only |

When a tool expects `DATABASE_URL`, set it from the matching safe target variable for the current branch only:

```bash
export DATABASE_URL="$QLEGAL_MT_DATABASE_URL"      # only on mt/qlegal-schema-foundation
export DATABASE_URL="$NOTARIO_MT_DATABASE_URL"     # only on mt/notario-schema-foundation
export DATABASE_URL="$QLEGAL_MERGED_DATABASE_URL"  # only on mt/qlegal-notario-merged-backend
```

Never set `DATABASE_URL` to `SOURCE_QLEGAL_DB_URL` or `SOURCE_NOTARIO_DB_URL` for app boot, Drizzle, Better Auth generation, seeds, migrations, repairs, or ad hoc update scripts.

## Source Database Rules

The source/original QLegal and Notario databases are production-like data sources. Treat them as immutable.

- Allowed: `pg_dump`, schema inspection, count queries, duplicate-audit `SELECT` queries.
- Forbidden: `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `ALTER`, `DROP`, `CREATE`, `GRANT`, `REVOKE`, `drizzle-kit push`, migrations, seeds, repair scripts, and app servers.
- Prefer `pg_dump` over application scripts for export.
- For manual source inspection, use a read-only transaction:

```sql
begin read only;
-- SELECT-only inspection here
rollback;
```

- If using `psql` against a source DB, set read-only options where possible:

```bash
PGOPTIONS="-c default_transaction_read_only=on" psql "$SOURCE_QLEGAL_DB_URL"
PGOPTIONS="-c default_transaction_read_only=on" psql "$SOURCE_NOTARIO_DB_URL"
```

If a command cannot be made read-only, do not run it against a source DB.

## MT Merge/Import Rules

Do not import directly from a source/original DB into public MT tables.

Required flow:

1. Update code branches first.
2. Apply/verify schema only against the correct MT target DB.
3. Dump source DB data into a staging schema in the merge/MT database.
4. Run duplicate and conflict checks from staging to target.
5. Merge rows into `public` inside an explicit transaction.
6. Commit only after post-merge validation queries pass; otherwise rollback.

Use staging schemas with date-stamped names, for example:

```text
stage_qlegal_YYYYMMDD
stage_notario_YYYYMMDD
```

## Global Profile Merge Invariant

When merging users across QLegal and Notario:

- One real Google identity should map to exactly one `global_profiles` row.
- The same Google account may have separate platform membership/profile rows for `qlegal` and `notarioph`.
- Duplicate emails across platforms are expected and must not be treated as a bad duplicate by themselves.
- Bad duplicates are:
  - more than one active user for the same `(global_profile_id, platform_id)`;
  - more than one active user for the same `(lower(email), platform_id)` unless explicitly justified;
  - the same provider account linked to multiple global profiles.
- Prefer provider identity (`provider_id`, `account_id`) over email when linking Google accounts. Email is secondary because it can change.

Run duplicate audits before and after any merge:

```sql
select lower(email) as email, platform_id, count(*)
from users
where deleted_at is null
group by lower(email), platform_id
having count(*) > 1;

select global_profile_id, platform_id, count(*)
from users
where deleted_at is null and global_profile_id is not null
group by global_profile_id, platform_id
having count(*) > 1;

select provider_id, account_id, count(distinct global_profile_id)
from global_profile_accounts
group by provider_id, account_id
having count(distinct global_profile_id) > 1;
```

## Required Guard Commands

For MT schema work, run the guarded commands from the matching branch/worktree:

```bash
pnpm db:assert:schema-target
pnpm db:generate:tenant
# review SQL before applying
pnpm db:migrate:tenant
```

Never bypass the target guard for MT schema work.
