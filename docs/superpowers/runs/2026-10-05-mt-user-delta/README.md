# MT User Delta Run 2026-10-05

## Branch/DB Pairings

- qlegalmt branch: `mt/qlegal-schema-foundation`
- qlegalmt env var: `QLEGAL_MT_DATABASE_URL`
- notariomt branch: `mt/notario-schema-foundation`
- notariomt env var: `NOTARIO_MT_DATABASE_URL`
- merged branch: `mt/qlegal-notario-merged-backend`
- merged env var: `QLEGAL_MERGED_DATABASE_URL`
- source QLegal env var: `SOURCE_QLEGAL_DB_URL`
- source Notario env var: `SOURCE_NOTARIO_DB_URL`

## Worktrees

- qlegalmt worktree: `/home/icebell/qlegal-new/.worktrees/qlegal-mt-schema`
- notariomt worktree: `/home/icebell/qlegal-new`
- merged worktree: `/home/icebell/qlegal-new/.worktrees/merged-backend`

## Source Snapshot Times

- QLegal source snapshot: 2026-10-05, read-only `pg_dump` to `/tmp/source-qlegal-20261005.dump`
- Notario source snapshot: 2026-10-05, read-only `pg_dump` to `/tmp/source-notario-20261005.dump`

## Staging Schemas

- QLegal: `stage_qlegal_20261005`
- Notario: `stage_notario_20261005`
- QLegal MT into merged DB: `stage_qlegalmt_20261005`
- Notario MT into merged DB: `stage_notariomt_20261005`

## Validation Results

- Environment gate: passed on 2026-10-05 by sourcing ignored local file `.env.mt.local`; all required env vars are present and Postgres-URL-shaped without printing values.
- Worktree branch/status gate: passed on 2026-10-05; QLegal MT, Notario MT, and merged backend worktrees are on the expected branches. Notario worktree contains this run's uncommitted docs before the Task 1 setup commit.
- Pre-import duplicate audit: pending
- QLegal delta preview: pending
- Notario delta preview: pending
- QLegal import: pending
- Notario import: pending
- Branch updates: pending
- Merged DB sync: pending

## Safety Notes

- Source database variables are only valid for read-only `pg_dump` and `SELECT` inspection.
- `DATABASE_URL` must only be set from `QLEGAL_MT_DATABASE_URL`, `NOTARIO_MT_DATABASE_URL`, or `QLEGAL_MERGED_DATABASE_URL` in the matching branch/worktree.
- Do not import sessions by default; users should re-login after migration.
- Local Postgres client tools are available: `pg_dump`, `pg_restore`, and `psql` version 18.6.
- Placeholder check failed earlier with literal `...` hosts; `.env.mt.local` was corrected before any real database work continued.
- QLegal staging restore completed in `QLEGAL_MT_DATABASE_URL` under `stage_qlegal_20261005`.
- Notario staging restore completed in `NOTARIO_MT_DATABASE_URL` under `stage_notario_20261005`.

## Staging Row Counts

### QLegal Source Snapshot In `qlegalmt`

| Table | Count |
| ----- | ----- |
| `stage_qlegal_20261005.users` | 878 |
| `stage_qlegal_20261005.accounts` | 903 |
| `stage_qlegal_20261005.client_profiles` | 846 |
| `stage_qlegal_20261005.enp_profiles` | 285 |

### Notario Source Snapshot In `notariomt`

| Table | Count |
| ----- | ----- |
| `stage_notario_20261005.users` | 258 |
| `stage_notario_20261005.accounts` | 257 |
| `stage_notario_20261005.client_profiles` | 243 |
| `stage_notario_20261005.enp_profiles` | 65 |
