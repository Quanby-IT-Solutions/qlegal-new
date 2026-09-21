# D-01 — Inception Report

**Deliverable:** D-01 · **Owner:** GOV-1 · **Milestone:** M0 · **Version:** 1.0 (2026-08-27)
**TOR:** D-01; Sec. 3.5, 3.6, 10.2, 10.3, 10.4, 10.5; Annex C, Annex E
**Status:** Submitted for Client written acceptance (TOR Sec. 7.3).

TOR D-01 requires five things: a detailed work plan, the team roster with CVs, environment and access
requirements, a communication plan, and the risk register. Each has a section below.

> **On dates.** Annex E open item **#19** (full timeline and milestone dates) is unconfirmed, and the TOR
> forbids substituting assumed figures. The work plan below is therefore expressed in **weeks relative to
> contract commencement (T0)**. On confirmation of #19 it calendarises with no other change. This is raised
> as `WN-001`.

---

## 1. Work plan

### 1.1 Milestones mapped to waves

TOR Sec. 7.2 defines milestones M0–M7; TICKETS §2 defines four build waves. They are not the same axis — the
waves sequence the 50 tickets, the milestones are the acceptance events. This is the mapping:

| Milestone | Wave | Tickets | Wave gate that must clear first |
|---|---|---|---|
| **M0 — Inception** | — | GOV-1 | — (this report **is** M0) |
| **M1 — Design Completion** | Wave 1 (in progress) | FND-1, DSG-1 (continuous) | — |
| **M2 — Onboarding Release** | **Wave 1 — BLOCKING** | Slots 1–24: GOV-1, REL-1, FND-1, DSG-1, LOC-1, FND-2, FND-3, FND-6, FND-4, FND-5, OBS-1, AUTH-1, ONB-1..ONB-11, HRD-1 | **Gate M2:** QA-1 (Annex A conformance, DES-36) · QA-2 (accessibility pass 1) · QA-4 (PERF-01, PERF-02) · QA-5 (D-09 v1 + onboarding negative paths) · **zero open S1/S2** |
| **M3 — Core Transaction Release** | **Wave 2 — CORE** | Slots 25–35: AUTH-2, AUTH-3, OBS-2, NAV-1, DOC-1..3, REQ-1, REQ-2, SGN-1, INV-1 | **Gate M3:** QA-1 (Annex A-2 screens delivered) · QA-2 (pass 2) · QA-5 (D-09 v2, transaction negative paths, cross-device regression) · zero open S1/S2 |
| **M4 — Session, Delivery & Engagement** | **Wave 3** | Slots 36–42: VID-1, VID-2, NOT-1, DEL-1, SET-1, SUP-1, OPS-1 | **Gate M4:** QA-1 (remaining screens) · QA-2 (pass 3) · QA-5 (full negative-path suite incl. maintenance and forced update) · zero open S1/S2 |
| **M5 — Quality, Accessibility & Senior-User Testing** | **Wave 4** | Slots 43–47: HRD-2, QA-1/2/4/5 finals | Senior-user thresholds (Sec. 9.4) |
| **M6 — UAT and Production Release** | Wave 4 | Slots 48–50: QA-3 + mandatory re-test, REL-2 | **QA-3 blocks M6** (Sec. 8, constraint 2) |
| **M7 — Handover & Warranty** | Wave 4 | Slot 51: CLO-1 | Final RTM (D-20) with no orphan rows |

**Load-bearing ordering constraints**, carried from TICKETS §2 — these are not preferences:

1. **LOC-1 and OBS-1 precede the first screen.** Otherwise onboarding ships hard-coded strings (NFR-LOC-01
   retrofit re-opens QA-1) and the OBJ-03 funnel carries no data from first UAT (NFR-REL-06).
2. **FND-1's tokens precede DSG-1's designs** — DSG-1 designs against the token vocabulary.
3. **AUTH-1 precedes ONB-6** — email verification issues a session.
4. **NOT-1 precedes DEL-1** — delivery notification depends on the notification layer.
5. **REL-1 precedes the first merge** — a red pipeline is grounds for rejecting a submission (Sec. 9.1).
6. **ONB-6's Universal Links / App Links are set up in Wave 1**, not at M6 — they are a store-submission
   dependency reused by AUTH-3 and INV-1.
7. **QA-1, QA-2, QA-4 and QA-5 are recurring gates**, running a pass at every wave gate. They are not
   end-of-project activities.

### 1.2 Indicative schedule (weeks from T0)

Durations are the Developer's estimate and are indicative per TOR Sec. 7.2 pending open item #19.

| Phase | Weeks (rel. T0) | Notes |
|---|---|---|
| M0 Inception | T0 → T0+2 | Access provisioning is the critical path, not the documents (see §3) |
| M1 Design Completion | T0+2 → T0+6 | DSG-1 opens here and **runs continuously** 1–2 sprints ahead of build for the rest of the engagement |
| Wave 1 → M2 | T0+4 → T0+16 | Overlaps M1; FND-1 must land before DSG-1 designs and before any screen |
| Wave 2 → M3 | T0+16 → T0+26 | SGN-1 is at risk — see R-05 |
| Wave 3 → M4 | T0+26 → T0+36 | NOT-1 before DEL-1 |
| Wave 4 → M5 | T0+36 → T0+42 | QA finals, HRD-2 |
| M6 UAT + publication | T0+42 → T0+50 | Includes ≥ 10 working days store-review buffer **per platform** (TOR Sec. 8) |
| M7 Handover | T0+50 → T0+52 | Warranty commences on acceptance |

**Client review turnaround is on the critical path.** TOR Sec. 3.6.4 sets a 5-working-day SLA and makes
delays shift dependent milestones **day-for-day**. Elapsed review days are reported weekly (§4) so shifts are
evidenced as they accrue rather than argued at the milestone review. Tracked as risk **R-13**.

### 1.3 Bidder Gantt requirement

TOR Sec. 8 requires a Gantt showing all milestones, all wave gates, critical dependencies (particularly the
Sec. 3.5 backend items), review-and-approval windows, testing periods and store-review buffers. It is
produced against confirmed dates once open item #19 is settled; §1.1 and §1.2 are its content.

---

## 2. Team roster

TOR Sec. 10.2.2 mandates a named team for the duration, at minimum the six roles below. **Key personnel may
not be replaced without Client approval and an equivalent-or-better replacement.**

| Role | Named | CV | Allocation |
|---|---|---|---|
| Project Manager | [TO BE SUPPLIED — Developer, at M0 sign-off] | Annex to this report | — |
| Technical Lead | [TO BE SUPPLIED] | Annex | — |
| Mobile Engineer 1 | [TO BE SUPPLIED] | Annex | — |
| Mobile Engineer 2 | [TO BE SUPPLIED] | Annex | — |
| UI/UX Designer | [TO BE SUPPLIED] | Annex | — |
| QA Engineer — **must have demonstrable accessibility-testing experience** (Sec. 10.2.2) | [TO BE SUPPLIED] | Annex | — |

**Client-side counterparts** are Annex E open item **#2** and are unconfirmed:

| Role | Named | Why it blocks |
|---|---|---|
| Project Owner (decision-making authority) | **[TO BE CONFIRMED — open item #2]** | Approves designs (DES-02/03), issues milestone acceptance, signs Change Requests |
| Technical Focal Person | **[TO BE CONFIRMED — open item #2]** | **Standard DoD item 1 requires every ticket's acceptance criteria to be signed off by this person.** Until named, no ticket in the engagement can complete its Definition of Done |

> Names are deliberately left as placeholders rather than filled with plausible values. Raised as `WN-001`.

---

## 3. Environment and access requirements

Access provisioning — not documentation — is the M0 critical path. Everything below is Client-supplied per
TOR Sec. 10.1.

| # | Access | For | TOR | Needed by | Status |
|---|---|---|---|---|---|
| A-01 | Repository write access + agreed branch/PR workflow | All build work | TS-06 | T0 | Present — work is on the Client monorepo |
| A-02 | `/api/v1` contracts, environment URLs (dev/staging/prod), test accounts | Everything | INT-01 | T0 | Partial — contracts in `packages/contracts`; environment URLs required |
| A-03 | Auth configuration + **native-client bearer token support** | AUTH-1 | INT-02 | Before Wave 1 AUTH-1 | **Gap — risk R-01** |
| A-04 | Mobile MFA contract for native clients | AUTH-2 | INT-02 | Before Wave 2 | **Gap — risk R-02** |
| A-05 | HyperVerge **native SDK** licence, keys, sandbox | ONB-8, ONB-9 | INT-03 | Before Wave 1 ONB-8 | **Gap — risk R-04** |
| A-06 | LiveKit token endpoint, server URL, room policy | VID-1, VID-2 | INT-04 | Before Wave 3 | Backend exposes `POST /v1/sessions/join-token` |
| A-07 | Socket.IO `/events` namespace contract + auth handshake | VID-2, OPS-1 | INT-05 | Before Wave 3 | Namespace exists; handshake is cookie-session based — interacts with R-01 |
| A-08 | Payment gateway merchant config, sandbox, settlement rules | REQ-2 | INT-06 | Before Wave 2 | Required |
| A-09 | DocOnChain endpoint behaviour, link-handling, invitation-resolution contract | INV-1, SGN-1 | INT-07 | Before Wave 2 | Required; SGN-1 also blocked on #24 |
| A-10 | **FCM / APNs**: developer accounts, certificates, keys, and backend push infrastructure | NOT-1 | INT-08 | Before Wave 3 | **Gap — risk R-03** |
| A-11 | Live chat vendor SDK + keys | FND-4 | INT-09 | Before M2 | Blocked on open item #5 |
| A-12 | Analytics / crash-reporting vendor keys | OBS-1, OBS-2 | INT-10 | Before M2 | Blocked on open item #5; OBS-1 ships behind an abstraction |
| A-13 | Apple Developer + Google Play accounts (Client-owned) | REL-1, REL-2 | Sec. 10.1.4 | Before first signed build | **Gap — risk R-15.** Required at Wave 1 for TestFlight/internal-track distribution, not at M6. REL-1's release lane is built and arms on the secrets alone; the application identifier is also owed (WN-006) |
| A-14 | Brand asset pack incl. **Qee asset set**, brand guidelines | FND-1, DSG-1 | DES-07, DES-10 | Before FND-1 | Blocked on open item #13 |
| A-15 | Licensed typeface family | FND-1 | DES-16 | Before FND-1 | Blocked on open item #12 |
| A-16 | Legal/regulatory copy: Terms, Privacy Notice, consent texts, translations | ONB-7, FND-5, SET-1, SUP-1 | Sec. 10.1.5, DES-32 | Per consuming ticket | **Developer must never author these** (DES-32) |
| A-17 | Approved government ID list | ONB-7, ONB-8 | FR-ON-07 | Before M2 | Blocked on open item #6 |
| A-18 | Support hotline number and operating hours | FND-4, SUP-1 | FR-SUP-02 | Before M2 | Blocked on open item #9; bundled into the app for offline dialling |
| A-19 | Approved device test matrix | QA-4 | TS-03 | **M0** | **Blocked on open item #4 — overdue** |
| A-20 | **JDK 21** on every build machine and in CI (Gradle 8.12 / Flutter 3.44.9 do not support JDK 25) | All Android builds | TS-07 | T0 | Satisfied locally (OpenJDK 21.0.12); **CI pin delivered by REL-1** — `.github/workflows/mobile-ci.yml` selects `JAVA_HOME_21_X64` explicitly (E-01 closed) |

**Environments.** Development, staging and production, with configuration injected at build time per
environment and **no secrets in the binary or in source control** (TS-08). REL-1 owns injection and the
signing runbook. Note the known default mismatch to fix in REL-1: backend `.env.example` uses `PORT=3080`
while `apps/mobile/.env.example` pointed at `:3000` (Android emulator should target
`http://10.0.2.2:3080/api`). **Closed by REL-1:** the dotenv mechanism is removed entirely — configuration is
injected at build time from `apps/mobile/config/{dev,staging,production}.json` and `config/dev.json` carries the
correct `:3080` emulator host.

### 3.1 Toolchain findings at M0

Two build-toolchain defects were found while verifying the TS-02 platform floors. Both are **REL-1's** to
close (TS-07 requires a reproducible pipeline producing signed artifacts); they are recorded here because
D-01 owns environment requirements, and because the first blocks Android builds outright.

| # | Finding | Effect | Next action |
|---|---|---|---|
| E-01 | **Android builds failed on the default toolchain.** Android Studio's bundled JDK is **25.0.2**; Gradle 8.12 and the Kotlin plugin shipped with Flutter 3.44.9 do not support it — `java.lang.IllegalArgumentException: 25.0.2` at `JavaVersion.parse`, thrown during Kotlin DSL *script compilation*, before any Android configuration is evaluated. | `flutter build apk` failed for every configuration, with and without the TS-02 `minSdk` change (so it was never a regression — but it blocked all Android verification). | **Resolved locally:** OpenJDK **21.0.12** installed and selected with `flutter config --jdk-dir`. `flutter build apk --debug` now green and TS-02 verified in the built artifact. **Closed by REL-1:** `.github/workflows/mobile-ci.yml` and `mobile-release.yml` select `JAVA_HOME_21_X64` explicitly on every Android job, so pipeline and local builds agree. The local setting remains machine-scoped and is deliberately *not* committed as `org.gradle.java.home`, which would hard-code one machine's path for the whole team. |
| E-02 | **iOS builds were failing** on `Using bridging headers with module interfaces is unsupported`. `IosAwnCore` (a dependency of `awesome_notifications`) declares `BUILD_LIBRARY_FOR_DISTRIBUTION = YES`, which CocoaPods propagates to the **app** target through the aggregate `Pods-Runner.*.xcconfig`; combined with `Runner-Bridging-Header.h`, Swift refuses to emit a module interface. | Simulator and device builds failed. | Fixed: `apps/mobile/ios/Podfile` `post_install` strips the flag from the aggregate xcconfigs only, leaving each pod's own setting intact. `flutter build ios --simulator --debug` verified green. **Carried into CI by REL-1:** `mobile-ci.yml`'s `ios-build` job runs that same simulator build on every pull request, so a regression in the Podfile fix fails the pipeline rather than the next release. |


---

## 4. Communication plan

### 4.1 Forums (TOR Sec. 10.3)

| Forum | Frequency | Participants | Purpose |
|---|---|---|---|
| Weekly progress meeting | Weekly | Client Technical Focal Person; Developer PM + Tech Lead | Progress, blockers, risks |
| Design review | Per design submission | Client Project Owner; Developer Designer | Approve designs against Annex A / A-2 (DES-02) |
| Milestone review | Per milestone | Client Project Owner; Developer PM | Acceptance decision; **CR log presented** (Sec. 10.4) |
| Steering committee | Monthly | Client management; Developer management | Escalation, scope and schedule decisions |

### 4.2 Weekly written progress report (Sec. 10.2.6)

Issued in writing every week, independent of the meeting. Template:
[`weekly-report-template.md`](weekly-report-template.md). Fixed contents:

1. Tickets completed, in progress, and starting next — against the wave sequence.
2. Wave-gate status: QA-1 / QA-2 / QA-4 / QA-5 pass state, and **open S1/S2 count** (must be zero at any gate).
3. Risk register deltas — new, re-scored, realised, closed.
4. Open items: what was confirmed this week, what is now overdue.
5. **Submissions awaiting Client review, with elapsed working days** against the 5-day SLA (Sec. 3.6.4).
6. Blockers, each with its escalation clock.
7. Change Requests raised, pending or decided.

### 4.3 Escalation

A blocker escalates **within two (2) working days** of being identified (Sec. 10.2.6). Path: Developer PM →
Client Technical Focal Person → Client Project Owner → Steering committee. Every escalation is written and
logged in [`written-notes.md`](written-notes.md).

**Anything blocked on a Client input is escalated on the day its needed-by passes**, not at the next
milestone review — see `open-items.md` §Escalation for the four already at that point.

### 4.4 Raising conflicts in writing (DES-04)

Every conflict between the approved design, platform conventions, accessibility requirements and legal
requirements is raised **in writing with a recommendation**, never resolved unilaterally. The register is
[`written-notes.md`](written-notes.md); five notes are open at M0.

### 4.5 Change control (Sec. 10.4)

Every change to scope, design (DES-03), timeline or cost is a written Change Request stating the change, its
rationale, and its impact on scope, schedule, cost, risk, **accessibility and legal implications**. The log
is [`change-request-log.md`](change-request-log.md) and it is **presented at every milestone review**. No
change is effective until approved in writing by the Client's authorised signatory; work on unapproved
changes is at the Developer's risk and cost.

---

## 5. Risk register

Maintained from M0, reviewed weekly, resubmitted at every milestone:
[`risk-register.md`](risk-register.md).

TOR Sec. 10.5 mandates six minimum entries. All are present, and `pnpm gov:check` fails if any is removed:

| Mandated | Entry |
|---|---|
| Bearer tokens (Sec. 3.5) | **R-01** |
| Mobile MFA (Sec. 3.5) | **R-02** |
| Push infrastructure (Sec. 3.5) | **R-03** |
| Native KYC SDK invocation (Sec. 3.5) | **R-04** |
| Pending signing-service determination (open item #24) | **R-05** |
| Third-party SDK behaviour and accessibility limits (KYC/liveness, FR-ON-09) | **R-06** |
| App-store review outcomes | **R-07** |
| Device fragmentation on low-tier Android | **R-08** |
| Senior-user testing outcomes requiring redesign | **R-09** |

Highest exposure at M0: **R-01, R-04, R-05, R-09** (all 20). The first two are backend enablement gaps that
gate M2; the third blocks a Wave-2 ticket *and its Wave-1 designs*; the fourth is the cost of learning about
senior usability late.

**On the Sec. 3.5 gaps.** For each, the Developer (a) specifies the exact client-side interface required,
(b) coordinates delivery dates with the Client's backend team in week 1, and (c) reflects slippage here. The
TOR prohibits working around them with insecure client-side substitutes — storing raw credentials to replay
sign-in is named explicitly — and no such substitute is proposed or permitted.

---

## 6. Requirements Traceability Matrix (Annex C)

Initialised at M0 and maintained from here on: [`D-20-rtm.md`](D-20-rtm.md).

- **307 rows, zero orphans.** Generated from the TOR by `pnpm gov:rtm` and asserted by `pnpm gov:check`, so
  "no orphan rows at any milestone" is verified on every run rather than reviewed by eye.
- Build tickets fill in four columns — Implementation Ref, Test Case ID, Test Result, Evidence — which are
  **carried forward** across regeneration.
- **34 rows are `Provisional`.** Generating the matrix showed Annex F's register leaves 26 numbered TOR
  items with no owning ticket and 44 claimed by two or more tickets, which Annex C forbids. Resolutions are
  proposed in `rtm-ownership.json` and tabled as **CR-001** and **CR-002** for the M0 review. They are not
  settled until the Client approves them. Tracked as risk **R-11**.

---

## 7. Open items (Annex E)

All 25 logged with owner and needed-by date: [`open-items.md`](open-items.md). **None has been assigned an
assumed value.**

Four are at or past their needed-by date at M0 and are escalated at kick-off (`WN-001`, `WN-002`):
**#2** (focal person — blocks every ticket's DoD), **#4** (device matrix — blocks QA-4 scoping),
**#19** (timeline — blocks calendarisation), **#24** (signing determination — blocks DSG-1's designs and
therefore SGN-1).

---

## 8. Definition of Done for M0

| # | Item | State |
|---|---|---|
| 1 | D-01 Inception Report submitted | ✅ this document |
| 2 | D-02 Technical Architecture Document submitted | ✅ [`D-02-technical-architecture.md`](D-02-technical-architecture.md) |
| 3 | TS-01..TS-05 decision records issued | ✅ [`decisions/`](decisions/) — TS-03 blocked, TS-04 proposed, both stated as such |
| 4 | Risk register live, Sec. 10.5 minimum covered | ✅ [`risk-register.md`](risk-register.md), 13 entries |
| 5 | Change Request log opened | ✅ [`change-request-log.md`](change-request-log.md), CR-001 and CR-002 submitted |
| 6 | RTM v1 issued, one row per requirement, no orphans | ✅ [`D-20-rtm.md`](D-20-rtm.md), 307 rows |
| 7 | Annex E open items logged with owner + needed-by | ✅ [`open-items.md`](open-items.md), 25 of 25 |
| 8 | Reporting cadence agreed and template issued | ✅ §4, [`weekly-report-template.md`](weekly-report-template.md) |
| 9 | Written-notes register opened (DES-04) | ✅ [`written-notes.md`](written-notes.md), 5 notes |
| 10 | **M0 accepted in writing by the Client** | ⏳ **Pending** — requires open item #2 (approving authority) |

Item 10 is the ticket's own Definition of Done and cannot be self-certified: TOR Sec. 7.3 requires written
Client confirmation, and the person who gives it is Annex E open item #2.
