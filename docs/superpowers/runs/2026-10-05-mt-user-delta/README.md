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
- Pre-import duplicate audit: passed on 2026-10-05 after applying MT schema foundation to both duplicate MT databases; bad duplicate/conflict result sets returned zero rows.
- QLegal delta preview: passed; 876 active staged source users, 903 staged provider accounts, 36 missing users by provider account, 0 email-only misses, 36 new global profiles needed.
- Notario delta preview: passed; 257 active staged source users, 257 staged provider accounts, 38 missing users by provider account, 0 email-only misses, 38 new global profiles needed.
- QLegal import: committed; inserted 36 users, 36 accounts, 15 sub-orgs, 1 file object, 16 Hyperverge transactions, 27 client profiles, and 6 ENP profiles. Post-import preview has 0 missing users.
- Notario import: committed; inserted 38 users, 39 accounts, 28 sub-orgs, 16 file objects, 21 Hyperverge transactions, 35 client profiles, and 11 ENP profiles. Post-import preview has 0 missing users.
- Branch updates: QLegal MT merged `origin/dev` in commit `911cdede8`; Notario MT merged `origin/notario.ph-redep` in commit `7743c17e7`. Focused DB/auth/backend builds passed on both worktrees, and post-merge duplicate audits returned zero rows.
- Merged DB sync: committed; staged qlegalmt and notariomt snapshots into the merged DB, imported 36 QLegal users and 38 Notario users, and post-import duplicate/global-profile/provider-account audits returned zero rows.

## Safety Notes

- Source database variables are only valid for read-only `pg_dump` and `SELECT` inspection.
- `DATABASE_URL` must only be set from `QLEGAL_MT_DATABASE_URL`, `NOTARIO_MT_DATABASE_URL`, or `QLEGAL_MERGED_DATABASE_URL` in the matching branch/worktree.
- Do not import sessions by default; users should re-login after migration.
- Local Postgres client tools are available: `pg_dump`, `pg_restore`, and `psql` version 18.6.
- Placeholder check failed earlier with literal `...` hosts; `.env.mt.local` was corrected before any real database work continued.
- QLegal staging restore completed in `QLEGAL_MT_DATABASE_URL` under `stage_qlegal_20261005`.
- Notario staging restore completed in `NOTARIO_MT_DATABASE_URL` under `stage_notario_20261005`.
- Ruling: Task 3/4 require `global_profiles`, `global_profile_accounts`, `users.global_profile_id`, and `accounts.platform_id`, but both duplicate MT databases still had the pre-global-profile schema. The schema foundation was applied before import previews, using the guarded target assertion first. `drizzle-kit migrate` could not be used because the cloned DBs already had base tables but incomplete Drizzle migration history, so the reviewed idempotent MT migrations were applied directly with `psql` after the guard.
- Ruling: `20261001010000_tenant_scoped_merge_uniques` has legacy defaults for `qlegal` on two non-user tables. It was applied as-is to qlegalmt and applied to notariomt with only that platform literal changed to `notarioph`, because notariomt contains only the `notarioph` platform row.

## Schema Foundation Applied To MT Targets

| Target | Applied SQL |
| ------ | ----------- |
| qlegalmt | `20261001010000_tenant_scoped_merge_uniques`, `20261001020000_global_profiles` |
| notariomt | `20261001010000_tenant_scoped_merge_uniques` with `notarioph` literal, `20261001020000_global_profiles` |

Post-apply schema checks confirmed `global_profiles`, `global_profile_accounts`, `users.global_profile_id`, and `accounts.platform_id` exist in both MT targets.

## Delta Preview Results

### QLegal

| Result | Count |
| ------ | ----- |
| Active staged source users | 876 |
| Staged provider accounts | 903 |
| Missing users by provider account | 36 |
| Missing users by email without provider | 0 |
| Provider accounts linked to existing global profile | 839 |
| Provider accounts creating new global profile | 36 |
| Provider accounts linked by email global profile | 0 |
| Email-only new global profiles | 0 |

Bad duplicate/conflict checks returned zero rows.

### Notario

| Result | Count |
| ------ | ----- |
| Active staged source users | 257 |
| Staged provider accounts | 257 |
| Missing users by provider account | 38 |
| Missing users by email without provider | 0 |
| Provider accounts linked to existing global profile | 215 |
| Provider accounts creating new global profile | 38 |
| Provider accounts linked by email global profile | 0 |
| Email-only new global profiles | 0 |

Bad duplicate/conflict checks returned zero rows.

## Import Results

### QLegal

| Result | Count |
| ------ | ----- |
| Imported users | 36 |
| Imported accounts | 36 |
| Imported sub-orgs | 15 |
| Imported file objects | 1 |
| Imported Hyperverge transactions | 16 |
| Imported client profiles | 27 |
| Imported ENP profiles | 6 |
| Remaining missing provider-account users | 0 |

Post-import duplicate/global-profile/provider-account audits returned zero rows.

### Notario

| Result | Count |
| ------ | ----- |
| Imported users | 38 |
| Imported accounts | 39 |
| Imported sub-orgs | 28 |
| Imported file objects | 16 |
| Imported Hyperverge transactions | 21 |
| Imported client profiles | 35 |
| Imported ENP profiles | 11 |
| Remaining missing provider-account users | 0 |

Post-import duplicate/global-profile/provider-account audits returned zero rows.

## Branch Update Results

### QLegal MT

- Branch: `mt/qlegal-schema-foundation`
- Upstream merged: `origin/dev`
- Commit: `911cdede8`
- Conflict rulings: kept MT platform/global-profile auth behavior, platform-scoped support peers, same-platform dedupe blocking, and tenant-scoped schema indexes while accepting upstream MFA default, KYC bypass, Billeroo/eSnapped, vouchers, consultation, and secretary updates.
- Verification:
  - `pnpm -F @repo/db build`
  - `pnpm -F @repo/auth build`
  - `pnpm -F backend build`
  - `00_duplicate_audits.sql` against `QLEGAL_MT_DATABASE_URL`: zero rows in all bad duplicate checks.
- Schema note: guarded target assertion passed. `pnpm db:generate:tenant` reached an interactive Drizzle ambiguity for an existing unique/index rename and did not produce a new migration file.

### Notario MT

- Branch: `mt/notario-schema-foundation`
- Upstream merged: `origin/notario.ph-redep`
- Commit: `7743c17e7`
- Conflict rulings: kept MT platform/global-profile auth behavior, platform-scoped support peers, same-platform dedupe blocking, and tenant-scoped schema indexes while accepting Notario firm-scoped admin coverage, Notario bootstrap timeout, FAQ/theme content, MFA default, KYC bypass, Billeroo/eSnapped, vouchers, consultation, and secretary updates.
- Verification:
  - `pnpm -F @repo/db build`
  - `pnpm -F @repo/auth build`
  - `pnpm -F backend build`
  - `00_duplicate_audits.sql` against `NOTARIO_MT_DATABASE_URL`: zero rows in all bad duplicate checks.
- Schema note: guarded target assertion passed. `pnpm db:generate:tenant` reached the same interactive Drizzle ambiguity for an existing unique/index rename and did not produce a new migration file.

## Merged Backend / DB Sync Results

- Branch: `mt/qlegal-notario-merged-backend`
- QLegal MT merge commit: `b47709ce5`
- Notario MT merge commit: `df3604cd1`
- Merged DB schema guard: passed against `QLEGAL_MERGED_DATABASE_URL`.
- Schema note: `pnpm db:generate:tenant` reached the same interactive Drizzle ambiguity for an existing unique/index rename and did not produce a new migration file.
- Staging schemas restored into merged DB:
  - `stage_qlegalmt_20261005.users`: 878 rows
  - `stage_notariomt_20261005.users`: 258 rows
- Preview:
  - QLegal staged active users: 876
  - QLegal missing users by provider/email: 36
  - Notario staged active users: 257
  - Notario missing users by provider/email: 38
  - Bad duplicate target email/platform: zero rows
  - Bad duplicate target global-profile/platform: zero rows
  - Bad provider account multiple global profiles: zero rows
  - Review-only findings: shared staged system user IDs already exist on another platform; historical Notario sub-org IDs are raw UUIDs rather than `notarioph__`-prefixed IDs.
- Dry-run: rollback import passed with the same counts as the committed import.
- Import:
  - QLegal imported 36 users, 36 accounts, 15 sub-orgs, 1 file object, 16 Hyperverge transactions, 27 client profiles, and 6 ENP profiles.
  - Notario imported 38 users, 39 accounts, 28 sub-orgs, 16 file objects, 21 Hyperverge transactions, 35 client profiles, and 11 ENP profiles.
- Post-import merged DB counts:
  - `qlegal`: 878 users
  - `notarioph`: 259 users
  - `global_profiles`: 1063 rows
  - `global_profile_accounts`: 1119 rows
- Post-import validation:
  - Missing active staged users in merged DB: zero rows.
  - `00_duplicate_audits.sql` against `QLEGAL_MERGED_DATABASE_URL`: zero rows in all bad duplicate checks; cross-platform email rows are expected review evidence.
  - `00_duplicate_audits.sql` against `QLEGAL_MT_DATABASE_URL`: zero rows in all bad duplicate checks.
  - `00_duplicate_audits.sql` against `NOTARIO_MT_DATABASE_URL`: zero rows in all bad duplicate checks.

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
