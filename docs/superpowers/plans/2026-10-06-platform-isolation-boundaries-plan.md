# Platform Isolation Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make QLegal and Notario platform-owned data isolated by `platform_id` by default, especially sub-orgs, documents, appointments, files, messages, and document approval flows, so sharing is limited to explicit global-profile capability tables.

**Amendment:** Qredits, KYC/identity verification, and ENP capability are no longer platform-isolated. They are person-level state shared by `global_profile_id`; see `docs/superpowers/plans/2026-10-06-shared-global-capabilities-plan.md`.

**Architecture:** Keep one merged database and shared codebase, but treat `platform_id` as a mandatory tenant boundary for every business row and query. Session context already exposes `ctx.platformId`; this plan makes all platform-owned data creation stamp that value and all reads/writes prove membership through `platform_id`, usually by joining the parent table rather than trusting ids alone.

**Tech Stack:** NestJS, oRPC, Drizzle ORM, PostgreSQL, Better Auth, Next.js.

**Spec:** User requirement from 2026-10-06: “uploaded documents in qlegal should stay in qlegal the same with notario” and “sub orgs should only be in their respective platform”; plus existing MT safety rules in `AGENTS.md`.

## Global Constraints

- Never use source/original DBs for writes; only merged/MT target DBs through the correct branch env var.
- Do not rely on `user_id`, `sub_org_id`, `file_object_id`, appointment id, review id, or QuickSign id alone for platform isolation.
- Every platform-owned creation path must stamp `platform_id = ctx.platformId`.
- Every platform-owned read/update/delete/action path must include `platform_id = ctx.platformId` or join through a parent row that does.
- Sub-orgs are platform-owned; a QLegal sub-org must never be resolved, listed, mutated, or used by Notario sessions, and vice versa.
- Cross-platform sharing is out of scope except for Qredits, KYC/identity verification, and ENP capability, which are handled by the shared global capabilities plan.
- Backfills must run through staging/audit checks before applying production-like data repairs.

## Review Focus

- Existing rows with `null platform_id`: backfill must classify or quarantine them before new constraints make the app brittle.
- Same real person on both platforms: the global profile can be shared, but platform user/profile/sub-org/document rows must remain separate.
- ENP approval path: an ENP from `notarioph` must receive `403`/`404` when approving a QLegal document, even with a valid document id.
- Sub-org membership: secretary, client, ENP, firm admin, DocOnChain invite, wallet, and token queries must not cross platforms through shared `sub_org_id` references.
- File and document ownership: file objects linked to reviews/appointments/QuickSign must only be accessible through a same-platform parent.

---

## File Structure

- Modify `packages/db/src/schema.ts`: add missing `platformId` columns/indexes/unique keys where platform-owned tables lack them; add constraints where safe after backfill.
- Create `packages/db/src/migrations/<timestamp>_platform_isolation_boundaries/migration.sql`: additive schema changes and non-destructive backfill helpers.
- Create `packages/db/src/platform-isolation-audit.ts`: read-only audit script that reports missing/cross-platform data links.
- Modify `apps/backend/src/common/session/session-context.service.ts`: ensure sub-org ids included in context are always same-platform.
- Modify `apps/backend/src/common/session/resolve-user-workspace.ts`: require platform when resolving/creating personal and firm workspace sub-orgs.
- Create `apps/backend/src/common/platform/platform-scope.ts`: shared helpers for platform-scoped conditions and sub-org assertions.
- Modify document services under `apps/backend/src/modules/v1/document-review-requests/`: stamp and enforce review/file/platform scope.
- Modify appointment services under `apps/backend/src/modules/v1/appointments/`: stamp and enforce appointment/file/meeting platform scope.
- Modify QuickSign/session services under `apps/backend/src/modules/v1/quicksign/` and `apps/backend/src/modules/v1/sessions/`: enforce platform via parent appointment/review/session rows.
- Modify admin/sub-org/firm invite/DocOnChain modules under `apps/backend/src/modules/v1/admin/`, `firm-client-invite/`, and `doconchain-invite/`: scope every sub-org operation by platform.
- Modify wallet/token modules under `apps/backend/src/modules/v1/*tokens*` and `wallet/`: scope wallets and ledgers by sub-org platform or explicit platform id.
- Add focused tests next to each touched module.

---

### Task 1: Platform Ownership Audit

**Files:**
- Create: `packages/db/src/platform-isolation-audit.ts`
- Modify: `packages/db/package.json`

**Interfaces:**
- Produces: `pnpm -F @repo/db audit:platform-isolation`, a read-only report that exits non-zero when cross-platform or missing-platform rows exist.

- [ ] **Step 1: Write the audit script**

Create `packages/db/src/platform-isolation-audit.ts` with checks for:

```sql
-- users/profiles/sub_orgs must have platform_id
-- profiles platform_id must match users.platform_id
-- profile sub_org_id and firm_sub_org_id must match sub_orgs.platform_id
-- file_objects.sub_org_id must match sub_orgs.platform_id when both exist
-- document review/appointment/QuickSign rows with platform_id must match linked parent rows
```

- [ ] **Step 2: Add package script**

Add:

```json
"audit:platform-isolation": "tsx src/platform-isolation-audit.ts"
```

- [ ] **Step 3: Run the audit against the merged testing DB**

Run with the correct merged/testing `DATABASE_URL`.

Expected: report lists current gaps without modifying data.

- [ ] **Step 4: Commit**

```bash
git add packages/db/package.json packages/db/src/platform-isolation-audit.ts
git commit -m "chore: add platform isolation audit"
```

---

### Task 2: Schema Ownership Coverage

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/<timestamp>_platform_isolation_boundaries/migration.sql`

**Interfaces:**
- Consumes: audit output from Task 1.
- Produces: every platform-owned root table has `platform_id`; child tables either have `platform_id` directly or are always scoped through a parent FK.

- [ ] **Step 1: Identify missing platform-owned tables**

Use Task 1 and `packages/db/src/schema.ts` to list tables in these groups:

```text
direct platform-owned: users, sessions, accounts, profiles, sub_orgs, document_review_requests, appointments, conversations, platform wallets
parent-scoped children: review files, appointment documents, quicksign children, token ledger children
global/reference: platforms, global_profiles, static flags only when intentionally global
```

- [ ] **Step 2: Add additive `platformId` columns where a root platform table lacks one**

Use nullable columns first:

```ts
platformId: t.text("platform_id").references(() => platforms.id, { onDelete: "restrict" })
```

Add indexes named `<table>_platform_id_idx`.

- [ ] **Step 3: Add migration SQL with backfill placeholders**

Migration must be non-destructive and include comments for rows that cannot be classified automatically.

- [ ] **Step 4: Run schema generation/checks**

Run:

```bash
pnpm --filter @repo/db build
pnpm --filter @repo/backend typecheck
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/schema.ts packages/db/src/migrations
git commit -m "feat: cover platform-owned schema boundaries"
```

---

### Task 3: Session And Sub-Org Scope Helpers

**Files:**
- Create: `apps/backend/src/common/platform/platform-scope.ts`
- Modify: `apps/backend/src/common/session/session-context.service.ts`
- Modify: `apps/backend/src/common/session/resolve-user-workspace.ts`
- Test: `apps/backend/src/common/session/session-context.service.spec.ts`
- Test: `apps/backend/src/common/session/resolve-user-workspace.spec.ts`

**Interfaces:**
- Produces:
  - `platformEquals(column, platformId)` helper for Drizzle predicates.
  - `assertSubOrgInPlatform(subOrgId: string, platformId: string): Promise<void>` throwing `ORPCError("FORBIDDEN")`.
  - Session context `subOrgIds` contains only same-platform sub-orgs.

- [ ] **Step 1: Add failing tests**

Add tests proving:

```ts
// secretary membership to a foreign-platform sub_org is excluded
// resolveUserWorkspace ignores/replaces a personal sub_org whose platform does not match the active platform
// assertSubOrgInPlatform rejects foreign-platform sub_org
```

- [ ] **Step 2: Implement helpers**

Create `platform-scope.ts` with exact exported functions:

```ts
export function platformEquals<TColumn>(column: TColumn, platformId: string): SQL
export async function assertSubOrgInPlatform(subOrgId: string, platformId: string): Promise<void>
```

- [ ] **Step 3: Apply helpers to session context**

Filter `secretarySubOrgMemberships`, owned sub-orgs, client/enp workspace sub-orgs, and ENP practice sub-orgs by `ctx.platformId`.

- [ ] **Step 4: Run tests**

```bash
pnpm --filter @repo/backend test -- session-context.service.spec.ts resolve-user-workspace.spec.ts
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/common/platform apps/backend/src/common/session
git commit -m "fix: scope session sub-orgs by platform"
```

---

### Task 4: Document Review And Upload Isolation

**Files:**
- Modify: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.ts`
- Test: `apps/backend/src/modules/v1/document-review-requests/document-review-requests.service.spec.ts`

**Interfaces:**
- Consumes: `ctx.platformId`.
- Produces: document review create/read/quote/approve/initiate paths enforce same-platform parent rows.

- [ ] **Step 1: Add failing tests**

Add tests:

```ts
// creates document_review_requests with platformId = ctx.platformId
// notarioph ENP cannot approve qlegal review file
// qlegal ENP cannot initiate QuickSign for notarioph review
// uploaded file object subOrgId must belong to ctx.platformId
```

- [ ] **Step 2: Scope create paths**

Ensure review rows, review files, and generated file objects are stamped or parent-scoped by `ctx.platformId`.

- [ ] **Step 3: Scope read/action paths**

Every lookup by review id/file id must join to the review row and assert `documentReviewRequests.platformId = ctx.platformId`.

- [ ] **Step 4: Run tests**

```bash
pnpm --filter @repo/backend test -- document-review-requests.service.spec.ts
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/document-review-requests
git commit -m "fix: isolate document review actions by platform"
```

---

### Task 5: Appointment, Meeting Document, And QuickSign Isolation

**Files:**
- Modify: `apps/backend/src/modules/v1/appointments/appointments.service.ts`
- Modify: `apps/backend/src/modules/v1/appointments/meeting-documents.controller.ts`
- Modify: `apps/backend/src/modules/v1/quicksign/quicksign.service.ts`
- Test: existing appointment and QuickSign service/controller specs.

**Interfaces:**
- Consumes: `ctx.platformId`, platform-scoped appointment helper.
- Produces: appointment, meeting document, and QuickSign actions cannot cross platform.

- [ ] **Step 1: Add failing tests**

Add tests:

```ts
// notarioph ENP cannot load qlegal appointment by id
// qlegal ENP cannot create project for notarioph appointment document
// meeting document file_objects are constrained to ENP same-platform subOrgId
```

- [ ] **Step 2: Centralize appointment scope**

Use or extend `appointmentPlatformScope(ctx)` so all appointment reads/actions use it.

- [ ] **Step 3: Scope meeting document and QuickSign helpers**

Ensure file/document lookups join through same-platform appointment or document review parent.

- [ ] **Step 4: Run tests**

```bash
pnpm --filter @repo/backend test -- appointments.controller.spec.ts document-review-requests.service.spec.ts
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/appointments apps/backend/src/modules/v1/quicksign
git commit -m "fix: isolate appointment documents by platform"
```

---

### Task 6: Admin, Sub-Org, Firm Invite, And DocOnChain Isolation

**Files:**
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Modify: `apps/backend/src/modules/v1/firm-client-invite/firm-client-invite.service.ts`
- Modify: `apps/backend/src/modules/v1/doconchain-invite/doconchain-invite.service.ts`
- Test: corresponding specs.

**Interfaces:**
- Produces: all sub-org list/create/update/delete/invite/member operations are scoped to the caller platform.

- [ ] **Step 1: Add failing tests**

Add tests:

```ts
// admin list sub-orgs only returns ctx.platformId rows
// admin update/delete rejects foreign platform sub_org
// firm invite claim does not attach a qlegal client to notarioph sub_org
// DocOnChain invite mapping cannot reuse a foreign-platform qlegalSubOrgId
```

- [ ] **Step 2: Scope admin sub-org operations**

Add `subOrgs.platformId = ctx.platformId` to list/update/delete/read paths and stamp created rows.

- [ ] **Step 3: Scope firm invite and DocOnChain claim paths**

Ensure invite lookup by token or UUID validates the target sub-org platform before changing profiles/memberships.

- [ ] **Step 4: Run tests**

```bash
pnpm --filter @repo/backend test -- admin.service.spec.ts firm-client-invite.service.spec.ts doconchain-invite.service.spec.ts
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/admin apps/backend/src/modules/v1/firm-client-invite apps/backend/src/modules/v1/doconchain-invite
git commit -m "fix: isolate sub-org administration by platform"
```

---

### Task 7: Wallet, Tokens, Messages, And Secondary Platform-Owned Flows

**Files:**
- Modify wallet/token services under `apps/backend/src/modules/v1/wallet/`, `sub-org-tokens/`, `warehouse-tokens/`, `tokens/`
- Modify message services under `apps/backend/src/modules/v1/messages/`
- Test: corresponding specs.

**Interfaces:**
- Produces: financial/message rows are scoped by platform or same-platform sub-org parent.

- [ ] **Step 1: Add failing tests**

Add tests:

```ts
// notarioph wallet calls do not load qlegal sub_org wallets
// qlegal token ledger calls do not include notarioph rows
// DM conversations are unique and listed per platform
```

- [ ] **Step 2: Scope wallet/token queries**

Where rows use `subOrgId`, join to `subOrgs.platformId`. Where rows use direct platform wallet tables, filter by `platformId`.

- [ ] **Step 3: Scope messages**

Require `dm_conversations.platformId = ctx.platformId` for list/read/create.

- [ ] **Step 4: Run tests**

```bash
pnpm --filter @repo/backend test -- wallet.service.spec.ts sub-org-tokens.service.spec.ts messages.service.spec.ts
```

Expected: pass or document missing spec filenames and run nearest matching backend tests.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1
git commit -m "fix: isolate secondary platform flows"
```

---

### Task 8: Data Backfill And Enforcement Runbook

**Files:**
- Create: `docs/superpowers/plans/2026-10-06-platform-isolation-backfill-runbook.md`
- Modify: `packages/db/src/migrations/<timestamp>_platform_isolation_boundaries/migration.sql`

**Interfaces:**
- Produces: manual runbook for classifying existing merged rows and safely tightening constraints later.

- [ ] **Step 1: Write runbook**

Include SQL sections:

```sql
-- count null platform_id by table
-- detect profile/user platform mismatch
-- detect sub_org/profile platform mismatch
-- detect document/appointment/file parent platform mismatch
-- detect duplicate same-platform users/profiles/sub_orgs
```

- [ ] **Step 2: Add optional constraint migration comments**

Document when to change nullable `platform_id` columns to `NOT NULL` after audit passes.

- [ ] **Step 3: Run audit**

```bash
pnpm -F @repo/db audit:platform-isolation
```

Expected: no cross-platform links before constraint tightening.

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/plans packages/db/src/migrations
git commit -m "docs: add platform isolation backfill runbook"
```

---

### Task 9: End-To-End Verification

**Files:**
- Modify: only if tests expose gaps.

**Interfaces:**
- Consumes: all previous tasks.
- Produces: verified branch ready to merge/deploy.

- [ ] **Step 1: Run focused backend tests**

```bash
pnpm --filter @repo/backend test -- session-context.service.spec.ts resolve-user-workspace.spec.ts document-review-requests.service.spec.ts appointments.controller.spec.ts firm-client-invite.service.spec.ts
```

Expected: pass.

- [ ] **Step 2: Run package builds**

```bash
pnpm --filter @repo/db build
pnpm --filter @repo/auth typecheck
pnpm --filter @repo/contracts build
pnpm --filter @repo/backend build
```

Expected: pass.

- [ ] **Step 3: Manual smoke tests on testing DB**

Verify:

```text
QLegal ENP approves QLegal upload: allowed
Notario ENP approves Notario upload: allowed
QLegal ENP opens Notario upload URL/id: forbidden or not found
Notario ENP opens QLegal upload URL/id: forbidden or not found
QLegal profile/sub-org list excludes Notario sub-orgs
Notario profile/sub-org list excludes QLegal sub-orgs
```

- [ ] **Step 4: Commit any final fixes**

```bash
git status --short
git add <only final fix files>
git commit -m "test: verify platform isolation boundaries"
```

---

## Self-Review

- Spec coverage: The plan covers documents, ENP approval, sub-orgs, appointments, QuickSign, messages, wallets, and data backfill.
- Step scan: Each task has a failing-test step, implementation step, verification command, and commit.
- Type consistency: The common input is always `ctx.platformId`; helper names are defined once in Task 3.
- Review Focus coverage: each listed failure mode maps to tests in Tasks 1, 3, 4, 6, 7, and 9.
- Proportion: The plan avoids code bodies except exact function signatures and test assertions needed to guide implementers.
