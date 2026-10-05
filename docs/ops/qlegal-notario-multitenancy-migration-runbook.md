# QLegal/Notario Multitenancy Migration Runbook

## Database Roles

- Original QLegal database: source only. Use for dumps and read-only comparison.
- Original Notario database: source only. Use for dumps and read-only comparison.
- `qlegalmt`: QLegal duplicate target for `mt/qlegal-schema-foundation`.
- `notariomt`: Notario duplicate target for `mt/notario-schema-foundation`.

Do not run Drizzle, backfills, or migration commands against either original database.

## Worktree Targets

QLegal worktree:

```bash
cd /home/icebell/qlegal-new/.worktrees/qlegal-mt-schema
export ALLOW_REMOTE_SCHEMA_MUTATION=true
export EXPECTED_DATABASE_HOST=db.qcpfowrnesusclxbngay.supabase.co
```

Notario worktree:

```bash
cd /home/icebell/qlegal-new/.worktrees/notario-mt-schema
export ALLOW_REMOTE_SCHEMA_MUTATION=true
export EXPECTED_DATABASE_HOST=db.wtdbppjpamsjwvpargmx.supabase.co
```

Each worktree must use its own untracked `.env` files. Never point both worktrees at the same clone database.

## Safe Command Order

1. Set `DATABASE_URL` to the matching clone database in `packages/db/.env` and `apps/backend/.env`.
2. Run the guard:

```bash
pnpm db:assert:schema-target
```

3. For restored clone databases without Drizzle migration history, apply the additive tenant foundation through the guarded command:

```bash
TENANT_PLATFORM_ID=qlegal pnpm --filter @repo/db db:apply:tenant-foundation
```

Use `TENANT_PLATFORM_ID=notarioph` in the Notario worktree. This command creates `platforms`, adds/backfills only the current branch's tenant foundation `platform_id` columns, and refuses to run unless the clone-host guard passes.

4. Generate a migration only through the guarded command when the target database has trustworthy Drizzle migration history:

```bash
pnpm db:generate:tenant
```

5. Review generated SQL before applying it. Backfills for `platform_id` must be explicit and must run before non-null constraints.
6. Apply only through the guarded command:

```bash
pnpm db:migrate:tenant
```

## Prohibited Commands

Do not use these commands for the multitenancy schema work:

```bash
pnpm db:push
pnpm --filter @repo/db push
drizzle-kit push
```

`push` infers and applies schema changes directly, which is too risky for cloned Supabase data and tenant backfills.

## Postchecks

After every migration/backfill:

```sql
select current_database();
select count(*) from platforms;
select count(*) from users where platform_id is null;
select count(*) from sub_orgs where platform_id is null;
select count(*) from client_profiles where platform_id is null;
select count(*) from enp_profiles where platform_id is null;
select count(*) from platform_token_wallets;
```

`appointments.platform_id` is intentionally not part of this first tenant foundation apply command until the branch schema adds it.

The expected platform assignment during this phase is:

- QLegal clone rows use `platform_id = 'qlegal'`.
- Notario clone rows use `platform_id = 'notarioph'`.

Keep Supabase managed schemas (`auth`, `storage`, extension schemas) outside Drizzle management. Drizzle should continue to target only `public`.
