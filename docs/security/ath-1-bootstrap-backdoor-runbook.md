# ATH-1 — Disable production bootstrap backdoor (AUTH-01 / AUTH-13)

## What changed
- `BootstrapModule` registers **no** HTTP controller when `NODE_ENV === "production"`.
- The bootstrap **service** is also off in production/staging. Operator credentials are provisioned only by explicit CLI command.
- Committed passwords removed from `dev-admin.constants.ts`.
- Local/test bootstrap may use `DEV_ADMIN_PASSWORD` / `DEV_SUPER_ADMIN_PASSWORD` / `DEV_WAREHOUSE_PASSWORD` as a convenience only.
- Migration `20260812010000_disable_dev_bootstrap_accounts` strips role, soft-deletes, clears passwords, and deletes sessions for `admin@qlegal.local` and `superadmin@qlegal.local`.
- `pnpm operator:provision` adopts or creates operator users explicitly and does not rotate existing passwords.

## Deploy checklist
1. Apply DB migrations (`pnpm db:migrate`).
2. Confirm production/staging compose/host `.env` does **not** rely on `DEV_ADMIN_PASSWORD`, `DEV_SUPER_ADMIN_PASSWORD`, or `DEV_WAREHOUSE_PASSWORD` for app-start account creation.
3. Provision required operators with the guarded CLI from the correct branch/database target. See `docs/security/operator-provisioning-runbook.md`.
4. Smoke: `POST /api/v1/dev/sync-admin-role` returns **404** (controller absent).
5. Smoke: sign-in with historical literals must fail for those emails.
6. If any staging/prod environment ever used the committed passwords, treat them as compromised and rotate related operator accounts.

## Local development
Preferred explicit local provisioning:

```bash
OPERATOR_PROVISIONING_TARGET_CONFIRMED=1 \
OPERATOR_PASSWORD=<local-secret> \
pnpm operator:provision --role super_admin --email superadmin@qlegal.local
```

Optional local/test app-start convenience only:

```bash
DEV_ADMIN_PASSWORD=<local-secret>
DEV_SUPER_ADMIN_PASSWORD=<local-secret>
DEV_WAREHOUSE_PASSWORD=<local-secret>
```

Without these, local/test bootstrap skips account create/promote and logs a warning. `pnpm dev` is not the staging/production credential repair path.
