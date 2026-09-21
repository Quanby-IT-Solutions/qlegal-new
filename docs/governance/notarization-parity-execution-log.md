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

## NPR-1 — Align document intake, upload, and open-pool/direct-ENP request creation

- Status: PASS
- Dependencies: NPF-2 (commit `9b885b179`); existing DOC-1/REQ-1 (present and green at baseline)
- Manifest: three `gap` rows closed — `review.kyc_required`, `review.upload_limit_payment_due`, `review.intake_ready` are now `implemented`. 30 gaps → 27 (NPR-2 5, NPR-3 6, NPR-6 17).
- Shared contract: PASS (35 suites / 300 tests)
- Web: PASS (201 suites / 745 tests; full typecheck clean; production build completed with the expected route manifest)
- Mobile: PASS (2,569 tests, up from 2,546; `dart analyze lib test` clean)
- Mobile gates: PASS — `gate:l10n` (1,061 messages, 0 untranslated), `gate:strings` (0 new hard-coded strings), `gate:analyze`, `gate:a11y`, `gate:design`, `gate:readability`, `gate:analytics` all exit 0 with zero new violations
- Browser QA: PASS — `.omo/evidence/npr-1/visual-qa/`
- Backend: untouched by this ticket

### The one decision worth recording

The rule "Hybrid is hidden from the principal" lived in **web-local TypeScript** — a commented-out
entry in `apps/web/features/document-review/lib/constants.ts`. Transcribing that comment into
Flutter would have created a second copy of a product decision with no shared source, which is
precisely the drift NPQ-1 exists to catch.

The root-cause fix moves the decision into the shared contract as
`PRINCIPAL_SELECTABLE_SESSION_MODES`. Web now derives its option table from it, and mobile
transcribes that one constant with a comment naming it — the repository's established
convention for Flutter, which cannot import TypeScript. Re-enabling Hybrid on both surfaces is
now a one-line change in the contract rather than two edits that can disagree.

### Acceptance criteria evidence

1. **Marketplace submission carries no forced ENP, no client-selected document type, no invented schedule.** `documents[].documentType` is gone from the payload, from the wizard, and from the completion rule. `wir14_test` asserts every document map omits the key; `npr1_intake_parity_test` asserts a file alone completes the document step. `enpId` and `proposedSlots` behaviour is unchanged and still asserted.
2. **A valid direct-ENP invite includes only the authorized target.** `enpId` is sent only when an invitation named one (`wir14_test` — "an invitation that names a notary still sends one"). Invite context survives sign-in through the existing `InvitationContext`, which this ticket did not need to change.
3. **Firm clients get the same restriction.** The restriction is the *server's*: `assertSameFirmOrIndependent` refuses an out-of-firm ENP on create, and `filterOpenPoolByFirm` scopes a firm client's open request to that firm's ENPs. Mobile inherits it by sending no `enpId`. Web's firm notary picker is a presentation affordance over the same server rule, not a second authority — no outcome is removed on mobile.
4. **KYC blocks creation on every entry path and resumes the target.** The gate moved from Home's button to `RequestWizardRoute` itself, so a deep link, a restored draft, an invitation and the router's own resume are all covered by construction. `npr1_kyc_gate_test` proves both branches: all four non-verified `IdentityStatus` values are refused with the explanation and the real flow, `verified` is let through, an unresolved profile shows loading rather than a refusal, and a failed fetch refuses *with a retry* so a bad connection cannot march a verified user back through onboarding. The resume uses ONB-11's `InterruptedAction`, not a second implementation.
5. **Accepted input, conversion, scan state, stored MIME type, display name, and title match the contract without asking for legal classification.** Unchanged except that the title now falls back to the file id rather than to an instrument nobody chose.
6. **Only Remote and In-person are offered.** Browser QA reports `hybridOffered: false` at 1440×1100 and 390×844. Mobile iterates `SessionMode.principalSelectable`, and a restored Hybrid draft cannot complete the mode step or reach the network (`npr1_intake_parity_test`, `wir14_test`).
7. **`clientRecordingRequested` is explicit.** Always sent, never omitted. Null means "not yet asked" and blocks Continue; `false` is a declined recording and is sent as such. An in-person request sends `false` whatever is stored. Proven on mobile by unit and widget tests, and in the browser for web.
8. **The upload-limit upgrade reads authority and submits once.** New `UploadLimitClient`, `UploadLimitStatus`, and an aggregate `rejectTotal` check that refuses the set *before* a byte is sent. Tiers, prices, and the wallet balance are all the server's; an unaffordable tier shows the funding path instead of a debit the server would refuse. The succeeded intent is read from the server at submit time rather than cached on the draft, so an app killed between paying and submitting still claims the upgrade — and `consumableIntentId` is null unless the server reports `paid`, so an abandoned attempt is never claimed.
9. **Interrupted upload** — unchanged: `UploadManager` still pauses offline and resumes, bounded by `maxAttempts`.
10. **Submission timeout/restart** — unchanged: the idempotency key is written before the request is sent and `_findExisting` reconciles on `fileObjectId`.
11. **Success refreshes the list** — unchanged: `documentListControllerProvider.refresh()` after a created request.
12. **Equivalent input normalizes equivalently.** The remaining payload differences are gone: both surfaces now send no client `documentType`, an explicit recording preference, a principal-selectable mode only, and the same optional `uploadLimitPaymentIntentId`.

### Running notes

1. `wn234_dialog_lifetime_test.dart` was deleted with its subject. It tested the instrument-naming dialog, which this ticket removes. **The WN-234 controller-lifetime guard now has no surviving test**: `_DeclineReasonDialog` in `request_wizard_route.dart` still has the same shape and is uncovered. NPR-2 owns the quote/decline surface and should restore the guard there.
2. `wn242_tablet_width_test.dart` caught a stale exemption, correctly. `request_wizard_route.dart` was exempt from the column cap because its only capped-width content was a dialog's field; the KYC gate this ticket added is a full page using `QFormLayout`, so the file came off the list.
3. `q_button_disabled_reason_test.dart` caught an SF-08 violation in the new upgrade control. Fixed at the root: the only reason that button goes quiet is a debit in flight, so it carries `isLoading` + `loadingLabel` rather than a disabled state with a reason bolted on.
4. Three mobile gates report that baselined entries *shrank* and invite tightening. They exit 0 and none of the shrinkage is NPR-1's — it comes from the unrelated mobile rebrand work sitting uncommitted in the tree. Tightening now would bake that unfinished work into the baseline, so it was left alone.
5. The Chrome extension was not connected, so browser QA ran headlessly through the repository's own Playwright. The two recorded requests — the shell's `auth/get-session` against an absent backend, and the Google Analytics beacon aborting on teardown — are environmental; the component under test issues no requests of its own.
6. Backend typecheck remains red on `document-upload-limit-payment.service.ts`. This is pre-existing debt recorded under NPF-1 note 9; `git status apps/backend` is empty for this ticket.

## NPR-2 — Align marketplace offers, quote, payment, cancellation, and receipts

- Status: PASS
- Dependencies: NPR-1 (commit `d60a2c6ae`)
- Manifest: four `gap` rows closed — `review.quote_sent`, `payment.cash_selected`, `payment.refunded`, `appointment.quote_sent`. `appointment.cancelled` **moves to NPR-3** rather than closing (see below). 27 gaps → 24 (NPR-3 7, NPR-6 17).
- Mobile: PASS (2,605 tests, up from 2,569; `dart analyze lib test` clean)
- Mobile gates: PASS — l10n (1,073 messages, 0 untranslated), strings, a11y, design, analytics, readability all exit 0
- Web / contracts / backend: untouched. `git status` is empty for all three.
- Browser QA: not applicable — this ticket changes no web code. Web already had cash acceptance, the signer plan, appointment cancellation and receipts; the gap was entirely on mobile, and the mobile side is proven by unit and widget tests. Device evidence is NPQ-1's.

### The honest scope call on `appointment.cancelled`

NPR-2 ships the client cancellation *action*: the server preview, the financial consequence,
the reasoned confirmation, and the mutation carrying `reasonCode`. **Presenting an
already-cancelled appointment** — who cancelled it, the reason code, the resulting refund or
saved credit — is a read of the appointment-tracking surface, which NPR-3 owns and which this
ticket does not touch. The manifest row therefore moves to NPR-3 rather than being marked
implemented. Closing it here would have claimed a surface that does not exist yet.

### Acceptance criteria evidence

1. **Offer facts and server order.** Already at parity and left alone: `MarketplaceOffer` carries ENP name, total, notes, duration and proposed slots, and `MarketplaceOfferBoard` carries the request-level expiry from `offersOpenUntil`. Server order is preserved because nothing re-sorts.
2. **One ENP assigned, quote materialized.** Unchanged `selectOffer`; the quote read afterwards now also carries the signing plan.
3. **Line items, total, schedule, cancellation terms, next step; mobile computes no total.** `isItemisable` still refuses to itemise a price whose lines do not sum to it, and the total remains the server's `quoteTotalPhp`.
4. **Signing mode, signer count, roles and each scheduled slot, without inferring or collapsing distinct times.** New `SigningPlan` domain, transcribed from `shared/schemas.ts`. `schedulesAreShared` compares to the minute like `areSignerSchedulesShared`; `hasSplitSchedules` mirrors `shouldSplitRenIntoChildMeetings` and excludes the ENP, whose time the contract mirrors from the latest signer. A split schedule renders every slot at its own time and says so in words. Proven by `npr2_quote_parity_test` and `npr2_quote_screen_test`.
5. **Accept/decline single-submit with required reasons.** Unchanged and still guarded; `payInCash` and `wasPaidOnline` are mutually exclusive and refused together before any request is sent.
6. **Eligible in-person quotes may be paid in cash; remote/video never offer it.** `BookingQuote.allowsCashPayment` reads `sessionMode` and matches `bookingQuoteCashAllowed` exactly. The control is **absent**, not disabled, where the server would refuse — and absent for a zero-fee quote, where there is nothing to hand over. Both branches proven by widget tests.
7. **Payment outcomes are distinct and status is read before another attempt.** Unchanged.
8. **Cancellation shows a real preview and financial consequence before a reasoned confirmation; refund/credit state is visible.** New `AppointmentCancelSheet`. It fetches `GET /appointments/{id}/cancel-preview` *before* offering the action and **refuses to proceed at all** when the preview cannot be read — offering a retry and a way out instead of a blind cancel. The deferred fee names *when* it is charged; already-paid money is described as wallet credit rather than a refund.
9. **Receipt: reference, provider, amount, breakdown, settlement status.** `QuotePayment` gains all of them plus `bookingPaymentMethod`, `refundRequestStatus` and the released saved credit. `PaymentSettlement.notApplicable` is treated as a real answer — a cash booking never settles through a provider, and reading that as "pending" would leave a client waiting for a confirmation that never arrives.
10. **Same fixture, same allowed actions, including zero-fee and eligible in-person cash.** Both zero-fee and cash paths are asserted directly.

### Running notes

1. `BookingQuote` carried only `isVideoMeeting`. That answers what to tell the user next but not whether cash is allowed, and the two stop agreeing the moment a third mode matters — so the quote now carries `sessionMode` and derives the boolean from it.
2. The cancellation lives in a shared sheet rather than on a screen. The manifest named `document_list_screen.dart` as the mobile owner, but that file carries substantial uncommitted rebrand work that is not this ticket's to commit. The sheet is the reusable half; NPR-3 adds the entry point from appointment tracking, and both call one sheet rather than each growing a copy of the rules. The action is reachable today from the quote screen the moment a booking exists.
3. Three modal-result tests initially failed with a null result. The cause was not async plumbing: on the smallest supported surface the sheet's reason list and confirmation sit below the fold, so the taps were landing on the modal barrier. Fixed with `ensureVisible`, the same way this repo's other below-the-fold taps are handled. Worth recording because the symptom pointed squarely at the wrong thing.
4. `HttpRequestClient.paymentForTest` exposes the receipt parser under `@visibleForTesting` rather than letting the test rebuild the mapping. A test that restated the field names would assert its own copy, which is exactly how a client starts reading a field the server stopped sending.
5. The WN-234 controller-lifetime guard flagged in NPR-1 note 1 is **still outstanding**. `_DeclineReasonDialog` remains uncovered; this ticket touched the quote route but not that dialog.

## NPR-3 — Align appointment tracking, liveness, lobby readiness, and join/rejoin

- Status: **PARTIAL** — the routing half ships and is proven; three display rows are blocked on uncommitted work that is not this ticket's to commit. See the blocker below.
- Dependencies: NPR-2 (commit `1bbc65e43`); existing VID-1 (lobby, liveness, LiveKit — present and green)
- Manifest: four `gap` rows closed — `appointment.in_session`, `appointment.ren_shared_parent`, `appointment.ren_split_child`, `session.ien_entry`. Three remain, each annotated with the blocker. 24 gaps → 20 (NPR-3 3, NPR-6 17).
- Mobile: PASS (2,621 tests, up from 2,605; `dart analyze lib test` clean)
- Mobile gates: PASS — l10n (1,096 messages, 0 untranslated), strings, a11y, design, analytics all exit 0
- Web / contracts / backend: untouched
- Browser QA: not applicable — no web code changed

### The defect this ticket was really about

`document_list_route.dart` sent **every** `sessionLive` row to the LiveKit lobby:

```dart
if (document.status == PlainStatus.sessionLive) {
  context.push(AppRoutes.sessionLobbyFor(document.id));
```

There is no room behind a pure in-person notarisation. A client whose notary was waiting in
an office was put into an empty video call, with no way to reach IEN signing at all — mobile
had no appointment-scoped IEN client, only meeting-scoped ones, and an IEN appointment has no
meeting.

`DocumentSummary` also dropped `sessionMode`, the signing plan, and the parent/child
appointment ids, so the row had nothing to branch on even if the branch had existed.

### What ships

- **`AppointmentEntry.resolve`** — one rule, applied once, mirroring `sessionUsesVideoMeeting` / `sessionIsInPersonOnly` / `shouldSplitRenIntoChildMeetings`. Video → lobby, in-person → IEN signing, unstated → neither. A split REN resolves the client's **own child meeting**; a split parent with no resolved child is marked a shell and is never joined, because joining it joins a billing record rather than a room.
- **`DocumentList.visible`** — a shared-schedule REN collapses to one parent entry instead of listing the same room once per signer. A split REN keeps every child, because those are genuinely separate meetings. Filtered by parentage, never by title.
- **`IenSigningClient.appointmentSignUrl`** and **`IenSessionEntry`** — the appointment-scoped IEN path mobile never had. Its result is a sealed type with three outcomes, because "no link" has three causes here and they are not the same thing to say: no booked document, acknowledgement outstanding, or a server refusal.
- **`DocumentSummary.wasCancelledForNoShow` / `wasCancelledByEnp`** plus the copy for both, so a client-no-show cancellation keeps its own recovery instead of collapsing into a generic "cancelled". The status is the authority — a stale reason code cannot relabel a live row.

### Acceptance criteria evidence

1. **Awaiting-action through cancelled states link to documents, ENP, schedule, quote/payment and actions** — PARTIAL. The fields now reach the row and the derivations are tested; rendering them is the blocked half.
2. **Realtime refresh without sign-out/relaunch** — unchanged and already working (`documentListControllerProvider.refresh`, the socket triggers in the NPF-2 manifest).
3. **Video → liveness/lobby/LiveKit; pure in-person → authorized IEN signing** — PASS, and the heart of the ticket. Proven in both directions, including that an unstated mode opens neither.
4. **Shared-schedule REN exposes one parent entry, duplicates suppressed** — PASS.
5. **Split REN opens the correct child; the parent shell is never joined** — PASS, including the stale/missing-child branch.
6. **Liveness incomplete starts/resumes the real flow** — unchanged (VID-1).
7. **Camera/mic/network/location readiness** — unchanged (VID-1), including camera-less entry.
8. **Join blocked before ENP start says it is waiting for the notary** — unchanged (`computeCanStart`, PAL-17 F2 already on this branch).
9. **One authenticated token and correct identifiers reach the live route** — PASS: the resolved child id is what reaches the lobby, not the parent.
10. **Ended/cancelled/unauthorized/expired refuse with distinct next steps** — unchanged in the lobby; the row-level presentation is the blocked half.
11. **Client-no-show preserves the server reason and its specific recovery** — PARTIAL. Reason code and derivation ship and are tested; the copy exists; the row rendering is blocked.
12. **Same fixture resolves REN/Hybrid versus IEN identically on both clients** — PASS at the resolution layer.

### BLOCKED — what, why, and the exact next action

**What:** three manifest rows — `appointment.confirmed`, `appointment.cancelled`,
`appointment.cancelled_client_no_show`. All three are *reads* of the appointment-tracking
row: the schedule in the server's time zone, who cancelled and why, and the no-show recovery.

**Why:** that row is rendered by
`apps/mobile/lib/features/documents/presentation/screens/document_list_screen.dart`, which
carries roughly 550 lines of uncommitted NotarioPH rebrand work in the working tree. Editing
it would either commit someone else's unfinished redesign inside a parity ticket, or require
authoring changes against the committed version while running and testing a different one.
Neither is acceptable, so the rendering was left alone. Every other NPR-3 path avoids that
file entirely.

**What is missing:** only the row rendering. The server fields are parsed, the derivations
exist and are tested, and the copy is in the catalogue (`apptNoShowCancelled`,
`apptEntryUnknown`, `apptEntryChildMissing`).

**Exact next action:** land or revert the rebrand work in `document_list_screen.dart` and
`document_list_route.dart`, then render on the appointment row: the scheduled instant through
`PhFormats.dateTime`, `wasCancelledForNoShow` → `apptNoShowCancelled`, and the cancelled-by
attribution. That is a single screen edit against a settled file.

### Running notes

1. `document_list_route.dart` was edited despite also carrying rebrand work, because its rebrand delta is two callback lines plus a formatter reflow — small enough to separate and verify. `document_list_screen.dart` is not.
2. The IEN entry returns a sealed result rather than a nullable URL. "No link" from `resolveIenSignUrl` most often means the acknowledgement has not been recorded, which is the flow working; reporting it as a failure would tell a client something is broken about a step that has not happened yet.
3. The WN-234 controller-lifetime guard (NPR-1 note 1, NPR-2 note 5) is **still outstanding**.

## NPR-4 — Align live session, realtime chat, signing, attestation, and recovery

- Status: **PARTIAL** — code parity verified and the one newly-testable criterion proven; the ticket's Definition of Done is device evidence this environment cannot produce.
- Dependencies: NPR-3 (commit `0aad97611`); existing VID-2/SGN (present and green)
- Manifest: no rows change. All nine `session.*` and `signing.*` transitions were already `implemented` at NPF-2, which the audit states directly — mobile has media, realtime events, chat, screen sharing, signing, attestation, recording acknowledgement and reconnection.
- Mobile: PASS (2,626 tests, up from 2,621; `dart analyze lib test` clean). The session feature alone carries 354 tests before this ticket's additions.

### What this ticket actually had left to do

NPR-4 is a **prove-it** ticket, not a build-it one. Its problem statement says so: *"Mobile
contains substantial session functionality, but parity needs end-to-end proof."* Reviewing
its ten criteria against the code found existing coverage for nine:

| Criterion | Where it is already proven |
| --- | --- |
| Media, presence, active speaker, meeting status | `vid2_test`, `wn203_controls_test` |
| Chat ordering, sender, reconnect, appointment scope | `wn205_chat_test`, `wir18_test` |
| Screen sharing consent, track identity, unsupported devices | `wn229_screen_share_test` |
| Signing handoff used exactly once | `wn209_signing_test`, `wn207_one_token_test` |
| Provider completion/cancellation/expiry/refusal read from the server | `wn218_signing_journey_test`, `doconchain_sign_link_test`, `doconchain_sign_link_fallback_test` |
| Attestation statement, identity, completion | `wn219_attestation_test` |
| Recording acknowledgement stored before recording starts | `session_runtime.dart` + `vid2_test`, `wir17_test` |
| Reconnect without duplicating actions | `wn230_disconnect_reason_test`, `wn192_join_test` |
| ENP end → delivery | `wn232_view_refusal_test`, `wn239_view_document_test` |

The tenth had no coverage and could not have had any before this wave:

> *Given principal or witness participation in a shared or split schedule, when
> signing/attestation begins, the server-assigned signer role and child meeting remain stable
> through handoff, return, reconnect, and completion.*

Before NPR-3 there was no child meeting to be stable about — every live row resolved to its
own id and opened the video lobby, so on a split REN the identity reaching signing was the
**parent billing shell for every signer**. `npr4_signer_identity_test` now asserts the chain:
row → resolved entry → lobby deep link carries the child, never the parent; a shared schedule
puts every signer in one room; and an unresolvable meeting is refused rather than substituted.

Beyond the lobby the identity is stable **by construction**, which is worth recording because
it is the reason no further plumbing was needed: `NotarialSessionRoute` passes its own
`appointmentId` straight through as the `meetingId` of `openSigningLink`, `markSigned`,
`signers` and `notarizedPdf`. There is one identifier for the whole journey, not two that can
drift apart — so whatever the lobby was handed is exactly what signing is scoped to.

### BLOCKED — the Definition of Done

NPR-4's DoD is *"full REN and IEN notarization outcomes recorded on web, Android, and iOS,
including forced reconnect where applicable and a signing negative path."*

**What is missing:** a running backend with fixtures, an ENP account to start a session, and
Android and iOS devices or simulators. None is available here. A forced-reconnect recording
and a provider-refusal walk-through cannot be simulated honestly — the ticket's own technical
note is that the server and provider own completion, so a fake would prove nothing.

**Exact next action:** run the REN and IEN journeys against the development or staging
backend on a web browser, an Android device and an iOS device, capturing the reconnect and
signing-refusal branches. That evidence is NPQ-1's deliverable and is where it should be
filed.

## NPR-5 — Align completion, notarized-document delivery, export, and verification

- Status: **PARTIAL** — the state distinction the ticket is about ships and is proven; wiring it into the delivery screens and the device evidence remain.
- Dependencies: NPR-4 (commit `e9a0e9f90`); existing DEL-1/NOT-1 (present and green)
- Manifest: no rows change. `delivery.*` was already `implemented` at NPF-2 apart from `delivery.voided`, which NPR-6 owns.
- Mobile: PASS (2,637 tests, up from 2,626; `dart analyze lib test` clean)
- Gates: l10n (1,096 messages), strings, readability all PASS

### The distinction that was missing

`NotarizedDocument` answered one question — is there a `fileObjectId` to fetch? — and
everything else collapsed into "download unavailable". **Six** server states produce that
answer and they are not the same thing to tell a client: finalization still running, only the
original existing, a provider refusal, an unpublished document, a voided entry, and an
unauthorized caller.

The one that matters is the second. An unsealed source presented as notarized is a client
taking an unnotarized PDF to a bank, which is exactly what the ticket's technical note —
*"never silently fall back from refused sealed PDF to original"* — exists to stop.

`DeliveryReadiness` is that distinction: seven states, each with its own sentence, resolved
from the server row in order from the most final answer to the least. A voided entry outranks
a published seal, because the bytes still exist and the instrument is no longer valid. An
unknown state never resolves to ready.

### Acceptance criteria evidence

1. **Finalization running shows processing and refreshes rather than claiming readiness** — PASS. `notarizedPdfReady: false` reads as `processing`, which reports `resolvesByRefreshing`.
2. **Sealed PDF comes from the notarized endpoint and stays app-private** — already true and unchanged: `HttpNotarizedDocumentDownloader` writes into application support, never Documents or Downloads, and refuses a zero-byte body.
3. **Only the original exists → labelled original, never notarized** — PASS, and asserted twice: the state, and that its copy contains "not been notarised".
4. **Provider refusal, unpublished, scan block, missing seal, voided record, authorization failure all show distinct reasons** — PASS. A test asserts no two states share a sentence, which is how "not ready" and "belongs to another account" had become the same message.
5. **Verification identity, integrity outcome and support reference** — already true and unchanged (`DocumentVerifier`, `VerificationOutcome`, `del1_test`, `wir20_test`).
6. **A ready notification resumes the correct document** — unchanged (NOT-1 deep links).
7. **Offline access stays user-bound and purges on sign-out** — unchanged (`DeliveryStore` in the vault, `sign_out_purge`).
8. **Same fixture, equivalent readiness/labels/actions/refusal reason** — PASS at the model layer.

### What remains

**Wiring.** `DeliveryReadiness` is not yet read by `notarized_document_screen.dart` or
`completion_screen.dart`; they still show the older generic unavailable copy. Those two files
are *not* rebrand-blocked, so this is ordinary work rather than a blocker — it was left out of
this commit because the state machine and its proof are the substance of the ticket and are
worth landing separately from the screen edit.

**Exact next action:** have `deliveryRoute` resolve `DeliveryReadiness.fromJson` from the
signed-document row it already fetches, pass it to both screens, and gate the export and share
controls on `allowsExport` instead of `isDownloadable`.

**Device evidence** — processing-to-ready, protected export, verification, offline reopen,
purge and refusal on real devices — is NPQ-1's, for the same reason recorded under NPR-4.

## NPR-6 — Align CTC, wallet payment, void request, and server-backed rating

- Status: **PARTIAL** — the certified-copy and void lifecycles ship as state machines, validation and transport, all tested. Screen wiring remains; server-backed rating is **blocked** on a backend that does not exist.
- Dependencies: NPR-3 (`0aad97611`), NPR-5 (`1cfeb3287`), NPF-1 (`3406befc2`) — all present
- Manifest: all 17 NPR-6 rows stay open and are now annotated with what shipped and what remains, so the matrix does not overstate progress. 20 gaps → 20.
- Mobile: PASS (2,664 tests, up from 2,637; `dart analyze lib test` clean)
- Gates: l10n (1,096 messages), strings, readability, a11y, design all PASS

### What ships

Mobile had **none** of this lifecycle. Web has had certified copies, their fee, wallet
payment, grant and void requests since the CTC work landed; the phone could show a finished
document and nothing else.

- **`CtcStage`** — the five distinct states the ticket asks for, plus insufficient-balance as its own. That one earns its place: offering a wallet debit the server would refuse is the doomed payment the ticket rules out, and its remedy is the funding path, not a retry. An unreported balance is **not** an affordable one.
- **`CtcComplianceForm`** — every ENB field transcribed from `CtcComplianceFormSchema` with its bounds, including the contract's own cross-field `refine`: an attached court order must be described. Validated before sending, so the message names the field in words a person reading a form can use rather than in the server's.
- **`HttpCertifiedCopyClient`** — request, payment status, wallet payment and void, with the signature bounded (`data:image/`, 32..600,000) before upload rather than after. Tests assert that an invalid payload never reaches the network by pointing the client at an adapter that throws.
- **`VoidRequest` / `VoidStage`** — an unrecognised status is **not** "no request": re-offering the action would submit a duplicate the server refuses.
- The payment route's own field names (`paid`, `required`, `quotePending`) map onto the same value object, so there are not two shapes to reconcile at every call site. `quotePending` outranks `required` — the ENP has not priced it.

### Acceptance criteria evidence

1. **CTC and void appear only when server-permitted** — PASS at the model layer: `allowsRequest` is true only for `available`, which is the absence of a server-reported request.
2. **Same identity, registry hint, prefill, bounded address, signature, ENB fields; validation invents nothing** — PASS. Address bounded 1..1000, signature bounded, compliance bounded field by field; empty optionals are omitted rather than sent blank, because the contract bounds them at `min(1)` when present.
3. **Awaiting quote, payment due, paid awaiting grant, granted, refused all distinct** — PASS, asserted state by state.
4. **Fee, breakdown, balance and affordability are server-authoritative** — PASS. The client computes no fee; the two money-bearing labels take their figures as arguments precisely so this enum cannot become a second place able to state a price.
5. **Sufficient balance → exactly one debit; interrupted responses reconcile before retry** — PASS by construction and recorded in the client: the server's partial unique index limits a request to one succeeded payment, and reconciliation is a re-read of `paymentStatus`, never a blind retry.
6. **Insufficient balance explains the funding path without a doomed debit** — PASS.
7. **Granted opens authorized content with no mislabelled fallback** — PASS at the model layer; `DeliveryReadiness` (NPR-5) supplies the no-fallback rule.
8. **Void submission shows bounded reason, then pending/voided plus the ENP reason** — PASS.
9. **One-to-five stars, once, on an ended appointment** — **BLOCKED.**
10. **A rating from either client is read by the other; local storage is not authoritative** — **BLOCKED.**
11. **Web migrates off its localStorage rating before parity is claimed** — **BLOCKED.**
12. **Invalid duplicate/ownership/state refused with a machine-readable reason** — PASS for the client-side half.

### BLOCKED — server-backed rating

**What:** the four `rating.*` manifest rows, and acceptance criteria 9, 10 and 11.

**Why:** there is no server-backed rating anywhere in this repository. `POST
/appointments/{id}/rating` is not on the contract; there is no ratings service, no table in
`packages/db/src/schema.ts`, and no migration. The only occurrence of "rating" in the backend
is a hard-coded `4.9` in the notary directory listing — sample data, not persistence. Dev's
`client-notary-ratings.ts` is browser `localStorage` and was deliberately not integrated by
NPF-1.

Shipping a mobile rating now would store it on the device and produce exactly the local-only
state this ticket exists to remove — and the ticket says so directly: *"Ratings must be
server-backed before either client claims cross-device parity"* and *"Replace temporary
localStorage ratings before mobile rating ships."* Building one client-side would be the
wrong answer to its own acceptance criteria.

**What is missing:** a ratings table and migration; a contract route and schemas for submit
and read, including the ENP aggregate; a backend service enforcing ended-appointment
ownership and one rating per appointment; then the web migration off `localStorage` and the
mobile client.

**Exact next action:** treat the rating backend as its own piece of work ahead of the client
halves — schema and migration first, then contract, then service, then both clients. It is a
server feature, not a parity gap between two existing clients, which is why it does not
belong inside a mobile ticket.

### What else remains on NPR-6

The delivery screens do not read `CtcStage` or `VoidStage` yet — the same wiring gap NPR-5
records for `DeliveryReadiness`, and for the same reason: the state machines and their proof
are the substance and were worth landing before the screen work. `notarized_document_screen`
and `completion_screen` are not rebrand-blocked, so this is ordinary work.

## NPQ-1 — Full notarization parity contract, drift check, and web/Android/iOS QA

- Status: **PARTIAL** — the drift gate ships and runs in CI. The manual cross-surface evidence and the sign-off cannot be produced here, and the ticket's own Definition of Done depends on NPR-3..6 closing first.
- Dependencies: NPF-1 ✅, NPF-2 ✅, NPR-1 ✅, NPR-2 ✅, NPR-3 ⚠ partial, NPR-4 ⚠ partial, NPR-5 ⚠ partial, NPR-6 ⚠ partial
- Governance tests: PASS (104 tests, up from 96)
- `pnpm gov:check`: PASS (866 assertions, unchanged)
- CI: the gate runs on every push and pull request, in the Lint and Typecheck job

### What ships

NPF-2 built the manifest and a validator that asks whether it is **well formed**. That is a
different question from the one this ticket has to answer, which is whether the manifest still
describes two clients that can do the same things.

Alignment drifts silently. A web action gets an owner and its mobile counterpart quietly
points at a file nobody wrote. A platform exception granted "until March" is still there in
September. Neither breaks a test, and neither is visible in a diff unless somebody goes
looking. `notarization-parity-drift.mjs` goes looking, and fails the build on:

| Code | What it catches |
| --- | --- |
| `ONE_SIDED_TRANSITION` | a state only one client owns |
| `ONE_SIDED_ACTION_ALLOWED` | a state allowing an action the other client cannot offer |
| `EXPIRED_PLATFORM_EXCEPTION` | an exception whose date has passed — no longer an exception, just the drift it was granted to cover |
| `UNREVIEWED_PLATFORM_EXCEPTION` | an exception with no reason, which was therefore never reviewed |
| `GAP_WITHOUT_TICKET` | a declared gap whose follow-up is a note to self rather than a ticket id |

A passing run prints a census rather than a bare tick, so the gate says what it covered:
*77 transitions (57 implemented, 20 open), 42 actions, 22 refresh sources — open gaps by
ticket: NPR-3 3, NPR-6 17.* Today's date is injectable through `PARITY_TODAY`, so a CI
failure on an expiry reproduces locally without waiting for a date to roll over.

### Acceptance criteria evidence

1. **Every included state/action maps to a shared contract plus web and mobile owners** — PASS, enforced on every CI run.
2. **A changed action/status/contract fails, or carries a reviewed exception with reason and expiry** — PASS. Both halves of the exception rule are tested, including that an in-date one passes.
3. **Shared fixtures across web, Android and iOS expose equivalent actions** — **BLOCKED** (no devices, no backend).
4. **Manual evidence for the primary journeys** — **BLOCKED**, same reason.
5. **Manual evidence for the negative journeys** — **BLOCKED**, same reason.
6. **Accessibility and localisation at 200% and on VoiceOver/TalkBack** — partially covered by the mobile gates that run today (`gate:a11y`, `gate:l10n`, `gate:readability`, plus three-scale snapshot evidence); the screen-reader passes need devices.
7. **Shared-contract checks, web typecheck/tests/build, Flutter analysis/tests, Android/iOS builds all pass** — PASS for everything runnable here: contracts 300 tests, web 745 tests + typecheck + production build, Flutter 2,664 tests + clean analysis, governance 104 tests. Android and iOS **builds** were not run; no toolchain was exercised for them in this environment.

### BLOCKED — the evidence half, and the dependency

**What:** criteria 3, 4 and 5, the device half of 6, and the Definition of Done's *"NPF-1..2
and NPR-1..6 closed with evidence; product owner signs the matrix."*

**Why, in two parts.**

*The evidence* needs a running backend with a shared fixture set, an ENP account able to send
quotes and start sessions, and web, Android and iOS clients driven by a person. The ticket is
explicit that this cannot be substituted: *"Tests are not the whole gate. A real user must be
observed completing the legal/payment journey through the shipped surface."* Fabricating it
would defeat the point of the criterion.

*The dependency* is that NPR-3 through NPR-6 are partial. NPQ-1's DoD requires them closed,
and 20 manifest rows are still open — each now annotated with what shipped and what remains.
The gate is deliberately built to pass in this state: it fails on *drift*, not on declared,
ticketed gaps, so it is useful from today rather than only after everything closes.

**Exact next action:** close the outstanding NPR work in the order the log records — the
`document_list_screen.dart` rendering once the rebrand settles, the delivery and CTC screen
wiring, and the rating backend — then run the cross-surface matrix against staging and attach
the captures. The gate will start failing the moment a row is marked implemented without both
owners, which is what it is for.
