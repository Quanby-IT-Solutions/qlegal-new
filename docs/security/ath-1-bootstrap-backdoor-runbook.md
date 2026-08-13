# ATH-1 — Disable production bootstrap backdoor (AUTH-01 / AUTH-13)

## What changed
- `BootstrapModule` registers **no** controllers/providers when `NODE_ENV === "production"`.
- Committed passwords removed from `dev-admin.constants.ts`.
- Local bootstrap uses `DEV_ADMIN_PASSWORD` / `DEV_SUPER_ADMIN_PASSWORD` only.
- Migration `20260812010000_disable_dev_bootstrap_accounts` strips role, soft-deletes, clears passwords, and deletes sessions for `admin@qlegal.local` and `superadmin@qlegal.local`.

## Deploy checklist
1. Apply DB migrations (`pnpm db:migrate`).
2. Confirm production compose/host `.env` does **not** set `DEV_ADMIN_PASSWORD` or `DEV_SUPER_ADMIN_PASSWORD`.
3. Smoke: `POST /api/v1/dev/sync-admin-role` returns **404** (controller absent).
4. Smoke: sign-in with historical literals must fail for those emails.
5. If any staging/prod environment ever used the committed passwords, treat them as compromised and rotate related operator accounts.

## Local development
Set in `apps/backend/.env` (not committed):

```bash
DEV_ADMIN_PASSWORD=<local-secret>
DEV_SUPER_ADMIN_PASSWORD=<local-secret>
```

Without these, bootstrap skips account create/promote and logs a warning.
