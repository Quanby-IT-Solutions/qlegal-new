# Operator Auth Provisioning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove public privileged-account signup and replace app-start credential creation with guarded, idempotent operator provisioning commands.

**Architecture:** Better Auth remains the only authentication mechanism for normal users, admins, and superadmins. Admin/superadmin differences are enforced through `users.platformRole` authorization after sign-in, while privileged account creation moves to explicit CLI commands that upsert users/accounts safely and never rely on `pnpm dev` side effects.

**Tech Stack:** Next.js App Router, NestJS, Better Auth, Drizzle ORM, PostgreSQL, pnpm workspace scripts, Vitest/Jest-style package tests.

**Spec:** Conversation requirements from 2026-10-14; implement these decisions: remove public admin/superadmin signup, keep one Better Auth sign-in route, create guarded `pnpm operator:provision` and `pnpm operator:rotate-password`, preserve existing operator accounts, and obey MT branch/database safety rules.

## Global Constraints

- Do not run database writes unless the current branch and intended database target are explicit and match AGENTS.md MT database safety rules.
- Do not set `DATABASE_URL` from `SOURCE_QLEGAL_DB_URL` or `SOURCE_NOTARIO_DB_URL` for provisioning, app boot, migrations, seeds, or repair scripts.
- Do not commit raw passwords, database URLs, Supabase credentials, or generated operator secrets.
- Public signup must never create `admin`, `super_admin`, `warehouse`, `accounting`, or `sales` roles.
- All users, including admins and superadmins, must authenticate through the shared Better Auth sign-in API.
- Existing `admin@qlegal.local` and `superadmin@qlegal.local` rows must be adopted if present, not deleted/recreated.
- Existing operator passwords must not be overwritten unless the operator rotate-password command is explicitly used.
- Avoid new type-only files in `apps/`; package/tooling files may use local task-specific types where appropriate.
- Do not add app barrel files.

## Review Focus

- Unknown existing operator password: provisioning preserves the account and reports that rotation is required if the credential cannot be verified or should be changed.
- Existing email with non-operator role: provisioning must update only the intended role fields and must not destroy user profile data.
- Existing operator without credential account: provisioning creates the missing Better Auth credential row without changing unrelated OAuth accounts.
- Unsafe or unclear DB target: provisioning exits before connecting or writing.
- Removed admin signup route: direct URL visits must 404, redirect, or show the normal non-privileged signup only.

---

## File Structure

- `packages/db/src/operator-provisioning.ts`: shared package logic for resolving operator specs, adopting existing users, creating credentials, rotating passwords, and returning safe summaries.
- `packages/db/scripts/operator-provision.ts`: CLI entrypoint for `pnpm operator:provision`.
- `packages/db/scripts/operator-rotate-password.ts`: CLI entrypoint for `pnpm operator:rotate-password`.
- `packages/db/scripts/operator-target-guard.ts`: DB target guard for operator commands, using branch/database mapping and explicit remote opt-in.
- `packages/db/src/operator-provisioning.test.ts`: tests for idempotent provisioning, adoption, and password-rotation behavior.
- `packages/db/scripts/operator-target-guard.test.ts`: tests for branch/env/database safety failures and allowed targets.
- `packages/db/package.json`: package-level scripts for operator commands and tests if needed.
- `package.json`: root scripts for `operator:provision` and `operator:rotate-password`.
- `apps/backend/src/common/bootstrap/dev-admin-bootstrap.service.ts`: de-emphasize or remove production/staging credential bootstrap behavior after CLI commands exist.
- `apps/backend/src/common/bootstrap/bootstrap.module.ts`: keep only local/test bootstrap if still needed.
- `apps/backend/src/common/bootstrap/dev-admin.controller.ts`: remove or restrict dev-only role-sync endpoints once provisioning owns privileged role creation.
- `apps/backend/src/common/bootstrap/*.spec.ts`: update tests to match the reduced bootstrap surface.
- `apps/web/app/**/admin*/signup*/page.tsx` and related route files: remove privileged signup pages if present.
- `apps/web/features/auth/**`: remove admin/superadmin signup UI/client helpers; keep shared sign-in flow and role-based post-login routing.
- `docs/security/ath-1-bootstrap-backdoor-runbook.md`: update the runbook to describe explicit provisioning and rotation instead of `pnpm dev` repair.

## Task 1: Add Operator Provisioning Core

**Files:**
- Create: `packages/db/src/operator-provisioning.ts`
- Test: `packages/db/src/operator-provisioning.test.ts`

**Interfaces:**
- Consumes: `users`, `accounts` from `@repo/db/schema`; `hashPassword` from `better-auth/crypto`; Drizzle DB client shape.
- Produces:
  - `type OperatorRole = "admin" | "super_admin" | "warehouse" | "accounting" | "sales"`
  - `type ProvisionOperatorInput = { role: OperatorRole; email: string; name?: string; password?: string; rotatePassword?: boolean }`
  - `type ProvisionOperatorResult = { userId: string; email: string; role: OperatorRole; userCreated: boolean; credentialCreated: boolean; passwordChanged: boolean }`
  - `provisionOperator(db, input): Promise<ProvisionOperatorResult>`
  - `rotateOperatorPassword(db, input: { email: string; password: string }): Promise<ProvisionOperatorResult>`

- [ ] **Step 1: Write failing tests for new, existing, and adopted operators**

Cover:
- New `super_admin` inserts a `users` row and credential `accounts` row.
- Existing `super_admin` preserves `users.id` and does not change the password when `rotatePassword` is false.
- Existing operator without credential gets a credential row.
- Existing email with role `none` can be promoted to requested operator role without deleting unrelated fields.

- [ ] **Step 2: Run the focused test and verify it fails**

Run: `pnpm --filter @repo/db test -- operator-provisioning`

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement `operator-provisioning.ts`**

Use deterministic IDs only for legacy local operator emails if needed for compatibility; otherwise preserve existing IDs or let the DB/auth convention choose generated IDs. Use `onConflictDoUpdate` for idempotency, but keep password unchanged unless `rotatePassword` is true.

- [ ] **Step 4: Run focused tests and verify they pass**

Run: `pnpm --filter @repo/db test -- operator-provisioning`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/operator-provisioning.ts packages/db/src/operator-provisioning.test.ts
git commit -m "feat: add operator provisioning core"
```

## Task 2: Add Database Target Guard For Operator Commands

**Files:**
- Create: `packages/db/scripts/operator-target-guard.ts`
- Test: `packages/db/scripts/operator-target-guard.test.ts`

**Interfaces:**
- Consumes: current git branch, process env, and `DATABASE_URL`.
- Produces:
  - `assertOperatorTargetAllowed(input: { branch: string; databaseUrl?: string; env: NodeJS.ProcessEnv }): void`
  - Error messages that name required env var names only, never raw URLs.

- [ ] **Step 1: Write failing target-guard tests**

Cover:
- `mt/qlegal-schema-foundation` requires `DATABASE_URL` to come from `QLEGAL_MT_DATABASE_URL`.
- `mt/notario-schema-foundation` requires `DATABASE_URL` to come from `NOTARIO_MT_DATABASE_URL`.
- `mt/qlegal-notario-merged-backend` requires `DATABASE_URL` to come from `QLEGAL_MERGED_DATABASE_URL`.
- Source DB env vars are rejected.
- Non-MT branches require explicit target confirmation env, for example `OPERATOR_PROVISIONING_TARGET_CONFIRMED=1`.

- [ ] **Step 2: Run target-guard tests and verify they fail**

Run: `pnpm --filter @repo/db test -- operator-target-guard`

Expected: FAIL because the guard module does not exist.

- [ ] **Step 3: Implement `assertOperatorTargetAllowed`**

Compare env var values by reference without printing them. Treat missing, empty, or mismatched values as fatal before any DB client is created.

- [ ] **Step 4: Run target-guard tests and verify they pass**

Run: `pnpm --filter @repo/db test -- operator-target-guard`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/db/scripts/operator-target-guard.ts packages/db/scripts/operator-target-guard.test.ts
git commit -m "chore: guard operator provisioning targets"
```

## Task 3: Add CLI Commands

**Files:**
- Create: `packages/db/scripts/operator-provision.ts`
- Create: `packages/db/scripts/operator-rotate-password.ts`
- Modify: `packages/db/package.json`
- Modify: `package.json`
- Test: CLI tests in `packages/db/scripts/operator-provision.test.ts` if the repo has script-test patterns; otherwise test parsing through exported helpers.

**Interfaces:**
- Consumes: `assertOperatorTargetAllowed`, `provisionOperator`, `rotateOperatorPassword`.
- Produces:
  - `pnpm operator:provision --role super_admin --email someone@example.com`
  - `pnpm operator:provision` for configured default local operators from `DEV_*_PASSWORD`
  - `pnpm operator:rotate-password --email someone@example.com`

- [ ] **Step 1: Write failing CLI parsing tests**

Cover required arguments, email validation, role validation, missing password behavior, and safe output that never includes the password.

- [ ] **Step 2: Run CLI tests and verify they fail**

Run: `pnpm --filter @repo/db test -- operator-provision`

Expected: FAIL because CLI modules/scripts do not exist.

- [ ] **Step 3: Implement CLI scripts**

Use simple argument parsing consistent with existing repo scripts. Read passwords from `OPERATOR_PASSWORD`, role-specific `DEV_*_PASSWORD`, or an interactive prompt only if the repo already has a safe prompt dependency; otherwise fail with instructions.

- [ ] **Step 4: Add root and package scripts**

Add:

```json
"operator:provision": "pnpm -F @repo/db operator:provision",
"operator:rotate-password": "pnpm -F @repo/db operator:rotate-password"
```

and matching `@repo/db` scripts using `tsx`.

- [ ] **Step 5: Run CLI tests and a dry-run command**

Run: `pnpm --filter @repo/db test -- operator-provision`

Run: `pnpm operator:provision --help`

Expected: tests PASS and help prints no secrets.

- [ ] **Step 6: Commit**

```bash
git add package.json packages/db/package.json packages/db/scripts/operator-provision.ts packages/db/scripts/operator-rotate-password.ts packages/db/scripts/operator-provision.test.ts
git commit -m "feat: add operator provisioning commands"
```

## Task 4: Remove Public Privileged Signup Surface

**Files:**
- Modify/Delete: admin/superadmin signup pages under `apps/web/app/`
- Modify/Delete: admin/superadmin signup components/hooks under `apps/web/features/auth/`
- Test: route/component tests near the removed signup surface

**Interfaces:**
- Consumes: existing public user signup and shared Better Auth sign-in.
- Produces: no public route or UI that creates privileged operator accounts.

- [ ] **Step 1: Locate privileged signup route files**

Run: `rg -n "admin.*signup|super.*signup|signup.*admin|platformRole.*admin|super_admin" apps/web/app apps/web/features/auth`

Expected: list of route/UI files to remove or redirect.

- [ ] **Step 2: Write failing tests for removed surface**

Add or update tests so privileged signup URLs do not render a privileged signup form, and normal signup cannot request an operator role.

- [ ] **Step 3: Run the focused web tests and verify they fail**

Run the smallest matching `pnpm --filter @repo/web test -- <test-name>` command.

Expected: FAIL before removal.

- [ ] **Step 4: Remove privileged signup UI and route behavior**

Delete dedicated admin/superadmin signup components/routes, or replace route files with redirects to the normal login/signup only if the app requires a graceful migration path.

- [ ] **Step 5: Run focused web tests and verify they pass**

Run the same focused web test command.

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web
git commit -m "refactor: remove privileged signup surface"
```

## Task 5: Keep Shared Sign-In And Role-Based Authorization

**Files:**
- Modify: `apps/web/features/auth/login/api/admin-login.hooks.ts`
- Modify: `apps/web/features/auth/lib/admin-role.ts`
- Modify: admin route guards/layouts under `apps/web/app/`
- Modify: NestJS admin guards/controllers if they currently trust frontend route choice
- Test: existing admin login and authorization tests

**Interfaces:**
- Consumes: Better Auth `authClient.signIn.email`.
- Produces: one sign-in API path for all users, role-based redirects/forbidden responses after authentication.

- [ ] **Step 1: Write failing tests for role routing and forbidden access**

Cover:
- Admin/superadmin sign in through the same Better Auth email sign-in call.
- Non-admin signed-in user cannot access `/admin`.
- Admin/superadmin reaches `/admin`.

- [ ] **Step 2: Run focused auth/admin tests and verify failures**

Run the smallest matching web/backend test commands.

Expected: FAIL where current behavior still depends on privileged entrypoint assumptions.

- [ ] **Step 3: Update sign-in flow only where needed**

Remove `/admin/signin` and `/superadmin/signin` as privileged UI wrappers. Operators use `/login`, and role-based routing sends `admin` and `super_admin` users to `/admin`.

- [ ] **Step 4: Strengthen authorization gates**

Ensure backend admin APIs check session user role server-side and frontend admin routes only improve UX, not security.

- [ ] **Step 5: Run focused tests and verify they pass**

Run the same focused auth/admin tests.

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web apps/backend
git commit -m "refactor: use shared sign-in for operator access"
```

## Task 6: Retire App-Start Credential Bootstrap As The Source Of Truth

**Files:**
- Modify: `apps/backend/src/common/bootstrap/dev-admin-bootstrap.service.ts`
- Modify: `apps/backend/src/common/bootstrap/bootstrap.module.ts`
- Modify: `apps/backend/src/common/bootstrap/dev-admin.controller.ts`
- Modify: related specs in `apps/backend/src/common/bootstrap/`

**Interfaces:**
- Consumes: new `pnpm operator:*` commands.
- Produces: app startup no longer silently creates/resets privileged credentials outside local/test convenience mode.

- [ ] **Step 1: Write failing bootstrap tests**

Cover:
- Production/staging app boot does not create operator credentials from `DEV_*_PASSWORD`.
- Local/test convenience bootstrap, if kept, delegates to the provisioning core and does not overwrite passwords unless explicitly configured.
- Dev role-sync endpoints are absent in production and not needed for normal operator provisioning.

- [ ] **Step 2: Run bootstrap tests and verify they fail**

Run: `pnpm --filter @repo/backend test -- bootstrap`

Expected: FAIL until bootstrap behavior is reduced.

- [ ] **Step 3: Reduce bootstrap behavior**

Prefer removing credential bootstrap from app startup except in local/test. If local/test bootstrap remains, call `provisionOperator` with `rotatePassword: false`.

- [ ] **Step 4: Remove or restrict dev sync endpoints**

Delete the endpoint if no local flow needs it. Otherwise keep it test/dev-only and ensure it cannot assign roles outside the hardcoded local operator email allowlist.

- [ ] **Step 5: Run bootstrap tests and verify they pass**

Run: `pnpm --filter @repo/backend test -- bootstrap`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src/common/bootstrap
git commit -m "refactor: retire operator credential bootstrap"
```

## Task 7: Update Documentation And Runbooks

**Files:**
- Modify: `docs/security/ath-1-bootstrap-backdoor-runbook.md`
- Modify/Create: `docs/security/operator-provisioning-runbook.md`
- Modify: `.env.example` files if they document `DEV_*_PASSWORD`

**Interfaces:**
- Consumes: finalized CLI names and safety requirements.
- Produces: operator provisioning instructions for local, staging, and production-like databases.

- [ ] **Step 1: Write runbook updates**

Document:
- `pnpm operator:provision --role super_admin --email someone@example.com`
- `pnpm operator:rotate-password --email someone@example.com`
- Required database target env var names by branch.
- Existing admin/superadmin adoption behavior.
- No public admin/superadmin signup.

- [ ] **Step 2: Search docs for stale `pnpm dev` credential guidance**

Run: `rg -n "DEV_ADMIN_PASSWORD|DEV_SUPER_ADMIN_PASSWORD|pnpm dev.*admin|bootstrap.*admin|superadmin" docs .env* apps packages`

Expected: stale guidance list.

- [ ] **Step 3: Replace stale guidance**

Keep local-only `DEV_*_PASSWORD` docs only where still true. Make explicit that `pnpm dev` is not the credential repair mechanism.

- [ ] **Step 4: Commit**

```bash
git add docs .env.example
git commit -m "docs: document operator provisioning"
```

## Task 8: Final Verification

**Files:**
- No new files expected; fixes from verification may touch prior task files.

**Interfaces:**
- Consumes: all prior tasks.
- Produces: verified branch ready for review.

- [ ] **Step 1: Run package-focused tests**

Run:

```bash
pnpm --filter @repo/db test -- operator
pnpm --filter @repo/backend test -- bootstrap
pnpm --filter @repo/web test -- auth
```

Expected: PASS.

- [ ] **Step 2: Run typecheck/lint as practical**

Run:

```bash
pnpm typecheck
pnpm lint
```

Expected: PASS or documented pre-existing failures.

- [ ] **Step 3: Verify no public privileged signup remains**

Run:

```bash
rg -n "admin.*signup|super.*signup|signup.*admin|sync-super-admin-role|sync-admin-role" apps packages
```

Expected: no public privileged signup routes; any remaining dev-only references are documented and tested.

- [ ] **Step 4: Verify no secrets in output/docs**

Run:

```bash
rg -n "postgres://|postgresql://|supabase.co.*password|<known-default-password-literal-pattern>" docs apps packages .env.example
```

Expected: no committed raw DB URLs or default privileged passwords.

- [ ] **Step 5: Commit final fixes**

```bash
git add .
git commit -m "test: verify operator auth provisioning refactor"
```

## Existing Account Migration Notes

- Existing `admin@qlegal.local` and `superadmin@qlegal.local` accounts should remain in place.
- The first `operator:provision` run should adopt those rows by email, preserve IDs, set `platformRole` if needed, and create a missing Better Auth credential row if absent.
- Passwords are preserved by default. If the current password is unknown, run `pnpm operator:rotate-password --email <email>` with a new secret supplied through the approved secure input path.
- Running `operator:provision` again should be safe. It confirms state; it should not remove users, delete OAuth accounts, truncate tables, or rotate passwords.

## Self-Review

- Spec coverage: The plan covers public privileged signup removal, one shared Better Auth sign-in route, guarded idempotent provisioning, password rotation, existing-account adoption, DB target safety, and docs/runbooks.
- Step scan: Each task has a test-first flow and specific files/interfaces. Commands that depend on exact test runner names are scoped to the smallest matching package command.
- Type consistency: `OperatorRole`, `ProvisionOperatorInput`, and `ProvisionOperatorResult` are defined once and reused by CLI/bootstrap tasks.
- Review Focus: All five listed failure modes are mapped to tests in Tasks 1-4.
- Proportion: The plan names interfaces and test expectations without embedding full implementation bodies.
