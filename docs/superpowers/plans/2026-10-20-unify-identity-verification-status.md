# Unify Identity Verification Status Resolution Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Prevent users whose ENP identity is already verified from seeing a client-profile “Not started” status or receiving the misleading “verification is being reviewed” conflict when starting HyperVerge again.

**Architecture:** Keep `client_profiles` and `enp_profiles` as separate workspace records, but centralize the user-level identity decision used by the verification UI and onboarding start guard. A verified identity on either profile takes precedence; only when neither profile is verified should a linked pending HyperVerge transaction block a new attempt. Do not copy or overwrite profile rows during ordinary reads.

**Tech Stack:** NestJS, Drizzle ORM, TypeScript, oRPC, Next.js, React Query, Vitest.

**Spec:** Diagnosis from the current implementation: `startHypervergeAttempt()` checks `enp ?? client`, while profile serialization can expose `client_profiles.identity_status` for users still treated as clients. The affected code is in `apps/backend/src/modules/v1/onboarding/onboarding.service.ts`, `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts`, and `apps/web/features/kyc/components/terms-identity-verification-section.tsx`.

## Global Constraints

- Do not merge or delete the client and ENP profile tables.
- Do not treat a HyperVerge dashboard count as application state; use the locally linked `latestHypervergeTxnId` and transaction status.
- Preserve the existing security rule that role-specific actions may require the corresponding workspace profile where that distinction is intentional.
- Do not run database commands unless the current branch and approved database target are explicitly identified.
- Keep identity status resolution free of writes; repair/backfill, if needed, must be a separate audited operation.

## Review Focus

- ENP verified + client unverified: UI and onboarding start must treat identity as verified; add the regression test in the resolver and onboarding service tests.
- Client verified + ENP unverified: preserve the existing platform-entry behavior; add the resolver test.
- Neither profile verified, linked transaction pending/needs review: retain the review-blocking behavior; add the onboarding service test.
- Stale or unrelated HyperVerge transaction: do not block solely because a dashboard transaction exists; add a test for missing/mismatched local linkage.
- Both profiles have conflicting non-verified states: use deterministic precedence and document it; add resolver tests for pending/rejected/unverified combinations.

### Task 1: Define a shared effective identity-status resolver

**Files:**
- Create: `apps/backend/src/modules/v1/auth-profile/lib/resolve-effective-identity-status.ts`
- Test: `apps/backend/src/modules/v1/auth-profile/lib/resolve-effective-identity-status.spec.ts`

**Interfaces:**
- Consumes profile snapshots containing `identityStatus`, `identityVerifiedAt`, and `latestHypervergeTxnId`.
- Produces `resolveEffectiveIdentityStatus(input): { status: "unverified" | "pending" | "verified" | "failed"; source: "enp" | "client" | null }`.

- [ ] **Step 1: Write the failing resolver tests**

  Cover these exact cases:

  - ENP `verified` + client `unverified` → `verified`, source `enp`.
  - ENP `unverified` + client `verified` → `verified`, source `client`.
  - No verified profile and either profile `pending` → `pending`.
  - No verified or pending profile and either profile `failed` → `failed`.
  - Both profiles absent/unverified → `unverified`, source `null`.

- [ ] **Step 2: Run the focused resolver test and confirm it fails**

  Run:

  ```bash
  pnpm --filter @repo/backend exec vitest run src/modules/v1/auth-profile/lib/resolve-effective-identity-status.spec.ts
  ```

  Expected: FAIL because the resolver does not exist yet.

- [ ] **Step 3: Implement the resolver**

  Use explicit precedence: `verified` first, then `pending`, then `failed`, then `unverified`. Prefer ENP when both profiles have the same selected status. Keep this function pure and framework-independent.

- [ ] **Step 4: Run the focused resolver test**

  Expected: all resolver cases pass.

### Task 2: Use the resolver when serializing the authenticated profile

**Files:**
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts` around `getProfile()` and bootstrap profile construction.
- Test: `apps/backend/src/modules/v1/auth-profile/auth-profile.get-profile.spec.ts` or a new focused service test beside the existing profile tests.

**Interfaces:**
- Consumes: `resolveEffectiveIdentityStatus()` from Task 1.
- Produces: `UserProfile.identityStatus` that reflects the effective identity across both workspace profiles.

- [ ] **Step 1: Add failing profile serialization tests**

  Assert that a user with ENP `verified` and client `unverified` receives `identityStatus: "verified"` from both `/profile/me` and the bootstrap path. Also assert that existing client-only and ENP-only cases remain unchanged.

- [ ] **Step 2: Run the profile tests and confirm the mismatch**

  Run the existing auth-profile focused tests plus the new test. Expected: the ENP-verified/client-unverified case currently reports `unverified` in the client-role response.

- [ ] **Step 3: Replace duplicated status selection logic**

  Use the resolver wherever `getProfile()` currently chooses `enpRow.identityStatus` versus `clientRow.identityStatus`. Keep role-specific profile fields unchanged; only replace the exposed identity status and any directly derived identity gate fields that are intended to be user-level.

- [ ] **Step 4: Run the profile tests**

  Expected: all existing and new tests pass.

### Task 3: Make HyperVerge start protection use the same effective identity

**Files:**
- Modify: `apps/backend/src/modules/v1/onboarding/onboarding.service.ts` in `assertNoKycAwaitingDecision()` and `startHypervergeAttempt()`.
- Test: `apps/backend/src/modules/v1/onboarding/onboarding.service.spec.ts`.

**Interfaces:**
- Consumes: `resolveEffectiveIdentityStatus()` from Task 1.
- Produces: consistent start-attempt behavior and specific errors for already-verified versus pending-review users.

- [ ] **Step 1: Add failing onboarding tests**

  Add cases for:

  - ENP verified + client unverified: starting onboarding is rejected with an “already verified” message, not “being reviewed.”
  - Client verified + ENP unverified: same behavior.
  - Neither verified, linked profile pending, linked transaction `needs_review`: existing review conflict remains.
  - HyperVerge transaction exists only in the provider/dashboard or is not linked by `latestHypervergeTxnId`: it does not create the review conflict.

- [ ] **Step 2: Run the onboarding tests and confirm the current failure**

  Run:

  ```bash
  pnpm --filter @repo/backend exec vitest run src/modules/v1/onboarding/onboarding.service.spec.ts
  ```

- [ ] **Step 3: Update the guard order**

  Before checking pending review, load both profiles and resolve effective identity. If the effective status is `verified`, reject with a clear message such as `Your identity is already verified.` If it is not verified, retain the linked-transaction review check, but evaluate the transaction attached to the profile that supplied the pending status.

- [ ] **Step 4: Run onboarding tests and the auth-profile tests**

  Expected: the new mismatch cases pass and existing pending-review behavior is unchanged.

### Task 4: Align frontend status refresh and copy

**Files:**
- Modify: `apps/web/features/kyc/components/terms-identity-verification-section.tsx` only if the backend profile response no longer suffices for the rendered state.
- Modify: `apps/web/features/kyc/hooks/use-hyperverge-sdk.ts` to use the shared profile query result consistently when deciding whether to block a launch.
- Test: `apps/web/features/kyc/components/terms-identity-verification-section.test.tsx` and relevant HyperVerge hook/component tests.

**Interfaces:**
- Consumes: effective `UserProfile.identityStatus` from Task 2 and the specific backend error from Task 3.
- Produces: no “Not started” display for an ENP-verified user and no attempt to launch HyperVerge when the profile is already verified.

- [ ] **Step 1: Add failing UI tests**

  Render the identity section with a profile returned as `verified` while the initial bootstrap status is `unverified`; assert that it shows `Verified` and does not show `Start verification`. Add a test that a backend “already verified” response is displayed without the review-pending wording.

- [ ] **Step 2: Ensure the query cache is refreshed after identity events**

  Confirm the `identity:updated` event and post-SDK refetch update both the profile and bootstrap query caches used by platform-entry screens. Avoid relying only on `initialData`, because React Query may retain a stale cached profile.

- [ ] **Step 3: Run the focused web tests**

  ```bash
  pnpm --filter @repo/web exec vitest run features/kyc/components/terms-identity-verification-section.test.tsx
  ```

  Expected: all identity UI tests pass.

### Task 5: Verify the deployed-data diagnosis and rollout

**Files:**
- No code changes required.
- Optional documentation: `docs/superpowers/plans/2026-10-20-unify-identity-verification-status.md` only if operational checks reveal a deployment/data issue.

- [ ] **Step 1: Inspect the affected account using the approved database target**

  Compare the user ID, effective role, both profile statuses, both `latestHypervergeTxnId` values, and the linked transaction statuses. Use environment variable names only and do not paste credentials or raw URLs.

- [ ] **Step 2: Confirm the running API and web versions**

  Verify that the frontend and backend are from the same deployment/release. A verified ENP row cannot produce the current review-conflict branch if the running backend is using the current source, so a version/database mismatch must be ruled out.

- [ ] **Step 3: Run the full relevant checks**

  ```bash
  pnpm --filter @repo/backend test -- auth-profile onboarding
  pnpm --filter @repo/web test -- features/kyc
  pnpm typecheck
  git diff --check
  ```

  Expected: focused backend/frontend tests, typecheck, and whitespace validation pass.

- [ ] **Step 4: Deploy in compatibility order**

  This is an application-only change with no schema migration. Deploy the backend resolver/guard and frontend profile refresh together, then verify the affected account by loading `/profile/me`, attempting verification once, and confirming that the user sees either `Verified` or a genuinely pending-review state.
