# Notarization Parity Execution Log

Ticket execution follows the dependency order in `docs/align-tickets.md`. Each ticket is implemented, verified, and committed locally before its dependent ticket begins. Nothing is pushed.

## NPF-1 — Reconcile notarization-related dev contracts, services, and migrations

- Status: PASS
- Dependencies: none
- Baseline refreshed: PASS (`origin/dev` `b7b1a0bc0`, `origin/mobile` `dca926c4e`, merge base `c5d07fe7a`)
- Protected-work boundary: PASS (zero overlap with planned NPF-1 paths at start)
- Plan: `docs/superpowers/plans/2026-09-21-notarization-parity-foundation.md`
- Integration ledger: `docs/governance/notarization-parity-integration-ledger.md`
- Red tests: PASS (expected failures observed)
- Contract/backend reconciliation: PASS (32 focused backend tests; 295 contract tests; no changed-file backend diagnostics)
- Required web dependency surfaces: PASS (70 focused web tests; 745 full web tests; web typecheck)
- Migration proof: PASS (both new migrations applied twice to an isolated PostgreSQL 16 database; legacy CTC row remained readable; duplicate succeeded CTC payment rejected)
- Package gates: PASS for changed scope; unrelated baseline failures recorded below
- Manual QA: PASS (desktop and 390 px mobile production-component captures; two fresh independent visual reviews returned PASS)
- Pre-commit review gate: PASS (approved 2026-09-22)
- Local commit: included in the NPF-1 ticket commit

### Running notes

1. The refreshed remote graph exactly matches the ticket audit baseline, so no ticket-baseline amendment is required.
2. The current working tree contains unrelated mobile onboarding/brand work. NPF-1 uses only path-scoped staging and will not touch those paths.
3. Existing mobile-branch document-review contracts already make client `documentType` optional, but the response comment incorrectly attributes classification to the principal. Regression coverage and corrected contract documentation are still required.
4. Red contract run: document request coverage passed; signed CTC coverage failed on missing wallet provider/result fields.
5. Red backend run: CTC quote-pending/wallet operations, KYC charge removal, and signup-bonus invariants failed against the unreconciled implementation. These failures establish the intended behavioral delta.
6. Focused backend reconciliation run: 7 suites / 32 tests passed, covering open-slot fallback, booking quote payment, ENB access, CTC wallet payment, onboarding, bootstrap, and signup bonus.
7. Contract package run: 35 suites / 295 tests passed.
8. Required web surfaces run: 19 suites / 70 tests passed. Web typecheck passed. The existing principal upload already hides Hybrid, omits client document type, sends recording preference, and preserves form state on request errors; consultation-only dev changes remain excluded.
9. Full backend typecheck has no remaining diagnostics in NPF-1 files, but remains red on pre-existing unrelated mobile-branch errors in admin, commission-hearings, DocOnChain webhooks/invites, upload-limit payment, enterprise intake, legal templates, onboarding helpers, and test env mutation. These are recorded as pre-existing package-gate debt rather than waived focused failures.
10. Isolated PostgreSQL proof applied `20260921150000_ctc_quoted_fee` and `20260921160000_forgive_profile_kyc_token_charges` twice. The legacy CTC row retained null quote fields, the quoted row stored `250` and a quote timestamp, KYC debt was forgiven, the three-token signup bonus appeared exactly once, and the partial unique index limited the request to one succeeded CTC payment.
11. The repository-wide migration runner is independently blocked before these migrations by the existing `firm_client_invites` relation duplication in earlier migration history. Direct isolated application proves the new migrations themselves; the older history defect was not modified.
12. Full backend test result: 314 suites / 1,932 tests passed; one unrelated enterprise-prefilled-form fixture fails because its prepared link is expired relative to the current date. All NPF-1 suites pass.
13. Full web test result: 201 suites / 745 tests passed. The two jsdom navigation notices are existing harness output; no tests failed.
14. Browser QA rendered the production CTC components at 1440×1100 and 390×844, covering awaiting quote, payment due, affordable/insufficient wallet states, payment dialog, quote dialog, and invalid whole-peso input. There was no horizontal overflow, console warning/error, or application request failure. The isolated browser teardown aborted one unrelated Google Analytics beacon, recorded separately in the evidence JSON.
15. Visual QA evidence is under `.omo/evidence/npf-1/visual-qa/`. Two fresh independent passes returned `PASS` with no blocking product or evidence finding.
16. Production builds pass: Nest compiled 922 backend files with SWC, and the Next.js production build completed successfully with the expected route manifest.
17. The final cached patch contains 48 NPF-1 files, passes `git diff --cached --check`, adds no unsafe casts or TypeScript suppressions, and stages no protected mobile or screenshot path. The commit is intentionally withheld for the foundational review gate.

## NPF-2 — Define the authoritative web/mobile notarization state and transition contract

- Status: PASS (pending foundational review gate before commit)
- Dependencies: NPF-1 (complete, commit `3406befc2`)
- Manifest: `docs/governance/notarization-parity-manifest.json`
- Generated matrix: `docs/governance/notarization-parity-state-matrix.md` (do not edit by hand)
- Validator: `scripts/governance/notarization-parity-manifest.mjs` (`pnpm gov:parity`)
- Generator: `scripts/governance/build-notarization-parity-matrix.mjs` (`pnpm gov:parity:matrix`)
- Manifest validation: PASS (77 transitions, 42 actions, 22 refresh sources, 3 entry contexts; zero validation issues)
- Governance tests: PASS (`pnpm gov:test` — 22 suites / 96 tests, including the 16 notarization-parity tests)
- Governance assertions: PASS (`pnpm gov:check` — 866 assertions, unchanged)
- Manual/browser QA: not applicable — NPF-2 ships no runtime code. Its out-of-scope line excludes implementing screens and mutations.

### Acceptance criteria evidence

1. **Every status maps to one client-facing state, allowed/blocked actions, refresh trigger, and recovery.** All ten journey domains are inventoried from the shared enums — `DocumentReviewRequestStatusEnum`, `DocumentReviewOfferStatusEnum`, `PaymentIntentStatusEnum`, `AppointmentStatusEnum`, `SessionStatusEnum`, the meeting signer/ENB signing statuses, `RegistryCompletionStatusEnum`, `EnbAccessRequestOutcomeEnum`, and `SignedDocumentVoidRequestStatusEnum` — plus the pre-submission identity, scan, and upload-limit gates. Each row carries `clientState`, `allowedActions`, `blockedActions`, `refreshTriggers`, `resumeTarget`, and `recovery`, and the validator rejects a row missing any of them.
2. **Marketplace, direct-ENP, and firm-restricted entry differences are explicit.** Three `entryContexts` rows record authorization and payload rule separately; the validator fails if any of the three is absent. The marketplace row states the agreed NPF-1 rule: no `enpId`, and `documents[].documentType` omitted until the ENP sets it at quote time.
3. **Both clients use the same server predicate.** Every transition and every action names a non-empty `serverPredicate` anchored to a real backend or contract symbol (`computeCanStart`, `sessionUsesVideoMeeting`, `canClientCancelAppointment`, `resolveUploadLimitUpgradePricePhp`, the CTC partial unique index, and so on). The validator rejects an empty predicate on either.
4. **Notifications/realtime events identify the invalidated state and resume target.** The 22 `refreshSources` rows are transcribed from the events the backend actually emits plus the two client-side triggers; each names `invalidatesDomains` and a `resumeTarget`, and the validator rejects either being empty. Every refresh source is referenced by at least one transition, and every transition's triggers resolve to a defined source.
5. **An unknown future status shows an honest unavailable/refresh state and never maps to success.** All ten domains carry a `<domain>.unknown` row with `serverStates: ["*"]` and `clientState: "unavailable_refresh"`, each blocking the domain's success-implying actions. The validator fails the build if a domain's fallback is missing or its client state is anything else.

### Running notes

1. The validator, generator, and their 13 tests were already present in the working tree as untracked NPF-2 scaffolding; the manifest they validate did not exist. This ticket authored the manifest and the generated matrix, then added three regression tests that bind the committed artefacts to the validator.
2. Every `contractOwner`, `serverOwner`, `webOwner`, and `mobileOwner` path in the manifest was verified to exist on this branch. The single exception is deliberate and labelled in place: `POST /appointments/{id}/rating` is marked `(planned — NPR-6)` because no shared rating route exists yet on either branch.
3. 30 of the 77 transitions are recorded as `gap` with a follow-up ticket: NPR-1 (3), NPR-2 (5), NPR-3 (6), NPR-6 (17). Every gap names its owner file on both clients, so the later tickets extend a named surface rather than inventing one.
4. NPR-4 and NPR-5 own no gap rows. That matches the audit: mobile already implements session, signing, delivery, and verification, and those tickets are proof-and-verify work rather than missing-capability work.
5. Ratings are a gap on *both* clients at this baseline. Dev's `client-notary-ratings.ts` is browser-local and was not integrated by NPF-1; the manifest records that web must migrate to the shared mutation before parity is claimed.
6. `scripts/governance/` and root `docs/` are outside the repo's Prettier gate (`turbo run format` is workspace-scoped, and the existing `build-rtm.mjs` and `D-20-rtm.md` are likewise unformatted). The new files match their siblings' style; the generated matrix is byte-stable and asserted by test.
