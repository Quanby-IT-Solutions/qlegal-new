# QLegal Web/Mobile Client — Full Notarization Parity Tickets

Source: the authenticated client notarization journey on `origin/dev`, compared with the Flutter application on the `mobile` branch on **2026-09-21**. These tickets supplement `docs/TICKETS.md`; they do not replace its TOR, accessibility, security, localisation, or release requirements.

**Goal:** a client must be able to complete the same full notarization outcome on web and mobile, from document intake through the post-notarization document lifecycle. Layout and platform interaction may differ, but business rules, permissions, server state, monetary outcomes, available actions, and recovery paths must remain equivalent.

**Audit baseline:** mobile `dca926c4e`; dev `b7b1a0bc0`; common ancestor `c5d07fe7a`. At audit time, mobile was **415 commits ahead and 18 commits behind** `origin/dev`.

**9 alignment tickets · 3 epics · 4 waves:** FOUNDATION → REQUEST & APPOINTMENT → SESSION & DELIVERY → PARITY GATE.

---

## 1. Scope and parity rule

### Included notarization journey

1. Client identity/KYC and feature-availability gates before starting.
2. Document capture/upload, conversion, recording preference, upload limits, and draft recovery.
3. Marketplace open-pool submission for ordinary clients.
4. Direct-ENP submission from a valid ENP booking/invite link and firm-restricted routing where web permits it.
5. Marketplace offers, ENP quote review, accept/decline, signer roles/schedules, payment, cancellation, and receipts.
6. Appointment tracking, shared/split REN child meetings, detail, liveness, lobby readiness, and join/rejoin.
7. Live media, realtime status, participant chat, screen sharing, document review, signing-provider handoff, attestation, and reconnection.
8. Completion notification and notarized-document view, download/share, and verification.
9. Certified true copy request, fee quote, wallet payment, grant/refusal, void request, and post-session rating.

### Explicitly excluded

- Legal Templates, recordings history, general QChat, general Profile/Settings/account-security, and general support parity except where required to unblock notarization.
- Contract AI, general ENB browsing, standalone QuickSign, commission-opposition filing, and ENP commission applications.
- ENP-, secretary-, accounting-, sales-, warehouse-, admin-, and super-admin-only screens. Their APIs may be dependencies, but their UI is outside this authenticated-client parity scope.
- Dev's Find a Notary **consultation-only** flow. It is a remote REN consultation with optional documents, not the client notarization journey covered here.

### Non-negotiable interpretation

- Parity is bidirectional, but neither client is authoritative by itself. Shared contracts, server authorization/state, and the agreed legal-product rule decide behavior; current web behavior is the capability baseline only when it agrees with those authorities.
- A valid mobile-only recovery or native interaction must be preserved where appropriate. If it represents a missing cross-client outcome rather than a platform-specific control, web receives an owner and acceptance coverage too.
- Marketplace notarization remains open-pool by default. Neither client may force an ordinary client to choose a notary or a legal notarial act that the ENP determines at quote time.
- A valid direct-ENP or firm-client route may constrain which ENP receives the request, matching web authorization and routing.
- The client chooses its real-world session circumstance where allowed; the server/ENP owns legal classification, quote, schedule approval, and final status.
- Standalone QuickSign is excluded, but a review-created IEN/QuickSign project is part of the notarization execution path and must remain reachable on both clients.
- Neither client may invent fees, wallet balances, offers, appointment status, signer status, or document readiness.
- Sample data and browser/device-local persistence are not authoritative. Ratings must be server-backed before either client claims cross-device parity.

---

## 2. Verified parity gaps at this baseline

This source-level re-audit found that the notarization flow is **not fully aligned**. These are confirmed implementation differences, not assumptions:

1. **Request classification:** web submits `documents[].fileObjectId` and optional `displayName`; the create schema makes `documents[].documentType` optional and says the ENP sets it at quote time. Mobile blocks submission until the client selects `RequestDraft.documentType` and sends it on every document. The response-schema comment contradicts both by calling the value principal-selected, so NPF-1 must resolve that contract documentation before NPR-1 implements the agreed rule.
2. **Session modes:** web exposes Remote (REN) and In-person (IEN) for principal notarization while Hybrid remains intentionally hidden. Mobile iterates every `SessionMode` value, so Hybrid is currently client-selectable.
3. **Intake fields and gates:** web captures `clientRecordingRequested` for video sessions, supports the paid upload-limit upgrade, and enforces KYC in the principal upload surface. The mobile request payload/UI does not yet carry the recording preference or upload-limit payment intent, and the request route is session-gated rather than KYC-gated.
4. **Quote payment choice:** web permits cash acceptance for eligible in-person quotes. Mobile's quote acceptance can send only online payment and has no cash path.
5. **Booked-appointment cancellation:** mobile has cancellation preview and cancellation HTTP methods, but they are not connected to a client appointment action; quote decline is the only cancellation-like action exposed in the request UI.
6. **REN versus IEN routing:** web excludes pure in-person appointments from the LiveKit lobby and routes them to `/ien-sign`. Mobile's document summary drops `sessionMode`, and every `sessionLive` row currently opens the LiveKit lobby.
7. **Multi-signer and split REN:** web quote/detail/appointment flows carry signing mode, signer count, signer roles, per-signer schedules, parent/child appointment IDs, and shared-versus-split REN routing. Mobile's quote and document-summary models do not carry those fields, so it cannot yet show the complete quote or reliably route the principal to the correct child meeting.
8. **Post-notarization actions:** mobile has no wired client flow for the CTC compliance request (requester address, signature image, and ENB form), CTC quote/wallet payment/grant, void requests, or server-backed appointment rating.

Substantial mobile pieces already exist for open-pool submission, offers, quote review, online payment reconciliation, lobby/liveness, LiveKit, chat, signing, attestation, and sealed-file delivery. The tickets below extend and verify those implementations instead of replacing them.

---

## 3. Epic map

| Epic key | Label                          | Purpose                                                                                                     |
| -------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `NPF`    | Notarization Parity Foundation | Reconcile the shared contract and define the authoritative cross-surface journey.                           |
| `NPR`    | Notarization Process           | Align request, offers, quote/payment, appointment, session/signing, delivery, and legal-document follow-up. |
| `NPQ`    | Notarization Parity QA         | Prove every state and transition on web, Android, and iOS and prevent drift in either direction.            |

---

## 4. Coverage check — every notarization stage has an owner

| Client journey stage                                 | Owning ticket(s)          | Required cross-client proof                                                                                                      |
| ---------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Eligibility, KYC, and feature gate                   | `NPR-1`                   | Same server eligibility result and resumable target on web/mobile; no removed KYC charge reappears.                              |
| Upload, conversion, scan, limit upgrade, draft       | `NPR-1`                   | Equivalent accepted files, recording preference, upload cap, normalized request, interruption recovery, and duplicate outcome.   |
| Open-pool, direct-ENP, and firm routing              | `NPR-1`                   | Same authorized `enpId` behavior and server-created review state for the same entry context.                                     |
| Marketplace offers                                   | `NPR-2`                   | Same active offers, server order, expiry, facts, selection result, and zero-fee handling.                                        |
| Quote, signer plan, payment, cancellation, receipt   | `NPR-2`                   | Same line items, signer roles/schedules, allowed payment/cash action, consequence preview, receipt, and server transitions.      |
| Appointment tracking and shared/split REN resolution | `NPR-3`                   | Same parent/child visibility, schedule, realtime refresh, deep-link target, and allowed/blocked appointment actions.             |
| REN lobby/liveness and IEN entry                     | `NPR-3`                   | Same server gates; video sessions reach LiveKit and pure IEN reaches authorized IEN signing without route substitution.          |
| Live media, chat, review, and screen share           | `NPR-4`                   | Same appointment-scoped state and outcome, with platform-specific controls documented rather than treated as product divergence. |
| Signing, attestation, recording, and recovery        | `NPR-4`                   | Same signer identity/role, provider status, acknowledgement, reconnect behavior, and legal completion state.                     |
| Finalization, sealed delivery, export, verification  | `NPR-5`                   | Same readiness, labels, authorized bytes, verification result, refusal reason, and no original/sealed substitution.              |
| CTC compliance, quote, wallet payment, and grant     | `NPR-6`                   | Same required compliance payload, authoritative fee/balance, one payment outcome, status progression, and granted access.        |
| Void request and appointment rating                  | `NPR-6`                   | Same eligibility, bounded input, server persistence, later status, and cross-device result.                                      |
| Contract/state ownership and drift prevention        | `NPF-1`, `NPF-2`, `NPQ-1` | One shared transition manifest; any one-sided state/action fails CI or has an approved expiring platform exception.              |

Anything in the included journey without a row above blocks NPQ-1. Platform presentation differences do not require identical screens, but they may not remove an outcome, action, disclosure, or recovery path.

---

## 5. Build order

### Wave 0 — FOUNDATION

| #   | Ticket                                                                | Why here                                                              |
| --- | --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | **NPF-1** Reconcile notarization-related dev contracts and migrations | Every later ticket depends on current shared API and database shapes. |
| 2   | **NPF-2** Define the web/mobile notarization transition contract      | Prevents clients from interpreting the same status differently.       |

### Wave 1 — REQUEST & APPOINTMENT

| #   | Ticket                                                             | Why here                                                   |
| --- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| 3   | **NPR-1** Intake, upload, and open-pool/direct-ENP request parity  | Creates the request every later stage consumes.            |
| 4   | **NPR-2** Offers, quote, payment, cancellation, and receipt parity | Completes the commercial decision before a session.        |
| 5   | **NPR-3** Appointment, liveness, lobby, and join/rejoin parity     | Provides the controlled transition into the legal session. |

### Wave 2 — SESSION, DELIVERY & FOLLOW-UP

| #   | Ticket                                                                  | Why here                                   |
| --- | ----------------------------------------------------------------------- | ------------------------------------------ |
| 6   | **NPR-4** Live session, chat, signing, attestation, and recovery parity | Owns the notarization event itself.        |
| 7   | **NPR-5** Completion, delivery, and verification parity                 | Delivers the legal output of the session.  |
| 8   | **NPR-6** CTC, wallet, void, and server-backed rating parity            | Completes the post-notarization lifecycle. |

### Wave 3 — RELEASE GATE

| #   | Ticket                                                            | Why here                                    |
| --- | ----------------------------------------------------------------- | ------------------------------------------- |
| 9   | **NPQ-1** Full notarization parity automation and cross-client QA | Proves the journey and blocks future drift. |

---

## 6. Standard Definition of Done

Every ticket below inherits this standard unless it explicitly adds stricter criteria.

- Web and mobile use the same shared contract, backend authority, role checks, statuses, time zone, and integer-PHP values. Where current clients conflict, NPF-1/NPF-2 record and resolve the rule before implementation.
- User-facing strings use each client's established localisation mechanism and render without clipping at browser zoom and mobile 100%, 150%, and 200% text scale.
- Controls have meaningful browser-screen-reader and VoiceOver/TalkBack labels, supported target sizes, predictable focus/reading order, and keyboard or simple-tap paths as appropriate.
- Loading, empty, stale/offline, permission-denied, validation, refusal, timeout, and retry states are distinct; raw provider/server messages are never exposed.
- Drafts survive back navigation, backgrounding, process death, and safe retry without leaking into another account.
- Non-idempotent mutations cannot duplicate through double tap, reconnect, rebuild, restart, or automatic retry.
- Documents, tokens, identity evidence, signatures, and legal records follow secure-storage, screen-capture, redaction, and retention policies.
- Shared-contract tests cover schemas/transitions; web component/integration tests and mobile unit/widget tests cover visible states; E2E tests prove equivalent outcomes.
- Web-browser, Android, and iOS manual QA is recorded against the same live development or staging backend and fixture set. Source inspection or isolated component/widget tests are insufficient.
- Existing working web and mobile notarization behavior stays green; alignment extends or corrects the existing implementations instead of creating a second flow.
- Each ticket updates the transition matrix from NPF-2 and links its evidence in NPQ-1.

---

## 7. Full tickets

### Epic: `NPF` — Notarization Parity Foundation

---

**Title:** [NPF-1] Reconcile notarization-related `origin/dev` contracts, services, and migrations
**Epic:** `NPF`
**Source references:** Dev commits `c507f0f95`, `68879ca71`, `2b5f96181`, `443c9e390`, `0ee35ef42`, `c4fc49c0a`; shared appointment, review, signed, registry, wallet, file, session, and payment contracts; migration `20260921150000_ctc_quoted_fee/migration.sql`.
**Problem / context:** Mobile is behind the current dev tip. Flutter work cannot safely align CTC quote/payment or appointment behavior until relevant backend, contract, schema, and migration changes are reconciled without reverting mobile-only fixes.
**User story:** As a client on either surface, I want web, mobile, and server to share one current notarization contract so that a valid transition is never missing or interpreted differently.
**Acceptance criteria:**

- _Given_ branch reconciliation, _when_ notarization paths are reviewed, _then_ each functional dev change is integrated or explicitly superseded, with no blind conflict resolution.
- _Given_ newer dev commits after the recorded baseline, _when_ reconciliation is refreshed, _then_ each is classified as included, shared prerequisite, or excluded with a reason; unrelated signup/token work does not silently expand the notarization scope, and the KYC gate does not reintroduce removed KYC charges.
- _Given_ conflicting document-type comments in the create and response schemas, _when_ the contract is reconciled, _then_ one rule names who supplies `documents[].documentType`, when it becomes required, and how both clients migrate without guessing.
- _Given_ appointment scheduling, _when_ scheduled instants are resolved, _then_ current dev time-zone and error-handling rules remain intact.
- _Given_ CTC state, _when_ contracts/payloads are inspected, _then_ quoted fee, quote time/pending, wallet balance/provider/status, and wallet-payment results are available end to end.
- _Given_ database deployment, _when_ the reconciled build starts against a migrated database, _then_ quoted-fee fields exist and old rows remain readable.
- _Given_ mobile-only upload, session, signing, delivery, and error-handling fixes, _when_ reconciliation completes, _then_ none are lost.

**In scope:** Semantic Git reconciliation; contracts; backend services/routes; database schema/migrations; generated declarations; focused regression tests.
**Out of scope:** Flutter UI changes; unrelated dev modules.
**Technical notes:** Record conflicts whose two sides both contain behavior. Integrate only paths required by notarization and its CTC/rating follow-up.
**Definition of done:** Standard + affected backend/contracts typechecks and tests green; migration applied in isolation; exact integration ledger attached.
**Dependencies:** None.

---

**Title:** [NPF-2] Define the authoritative web/mobile notarization state and transition contract
**Epic:** `NPF`
**Source references:** Web Upload/Appointments/Signed flows; mobile request, document, payment, lobby, session, and delivery models.
**Problem / context:** Web spreads the journey across several surfaces while mobile flattens appointments and review requests into Documents. Route comparison cannot prove equivalent actions at equivalent states.
**User story:** As the product team, we want one explicit notarization state machine so web and mobile never disagree about what a client can do next.
**Acceptance criteria:**

- _Given_ every review, appointment, payment, session, signing, signed-document, CTC, and void status, _when_ inventoried, _then_ it maps to one client-facing state, allowed/blocked actions, refresh trigger, and recovery.
- _Given_ marketplace, direct-ENP invitation, and firm-restricted entry, _when_ documented, _then_ authorization and payload differences are explicit.
- _Given_ a transition, _when_ web and mobile are compared, _then_ both use the same server predicate instead of client guesses.
- _Given_ notifications/realtime events, _when_ documented, _then_ each identifies the invalidated state and resume target.
- _Given_ an unknown future status, _when_ received by either client, _then_ it shows an honest unavailable/refresh state and never maps it to success.

**In scope:** Machine-readable transition manifest; state/action matrix; API/route owners; notification/deep-link mapping.
**Out of scope:** Implementing missing screens/mutations.
**Technical notes:** Model outcomes, not route counts. Multiple routes may represent one outcome.
**Definition of done:** Standard + every included status/action has one owner and no contradictory transition.
**Dependencies:** NPF-1.

### Epic: `NPR` — Notarization Process

---

**Title:** [NPR-1] Align document intake, upload, and open-pool/direct-ENP request creation
**Epic:** `NPR`
**Source references:** Web principal upload/mode rules; mobile add-document/request wizard; file and document-review contracts.
**Problem / context:** Mobile uploads and submits marketplace requests, but it currently requires and sends a client-selected `documentType` that web leaves for the ENP, exposes Hybrid while web hides it, omits the video-recording preference and paid upload-limit intent, and does not enforce the same KYC gate at the request route. The normal marketplace path must not regress into client-picks-a-notary or client-classifies-the-instrument behavior.
**User story:** As a client, I want to submit documents through the correct path and recover safely from interruption so the request reaches the intended qualified ENP without duplication.
**Acceptance criteria:**

- _Given_ NPF-1 resolves document classification to the current web/create-schema rule, _when_ a marketplace client submits, _then_ documents enter the open pool without forced ENP, client-selected notarial act/document type, or invented schedule; `documents[].documentType` remains omitted until the ENP sets it at quote time.
- _Given_ a valid direct-ENP invite, _when_ submitting, _then_ only the authorized ENP target is included and invite context survives sign-in/onboarding.
- _Given_ a firm client, _when_ web restricts routing to firm ENPs, _then_ mobile applies the same restriction.
- _Given_ any request entry or submission path, _when_ KYC is incomplete, _then_ mobile blocks creation and resumes the target after successful verification, matching web.
- _Given_ PDF, supported image capture, or convertible Word input, _when_ selected, _then_ constraints, conversion, scan state, stored MIME type, display name, and title match the contract without asking the client for legal classification.
- _Given_ mode selection, _when_ a mode is chosen, _then_ mobile offers Remote and In-person only; Hybrid remains hidden until the same product/config decision re-enables it on web.
- _Given_ a Remote video request, _when_ the client confirms the recording preference, _then_ `clientRecordingRequested` is explicit and sent; non-video requests send `false`.
- _Given_ the base aggregate upload cap is insufficient, _when_ the client completes the supported upgrade, _then_ mobile reads the authoritative limit/payment status and submits the succeeded `uploadLimitPaymentIntentId` once.
- _Given_ interrupted upload, _when_ connectivity returns, _then_ upload resumes where supported or honestly offers restart.
- _Given_ submission timeout/restart, _when_ retried, _then_ reconciliation/idempotency returns the existing request or creates exactly one.
- _Given_ success, _when_ Documents/Home opens, _then_ the request appears immediately with server status.
- _Given_ equivalent valid input on web and mobile, _when_ the server normalizes both requests, _then_ routing, purpose, mode, recording preference, uploaded files, and resulting state are equivalent apart from platform-only metadata.

**In scope:** Request entry modes; KYC gate; upload/capture/conversion; recording/mode fields; upload-limit upgrade; encrypted draft; idempotency; list refresh; scan/error states.
**Out of scope:** Consultation-only Find a Notary; ENP review UI; quote/payment.
**Technical notes:** Preserve `POST /document-review-requests` for open pool. Direct ENP is a constrained variant, not a second stack.
**Definition of done:** Standard + marketplace, direct-ENP, firm-restricted, interrupted-upload, and duplicate-submit scenarios pass end to end.
**Dependencies:** NPF-2; existing DOC-1/REQ-1.

---

**Title:** [NPR-2] Align marketplace offers, quote, payment, cancellation, and receipts
**Epic:** `NPR`
**Source references:** Web Book Appointment offers/appointments; mobile offers/quote/payment; appointment and review contracts.
**Problem / context:** Mobile implements much of the flow, but it cannot accept an eligible in-person quote as cash and its booked-appointment cancellation preview/mutation are not wired to a client action. Full parity also requires equivalent authoritative offer data, money breakdowns, schedule handling, cancellation consequences, and receipts on both clients.
**User story:** As a client, I want to compare offers, understand the exact quote, pay once, and know cancellation consequences before deciding.
**Acceptance criteria:**

- _Given_ active offers, _when_ opened, _then_ both clients preserve server order and show the same web-visible offer facts: ENP name, total, notes, duration, proposed time options, and request-level expiry.
- _Given_ offer selection, _when_ confirmed, _then_ exactly one ENP is assigned and its materialized quote, including the authoritative per-document breakdown and recording cost/state, becomes current.
- _Given_ a quote, _when_ reviewed, _then_ line items, total, schedule, cancellation terms, and next step match web; mobile computes no total.
- _Given_ a notarization quote, _when_ signing details are present, _then_ both clients show the authoritative signing mode, signer count, signer roles, and each scheduled signer slot without inferring or collapsing distinct times.
- _Given_ accept/decline, _when_ submitted, _then_ the mutation is single-submit, required reasons are captured, and server result replaces old state.
- _Given_ an in-person quote whose server state permits cash, _when_ the client accepts it, _then_ mobile can send `paymentMethod: "cash"`; remote/video quotes never offer cash.
- _Given_ payment, _when_ started, returned, timed out, failed, or succeeded, _then_ outcomes are distinct and status is read before another attempt.
- _Given_ cancellation, _when_ initiated, _then_ real preview and financial consequence appear before reasoned confirmation; refund/credit state is visible.
- _Given_ a receipt, _when_ available, _then_ reference, provider, amount, breakdown, and settlement status match web.
- _Given_ the same request/offer/payment fixture, _when_ opened on web and mobile, _then_ both expose the same allowed actions and reach the same server states, including zero-fee and eligible in-person cash paths.

**In scope:** Offers/select; quote accept/decline; signing mode/count/roles/schedules; schedule choice; payment brands/return/reconciliation; cancellation; refund/credit; receipts.
**Out of scope:** CTC wallet payment; live session.
**Technical notes:** Money is integer PHP. Payment/cancellation POSTs are never automatically retried.
**Definition of done:** Standard + paid confirmation, decline, failed/unknown payment, and cancellation scenarios pass staging.
**Dependencies:** NPR-1.

---

**Title:** [NPR-3] Align appointment tracking, liveness, lobby readiness, and join/rejoin
**Epic:** `NPR`
**Source references:** Web appointment cards/detail/lobby/liveness; mobile Documents/Home, lobby, liveness, and join clients.
**Problem / context:** Mobile currently drops `sessionMode`, signer scheduling, and parent/child appointment context from its document-summary row and routes every live appointment to the LiveKit lobby. Web permits the lobby only for video sessions, routes pure in-person notarization to IEN signing, collapses shared-schedule REN children to one parent entry, and exposes separate child meetings when signer schedules differ. Mobile must preserve those branches while exposing the complete appointment state and using the same identity, location, readiness, start, and rejoin authority.
**User story:** As a client with an appointment, I want to know when/how I can join and what blocks me so I do not miss the session.
**Acceptance criteria:**

- _Given_ appointment tracking, _when_ opened, _then_ awaiting-action, scheduled, confirmed, live, ended, declined, and cancelled states link to documents, ENP, schedule/time zone, quote/payment, and actions.
- _Given_ server/realtime state changes, _when_ they occur, _then_ mobile refreshes without sign-out/relaunch.
- _Given_ a live Remote/Hybrid appointment, _when_ opened, _then_ it follows the authenticated liveness/lobby/LiveKit path; _given_ a pure In-person appointment, _then_ it bypasses LiveKit and opens the authorized IEN signing path with the required document and signer role.
- _Given_ a multi-signer REN whose non-ENP signers share a schedule, _when_ appointments are listed, _then_ both clients expose one parent meeting entry and suppress duplicate child rows.
- _Given_ a split REN whose signer schedules differ, _when_ the authenticated principal views or opens it, _then_ the correct client-facing child appointment, role, schedule, readiness, realtime updates, and deep-link target are used; the billing/registry parent shell is never joined as if it were a room.
- _Given_ identity/liveness requirements, _when_ incomplete, _then_ the real flow starts/resumes and explains the blocker without inferring verification.
- _Given_ camera/microphone/network/location readiness, _when_ checked, _then_ required outcomes and recovery match server/session rules, including supported camera-less/audio-only entry.
- _Given_ confirmation before ENP start, _when_ Join is blocked, _then_ the UI says it is waiting for the notary.
- _Given_ an active meeting, _when_ joining/rejoining, _then_ one authenticated token and correct appointment/meeting identifiers reach the live route.
- _Given_ ended, cancelled, unauthorized, or expired appointments, _when_ opened, _then_ the lobby refuses them with distinct next steps.
- _Given_ a client-no-show cancellation, _when_ the appointment is displayed or deep-linked, _then_ both clients preserve the server reason/code and present the specific recovery rather than a generic failure.
- _Given_ the same appointment fixture, _when_ opened on web and mobile, _then_ both resolve REN/Hybrid versus IEN entry and every allowed/blocked join action identically.

**In scope:** Appointment tracking/detail; preserved session mode and signer schedule; parent/child appointment resolution; shared/split REN presentation; REN/Hybrid versus IEN route resolution; refresh; liveness; readiness; lobby; join/rejoin; deep links/notifications.
**Out of scope:** Live controls; ratings and document follow-up.
**Technical notes:** Keep Documents document-centric; expose appointment-specific detail rather than overloading each row.
**Definition of done:** Standard + waiting, live join, rejoin, camera-less, liveness-required, and refusal scenarios recorded on both platforms.
**Dependencies:** NPR-2; existing VID-1.

---

**Title:** [NPR-4] Align live session, realtime chat, signing, attestation, and recovery
**Epic:** `NPR`
**Source references:** Web meeting/REN/IEN flows; mobile LiveKit, Socket.IO, session chat, signing-provider, ENB-signing, and attestation clients.
**Problem / context:** Mobile contains substantial session functionality, but parity needs end-to-end proof under normal, reconnect, provider-refusal, and mixed-device conditions.
**User story:** As a client in a notarization session, I want reliable media, document review, chat, signing, and reconnection so interruption cannot invalidate the legal process.
**Acceptance criteria:**

- _Given_ session entry, _when_ media connects, _then_ identity, ENP presence, camera/audio, active speaker, and meeting status reflect server/room authority.
- _Given_ session chat, _when_ messages move, _then_ ordering, sender, attention, reconnect, and history remain appointment-scoped.
- _Given_ screen sharing, _when_ supported and used, _then_ consent, foreground service, track identity, and remote rendering are stable; unsupported devices are told before offering it.
- _Given_ signing handoff, _when_ launched, _then_ correct appointment, meeting, document, signer, return URL, and auth context are used exactly once.
- _Given_ principal or witness participation in a shared or split schedule, _when_ signing/attestation begins, _then_ the server-assigned signer role and child meeting remain stable through handoff, return, reconnect, and completion.
- _Given_ signing completion/cancellation/expiry/refusal/provider mismatch, _when_ returning, _then_ mobile reads server/provider status rather than assuming success.
- _Given_ required attestation or ENB signature, _when_ prompted, _then_ statement/template, signer identity, and completion match web.
- _Given_ recording, _when_ requested, _then_ explicit acknowledgement is stored before it starts.
- _Given_ network loss/background/call interruption/socket reconnect, _when_ still live, _then_ mobile reconnects without duplicating participant, chat, signing, or end actions.
- _Given_ ENP session end, _when_ final state arrives, _then_ the client exits live state and enters delivery/finalization.

**In scope:** Media; realtime events; session chat; screen sharing; signing; attestation/ENB signature; recording acknowledgement; reconnection/end.
**Out of scope:** ENP controls; standalone QuickSign; recordings history.
**Technical notes:** Server/provider own completion. A webview return only triggers refresh.
**Definition of done:** Standard + full REN and IEN notarization outcomes recorded on web, Android, and iOS, including forced reconnect where applicable and a signing negative path.
**Dependencies:** NPR-3; existing VID-2/SGN.

---

**Title:** [NPR-5] Align completion, notarized-document delivery, export, and verification
**Epic:** `NPR`
**Source references:** Web Notarized/Signed; mobile delivery/protected downloader; signed/session/file contracts.
**Problem / context:** Mobile can show/share files, but completion must distinguish original, processing, sealed, refused, voided, and unavailable states without presenting an unsealed source as notarized.
**User story:** As a client whose session ended, I want to know when the notarized document is ready and safely view, export, and verify it.
**Acceptance criteria:**

- _Given_ finalization still running, _when_ session ends, _then_ mobile shows processing and refreshes from server state rather than claiming readiness.
- _Given_ a sealed PDF, _when_ viewed/exported, _then_ authenticated bytes come from the notarized endpoint and remain app-private unless explicitly exported.
- _Given_ only the original exists, _when_ opened, _then_ it is labeled as original and never notarized.
- _Given_ provider refusal, unpublished document, scan block, missing seal, voided record, or authorization failure, _when_ accessed, _then_ distinct reasons/remedies show.
- _Given_ verification, _when_ used, _then_ certificate/document identity, integrity outcome, and support reference match web.
- _Given_ a ready notification, _when_ tapped in any app state, _then_ gates resume the correct document without losing target.
- _Given_ permitted offline access, _when_ reopened, _then_ protected data stays user-bound and purges on sign-out/retention expiry.
- _Given_ the same completed-document fixture, _when_ opened on web and mobile, _then_ readiness, labels, allowed actions, verification result, and refusal reason are equivalent.

**In scope:** Processing state; delivery deep link; view/export; verification; protected cache/purge; negative access states.
**Out of scope:** CTC/void mutations.
**Technical notes:** Never silently fall back from refused sealed PDF to original.
**Definition of done:** Standard + processing-to-ready, protected export, verification, offline reopen, purge, and refusal scenarios pass.
**Dependencies:** NPR-4; existing DEL-1/NOT-1.

---

**Title:** [NPR-6] Align CTC, wallet payment, void request, and server-backed rating
**Epic:** `NPR`
**Source references:** Dev Signed CTC actions/payment, registry quote flow, wallet debit, appointment rating dialog, and localStorage rating helper.
**Problem / context:** Mobile lacks CTC quote/payment/grant and void requests. Dev ratings are browser-local, which cannot provide cross-device parity.
**User story:** As a client after notarization, I want to request a certified copy, resolve its fee, request voiding, and rate my notary so the lifecycle is complete.
**Acceptance criteria:**

- _Given_ an eligible document, _when_ actions open, _then_ CTC and void actions appear only when server-permitted.
- _Given_ a CTC request, _when_ the client prepares it, _then_ both clients use the same appointment/document identity, registry hint, requester identity/address prefill, editable bounded address, captured signature image, and required ENB compliance fields; validation never invents or drops legal data.
- _Given_ CTC submission, _when_ state changes, _then_ awaiting quote, payment due, paid awaiting grant, granted, and refused/reason are distinct.
- _Given_ a quote, _when_ opened, _then_ fee, breakdown, active-workspace wallet balance, and affordability are server-authoritative.
- _Given_ sufficient balance, _when_ wallet payment is confirmed, _then_ exactly one debit/intent is created; interrupted responses reconcile status before retry.
- _Given_ insufficient balance, _when_ shown, _then_ the supported funding path or limitation is explained without a doomed debit.
- _Given_ granted/paid CTC, _when_ opened, _then_ authorized sealed content is available with no mislabeled fallback.
- _Given_ void submission, _when_ confirmed, _then_ bounded reason and later pending/voided status plus ENP reason are shown.
- _Given_ an ended ENP appointment, _when_ unrated, _then_ a one-to-five-star action with optional bounded comment is available once.
- _Given_ a rating from either client, _when_ the other refreshes, _then_ it reads the same server-backed rating/aggregate; local storage is not authoritative.
- _Given_ the web rating dialog currently writes only browser-local state, _when_ server-backed rating ships, _then_ web migrates to the shared mutation/read model before parity is claimed.
- _Given_ invalid duplicate/ownership/state, _when_ mutation is attempted, _then_ the server refuses with a machine-readable safe reason.

**In scope:** CTC compliance prefill/form/signature and request/status; wallet balance/payment/reconciliation; granted access; void request/status; shared rating persistence/aggregate; refresh/notifications.
**Out of scope:** ENP quote/grant UI; general wallet/ENB; rating moderation.
**Technical notes:** CTC money is integer PHP. Replace temporary localStorage ratings before mobile rating ships.
**Definition of done:** Standard + CTC compliance request/quote/pay/grant, insufficient/interrupted payment, void, and mobile-to-web rating scenarios pass.
**Dependencies:** NPR-3, NPR-5; NPF-1.

### Epic: `NPQ` — Notarization Parity QA

---

**Title:** [NPQ-1] Full notarization parity contract, drift check, and web/Android/iOS QA
**Epic:** `NPQ`
**Source references:** NPF-2 transition manifest; NPR-1..6; `docs/QA-mobile-app.md`.
**Problem / context:** Alignment will drift as either client changes. A durable gate must detect any included notarization transition/action on web or mobile without an equivalent owner on the other client or an approved platform-specific exception.
**User story:** As the product team, we want proof that a client completes the same notarization on web/mobile so parity is measured rather than inferred.
**Acceptance criteria:**

- _Given_ the manifest, _when_ CI runs, _then_ every included state/action maps to a shared contract plus web and mobile owners, scenarios, and surface evidence.
- _Given_ a changed web or mobile action/status/contract, _when_ CI runs, _then_ any one-sided transition fails or requires a reviewed platform-specific exclusion with reason and expiry.
- _Given_ shared fixtures, _when_ web, Android, and iOS run, _then_ equivalent statuses expose equivalent allowed/blocked actions.
- _Given_ primary journeys, _when_ manually exercised, _then_ evidence covers open pool, direct ENP, firm routing, offers, quote/payment, shared and split multi-signer REN, IEN routing, appointment/lobby, live signing, delivery, CTC compliance/quote/wallet/grant, void, and rating.
- _Given_ negative journeys, _when_ exercised, _then_ evidence covers offline upload, duplicates, stale offers, insufficient balance, unknown payment, stale/missing child appointment, failed liveness, denial, reconnect, signing refusal, sealed-document refusal, expired link, and account switch.
- _Given_ accessibility/localisation, _when_ repeated at 200% text and key VoiceOver/TalkBack screens, _then_ no essential control/status is unreachable or ambiguous.
- _Given_ the builds, _when_ shared-contract checks, web typecheck/tests/build, Flutter analysis/tests, and Android/iOS builds run, _then_ they pass without ignored diagnostics introduced by parity work.

**In scope:** Transition/parity manifest; CI drift check; fixtures; cross-surface scenarios; device evidence; release sign-off.
**Out of scope:** Non-notarization modules and implementing NPR-owned gaps.
**Technical notes:** Tests are not the whole gate. A real user must be observed completing the legal/payment journey through the shipped surface.
**Definition of done:** Standard + zero unowned transitions; NPF-1..2 and NPR-1..6 closed with evidence; product owner signs the matrix.
**Dependencies:** NPF-1..2, NPR-1..6.

---

## 8. Completion checklist

- [ ] Latest `origin/dev` fetched and notarization baseline updated.
- [ ] Relevant contracts, migrations, and services integrated without losing mobile fixes.
- [ ] One state/action manifest covers request through post-notarization follow-up.
- [ ] Every included state/action has shared-contract, web, and mobile owners or a reviewed platform-specific exclusion.
- [ ] Marketplace clients are never forced to choose an ENP or legal notarial act.
- [ ] Marketplace clients are never required to classify `documents[].documentType`; the ENP sets it at quote time.
- [ ] Mobile exposes only web-enabled principal session modes and carries the same recording preference, KYC gate, and paid upload-limit upgrade.
- [ ] Direct-ENP and firm-restricted requests match web routing/authorization.
- [ ] Upload, offers, quote, payment, cancellation, and receipts match web.
- [ ] Eligible in-person quotes support cash, and pure IEN appointments never enter the LiveKit lobby.
- [ ] Signer count, roles, signing mode, and schedules match web; shared REN collapses correctly and split REN opens the correct child meeting.
- [ ] Appointment, liveness, lobby, and join/rejoin match web.
- [ ] Live media, chat, signing, attestation, and reconnect are proven on both platforms.
- [ ] Delivery never mislabels an original as sealed/notarized/certified.
- [ ] CTC compliance/signature, quote, wallet payment, grant, void, and rating are cross-device and server-backed.
- [ ] Accessibility, localisation, offline/error, security, and duplicate guards pass.
- [ ] Web-browser, Android, and iOS evidence uses the same backend fixtures, is linked, and NPQ-1 runs in CI.

## 9. Current status

`NPF-1`, `NPF-2`, `NPR-1` and `NPR-2` are complete locally. `NPR-3` through `NPR-6` and `NPQ-1` are **partial**: each shipped its substance and recorded what remains, why, and the exact next action in `docs/governance/notarization-parity-execution-log.md`. Three blockers stand out — the uncommitted rebrand work in `document_list_screen.dart`, the absence of any server-backed rating, and the device/backend evidence that cannot be fabricated.

The authoritative state machine now lives in `docs/governance/notarization-parity-manifest.json`, rendered to `docs/governance/notarization-parity-state-matrix.md` by `pnpm gov:parity:matrix` and validated by `pnpm gov:parity`. Each remaining ticket closes the `gap` rows that name it in `followUpTicket` and flips them to `implemented` as part of its own Definition of Done. Full parity is not complete until every ticket is verified against the current shared backend and linked through `NPQ-1`.
