# Notarization Parity Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish one reconciled notarization contract and one machine-readable web/mobile transition model before any client parity feature is implemented.

**Architecture:** Reconcile only the `origin/dev` changes that the notarization journey consumes, preserving the mobile branch's existing upload, session, signing, delivery, and error-handling work. Then describe client-visible outcomes in a versioned manifest whose generated matrix names the shared contract, server predicate, web owner, mobile owner, refresh trigger, resume target, recovery, and any expiring platform exception for every included transition.

**Tech Stack:** pnpm/Turborepo, TypeScript, Zod/oRPC, NestJS, Drizzle/PostgreSQL, Next.js, Node test runner, Vitest/Jest, Markdown/JSON governance artifacts.

**Spec:** `docs/align-tickets.md` tickets NPF-1 and NPF-2.

## Global Constraints

- Work only on the existing local `mobile` branch. Do not create a branch/worktree, push, or open a pull request.
- Preserve all pre-existing dirty work. Stage only ticket-owned paths/hunks; never stage unrelated user edits.
- Produce exactly one local commit per ticket after all ticket criteria pass: `NPF-1: reconcile notarization contracts and migrations`, then `NPF-2: define notarization transition contract`.
- Do not implement Flutter screens in NPF-1 or NPF-2.
- Treat shared contracts and backend authorization/state as authoritative; do not encode a client guess as a transition predicate.
- Keep integer PHP values and ISO timestamps. Do not introduce floating-point money or locale-derived server dates.
- Apply the CTC migrations without rewriting or deleting historical rows.
- Do not ship the browser-local rating helper as parity. The server-backed rating replacement remains NPR-6.
- Do not import consultation-only Find a Notary UI. It is explicitly excluded by the spec.
- Every changed contract/backend/web file receives focused tests plus package typecheck; each ticket receives a clean final validation pass before its local commit.
- Update `docs/governance/notarization-parity-execution-log.md` with PASS/PARTIAL/BLOCKED/FAIL, files, validation, and commit SHA after each ticket.

## Review Focus

1. **Conflicting document classification:** `CreateDocumentReviewRequestSchema.documents[].documentType` is optional/ENP-set while the response comment calls it principal-selected. NPF-1 must settle this as ENP-set at quote time and add a schema regression test.
2. **Legacy CTC rows:** rows created before `quoted_fee_php` and `quote_sent_at` must remain readable, unpayable until quoted, and must not acquire an invented fee.
3. **Payment idempotency:** repeated/interrupted wallet payment must reconcile the existing intent/debit and never debit twice.
4. **KYC accounting:** integrating the current dev prerequisite must remove KYC token charges and grant the signup bonus exactly once without changing the notarization KYC authorization gate.
5. **Unknown states:** the transition manifest must reject duplicate/ownerless rows and require an explicit honest fallback for unknown server states on both clients.

---

## Computed Ticket Sequence

1. `NPF-1` — no dependencies.
2. `NPF-2` — depends on `NPF-1`.
3. `NPR-1` — depends on `NPF-2` and existing `DOC-1`/`REQ-1`.
4. `NPR-2` — depends on `NPR-1`.
5. `NPR-3` — depends on `NPR-2` and existing `VID-1`.
6. `NPR-4` — depends on `NPR-3` and existing `VID-2`/`SGN`.
7. `NPR-5` — depends on `NPR-4` and existing `DEL-1`/`NOT-1`.
8. `NPR-6` — depends on `NPR-3`, `NPR-5`, and `NPF-1`; all are complete by this point.
9. `NPQ-1` — depends on `NPF-1`, `NPF-2`, and `NPR-1..6`.

This exactly matches `docs/align-tickets.md` §5. There is no dependency/build-order discrepancy.

## Current Branch Reconciliation Classification

Baseline: `origin/mobile` `dca926c4e`, `origin/dev` `b7b1a0bc0`, merge base `c5d07fe7a`; dev has 18 unique commits including six merge commits.

Read-only preflight on 2026-09-21 found 39 planned NPF-1 paths, 33 dirty worktree paths, and **zero overlap**. The raw tip-to-tip diff across the planned tracked paths is 909 insertions and 1,023 deletions, including large whole-file differences in `packages/db/src/schema.ts`, `packages/contracts/src/index.ts`, `apps/backend/src/modules/v1/tokens/tokens.service.ts`, and `apps/backend/src/modules/v1/appointments/appointments.service.ts`. Therefore NPF-1 must port behavior by focused hunk/semantic comparison; copying dev versions wholesale is prohibited.

| Dev change                                                                                  | NPF-1 disposition                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `68879ca71` scheduling/time-zone/error handling                                             | Integrate the notarization-relevant contract, backend, and principal-upload behavior; preserve mobile session scheduling fixes.                                  |
| `443c9e390`, `0ee35ef42`, `c4fc49c0a` CTC quote/wallet flow                                 | Integrate contracts, DB schema/migration, backend quote/payment/wallet logic, and required web CTC quote/payment surfaces.                                       |
| `c507f0f95`, `2b5f96181` browser-local rating                                               | Record as superseded by NPR-6's server-backed rating; do not establish `localStorage` as shared state.                                                           |
| `2ac14c8fa` consultation-oriented Find a Notary changes                                     | Exclude with the ticket's explicit consultation-only rationale.                                                                                                  |
| `252102e87`, `c2137c0bf`, `21ef37424`, `bac97d828`, `b7b1a0bc0` KYC accounting/signup bonus | Integrate as a shared KYC prerequisite so the notarization gate does not reintroduce removed charges; retain exactly-once bonus behavior and migration coverage. |
| Six merge commits                                                                           | Record as topology only; no independent patch beyond their non-merge children.                                                                                   |

---

### Task 1: NPF-1 — Freeze the integration ledger and failing regression tests

**Files:**

- Create: `docs/governance/notarization-parity-integration-ledger.md`
- Create: `docs/governance/notarization-parity-execution-log.md`
- Modify: `packages/contracts/src/modules/v1/document-review-requests/document-review-requests.schema.test.ts`
- Create: `packages/contracts/src/modules/v1/signed/signed.schema.test.ts`
- Create: `apps/backend/src/modules/v1/signed/ctc-payment.service.spec.ts`
- Modify: `apps/backend/src/modules/v1/onboarding/onboarding.service.spec.ts`
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.bootstrap.spec.ts`
- Create or modify: `apps/backend/src/modules/v1/tokens/tokens.signup-bonus.spec.ts`

**Interfaces:**

- Consumes: current `origin/dev`/`origin/mobile` commit graph and existing Zod/oRPC service contracts.
- Produces: an immutable reconciliation ledger and red tests for document classification, legacy/quoted CTC status, one-debit wallet payment, and exactly-once KYC signup bonus.

- [ ] **Step 1: Re-fetch and record the exact branch graph**

Run:

```bash
git fetch origin dev mobile --prune
git rev-parse origin/dev origin/mobile
git merge-base origin/dev origin/mobile
git rev-list --left-right --count origin/dev...origin/mobile
git log --format='%H%x09%P%x09%s' origin/mobile..origin/dev --reverse
```

Write every unique commit to the integration ledger with one disposition from the table above, affected paths, conflict notes, and final implementation/test evidence columns. If the tips changed, update the baseline in both the ledger and `docs/align-tickets.md` before proceeding.

- [ ] **Step 2: Record the dirty-work boundary**

Run `git status --short` and copy the pre-existing paths to the ledger under “Protected pre-existing work.” Record that NPF-1 may not stage those paths unless its own new hunks can be isolated. This is the recovery reference for every later ticket.

- [ ] **Step 3: Write the document-classification regression test**

Add a schema test proving a notarization request with one document containing only `fileObjectId` and `displayName` parses successfully, while an empty notarization document array fails. Also assert an ENP-populated response file may carry `documentType` after quote materialization.

- [ ] **Step 4: Write CTC schema and service regression tests**

Cover:

```text
legacy request: quotedFeePhp=null, quoteSentAt=null, quotePending=true, payment refused
quoted request: positive integer quotedFeePhp, quoteSentAt present, wallet balance/breakdown returned
first wallet payment: one succeeded intent and one wallet debit
repeat/interrupted payment: existing succeeded intent returned, no second debit
wrong owner/refused request: machine-readable refusal, no debit
```

- [ ] **Step 5: Write KYC accounting regression tests**

Prove onboarding and HyperVerge completion do not debit KYC tokens, personal bootstrap grants the configured signup bonus once, and repeated bootstrap/webhook delivery does not grant it twice.

- [ ] **Step 6: Run the red tests**

Run:

```bash
pnpm --filter @repo/contracts exec vitest run src/modules/v1/document-review-requests/document-review-requests.schema.test.ts src/modules/v1/signed/signed.schema.test.ts
pnpm --filter @repo/backend test -- --runInBand src/modules/v1/signed/ctc-payment.service.spec.ts src/modules/v1/onboarding/onboarding.service.spec.ts src/modules/v1/auth-profile/auth-profile.bootstrap.spec.ts src/modules/v1/tokens/tokens.signup-bonus.spec.ts
```

Expected: the new assertions fail for missing unreconciled CTC/KYC behavior or conflicting contract semantics. If they already pass because the mobile branch independently implemented the behavior, record the exact existing implementation in the ledger and keep the regression test.

---

### Task 2: NPF-1 — Reconcile contracts, database, and backend behavior

**Files:**

- Modify: `packages/contracts/src/index.ts`
- Modify: `packages/contracts/src/modules/v1/document-review-requests/document-review-requests.schema.ts`
- Modify: `packages/contracts/src/modules/v1/appointments/appointments.schema.ts`
- Modify: `packages/contracts/src/modules/v1/registry/enb-compliance.schema.ts`
- Modify: `packages/contracts/src/modules/v1/registry/registry.contract.ts`
- Modify: `packages/contracts/src/modules/v1/registry/registry.schema.ts`
- Modify: `packages/contracts/src/modules/v1/signed/signed.contract.ts`
- Modify: `packages/contracts/src/modules/v1/signed/signed.schema.ts`
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/20260921150000_ctc_quoted_fee/migration.sql`
- Create: current dev KYC-accounting migration under `packages/db/src/migrations/20260921160000_forgive_profile_kyc_token_charges/migration.sql`
- Modify: `apps/backend/src/modules/v1/appointments/appointments.service.ts`
- Modify: `apps/backend/src/modules/v1/appointments/lib/enp-open-slots.ts`
- Modify: `apps/backend/src/modules/v1/google-calendar/google-calendar.service.ts`
- Modify: `apps/backend/src/modules/v1/registry/registry.controller.ts`
- Modify: `apps/backend/src/modules/v1/registry/registry.service.ts`
- Modify: `apps/backend/src/modules/v1/signed/ctc-payment.service.ts`
- Modify: `apps/backend/src/modules/v1/signed/signed.controller.ts`
- Modify: `apps/backend/src/modules/v1/signed/signed.module.ts`
- Modify: `apps/backend/src/modules/v1/signed/signed.service.ts`
- Modify: `apps/backend/src/modules/v1/wallet/wallet.service.ts`
- Modify: `apps/backend/src/modules/v1/auth-profile/auth-profile.service.ts`
- Modify: `apps/backend/src/modules/v1/onboarding/hyperverge-webhook.service.ts`
- Modify: `apps/backend/src/modules/v1/onboarding/onboarding.module.ts`
- Modify: `apps/backend/src/modules/v1/onboarding/onboarding.service.ts`
- Modify: `apps/backend/src/modules/v1/tokens/tokens.service.ts`

**Interfaces:**

- Consumes: Drizzle tables for ENB access requests, payment intents, wallets, profiles, and tokens.
- Produces: authoritative ENP-set document classification; quoted CTC fields and quote route; CTC wallet status/debit result; current scheduling semantics; charge-free KYC with exactly-once signup bonus.

- [ ] **Step 1: Reconcile the contract surface**

Use `origin/dev` as the source for CTC quote/payment fields and routes, but rewrite the conflicting review-file comments so both create and response contracts state: the client may omit `documents[].documentType`; the ENP supplies it when sending the quote. Preserve existing mobile-branch contract additions not contradicted by dev.

- [ ] **Step 2: Reconcile DB schema and migrations**

Add nullable `quoted_fee_php` and `quote_sent_at` to the CTC/ENB request storage exactly as the dev migration does. Add the KYC forgiveness/signup-bonus migration without editing existing migrations. Verify old rows remain valid with null quote fields and that the KYC data migration is idempotent.

- [ ] **Step 3: Reconcile scheduling behavior**

Port the dev time-zone resolution and error handling in appointment/open-slot/calendar services. Keep the mobile branch's newer shared/split REN and IEN scheduling behavior; use focused three-way comparison rather than replacing whole files.

- [ ] **Step 4: Reconcile CTC quote/payment services**

Port server-authoritative quote fields, quote permission checks, payment status, wallet affordability, and debit/idempotency behavior. Keep ownership checks at the service boundary and return typed/machine-readable errors through the existing oRPC mapping.

- [ ] **Step 5: Reconcile KYC accounting**

Remove KYC token purchases/debits from onboarding/webhook paths, wire the personal signup bonus at bootstrap, and preserve the existing KYC verification gate. Do not modify unrelated token purchase or meeting-fee behavior.

- [ ] **Step 6: Run focused regression tests**

Run the tests from Task 1 plus:

```bash
pnpm --filter @repo/backend test -- --runInBand src/modules/v1/appointments/lib/enp-open-slots.spec.ts src/modules/v1/appointments/lib/booking-quote-payment.spec.ts src/modules/v1/registry/registry-enb-access.spec.ts
pnpm --filter @repo/contracts test
```

Expected: all pass with no skipped new scenarios.

---

### Task 3: NPF-1 — Reconcile required web dependency surfaces

**Files:**

- Modify: `apps/web/features/document-review/components/principal-upload-document-form.tsx`
- Modify: `apps/web/features/document-review/components/guest-upload-document-form.tsx`
- Modify: `apps/web/features/document-review/components/upload-document-dialog.tsx`
- Modify: `apps/web/features/document-review/components/upload-mode-section.tsx`
- Modify: `apps/web/features/document-review/lib/constants.ts`
- Modify: `apps/web/features/registry/api/registry.hooks.ts`
- Modify: `apps/web/features/registry/components/enb-access-requests-panel.tsx`
- Modify: `apps/web/features/registry/components/registry-content.tsx`
- Create: `apps/web/features/registry/components/registry-ctc-requests-section.tsx`
- Create: `apps/web/features/registry/components/send-ctc-quote-dialog.tsx`
- Modify: `apps/web/features/signed/api/signed.hooks.ts`
- Modify: `apps/web/features/signed/components/ctc-payment-panel.tsx`
- Modify: `apps/web/features/signed/components/signed-document-actions.tsx`
- Test: existing document-review tests plus new focused CTC component tests beside the changed components.

**Interfaces:**

- Consumes: reconciled shared CTC/review contracts from Task 2.
- Produces: the web capability baseline that mobile tickets will match: correct principal modes/recording, ENP CTC quote, client wallet payment/status, and no browser-local rating claim.

- [ ] **Step 1: Add failing web tests**

Test that principal notarization offers only Remote and In-person, submits no client document type, carries recording preference, and reports scheduling errors without losing input. Add CTC tests for awaiting quote, payment due, insufficient wallet, successful wallet debit, and paid-awaiting-grant.

- [ ] **Step 2: Reconcile web document-review behavior**

Port only the dev scheduling/time-zone and principal-mode changes required by the notarization flow. Keep Hybrid hidden and consultation-only behavior excluded from parity ownership.

- [ ] **Step 3: Reconcile web CTC dependency surfaces**

Port the ENP quote UI/hooks needed to drive the client state and the client wallet panel/actions needed to consume it. Do not port sample-ended-session data as authority.

- [ ] **Step 4: Keep ratings deferred**

Record `c507f0f95`/`2b5f96181` as superseded in the ledger. Do not add `client-notary-ratings.ts` or a localStorage-only rating dialog during NPF-1.

- [ ] **Step 5: Run web tests**

Run:

```bash
pnpm --filter @repo/web exec vitest run features/document-review features/registry features/signed
pnpm --filter @repo/web typecheck
```

Expected: focused suites and typecheck pass without console warnings from touched components.

---

### Task 4: NPF-1 — Migration, package, and ticket proof

**Files:**

- Modify: `docs/governance/notarization-parity-integration-ledger.md`
- Modify: `docs/governance/notarization-parity-execution-log.md`
- Include as specification: `docs/align-tickets.md`
- Include as plan evidence: `docs/superpowers/plans/2026-09-21-notarization-parity-foundation.md`

**Interfaces:**

- Consumes: all reconciled NPF-1 changes.
- Produces: a locally committed, evidence-backed foundation for NPF-2.

- [ ] **Step 1: Verify migrations on an isolated disposable database**

Use the repository's disposable DB guard, apply migrations through `pnpm --filter @repo/db migrate`, and query one pre-quote legacy row plus one quoted row. Record the disposable database identifier and sanitized results; never point migration verification at an unverified persistent database.

- [ ] **Step 2: Run package gates**

Run:

```bash
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/contracts test
pnpm --filter @repo/db typecheck
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/web typecheck
pnpm --filter @repo/backend test -- --runInBand
pnpm --filter @repo/web test
```

Any failure in a touched area blocks NPF-1. Pre-existing unrelated failures must be reproduced against the pre-ticket state and recorded; they do not waive focused ticket failures.

- [ ] **Step 3: Complete the ledger and execution log**

For every unique dev commit, record Integrated, Superseded, Shared prerequisite, or Excluded, plus files/tests. Mark each NPF-1 acceptance criterion PASS with evidence; otherwise mark PARTIAL/BLOCKED/FAIL and stop.

- [ ] **Step 4: Stage only NPF-1 work and inspect it**

Use path-scoped `git add` and `git add -p` where a file contains protected pre-existing hunks. Verify with:

```bash
git diff --staged --stat
git diff --staged
```

The staged patch must contain no protected user edits.

- [ ] **Step 5: Commit locally**

```bash
git commit -m "NPF-1: reconcile notarization contracts and migrations"
git log -1 --oneline
```

Record the full commit SHA in the execution log. Do not push.

---

### Task 5: NPF-2 — Define the machine-readable transition model

**Files:**

- Create: `docs/governance/notarization-parity-manifest.json`
- Create: `scripts/governance/notarization-parity-manifest.mjs`
- Create: `scripts/governance/notarization-parity-manifest.test.mjs`
- Create: `scripts/governance/build-notarization-parity-matrix.mjs`
- Create: `docs/governance/notarization-parity-state-matrix.md`
- Modify: `package.json`
- Modify: `docs/governance/notarization-parity-execution-log.md`

**Interfaces:**

- Consumes: reconciled NPF-1 contract/status vocabulary.
- Produces:

```typescript
type ParityTransition = {
	id: string
	domain:
		| "review"
		| "offer"
		| "payment"
		| "appointment"
		| "session"
		| "signing"
		| "delivery"
		| "ctc"
		| "void"
		| "rating"
	serverStates: string[]
	clientState: string
	serverPredicate: string
	allowedActions: string[]
	blockedActions: string[]
	webOwner: string
	mobileOwner: string
	refreshTriggers: string[]
	resumeTarget: string
	recovery: string
	platformException: null | { surface: "web" | "mobile"; reason: string; expiresOn: string }
}
```

- [ ] **Step 1: Write failing manifest validator tests**

Test rejection of duplicate IDs, empty server predicates, missing web/mobile owners, ownerless allowed actions, invalid exception surface/date, missing unknown-state fallbacks, and refresh events without resume targets. Test that multiple routes may share one outcome.

- [ ] **Step 2: Implement the validator and generator**

The validator reads JSON without executing application code, emits all failures in one run, and exits non-zero on any invariant violation. The generator renders a deterministic Markdown matrix grouped in journey order and refuses to overwrite output when validation fails.

- [ ] **Step 3: Populate the authoritative manifest**

Inventory and map:

```text
review: open, pending, quote_sent, approved, rejected, declined, cancelled
offer: none, active, accepted, withdrawn, expired
payment: not_required, pending, requires_action, processing, succeeded, failed, cancelled, unknown
appointment: awaiting_action, scheduled/confirmed, in_session, ended, declined, cancelled, client_no_show
session: blocked_liveness, blocked_location, waiting_enp, joinable, connected, reconnecting, ended, refused
signing: not_started, ready, provider_open, signed, cancelled, expired, refused, provider_mismatch
delivery: processing, original_only, sealed_ready, scan_blocked, refused, voided, unavailable
ctc: eligible, awaiting_quote, payment_due, paid_awaiting_grant, granted, refused
void: eligible, pending, voided
rating: eligible, submitted
unknown: honest unavailable/refresh fallbacks for every domain
```

Each row names the actual contract/service predicate and source owners, not a UI label guess. Include marketplace, direct ENP, firm restriction, shared/split REN child routing, pure IEN routing, realtime invalidation, notification resume, and account-switch purge.

- [ ] **Step 4: Add package scripts and generate the matrix**

Add:

```json
{
	"parity:validate": "node scripts/governance/notarization-parity-manifest.mjs",
	"parity:matrix": "node scripts/governance/build-notarization-parity-matrix.mjs",
	"parity:test": "node --test scripts/governance/notarization-parity-manifest.test.mjs"
}
```

Run `pnpm parity:matrix` and verify the generated Markdown is deterministic by running it twice and confirming no diff.

- [ ] **Step 5: Prove all NPF-2 criteria**

Run:

```bash
pnpm parity:test
pnpm parity:validate
pnpm parity:matrix
parity_matrix_snapshot=$(mktemp)
cp docs/governance/notarization-parity-state-matrix.md "$parity_matrix_snapshot"
pnpm parity:matrix
diff -u "$parity_matrix_snapshot" docs/governance/notarization-parity-state-matrix.md
rm "$parity_matrix_snapshot"
pnpm gov:test
```

Manually inspect every manifest row for one shared predicate, both owners, actions, refresh trigger, resume target, and recovery. Verify each unknown fallback is unavailable/refresh, never success.

- [ ] **Step 6: Log, stage, and commit locally**

Mark NPF-2 PASS only if every included status/action has one owner and no contradictory transition. Stage only NPF-2 paths, inspect the staged patch, then run:

```bash
git commit -m "NPF-2: define notarization transition contract"
git log -1 --oneline
```

Record the full commit SHA in the execution log. Do not push.

---

## Foundation Review Checkpoint

Stop after this plan is presented. Do not implement or commit NPF-1/NPF-2 until the user confirms the foundation approach. After confirmation, execute NPF-1 fully, report its running-log entry and local commit, then execute NPF-2 fully. Only after both foundation commits pass should the implementation plans for Wave 1 (`NPR-1..3`), Wave 2 (`NPR-4..6`), and Wave 3 (`NPQ-1`) be finalized against the actual interfaces produced here.
