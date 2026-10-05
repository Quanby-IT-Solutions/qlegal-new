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

- QLegal source snapshot: pending
- Notario source snapshot: pending

## Staging Schemas

- QLegal: `stage_qlegal_20261005`
- Notario: `stage_notario_20261005`
- QLegal MT into merged DB: `stage_qlegalmt_20261005`
- Notario MT into merged DB: `stage_notariomt_20261005`

## Validation Results

- Environment gate: blocked on 2026-10-05; this agent process is missing `QLEGAL_MT_DATABASE_URL`, `NOTARIO_MT_DATABASE_URL`, `QLEGAL_MERGED_DATABASE_URL`, `SOURCE_QLEGAL_DB_URL`, and `SOURCE_NOTARIO_DB_URL`.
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
