# QLegal Mobile — implementation status

**As at:** 2026-08-28 · **Branch:** `mobile` (local only — nothing pushed)
**Sources:** `D-20-rtm.md`, `open-items.md`, `risk-register.md`, `written-notes.md`, `appendix-delivery-tickets-status.md`

---

## The headline

**All 38 feature tickets are built.** Every screen, flow, state and rule the TOR specifies
exists in code and is tested.

**What the app cannot yet do is talk to a server.** Almost every remaining gap traces to one
thing: the backend contracts the app needs either do not exist, or cannot be reached from a
native client.

| | Count |
|---|---|
| Requirements **delivered** | **183** |
| Requirements **partial** (built, with a stated gap) | **49** |
| Requirements **blocked** (Client-supplied integration) | **12** |
| Requirements **not started** | **66** |
| **Total traced** | **310** |

Of the 66 not started, **27 belong to QA-3 and QA-4** and need human participants and real
handsets. The rest are closeout deliverables, the Client design workstream, store-compliance
items, the Qee brand specification and SGN-1.

**Build quality:** 1,318 Dart tests · 81 gate-suite tests · 80 governance tests · 863
governance assertions · 24 quality gates green on every commit · business-logic coverage above
the contractual 70% · 294 evidence screenshots across 95 screens.

---

## 1. Fully implemented — works today

### Interface and interaction
* All 23 approved Annex A / A-2 screens, plus every supporting screen the TOR requires
* Rendered and asserted at **100 %, 150 % and 200 %** font scale, plus a 3.1× guard rail
* Pseudo-localised (`en_XA`) with longest-string sampling — zero truncation at any scale
* One primary task and one primary action per screen, enforced by counting hero cards

### Accessibility
* Labelled tap targets, focus order, Android and iOS target sizes, neighbour spacing —
  re-checked **at every scale**, because growing text moves controls
* WCAG 2.1 AA contrast, asserted on every snapshot
* Colour is never the only channel: every status, verdict and state carries words and usually
  an icon
* Every irreversible action confirms with a consequence-naming dialog

### Data on the device
* Encrypted vault with **8 audited doors**, each a deliberate, recorded decision
* A **single sign-out purge** that clears every drawer *and* the downloaded files, and runs
  every step even when one fails
* Retention mechanism built (the limit itself is a Client decision — see §3)

### Offline
* Document list cached and marked stale, with an honest "we don't know when" when the
  timestamp is missing
* Notarized documents readable without signal — only the registry check is called out as
  unavailable
* **Help ships in the binary**, so it reads on a first launch on a handset that has never had
  signal

### Security hardening
* Cleartext denied on both platforms; TLS enforced on every shipped environment
* OS backup excluded; screenshot protection on sensitive surfaces; log redaction
* Certificate pinning implemented with a **two-pin minimum** (a build with one pin refuses to
  start)

### Four things genuinely reach the server
These are live today — the routes are public, so the bearer-token gap does not reach them:

1. **Password reset** — `POST /auth/forget-password`
2. **Document verification** — `POST /verify/document`, against the notarial registry
3. **The maintenance kill-switch** — `GET /maintenance/status`
4. **Remote feature flags** — `GET /platform-modules/*`, toggleable without a store release

---

## 2. Not implemented — the backend gaps

### 2.1 The one that blocks the most: bearer tokens (`R-01`)

**Better Auth is configured cookie-only.** A native app cannot hold a browser session cookie,
so most `/api/v1` routes are unreachable from the phone.

**This blocks:** sign-in · MFA · document upload · request submission · payment · downloading
the notarized PDF · editing your profile.

Everything around those is built — screens, validation, error handling, retry rules, offline
behaviour — with the transport as a seam that **refuses** rather than pretending to work.

**What is needed:** a documented `Authorization: Bearer` path with refresh, rotation and
revoke. The specification is already written and submitted:
`docs/governance/auth-1-client-interface.md`.

### 2.2 Integrations the Client supplies

| Integration | What is missing | What it blocks |
|---|---|---|
| **KYC** (HyperVerge) | native SDK invocation, licence, keys, sandbox | ID capture, liveness |
| **Video** (LiveKit) | token endpoint, server configuration | the notarial session |
| **Realtime** (Socket.IO `/events`) | no client wired | live session state, the maintenance banner |
| **Push** (FCM / APNs) | no configuration, no sender, no device-token table | every notification |
| **Analytics vendor** | no vendor selected | the OBJ-03 dashboard, production alerting |
| **Payments** (TLPE/AltPayNet) | merchant configuration | taking payment |

Each has a refusing seam, a test asserting the refusal, and a written contract stating exactly
what the app needs. For push, that contract includes two load-bearing constraints —
**data-only messages** and **registry route names, never URLs** — documented in
`docs/integrations/not-1-push-contract.md`.

### 2.3 Two absences found during the build

* **No data-subject-rights endpoint exists anywhere** — no data-copy request, no account
  deletion. And consent is a single `termsAcceptedAt` timestamp, not per-purpose records, so
  "view your consents" has nothing granular to show. The rights are listed in the app anyway,
  because the right exists under RA 10173 whether or not our button does, and the support
  channel takes the request meanwhile.
* **No minimum-version route** — the forced-update screen, version comparison and store-failure
  fallback are all built and tested; nothing publishes a version to compare against.

---

## 3. Decisions nobody has made yet

| Item | Question | What it holds |
|---|---|---|
| **Annex E #24** | Is "sign a document" a separate e-signature service, or a variant of the notarization wizard? | **SGN-1 entirely**, and DSG-1's signing designs. The TOR forbids assuming either answer, so a holding screen ships rather than a guess. |
| **Annex E #10** | Which languages ship? | Only English is wired. The engine works and a new locale is a data change. |
| **Annex E #14** | What is the local data-retention limit? | The mechanism is built and unparameterised. Sign-out purges unconditionally regardless. |
| **Annex E #4** | The approved device matrix — **overdue since M0** | QA-3, QA-4, and the screen-reader and OS-settings accessibility passes. |
| **Annex E #2** | Who is the technical focal person? | Nothing can be formally signed off without one. |
| **Annex E #3** | The target onboarding completion rate | The funnel is specified stage by stage; the target is left deliberately blank. |
| **`DEV-01`** | The TLS certificate pins, and who rotates them | Pinning is implemented and tested; no pins ship, because a guessed pin fails every request on first launch, uncorrectably without a store release. |

---

## 4. Things that need people, devices or credentials

| Ticket | Needs | Requirements held |
|---|---|---|
| **QA-3** | ≥ 8 unassisted participants aged 60+; compensation policy (#18) | 14 |
| **QA-4** | The device matrix (#4) — **no performance number here is measured on a handset** | 13 |
| **DSG-1** | Client approval of every non-Annex screen; #24 for the signing screens | 6 |
| **CLO-1** | Knowledge transfer, IP transfer, RTM sign-off | 6 |
| **REL-2** | Apple and Google accounts (access item **A-13**) | 5 |
| **HRD-2** | A signed build for the second MASVS pass | 3 |
| **OBS-2** | An analytics vendor | 2 |

---

## 5. What was delivered against the delivery-process tickets

Seven of the twelve Appendix §6 tickets had a part that could be built now. Each is a
**generated** artefact, rebuilt on every run, that fails the build on the specific way it could
become false:

| Ticket | Artefact | Fails when |
|---|---|---|
| QA-1 | D-11 design conformance pack | an approved screen has no evidence |
| QA-2 | D-12 accessibility report | a non-automated criterion has no stated gap |
| QA-5 | D-09 functional test plan | a cited test exists nowhere |
| REL-2 | D-16 store privacy declaration | a declared data drawer is no longer in the source |
| OBS-2 | OBJ-03 funnel specification | a stage names an event the app cannot emit |
| HRD-2 | D-13 MASVS closure status | a closed finding's control has gone |
| CLO-1 | D-17 handover index | a gate in the chain the index does not describe |

**Six of the seven found a real defect on their first run** — an approved screen built and
never captured, an accessibility criterion nothing was measuring, a corpus walk reading the
wrong file type, a drift check reading the wrong files, two security findings "reopened" by
their own fix notes, and an index omitting itself. A document written by hand would have
contained the same mistakes and reported success.

---

## 6. How to read the codebase

**Where a contract does not exist, the app refuses rather than no-ops.** A fake success is the
failure that surfaces six months later, from a user, in production. The exceptions are
deliberate and documented on the class — a permission probe reports *unknown*, a verifier
reports *could not check* — because for those, a refusal and a wrong answer would look
identical to the screen above.

**Divergences from an approved design are recorded, never resolved unilaterally.** Annex A and
A-2 are binding. Where a screen is built differently it is because a TOR criterion the annex
predates required it, and the difference is written up as a numbered note and linked from its
traceability row. **66 such notes** exist.

**The gates are the specification.** 24 run on every commit, each holding a baseline that can
only tighten. When a gate fails on correct code, the fix is to correct what it measures —
never to widen its threshold.

**Nothing was worked around silently.** Every gap has an owner and a needed-by date in
`open-items.md` and the risk register.

---

## 7. The shortest path to a demonstrable end-to-end app

In order of how much each unblocks:

1. **Bearer-token authentication** (`R-01`) — unblocks sign-in, upload, requests, payment and
   document download in one change. The specification is already written.
2. **KYC native SDK** licence and keys (`R-04`) — unblocks identity verification, which gates
   everything downstream of onboarding.
3. **Answer Annex E #24** — unblocks SGN-1 and its designs.
4. **LiveKit configuration** (`INT-04`) — unblocks the notarial session.
5. **FCM / APNs** (`R-03`, `DEV-02`) — unblocks notifications and the delivery deep link.
6. **Confirm the device matrix** (#4) — unblocks QA-3, QA-4 and the remaining accessibility
   passes.
