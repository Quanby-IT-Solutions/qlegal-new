# Canonical User Name and DocOnChain Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give each account one canonical structured name, keep client/ENP names synchronized projections, and prevent malformed HyperVerge or legacy `users.name` values from being used for DocOnChain membership and notarial seals.

**Architecture:** Add a one-to-one `user_identity_names` table as the application-owned source of truth because Better Auth owns the `users` table. Store structured given, middle, family, and suffix names there, with provenance and timestamps. Keep `users.name` as a compatibility display projection, keep client/ENP name columns as workspace projections, and never automatically replace the canonical name with raw HyperVerge OCR. DocOnChain uses the canonical structured name, with the ENP workspace name taking precedence where a notarial identity is required; `enp_profiles.seal_display_name` remains the explicit seal override.

**Tech Stack:** NestJS, Drizzle ORM, PostgreSQL, oRPC/Zod, Next.js, React Query, Jest, Vitest.

**Spec:** This plan is based on the name-source and DocOnChain requirements discussed with the user; no separate specification file exists.

## Global Constraints

- Do not modify Better Auth-managed table definitions beyond compatibility writes to the existing `users.name` column.
- Do not use `users.name` as the primary source for new name behavior.
- Do not automatically overwrite a user-entered canonical name with HyperVerge OCR.
- Preserve raw HyperVerge evidence and distinguish it from the account’s canonical name.
- Keep `client_profiles` and `enp_profiles` as workspace records; synchronize their names from the canonical identity when the account name is edited.
- Keep `enp_profiles.sealDisplayName` as an explicit notarial seal override.
- Name resolution must be pure and must not write to the database during reads.
- Database commands require explicit branch/database-target identification; use the repository’s MT guard commands when the branch is an MT schema branch.
- Use expand/migrate/contract for any schema change; the first migration must be additive and blue-compatible.

## Review Focus

- A user with both client and ENP profiles must not receive two different canonical names after editing one name.
- A single-name, compound-surname, suffix, or non-Western name must not be corrupted by whitespace splitting.
- HyperVerge OCR with reversed or incomplete name components must remain evidence and must not silently overwrite the canonical name.
- An ENP’s seal must use `sealDisplayName` when set and a structured ENP/canonical fallback otherwise; it must never parse `users.name` as the first choice.
- Existing legacy users with no canonical row must receive a deterministic backfill without destructive changes.

### Task 1: Define the canonical name model and pure name utilities

**Files:**
- Create: `apps/backend/src/modules/v1/auth-profile/lib/canonical-user-name.ts`
- Test: `apps/backend/src/modules/v1/auth-profile/lib/canonical-user-name.spec.ts`
- Modify: `packages/contracts/src/modules/v1/auth-profile/auth-profile.schema.ts`

**Interfaces:**
- `type CanonicalUserName = { firstName: string; middleName: string; lastName: string; suffix: string | null }`
- `composeCanonicalDisplayName(name: CanonicalUserName): string`
- `normalizeCanonicalUserName(input: Partial<CanonicalUserName>): CanonicalUserName`
- `canonicalNameFromProfile(row): CanonicalUserName`
- `canonicalNameToDocOnchainParts(name): { firstName: string; lastName: string }`

- [ ] **Step 1: Write failing utility tests**

  Cover normal names, one-name input, compound surnames, suffixes, repeated whitespace, punctuation allowed by the existing name validation, and empty optional middle/suffix values. Assert that normalization does not move the last token into `lastName` unless the caller explicitly supplied structured fields.

- [ ] **Step 2: Run the focused backend test and confirm failure**

  Run:

  ```bash
  pnpm --filter @repo/backend test -- --runInBand src/modules/v1/auth-profile/lib/canonical-user-name.spec.ts
  ```

  Expected: FAIL because the utility does not exist yet.

- [ ] **Step 3: Implement the pure utility**

  Treat structured fields as authoritative. Keep legacy full-name parsing in a separately named compatibility helper so new code cannot accidentally use it as the canonical path. Preserve suffixes and do not invent a last name for a single-name identity except where a legacy database column requires a non-empty value.

- [ ] **Step 4: Extend the contract types**

  Add `suffix` to the editable/profile name shape only if the existing API does not already expose it. Keep API compatibility for clients that omit it.

- [ ] **Step 5: Run the focused test**

  Expected: all utility tests pass.

### Task 2: Add the application-owned canonical identity table

**Files:**
- Modify: `packages/db/src/schema.ts` near the user/profile identity tables
- Create: generated migration under `packages/db/src/migrations/`
- Test: `packages/db/src/schema` validation or backend migration/schema smoke test, following the existing repository pattern

**Interfaces:**
- Add `userIdentityNames` with one row per user:
  - `userId` primary key and foreign key to `users.id` with `onDelete: cascade`;
  - `firstName`, `middleName`, `lastName`, `suffix`;
  - `source: "legacy_migrated" | "user_entered" | "admin_corrected"`;
  - `createdAt`, `updatedAt`.
- Export the table through the existing Drizzle schema object.

- [ ] **Step 1: Add the additive Drizzle schema definition**

  Do not alter or rename existing name columns. Keep the new fields nullable only where necessary for legacy migration; enforce non-empty `firstName` and `lastName` after the backfill/validation strategy is finalized.

- [ ] **Step 2: Generate the migration without applying it**

  Before any database command, identify the branch and approved target database. On the matching MT branch, run:

  ```bash
  pnpm db:assert:schema-target
  pnpm db:generate:tenant
  ```

  Otherwise use the repository’s normal generation command only after confirming the target. Review the SQL and ensure it contains only additive table/constraint/index operations.

- [ ] **Step 3: Add schema tests/typecheck coverage**

  Verify the table is exported, the inferred insert/select types contain the expected fields, and the migration does not modify Better Auth tables.

- [ ] **Step 4: Commit the schema-only change**

  ```bash
  git add packages/db/src/schema.ts packages/db/src/migrations
  git commit -m "feat: add canonical user identity names"
  ```

### Task 3: Create the audited legacy backfill and projection rules

**Files:**
- Create: `apps/backend/src/modules/v1/auth-profile/lib/backfill-canonical-user-names.ts`
- Test: `apps/backend/src/modules/v1/auth-profile/lib/backfill-canonical-user-names.spec.ts`
- Optional documentation: `docs/superpowers/plans/2026-10-21-canonical-user-name-and-doconchain-identity.md`

**Interfaces:**
- `chooseLegacyCanonicalName(input): { name: CanonicalUserName; source: "legacy_migrated" }`
- Backfill priority:
  1. verified ENP structured name;
  2. verified client structured name;
  3. non-empty ENP structured name;
  4. non-empty client structured name;
  5. compatibility parse of `users.name`.
- The backfill must be idempotent and must not overwrite an existing canonical row.

- [ ] **Step 1: Write tests for source priority and malformed legacy names**

  Cover both profiles, ENP/client disagreement, verified versus unverified profile status, missing profiles, single-token `users.name`, and compound names. Assert that an existing canonical row is preserved.

- [ ] **Step 2: Implement the pure selection function**

  Keep database access out of the selection function. Return the selected source so the operational job can report which records were migrated and which require manual review.

- [ ] **Step 3: Implement the one-time backfill operation**

  Run inserts in batches, use `onConflictDoNothing`, emit counts by source, and write an audit/log record for ambiguous cases. Do not run it during application startup and do not use a source/original database as a write target.

- [ ] **Step 4: Run the backfill tests**

  Expected: deterministic, idempotent results for every source combination.

### Task 4: Make profile editing update canonical identity and projections atomically

**Files:**
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts:updateProfile`
- Modify: `packages/contracts/src/modules/v1/auth-profile/auth-profile.schema.ts`
- Test: `apps/backend/src/modules/v1/auth-profile/auth-profile.update-profile.spec.ts` or the existing update-profile test file

**Interfaces:**
- Accept structured `firstName`, `middleName`, `lastName`, and `suffix` as the editable name input.
- Add an internal `saveCanonicalUserName(userId, name, source)` operation that updates:
  - `user_identity_names`;
  - `users.name` as a compatibility display value;
  - existing `enp_profiles` name fields;
  - existing `client_profiles` name fields.
- Execute all related updates in one database transaction.

- [ ] **Step 1: Add failing update tests**

  Assert that editing a name updates the canonical row, `users.name`, both profile projections, and suffix handling. Assert that partial structured edits preserve omitted fields and that an edit does not change identity verification status or HyperVerge evidence.

- [ ] **Step 2: Implement canonical save and projection synchronization**

  Stop deriving structured names from the old `users.name` when canonical data exists. Use the legacy splitter only for users who have no canonical row. Preserve existing unrelated profile fields and timestamps.

- [ ] **Step 3: Add an audit event for name changes**

  Record actor, old structured name, new structured name, source, and affected projections. Do not store raw credentials or HyperVerge secrets in the event payload.

- [ ] **Step 4: Run focused backend tests and typecheck**

  ```bash
  pnpm --filter @repo/backend test -- --runInBand src/modules/v1/auth-profile/auth-profile.update-profile.spec.ts
  pnpm --filter @repo/backend typecheck
  ```

### Task 5: Separate HyperVerge evidence from canonical name updates

**Files:**
- Modify: `apps/backend/src/modules/v1/onboarding/onboarding.service.ts`
- Modify: HyperVerge webhook/result handlers that currently write OCR-derived names
- Create or modify tests beside the affected webhook/callback services

**Interfaces:**
- Add a pure mapper for HyperVerge name evidence that preserves the raw extracted components and confidence/availability information.
- HyperVerge success may populate profile fields only through the existing explicit identity workflow, but it must not overwrite `user_identity_names` automatically.
- If the UI offers “use verified name,” that action must call the canonical name update path with an explicit `user_entered` or `admin_corrected` source and audit event.

- [ ] **Step 1: Locate and test every OCR-to-name write path**

  Add regression tests for reversed first/last names, missing last names, and names containing multiple family-name tokens. Assert canonical identity remains unchanged unless explicit confirmation is provided.

- [ ] **Step 2: Implement evidence-only handling**

  Preserve the HyperVerge result in the transaction/raw result record and keep the canonical identity untouched by webhook or SDK callback processing.

- [ ] **Step 3: Verify identity status behavior**

  Confirm that separating names does not accidentally reset `identityStatus`, `identityVerifiedAt`, dedupe state, or linked transaction IDs.

### Task 6: Use canonical structured names in profile responses and account UI

**Files:**
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts:getProfile`
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts:getBootstrap`
- Modify: `apps/web/features/dashboard/api/dashboard.hooks.ts` only if cache updates need to carry the new fields
- Test: existing auth-profile get-profile/bootstrap tests and relevant web profile tests

**Interfaces:**
- Add a read-only `resolveCanonicalUserName(userId)` helper that returns the canonical row or a deterministic legacy fallback.
- `/profile/me` and `/profile/bootstrap` must return the same account-level `name`, `firstName`, `middleName`, `lastName`, and suffix values.
- Role-specific fields remain role-specific; identity name fields must not depend on whether the user currently enters as client or ENP.

- [ ] **Step 1: Add mismatch regression tests**

  Cover an ENP with an older client name, a client with an older ENP name, no canonical row, and a canonical row differing from `users.name`. Assert `/profile/me` and bootstrap agree.

- [ ] **Step 2: Implement read-only canonical resolution**

  Do not repair or synchronize rows from `getProfile` or `getBootstrap`. Missing canonical rows may use fallback data for the response, but creation/backfill remains a separate operation.

- [ ] **Step 3: Update frontend cache tests**

  Ensure a successful name edit updates both profile and bootstrap query caches or invalidates both keys, preventing stale navigation names.

### Task 7: Correct DocOnChain membership and notarial seal name resolution

**Files:**
- Create: `apps/backend/src/modules/v1/auth-profile/lib/resolve-doconchain-name.ts`
- Test: `apps/backend/src/modules/v1/auth-profile/lib/resolve-doconchain-name.spec.ts`
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts`
- Modify: any DocOnChain signer/seal builder that reads `users.name`

**Interfaces:**
- `resolveDoconchainName(input): { firstName: string; lastName: string }`
- Priority for DocOnChain account membership:
  1. ENP structured name when an ENP exists;
  2. canonical user identity name;
  3. client structured name;
  4. legacy parsed `users.name` as the final fallback.
- `resolveSealName(enp, canonical): string` returns `enp.sealDisplayName` when non-empty, otherwise a formatted structured ENP/canonical name.

- [ ] **Step 1: Write failing resolver tests**

  Cover malformed `users.name`, full ENP name, client-first/ENP-later accounts, explicit seal override, empty seal override, suffixes, and compound surnames.

- [ ] **Step 2: Replace `splitDisplayName(user.name)` in DocOnChain auto-join**

  Load the canonical/ENP/client structured values before calling the adapter. Keep membership cooldown/coalescing behavior unchanged.

- [ ] **Step 3: Replace seal fallback logic**

  Ensure generated notarial seals use the explicit override first and never use `users.name` when structured ENP data is available.

- [ ] **Step 4: Run DocOnChain and seal tests**

  Expected: adapter payloads contain the correct first and last names for all tested account states.

### Task 8: Audit remaining `users.name` consumers and roll out safely

**Files:**
- Modify: consumers identified by the audit, prioritizing DocOnChain, signing, appointments, notifications, and account navigation
- Create: `docs/superpowers/plans/2026-10-21-canonical-user-name-and-doconchain-identity.md` updates if rollout findings change the plan

- [ ] **Step 1: Inventory remaining reads**

  Run:

  ```bash
  rg -n "users\.name|userRow\.name|user\.name|splitDisplayName" apps packages
  ```

  Classify each use as account display, legal identity, signer/seal identity, search/indexing, or legacy compatibility. Replace only identity-sensitive consumers in this feature; leave unrelated labels on the compatibility projection until separately reviewed.

- [ ] **Step 2: Run relevant checks**

  ```bash
  pnpm --filter @repo/backend test -- --runInBand auth-profile onboarding
  pnpm --filter @repo/web test -- features/dashboard features/kyc
  pnpm typecheck
  git diff --check
  ```

- [ ] **Step 3: Review generated SQL and apply to the approved target**

  Confirm branch/database pairing before applying anything. For an MT branch, run the required guarded commands, review the migration, apply it to the matching MT database, and validate row counts and duplicate/missing canonical identities. Never point an application or migration at a source/original database.

- [ ] **Step 4: Deploy in compatibility order**

  Apply the additive table migration, deploy code that reads canonical names with legacy fallback, run the audited backfill, then enable user editing and DocOnChain/seal resolution. Keep the old `users.name` projection populated until all critical consumers have migrated.

- [ ] **Step 5: Verify affected accounts**

  Confirm `/profile/me`, bootstrap, profile editing, DocOnChain membership payloads, and generated notarial seals all use the expected name. Verify that HyperVerge callbacks do not silently revert the user’s chosen canonical name.
