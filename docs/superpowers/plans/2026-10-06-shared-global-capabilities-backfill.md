# Shared Global Capabilities Backfill Runbook

Use this only after the merged backend branch has the shared capability schema deployed.

## Safety Rules

- Run from `mt/qlegal-notario-merged-backend` or the deployment worktree that points at the merged backend code.
- Never set `DATABASE_URL` to either source/original database URL.
- For writes, `DATABASE_URL` must equal `QLEGAL_MERGED_DATABASE_URL`.
- Always dry-run first, review counts, then apply inside a maintenance window.

## Shell Setup

```bash
export DATABASE_URL="$QLEGAL_MERGED_DATABASE_URL"
```

Confirm the target before any write:

```bash
node -e 'console.log(process.env.DATABASE_URL === process.env.QLEGAL_MERGED_DATABASE_URL ? "merged target" : "wrong target")'
```

## Dry Run

```bash
pnpm -F @repo/db backfill:global-capabilities
```

Review these counts:

- `identity_profiles_to_project`
- `enp_profiles_to_project`
- `wallet_rows_to_merge`
- `wallet_global_profiles_to_merge`
- `conflicting_provider_identities`
- `conflicting_same_platform_users`

Do not apply while either conflict count is non-zero.

## Apply

```bash
pnpm -F @repo/db backfill:global-capabilities -- --apply
```

The script writes inside an explicit transaction. Wallet rows are idempotently marked through `global_profile_qredit_ledger` entries with `entry_type = 'wallet_migration'`.

## Validation

```bash
pnpm -F @repo/db audit:global-capabilities
pnpm -F @repo/db audit:platform-isolation
```

Expected: no high-risk conflicts.

## Spot Checks

```sql
select u.global_profile_id, count(*) as platform_users
from users u
where u.deleted_at is null
  and u.global_profile_id is not null
group by u.global_profile_id
having count(*) > 1
order by platform_users desc
limit 20;

select global_profile_id, available_tokens, token_debt, updated_at
from global_profile_qredit_wallets
order by updated_at desc
limit 20;

select global_profile_id, source_platform_id, actor_user_id, amount, entry_type, metadata
from global_profile_qredit_ledger
where entry_type = 'wallet_migration'
order by created_at desc
limit 20;
```

## Rollback Note

If validation fails during `--apply`, the transaction rolls back. If validation fails after a committed apply, do not delete platform-owned source rows. Instead, preserve the global ledger rows and prepare a corrective transaction that reverses only the affected `global_profile_qredit_wallets` totals and appends compensating `global_profile_qredit_ledger` rows.
