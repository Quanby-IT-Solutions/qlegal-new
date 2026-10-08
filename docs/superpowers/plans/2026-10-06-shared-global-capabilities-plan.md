# Shared Global Capabilities Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep QLegal and Notario business data separated by platform, while sharing person-level Qredits, ENP capability, and KYC/identity verification through `global_profile_id`.

**Architecture:** One merged backend and database still serve both platforms. Platform-owned data remains scoped by `platform_id`, but reusable person state moves to global-profile tables and is projected into each platform user/profile when that person signs in or an admin changes status.

**Tech Stack:** NestJS, oRPC, Drizzle ORM, PostgreSQL, Better Auth, Next.js.

**Spec:** User requirement from 2026-10-06: Qredits are shared across both platforms; if a user is already ENP in one platform, they should also be ENP on the other; KYC/verification should sync too. This amends `docs/superpowers/plans/2026-10-06-platform-isolation-boundaries-plan.md`.

## Global Constraints

- Continue enforcing platform isolation for sub-orgs, documents, appointments, file objects, conversations, firm memberships, availability, invites, and platform admin operations.
- Do not share uploaded documents or document approval authority across platforms unless an explicit future sharing table allows it.
- Do not share `sub_org_id`, `firm_sub_org_id`, or workspace membership across platforms.
- Person-level shared state must be keyed by `global_profile_id`, not by email alone.
- Google provider identity in `global_profile_accounts` is stronger than email for linking; email is only a secondary fallback.
- Platform `users` rows may still exist per platform, but the same person should resolve to one `global_profiles` row.
- Admin actions that promote ENP, bypass KYC, or verify identity must update the global capability source, then project into platform rows.
- Source/original databases remain read-only; all writes must target the correct MT/merged database env var from `AGENTS.md`.

## Review Focus

- Same person signs into Notario after becoming ENP on QLegal: bootstrap must show ENP capability without copying QLegal sub-org membership.
- Same person buys/spends Qredits on one platform: balance must update immediately on the other platform.
- QLegal verified KYC and liveness bypass: Notario verification checks must pass for the same `global_profile_id`.
- Notario ENP attempts to approve QLegal document: still forbidden because document ownership remains platform-scoped.
- Existing duplicate platform users with the same email: migration must merge by global profile/provider identity without deleting platform-owned records.

---

## File Structure

- Modify `packages/db/src/schema.ts`: add global-profile capability/wallet tables and relations.
- Create `packages/db/src/migrations/<timestamp>_shared_global_capabilities/migration.sql`: additive schema, backfill staging, and non-destructive migration comments.
- Create `packages/db/src/global-capabilities-audit.ts`: read-only audit for wallet, identity, ENP, and duplicate global-profile consistency.
- Modify `packages/db/package.json`: add `audit:global-capabilities`.
- Modify `packages/auth/src/global-profile.ts`: ensure provider accounts resolve one `global_profile_id` before platform user creation/projection.
- Modify `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts`: read global identity and ENP capability during bootstrap and project platform-local profile rows.
- Modify `apps/backend/src/modules/v1/auth-profile/lib/assert-profile-kyc-verified.ts`: accept global identity/KYC state by `global_profile_id`.
- Modify `apps/backend/src/modules/v1/auth-profile/lib/sync-enp-identity-from-client.ts`: sync to/from global identity state, not only same-platform profiles.
- Modify token/wallet modules under `apps/backend/src/modules/v1/tokens/`, `sub-org-tokens/`, `payments/`, and `wallet/`: resolve Qredit balance by `global_profile_id`.
- Add focused backend tests next to the touched auth-profile and token/wallet modules.

---

### Task 1: Global Capability Schema And Audit

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/<timestamp>_shared_global_capabilities/migration.sql`
- Create: `packages/db/src/global-capabilities-audit.ts`
- Modify: `packages/db/package.json`

**Interfaces:**
- Produces global tables:
  - `globalProfileIdentityStatuses`
  - `globalProfileEnpStatuses`
  - `globalProfileQreditWallets`
  - `globalProfileQreditLedger`
- Produces `pnpm -F @repo/db audit:global-capabilities`.

- [ ] **Step 1: Add failing schema/audit expectations**

Add an audit script that checks:

```sql
-- every active platform user with a non-null global_profile_id can resolve one global profile
-- no provider account maps to more than one global_profile_id
-- no global_profile_id has more than one Qredit wallet
-- verified platform KYC rows without a global identity projection are reported
-- active ENP platform rows without a global ENP projection are reported
```

- [ ] **Step 2: Add additive global tables**

Define tables in `packages/db/src/schema.ts`:

```ts
globalProfileIdentityStatuses(globalProfileId primary key, identityStatus, verifiedAt, sourcePlatformId, sourceUserId, ...)
globalProfileEnpStatuses(globalProfileId primary key, status, sourcePlatformId, sourceUserId, certifiedAt, ...)
globalProfileQreditWallets(globalProfileId primary key, availableTokens, tokenDebt, updatedAt)
globalProfileQreditLedger(id primary key, globalProfileId, sourcePlatformId, actorUserId, amount, entryType, metadata, createdAt)
```

- [ ] **Step 3: Add non-destructive migration**

Migration must only create new tables/indexes and include commented backfill SQL for staged review. Do not drop or rewrite existing wallet/profile rows in this task.

- [ ] **Step 4: Run DB package checks**

Run:

```bash
pnpm --filter @repo/db build
```

Expected: pass.

- [ ] **Step 5: Commit**

```bash
git add packages/db/package.json packages/db/src/schema.ts packages/db/src/migrations packages/db/src/global-capabilities-audit.ts
git commit -m "feat: add global capability foundation"
```

---

### Task 2: Global Identity And ENP Projection

**Files:**
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts`
- Modify: `apps/backend/src/modules/v1/auth-profile/lib/assert-profile-kyc-verified.ts`
- Modify: `apps/backend/src/modules/v1/auth-profile/lib/sync-enp-identity-from-client.ts`
- Test: auth-profile service/lib specs.

**Interfaces:**
- Produces `resolveGlobalCapabilities(userId: string): Promise<{ identityStatus; enpStatus; kycBypass; }>` near the auth-profile code.
- Produces bootstrap behavior that projects global KYC/ENP state into the active platform without sharing sub-orgs.

- [ ] **Step 1: Add failing tests**

Add tests proving:

```ts
// qlegal verified KYC lets the same global profile pass notarioph KYC checks
// qlegal ENP active status makes notarioph bootstrap return ENP role/capability
// projected Notario ENP profile gets a Notario personal sub_org, not the QLegal sub_org
// notarioph document access remains forbidden for qlegal-only document ids
```

- [ ] **Step 2: Implement global identity lookup**

Read `users.globalProfileId`, then resolve `globalProfileIdentityStatuses` before falling back to same-platform `client_profiles` / `enp_profiles`.

- [ ] **Step 3: Implement ENP capability projection**

When `globalProfileEnpStatuses.status = "active"`, ensure the active platform user has an ENP-capable platform profile and platform-local personal sub-org. Do not copy firm memberships or foreign `sub_org_id` values.

- [ ] **Step 4: Update admin promotion/KYC bypass writes**

When superadmin promotes ENP or applies KYC/liveness bypass, update the global status table and then refresh the current platform projection.

- [ ] **Step 5: Run focused tests**

```bash
pnpm --filter @repo/backend test -- auth-profile
```

Expected: pass for touched specs.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src/modules/v1/auth-profile
git commit -m "feat: share identity and enp capability globally"
```

---

### Task 3: Global Qredit Wallet

**Files:**
- Modify: `apps/backend/src/modules/v1/tokens/tokens.service.ts`
- Modify: `apps/backend/src/modules/v1/tokens/sub-org-tokens.service.ts`
- Modify: `apps/backend/src/modules/v1/payments/lib/atomic-balance.ts`
- Modify: wallet-related services that read `clientTokenWallets`
- Test: token/wallet/payment specs.

**Interfaces:**
- Produces wallet resolution by `global_profile_id`.
- Keeps old `clientTokenWallets` readable only as a migration fallback until balances are backfilled.

- [ ] **Step 1: Add failing tests**

Add tests proving:

```ts
// qlegal token purchase increases the global profile wallet
// notarioph token read sees the same Qredit balance
// notarioph token spend reduces the qlegal-visible balance
// platform-specific sub_org token wallets remain platform-scoped
```

- [ ] **Step 2: Create wallet resolver**

Implement a resolver that maps `ctx.user.id -> users.globalProfileId -> globalProfileQreditWallets`.

- [ ] **Step 3: Update balance mutations**

All person Qredit debit/credit paths must mutate `globalProfileQreditWallets` and append `globalProfileQreditLedger` rows with `sourcePlatformId = ctx.platformId`.

- [ ] **Step 4: Keep platform-owned ledgers scoped**

Do not share sub-org token warehouses, document ownership, or appointment payment records unless they explicitly point to the shared global wallet ledger entry.

- [ ] **Step 5: Run focused tests**

```bash
pnpm --filter @repo/backend test -- tokens payments wallet
```

Expected: pass for touched specs.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src/modules/v1/tokens apps/backend/src/modules/v1/payments apps/backend/src/modules/v1/wallet
git commit -m "feat: share qredits by global profile"
```

---

### Task 4: Staged Backfill And Validation

**Files:**
- Create: `packages/db/src/scripts/backfill-global-capabilities.ts`
- Create: `docs/superpowers/plans/2026-10-06-shared-global-capabilities-backfill.md`

**Interfaces:**
- Produces a dry-run-first backfill script.
- Produces validation queries for migration review.

- [ ] **Step 1: Add dry-run script**

Script must print counts for:

```text
global profiles to receive identity status
global profiles to receive ENP status
wallet rows to merge into global Qredit wallets
conflicting duplicate provider identities
conflicting duplicate same-platform users
```

- [ ] **Step 2: Add guarded write mode**

Require `--apply` and a correct merged DB target before writing. Refuse to run against source DB env vars.

- [ ] **Step 3: Backfill in explicit transaction**

Merge balances by `global_profile_id`, preserving old row ids in ledger metadata.

- [ ] **Step 4: Validate**

Run:

```bash
pnpm -F @repo/db audit:global-capabilities
pnpm -F @repo/db audit:platform-isolation
```

Expected: no high-risk conflicts.

- [ ] **Step 5: Commit**

```bash
git add packages/db/src/scripts/backfill-global-capabilities.ts docs/superpowers/plans/2026-10-06-shared-global-capabilities-backfill.md
git commit -m "chore: add global capability backfill"
```

---

## Self-Review

- Spec coverage: Qredits, ENP capability, and KYC verification are shared through `global_profile_id`; documents and sub-orgs remain isolated.
- Step scan: each task has test, implementation, verification, and commit steps.
- Type consistency: global tables all use `globalProfileId`; platform projections use active `ctx.platformId`.
- Review focus: covers cross-platform capability sync and cross-platform document denial.
- Proportion: plan defines interfaces and checks without spelling out full implementation bodies.
