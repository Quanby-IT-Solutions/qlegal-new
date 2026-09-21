# QLegal Mobile App — Development Tickets

Source: **Terms of Reference v1.1** — Design and Development of the Quanby Legal ("QLegal") Mobile Application, Quanby Solutions, Inc. Every ticket cites its TOR requirement ID(s); each maps to a UAT test and a Requirements Traceability Matrix row (Annex C). **Annex A** (approved onboarding mockup, 10 screens) and **Annex A-2** (approved in-app design, rebranded — 11 screens) are the binding design references under DES-01; screens without a client design carry proposed mocks pending DSG-1 approval (DES-02). Senior-friendly requirements (SF-*) are contractual acceptance criteria.

**50 tickets · 22 epics · 4 waves:** BLOCKING (gates M2) → CORE (gates M3) → SESSION, DELIVERY & ENGAGEMENT (gates M4) → QUALITY & RELEASE (gates M5/M6/M7).

Screen files referenced below live in `tickets/screens/`; full sheets: `quanby-legal-onboarding-rebrand.png` (Annex A) and `quanby-legal-inapp-rebrand.png` (Annex A-2).

> **Changed since the v1.0 ticket draft.** Four tickets added (**SGN-1**, **QA-5**, **OBS-2**, **HRD-2**), four moved into the blocking wave (**LOC-1**, **OBS-1**, **AUTH-1**, **HRD-1**), two dependency inversions fixed (**AUTH-1** before ONB-6; **NOT-1** before DEL-1), the QA tickets restructured as recurring wave gates, NAV-1's navigation pattern reconciled to Annex A-2, and two requirement-citation errors corrected. Section 6 lists every change with its reason.

---

## 1. Epic map

| Epic key | Label | TOR source | Note |
|---|---|---|---|
| `GOV` | Inception & Governance | D-01, D-02; TS-01..05; Sec. 10 | M0 in ticket form: plan, architecture, risk register, RTM. Everything depends on it. |
| `FND` | Senior-Friendly Foundations | Sec. 5.1; DES-05, DES-12..30; FR-GEN-11 | Design tokens, text sizing, assistive baseline, app shell, support affordance, security notice. Everything else builds on these. |
| `DSG` | Extended Designs & Copy Deck | DES-02, DES-31..33; D-04, D-05 | Remaining screens designed + approved BEFORE build; every string in one approved deck. |
| `LOC` | Localisation & Formats | NFR-LOC-01/02; SF-16; FR-SET-02 | Externalised strings, Taglish architecture, PH date/currency/time. **Blocking wave** — must precede the first screen. |
| `REL` | Build, Release & Stores | TS-06..08; NFR-REL-03/04; DES-34; NFR-LOC-03; D-15, D-16 | CI/CD + signing, then store assets, privacy labels and actual publication (AC-N-06). |
| `OBS` | Analytics & Crash Reporting | NFR-REL-01/06; SEC-09; OBJ-03; INT-10 | Instrumentation foundation (blocking) + vendor/funnel (core). |
| `ONB` | Onboarding (Annex A, Screens 1-10) | Module A; FR-ON-01..10, FR-ON-RES-01..05 | One ticket per approved screen, screenshot attached. Gates milestone M2. |
| `AUTH` | Account, Auth & Session | Module B; FR-AU-01..08 | Sign-in, OTP MFA, recovery, session lifecycle. AUTH-1 precedes ONB-6. |
| `NAV` | App Home & Navigation | **Module J**; FR-NAV-01..07 | The post-onboarding destination: home, navigation shell, browse-only state. Annex A-2 screen 1. |
| `DOC` | Document Upload & Management | Module C; FR-DOC-01..09 | Capture, upload resilience, scan-status handling, list/preview, offline list. |
| `REQ` | Request, Notary & Payment | Module D; FR-REQ-01..09 | One-task-per-screen wizard incl. ENP selection; explicit payment outcomes. |
| `SGN` | Signing Flow | **Module K.1**; FR-SGN-01..06 | "I want to sign a document" — the destination for ONB-3 intent (b). |
| `INV` | Signer Invitation Flow | **Module K.2**; FR-INV-01..06 | "I was invited to sign": deep-link resolution and the invited signer journey. |
| `VID` | Notary Video Session | Module E; FR-VID-01..10 | Lobby checks first; large controls; reconnection paths. |
| `DEL` | Notarized Document Delivery | Module F; FR-DEL-01..05 | Notify, view, download, share, verify, offline view. |
| `NOT` | Notifications | Module G; FR-NOT-01..06 | Push + in-app centre; contextual permission ask. Precedes DEL-1. |
| `SET` | Settings, Profile & Privacy | Module I; FR-SET-01..06, SEC-12 | Text size, language, consents, data-subject rights. |
| `SUP` | Help Content | Module H; FR-SUP-04/05/07 | Contextual help, FAQ, refresher, offline help (FND-4 covers the chat/call affordance). |
| `OPS` | Operability | FR-GEN-10; NFR-REL-02, NFR-REL-05 | Maintenance kill-switch, forced update, feature flags. |
| `HRD` | Client Security Hardening | Sec. 5.2; D-13 | Controls + M2 MASVS pass (blocking); final MASVS, SBOM automation (quality). |
| `QA` | Quality Gates | Sec. 9; SF-35..40, DES-35/36; PERF; D-09..D-14 | Design conformance, accessibility, functional, performance, senior-user. **Recurring at every wave gate.** |
| `CLO` | Handover & Closeout | D-17..D-21; OBJ-07; Sec. 10.6 | Docs, knowledge transfer, final RTM, IP/asset transfer — warranty starts here. |

---

## 2. Build order

### Wave 1 — BLOCKING (delivers M2, Onboarding Release)

| # | Ticket | Why here |
|---|---|---|
| 1 | **GOV-1** Inception, architecture & governance | M0. Plan, architecture and risk register precede all build work |
| 2 | **REL-1** CI/CD, signing & environments | A red pipeline is grounds for rejecting a submission (Sec. 9.1) — it must exist before the first merge |
| 3 | **FND-1** Design tokens, type scale & component library | The vocabulary every later ticket consumes — **including the token vocabulary DSG-1 designs against** |
| 4 | **DSG-1** Extended designs & Copy Deck | Opens here as a continuous workstream running 1–2 sprints ahead of build (DES-02); needs FND-1's tokens to design against |
| 5 | **LOC-1** Localisation architecture | **Must precede the first screen** (NFR-LOC-01) — otherwise onboarding ships hard-coded strings and the retrofit re-opens QA-1 |
| 6 | **FND-2** Text-size & 200% font scaling | The snapshot harness becomes every screen ticket's pre-merge gate |
| 7 | **FND-3** Assistive baseline | Defaults and lint rules, before any screen can ship unlabelled controls |
| 8 | **FND-6** App shell: errors, loading, offline, timeout extension | Shared networking + presentation layer |
| 9 | **FND-4** Persistent support affordance | Route-level wrapper, so new screens inherit coverage |
| 10 | **FND-5** Data-security notice | Consumed by ONB-7 |
| 11 | **OBS-1** Analytics & crash-reporting instrumentation | **Must precede onboarding** (NFR-REL-06) so the OBJ-03 funnel carries data from first UAT |
| 12 | **AUTH-1** Session, sign-in & secure storage | **Moved ahead of ONB-6** — email verification issues a session |
| 13 | **ONB-1** Welcome |  |
| 14 | **ONB-2** How it works |  |
| 15 | **ONB-3** Choose an option |  |
| 16 | **ONB-4** Enter name |  |
| 17 | **ONB-5** Enter email |  |
| 18 | **ONB-6** Verify email |  |
| 19 | **ONB-7** Identity intro + consent |  |
| 20 | **ONB-8** ID capture |  |
| 21 | **ONB-9** Liveness |  |
| 22 | **ONB-10** Success |  |
| 23 | **ONB-11** Resume & persistence |  |
| 24 | **HRD-1** Security hardening controls + M2 MASVS pass | SEC-13 requires a pass at M2, when the app first handles identity data |

**⛔ Gate M2** — all four must clear before M2 acceptance: **QA-1** (Annex A conformance pack, DES-36) · **QA-2** (accessibility pass 1) · **QA-4** (performance pass 1: PERF-01, PERF-02) · **QA-5** (D-09 v1 + onboarding negative-path suite) · zero open S1/S2.

### Wave 2 — CORE (delivers M3: Modules C, D, J, K)

| # | Ticket | Why here |
|---|---|---|
| 25 | **AUTH-2** OTP MFA | Once the session layer is proven |
| 26 | **AUTH-3** Account recovery | Reuses ONB-6 link infrastructure |
| 27 | **OBS-2** Vendor integration, OBJ-03 funnel & production thresholds | Over the Wave 1 instrumentation |
| 28 | **NAV-1** App home & navigation shell | The shell every Module C–K screen mounts inside |
| 29 | **DOC-1** Add a document |  |
| 30 | **DOC-2** List, status & offline list |  |
| 31 | **DOC-3** Preview, rename & confirmed delete |  |
| 32 | **REQ-1** Request wizard (incl. notary selection) |  |
| 33 | **REQ-2** Payment |  |
| 34 | **SGN-1** Signing flow (intent b) | **Blocked until Annex E open item #24 is confirmed** |
| 35 | **INV-1** Signer invitation flow (intent c) |  |

**⛔ Gate M3** — **QA-1** (conformance for Annex A-2 screens delivered this wave) · **QA-2** (pass 2) · **QA-5** (D-09 v2, transaction negative paths, cross-device regression) · zero open S1/S2.

### Wave 3 — SESSION, DELIVERY & ENGAGEMENT (delivers M4: Modules E, F, G, H, I)

| # | Ticket | Why here |
|---|---|---|
| 36 | **VID-1** Pre-join lobby |  |
| 37 | **VID-2** Live session & signature |  |
| 38 | **NOT-1** Notifications | **Moved ahead of DEL-1** — delivery notification depends on the notification layer |
| 39 | **DEL-1** Notarized document delivery |  |
| 40 | **SET-1** Settings, profile & privacy rights |  |
| 41 | **SUP-1** Help content |  |
| 42 | **OPS-1** Maintenance, forced update, feature flags |  |

**⛔ Gate M4** — **QA-1** (remaining screens) · **QA-2** (pass 3) · **QA-5** (full negative-path suite incl. maintenance and forced update) · zero open S1/S2.

### Wave 4 — QUALITY & RELEASE (delivers M5 / M6 / M7)

| # | Ticket | Why here |
|---|---|---|
| 43 | **HRD-2** Final MASVS, SBOM automation, remediation closure |  |
| 44 | **QA-1** (final) Consolidated Design Conformance Pack — D-11, all 21 approved screens |  |
| 45 | **QA-2** (final) Accessibility Conformance Report — D-12 |  |
| 46 | **QA-4** (final) Performance verification across the device matrix — D-14 |  |
| 47 | **QA-5** (final) Full functional regression + final D-09 |  |
| 48 | **QA-3** Senior-user testing round | **Blocks M6** (TOR Sec. 8, constraint 2) |
| 49 | **QA-3** (re-test) Blocking findings re-tested with senior participants | SF-40 |
| 50 | **REL-2** Store readiness & publication |  |
| 51 | **CLO-1** Handover & closeout | Warranty commences |

> **Slots vs tickets.** The sequence has 51 numbered slots for 50 distinct tickets: QA-1, QA-2, QA-4 and QA-5 each run a pass at every wave gate and appear again here for their final deliverable compilation, and QA-3 carries a mandatory re-test slot. Every distinct ticket appears at least once.

### Sequencing rules carried from the TOR

1. No milestone is accepted with an open S1 or S2 defect (Sec. 9.6).
2. Design non-conformance to Annex A or Annex A-2 is **S2 by definition** (DES-36).
3. **QA-1, QA-2, QA-4 and QA-5 are recurring gates**, not end-of-project activities — each runs a pass at every wave gate and a final compilation in Wave 4.
4. DSG-1 approval for a screen MUST precede build of the ticket that owns it (DES-02).
5. A ticket blocked on an Annex E open item MUST NOT proceed on an assumed value; it is logged in the risk register with an owner and needed-by date (Sec. 10.5).
6. Backend enablement gaps (Sec. 3.5) MUST NOT be worked around with insecure client-side substitutes; slippage is a risk-register entry, not a silent scope deferral.
7. Every MUST requirement maps to an RTM row (Annex C) — no orphan rows at any milestone.

---

## 3. Standard Definition of Done

Every ticket below that says **"Standard"** in its Definition of Done means all of the following, in addition to any ticket-specific items:

| # | Standard DoD item | Source |
|---|---|---|
| 1 | Acceptance criteria demonstrated and signed off by the Client's technical focal person | Sec. 9.1 |
| 2 | Unit/widget tests written; business-logic coverage held at ≥ 70%; CI pipeline green | NFR-REL-04, REL-1 |
| 3 | Lint, format and analysis pass with zero errors and zero new warnings | NFR-REL-03 |
| 4 | No hard-coded display strings; no raw colour literals in screen code | NFR-LOC-01, DES-12 |
| 5 | Screenshots at 100% / 150% / 200% font scale, both platforms, attached to the PR — zero layout defects | SF-03, AC-A-01 |
| 6 | Screen-reader pass (VoiceOver + TalkBack): every control labelled, correct focus order, announced state changes | SF-30 |
| 7 | Contrast check on every new token pairing; greyscale render proves nothing depends on colour alone | SF-06, SF-07 |
| 8 | Touch targets and spacing measured against SF-10 / SF-11 | AC-A-04 |
| 9 | Support affordance present and reachable on every screen the ticket adds | SF-27, FND-4 |
| 10 | Contextual help entry mapped, or a documented exemption filed | FR-SUP-04, SUP-1 |
| 11 | Analytics events emitted per the OBS-1 event dictionary | NFR-REL-06 |
| 12 | Negative paths tested — no dead ends | SF-26, QA-5 |
| 13 | RTM row(s) updated with implementation ref, test case ID and evidence link | Annex C |
| 14 | Any design, platform or legal conflict raised **in writing**, never resolved unilaterally | DES-04 |

---

## 4. Coverage check — every TOR requirement family has an owner

| TOR requirement family | Owning ticket(s) |
|---|---|
| Module A — Onboarding: FR-ON-01..10, FR-ON-RES-01..05 | ONB-1..ONB-11 (screenshots attached); FND-5 (data-security notice component consumed by ONB-7) |
| General screen rules: FR-GEN-01..04, 06..08 | FND-1..FND-4 components + every screen ticket |
| Global errors & loading: FR-GEN-05, FR-GEN-09 | FND-6 |
| **Central layout/gesture/timeout rules: FR-GEN-11 (SF-10, SF-11, SF-14, SF-23, SF-24)** | **FND-1 (sizing, spacing, gestures, confirmation) + FND-6 (timeout extension)** |
| Maintenance / kill-switch / forced update / flags: FR-GEN-10, NFR-REL-02, NFR-REL-05 | OPS-1 |
| Module B — Auth & session: FR-AU-01..08 | AUTH-1, AUTH-2, AUTH-3 (+HRD-1 storage guarantees) |
| Module C — Documents: FR-DOC-01..09 | DOC-1, DOC-2 (incl. **FR-DOC-09** offline list), DOC-3 |
| Module D — Request & payment: FR-REQ-01..09 (incl. ENP selection) | REQ-1, REQ-2 |
| **Module J — App home & navigation: FR-NAV-01..07** | **NAV-1** (Annex A-2 screen 1) |
| **Module K.1 — Signing: FR-SGN-01..06** | **SGN-1** |
| **Module K.2 — Signer invitation: FR-INV-01..06** | **INV-1** |
| Module E — Video session: FR-VID-01..10 | VID-1, VID-2 |
| Module F — Delivery: FR-DEL-01..05 | DEL-1 |
| Module G — Notifications: FR-NOT-01..06 | NOT-1 |
| Module H — Support: FR-SUP-01..07 | FND-4 (affordance), SUP-1 (content, incl. **FR-SUP-07** offline help) |
| Module I — Settings & rights: FR-SET-01..06, SEC-12 | SET-1 (text size = FND-2; language = LOC-1) |
| Senior-friendly & accessibility: SF-01..35 | FND-1..3 foundations; enforced per screen; audited by QA-2 |
| Senior-user testing: SF-36..40, AC-S-01..07 | QA-3 (gate for M5/M6) |
| Security & privacy: SEC-01..16, D-13 (MASVS), SBOM | HRD-1 (controls + M2 pass), **HRD-2** (final MASVS + SBOM), AUTH-1, ONB-7 (consent), VID-2 (capture protection), SET-1 (rights), OBS-1 (SEC-09) |
| Performance: PERF-01..11, AC-N-01, D-14 | QA-4 (M2 pass + final) |
| Connectivity & offline: NFR-OFF-01..07 | FND-6 (owner); DOC-1 uploads; **DOC-2 offline list**; **DEL-1 offline document**; **SUP-1 offline help**; FND-4 offline hotline; VID-1 fallback; REQ-2 no-auto-retry |
| Reliability & observability: NFR-REL-01, 03, 04, 06; OBJ-03 funnel | OBS-1 (instrumentation), OBS-2 (funnel + thresholds), REL-1 (lint + coverage gates) |
| Localisation & store compliance: NFR-LOC-01..04; SF-16 | LOC-1; REL-2 (store policies); FND-1 (dark-mode legibility) |
| Design requirements: DES-01..36 | FND-1 (tokens/components), DSG-1 (Modules B–K + Copy Deck), QA-1 (conformance, **21 screens**), REL-2 (DES-34 store assets) |
| **Functional testing: D-09, AC-F-02, AC-F-03, AC-F-07, AC-F-08; Sec. 9.6, 9.7** | **QA-5** |
| Technical scope: TS-01..08; integrations INT-01..10 | GOV-1 (TS-01..05 decisions); REL-1 (TS-06..08); per-epic integration tickets (INT refs inline) |
| Programme objectives OBJ-01..08 | OBJ-01 → QA-1; OBJ-02 → QA-3; OBJ-03 → OBS-1+OBS-2; OBJ-04 → QA-5 (AC-F-02 end-to-end); OBJ-05 → QA-2; OBJ-06 → HRD-1/HRD-2 + Annex D; OBJ-07 → CLO-1 + REL-1; OBJ-08 → FND-4 |
| Deliverables D-01..D-21 | D-01/02 → GOV-1; D-03/04/05 → FND-1 + DSG-1; D-06/07/08 → all build tickets via REL-1; **D-09 → QA-5**; D-10 → QA-3; D-11 → QA-1; D-12 → QA-2; D-13 → HRD-1 + HRD-2; D-14 → QA-4; D-15 → REL-1; D-16 → REL-2; D-17..21 → CLO-1 |

### 4.1 Owner vs consumer — shared requirements

TOR Annex C requires **one RTM row per MUST requirement**, so each requirement needs exactly one **owning** ticket. Sixteen requirements are legitimately touched by more than one ticket: one builds the capability, the others consume it. The owner carries the RTM row and the acceptance evidence; consumers cite the requirement for context only and must not re-implement it.

| Requirement | **Owner** (carries the RTM row) | Consumer(s) | What the consumer does |
|---|---|---|---|
| FR-GEN-03 | **FND-4** | NAV-1 | Mounts screens inside the shell that inherits the affordance |
| FR-GEN-07 | **ONB-11** | ONB-1 | Calls the resume contract on launch |
| FR-GEN-09 | **FND-6** | NAV-1 | Uses the shared loading/empty-state components |
| FR-GEN-11 | **FND-1** (sizing, spacing, gestures, confirmation) + **FND-6** (timeout extension) | every screen ticket | Consumes the components; never re-implements the rules |
| FR-ON-03 | **ONB-3** | NAV-1, SGN-1, INV-1 | Read the recorded intent to serve as its destination |
| FR-ON-07 | **ONB-7** | FND-5 | Supplies the data-security notice component the screen renders |
| FR-DOC-06 | **DOC-2** | INV-1 | Adds the "You are invited to sign" status to the list |
| FR-REQ-03 | **REQ-1** | INV-1 | Resolves, on the recipient's device, the invitations REQ-1 issues |
| FR-VID-06 | **VID-2** | SGN-1 | Reuses the FND-1 signature control; does not build a second one |
| FR-DEL-01..05 | **DEL-1** | SGN-1 | Signed documents are delivered through DEL-1's surface |
| FR-SET-01 | **SET-1** (the Settings control) | FND-2 | Provides the scaling engine the control drives |
| FR-SET-02 | **SET-1** (the Settings control) | LOC-1 | Provides the locale engine the control drives |

Any requirement not listed here has exactly one claimant, and that ticket is its owner.

**Explicitly Client-owned (per TOR Sec. 10.1 / Annex E):** legal and regulatory copy and translations; brand asset pack and Qee assets; third-party credentials and sandboxes (INT-01..10); store developer accounts; accepted-ID list; hotline number and hours; **the signing-service determination (open item #24)**; budget/timeline figures; usability-participant recruitment. Each ticket flags its `[TO BE CONFIRMED]` inputs.

---

## 5. Full tickets

### Epic: `GOV` — Inception & Governance

---

**Title:** [GOV-1] Inception: work plan, technical architecture and engagement governance
**Epic:** `GOV`
**TOR references:** D-01, D-02; TS-01..05; Sec. 3.5 (backend gaps), 3.6, 10.2, 10.4, 10.5; Annex C (RTM)
**Problem / context:** Milestone M0 has its own deliverables that no build ticket owns: the Inception Report (detailed plan, team roster, access needs, risk register, communication plan) and the Technical Architecture Document (app architecture, state management, navigation model, API integration approach, offline strategy, security design). Several TS decisions also need a documented home: minimum OS versions (TS-02: iOS 15+ / Android 8+ with store-current target SDKs), the orientation policy (TS-04: support both orientations or lock portrait with justification — while the video session must still function when rotated), and the rule that the app consumes only the published /api/v1 contracts, never dev-only endpoints (TS-05).
**User story:** As the Client, I want the plan, the architecture and the risk picture agreed in writing before build starts so that every later dispute has a reference and every dependency has an owner.
**Acceptance criteria:**
- *Given* M0, *when* submitted, *then* the Inception Report (D-01) contains the detailed work plan mapped to milestones M0–M7 **and to the four waves in Section 2**, team roster with CVs, environment/access requirements, communication plan, and the initial risk register per Sec. 10.5 — explicitly tracking the four named backend-enablement gaps (bearer tokens, mobile MFA, push infrastructure, native KYC SDK) **and the pending signing-service determination (open item #24)**.
- *Given* the Architecture Document (D-02), *when* approved, *then* it fixes: Flutter single-codebase structure in the Client monorepo (TS-01), state management, the navigation model NAV-1 implements, /api/v1-only integration (TS-05), the offline strategy FND-6 implements, and the security design HRD-1 implements.
- *Given* platform targets, *when* documented, *then* minimum versions are iOS 15.0 / Android 8.0 (API 26) with target SDKs meeting store requirements at each release (TS-02), and the orientation decision is recorded per TS-04 with the video-session rotation requirement carried into VID-2.
- *Given* governance, *when* running, *then* weekly written progress reports and the weekly meeting operate per Sec. 10.2/10.3, blockers escalate within 2 working days, **a Change Request log is opened and presented at each milestone review (Sec. 10.4)**, and the Requirements Traceability Matrix (Annex C) is initialised with one row per MUST requirement, maintained from M0 onward.
- *Given* any [TO BE CONFIRMED] item in Annex E, *when* planning, *then* it is logged with an owner and needed-by date — never silently assumed (per TOR reading rules).
**In scope:** D-01; D-02; TS decision records; risk register; Change Request log; RTM initialisation; reporting cadence.
**Out of scope:** The implementations themselves (owned by build tickets); Client-side approvals (Sec. 10.1).
**Technical notes:** This is milestone M0 in ticket form. Everything else formally depends on it; keep the risk register and RTM living documents, resubmitted at every milestone.
**Definition of done:** M0 accepted in writing; RTM v1 issued; risk register and CR log live.
**Dependencies:** None — first ticket of the engagement.

### Epic: `FND` — Senior-Friendly Foundations

---

**Title:** [FND-1] Design tokens, type scale and component library from Annex A and Annex A-2
**Epic:** `FND`
**TOR references:** DES-05, DES-12..20, DES-21..30; **FR-GEN-06, FR-GEN-11**; SF-01, SF-05, **SF-10, SF-11, SF-14, SF-24**; TS-01
**Problem / context:** Annex A and Annex A-2 are binding but exist only as mockups. Without a coded token set and component library, every screen team will hard-code colours and sizes, making design conformance (DES-35) and the 200% font-scale requirement unenforceable. FR-GEN-11 additionally makes this library the **single owner** of the layout rules that apply everywhere — touch-target sizing, spacing minimums, the tap-equivalent rule for gestures, and the confirmation pattern — so conformance is verifiable by automated measurement rather than screen-by-screen inspection.
**User story:** As the development team, we want the entire approved visual language expressed as named tokens and reusable components so that every screen is brand-correct and senior-legible by construction.
**Acceptance criteria:**
- *Given* the theme, *when* inspected, *then* all brand colours exist only as named tokens: royal-purple #4A0173 (primary actions), deep-purple #2C0D46 (dark surfaces), magenta #B90173 and pink #E0219E (accents), lavender #F4F0F8 / #F9F4FC (backgrounds), white cards — no literal hex values in screen code, enforced by lint (DES-12).
- *Given* the type scale, *when* rendered at device default, *then* body text is ≥ 16–18 pt, captions ≥ 14 pt, line height ≥ 1.4×, no weight below Regular 400 for readable text (SF-01, SF-05, DES-19).
- *Given* the component set, *when* reviewed, *then* it covers: primary/secondary buttons (one primary per screen), cards with approved radii and shadows, gradient progress bar, checkmark guidance list, input field with below-field error slot, the Qee guidance slot, **the destructive-action confirmation dialog (FR-GEN-06, SF-24)**, **the signature-capture control** — large, clearable, retryable without penalty, confirming before submission, **built once here and consumed by both VID-2 (FR-VID-06) and SGN-1 (FR-SGN-04)** — and **the navigation bar per Annex A-2** (DES-21..28).
- *Given* **FR-GEN-11**, *when* the library is audited, *then* every interactive component enforces ≥ 44×44 pt / 48×48 dp targets (SF-10), ≥ 8 dp/pt neighbour spacing with ≥ 16 dp/pt around destructive actions (SF-11), and **every gesture-based interaction exposes a simple-tap equivalent (SF-14)** — verified by an automated measurement/lint check, not by inspection alone.
- *Given* any semantic colour need beyond the palette (error/success/disabled), *when* proposed, *then* it is submitted as a token addition for written Client approval — never added silently (DES-13).
**In scope:** Flutter theme + token file; type scale; core component library incl. confirmation dialog, signature-capture control and nav bar; FR-GEN-11 measurement/lint check; gradient treatments (DES-15); light appearance and dark-mode legibility check (NFR-LOC-04).
**Out of scope:** Screen implementations (ONB/NAV epics); typeface licensing decision (DES-16 — open item #12, Client to confirm).
**Technical notes:** Single source: tokens consumed by all epics. Contrast-check every token pairing against SF-06 now; raise brand-vs-contrast conflicts (e.g. pink on lavender) to the Client per DES-14 rather than altering brand colours.
**Definition of done:** Standard + token file and component gallery reviewed side-by-side against Annex A **and Annex A-2**; contrast report attached; FR-GEN-11 measurement check green; no raw hex in lint sweep.
**Dependencies:** None. Everything else depends on this.

---

**Title:** [FND-2] In-app text-size setting and 200% OS font-scale support
**Epic:** `FND`
**TOR references:** SF-02, SF-03, FR-SET-01, AC-A-01
**Problem / context:** Senior users are the primary constraint of this product. SF-03 requires every screen to survive 200% OS font scaling with zero truncation, and SF-02 requires an in-app text-size control with at least four steps to 200%, persisted. Retrofitting this later means re-testing every screen.
**User story:** As a senior user, I want to make all text bigger — once — and have every screen respect it, so that I can read the app without help.
**Acceptance criteria:**
- *Given* Settings > Text Size, *when* a step is chosen, *then* it applies instantly app-wide and persists across sessions (four steps minimum, up to 200%).
- *Given* OS font scale at 100/150/200%, *when* any screen renders, *then* there is no truncation, clipping, overlap, or unreachable control; layouts reflow and scroll rather than shrink text (SF-03).
- *Given* the primary action with the keyboard open at 200%, *when* a form screen is used, *then* the action remains reachable (SF-13).
- *Given* the evidence pack, *when* a milestone is submitted, *then* screenshots of every screen at all three scales are attached (AC-A-01 evidence).
**In scope:** Scaling architecture (no fixed-height text containers, DES-20); Settings control; automated snapshot tests at 3 scales wired into CI.
**Out of scope:** Per-screen fixes (owned by each screen ticket, verified by this ticket's harness).
**Technical notes:** Build the snapshot harness first — it becomes the acceptance tool every screen ticket runs before merge, and QA-1 reuses it to generate the conformance pack.
**Definition of done:** Standard + harness in CI; Settings control shipped; zero layout defects on the component gallery at 200%.
**Dependencies:** FND-1.

---

**Title:** [FND-3] Assistive-technology baseline: screen reader, reduced motion, feedback
**Epic:** `FND`
**TOR references:** SF-09, SF-30..34, FR-GEN-08, AC-A-05, AC-A-06, AC-A-12
**Problem / context:** VoiceOver/TalkBack operability, Reduce Motion, bold-text and high-contrast OS settings, haptic/audio feedback, and focus management are app-wide behaviours. If they are not established as defaults and lint rules now, every later ticket ships unlabelled controls.
**User story:** As a user relying on a screen reader or reduced motion, I want every control labelled and every state change announced so that I can complete notarization without sight of the screen.
**Acceptance criteria:**
- *Given* any component from FND-1, *when* used with VoiceOver/TalkBack, *then* it has a meaningful label, correct focus order, announced state changes, and no "button, button" elements (SF-30).
- *Given* OS Reduce Motion, *when* enabled, *then* non-essential transitions become fades; no information is motion-only (SF-31).
- *Given* OS high-contrast and bold-text settings, *when* enabled, *then* no layout breakage occurs (SF-09).
- *Given* any modal, *when* opened, *then* focus is not trapped without an accessible dismissal (SF-34).
- *Given* key confirmations (capture taken, step done, error), *when* they occur, *then* haptic/audio feedback fires per the settings toggles (**SF-32**).
- *Given* an external keyboard or switch control, *when* used, *then* every essential function is operable (SF-33).
**In scope:** Semantics defaults on every FND-1 component; motion policy; feedback service exposing the SF-32 toggles SET-1 surfaces; keyboard/switch-control support; CI accessibility lint.
**Out of scope:** Per-screen walkthrough recordings (QA-2).
**Technical notes:** Decorative Qee imagery is hidden from the accessibility layer; informative Qee imagery (e.g. head-turn guidance) carries descriptions (DES-11).
**Definition of done:** Standard + component gallery passes a full screen-reader walkthrough on both platforms, recorded.
**Dependencies:** FND-1.

---

**Title:** [FND-4] Persistent one-tap human help: chat + hotline on every screen
**Epic:** `FND`
**TOR references:** SF-27..29, FR-SUP-01..03, FR-SUP-06, FR-GEN-03, AC-F-06, NFR-OFF-04
**Problem / context:** The TOR makes "help never more than one tap away" a 100%-of-screens acceptance criterion, audited by screen inventory — including camera, liveness and video-session screens. Bolting it on per-screen guarantees gaps.
**User story:** As a user who gets stuck anywhere, I want to reach a person — chat or phone — in one tap, so that being stuck never means giving up.
**Acceptance criteria:**
- *Given* any screen including modals, capture, liveness and video session, *when* rendered, *then* the support affordance is visible, meets SF-10 sizing, is in the accessibility focus order (FR-SUP-06), and is never behind a menu, gesture or scroll (SF-27, SF-28).
- *Given* "Call", *when* tapped, *then* the dialler opens pre-filled with the hotline; outside stated hours a "Request a call back" form is offered (FR-SUP-02; number = open item #9).
- *Given* "Chat", *when* opened, *then* the user's context (screen, step, account ref) attaches automatically (FR-SUP-03).
- *Given* the same step failed twice, *when* the second failure occurs, *then* help is proactively surfaced (SF-29).
- *Given* no connectivity, *when* support is opened, *then* the phone number is still shown and dialable (NFR-OFF-04).
**In scope:** Global support overlay/sheet; context payload; screen-inventory audit script producing the AC-F-06 evidence table, keyed off the NAV-1 route registry.
**Out of scope:** Chat vendor selection (INT-09 — open item #5); FAQ content authoring (SUP-1, Client-approved copy).
**Technical notes:** Implement as a route-level wrapper so new screens inherit it by default — the audit then verifies, not enforces.
**Definition of done:** Standard + inventory audit shows 100% coverage; offline dial test passes.
**Dependencies:** FND-1, FND-3.
**Screen reference:** `11-help-support.png` — Annex A — approved "Need help? We're here for you" treatment: chat + hotline with hours

---

**Title:** [FND-5] Data-security notice component
**Epic:** `FND`
**TOR references:** Annex A (persistent elements), FR-ON-07, SEC-07, SEC-08, SF-15
**Problem / context:** Annex A includes an approved data-security notice ("Your data is safe with us…") that reassures users at trust-critical moments. It must exist as a reusable, approved-copy component before onboarding screens consume it.
**User story:** As a first-time user handing over my ID, I want a plain statement of how my data is protected so that I feel safe continuing.
**Acceptance criteria:**
- *Given* the component, *when* rendered, *then* it reproduces the approved deep-purple treatment, copy and "Learn more about security" action exactly as Annex A.
- *Given* "Learn more", *when* tapped, *then* an approved plain-language security page opens (Grade 5–6 reading level, SF-15).
- *Given* screen 7 (identity intro), *when* built, *then* it consumes this component adjacent to the consent capture (FR-ON-07).
**In scope:** Component; security explainer page shell (copy from Client Copy Deck, DES-32).
**Out of scope:** Consent recording mechanics (ONB-7).
**Technical notes:** Copy is Client-supplied legal/regulatory text — never Developer-authored (DES-32).
**Definition of done:** Standard + rendered side-by-side with Annex A; copy approved in Copy Deck.
**Dependencies:** FND-1.
**Screen reference:** `12-security-notice.png` — Annex A — approved data-security notice

---

**Title:** [FND-6] App shell: global errors, loading, connectivity, offline and timeout extension
**Epic:** `FND`
**TOR references:** FR-GEN-05, FR-GEN-09, **FR-GEN-11**; **SF-23**; SF-26; NFR-OFF-01, NFR-OFF-03, NFR-OFF-06, NFR-OFF-07; AC-A-09
**Problem / context:** The TOR bans raw error codes, unexplained blank screens and dead ends everywhere — and requires a persistent non-alarming connectivity indicator, preservation of form input across connectivity loss, plain "connection required" gating, and sensible timeouts with backoff that never auto-retry non-idempotent operations. **FR-GEN-11 additionally makes this shell the single owner of SF-23's timeout behaviour**: the expiry warning, the one-tap "I need more time" extension, and preservation of entered data. These are app-wide behaviours; without one owner every epic reinvents them inconsistently.
**User story:** As a user on a jeepney with flickering signal, I want the app to stay calm, keep my typing, and tell me plainly what is happening so that a bad connection never feels like my mistake.
**Acceptance criteria:**
- *Given* any error, *when* surfaced, *then* it is plain language (what happened → why → what to do), never a raw code or provider message; a small support-referenceable code may appear beneath (FR-GEN-05).
- *Given* any operation over 1 second, *when* running, *then* a friendly mascot-consistent progress state with reassuring copy shows — never an unexplained blank screen (FR-GEN-09).
- *Given* connectivity loss, *when* detected, *then* a persistent, non-alarming plain-language indicator appears, and form input is preserved locally and submitted on return (NFR-OFF-01, NFR-OFF-03).
- *Given* a step that cannot complete offline, *when* the user would start it, *then* the app states plainly that a connection is required first (NFR-OFF-06).
- *Given* **any timed step**, *when* the timeout is longer than 5 minutes and approaching expiry, *then* the shell warns the user before expiry, offers a **one-tap "I need more time" extension**, and preserves all entered data if it does expire; **no step anywhere may impose a timeout shorter than 5 minutes** (SF-23, AC-A-09).
- *Given* network calls, *when* made, *then* sensible timeouts + retry with exponential backoff apply, and non-idempotent operations (notably payment) are never retried without explicit user confirmation (NFR-OFF-07).
- *Given* any failure state anywhere, *when* reviewed, *then* a forward path exists — retry, alternative, or human help; dead-end screens are prohibited (SF-26).
**In scope:** Global error mapper + presenter; loading-state components; connectivity monitor + banner; offline input-preservation service; **session/step timeout service with warning + extension UI**; HTTP client policy (timeouts/backoff/idempotency).
**Out of scope:** Screen-specific recovery copy (owning tickets, from Copy Deck).
**Technical notes:** Deliver as the shared networking + presentation layer every epic consumes; the negative-path tests here become QA-5's AC-F-03 evidence base.
**Definition of done:** Standard + fault-injection suite (airplane mode, 2G throttle, 504s) green; timed-step extension demonstrated end-to-end.
**Dependencies:** FND-1.
**Screen reference:** `mock_offline.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `DSG` — Extended Designs & Copy Deck

---

**Title:** [DSG-1] Extended screen designs for Modules B–K and the Copy Deck
**Epic:** `DSG`
**TOR references:** DES-02, DES-04, DES-05, DES-31..33; D-04, D-05; SF-15, SF-16
**Problem / context:** Annex A covers onboarding (10 screens) and Annex A-2 covers the core in-app journey (11 screens); the remaining screens — sign-in, OTP, recovery, document preview/delete, review & pay, payment outcomes, **the signing flow**, invitation states, settings and privacy, help, maintenance and forced update, offline/error states — still MUST be designed as a direct extension of the approved design language and approved by the Client BEFORE development of the owning ticket (DES-02). Every string in the app must live in one version-controlled Copy Deck with readability scores, approved before implementation (DES-31/32). Skipping this puts every non-onboarding ticket at risk of rejection.
**User story:** As the Client, I want to approve what every screen will look like and say before code is written so that conformance review is confirmation, not conflict.
**Acceptance criteria:**
- *Given* the screens not covered by Annex A or Annex A-2, *when* designs are submitted, *then* every screen extends the approved language (tokens, cards, one task per screen, Qee guidance where approved) and carries the full SF-* rules; **Client approval is obtained in writing before the owning ticket starts build** (DES-02).
- *Given* the Copy Deck, *when* delivered, *then* it covers every string, empty state, error, notification and support message, with Grade 5–6 readability scores per SF-15, structured for English/Filipino/Taglish (SF-16); onboarding copy matches Annex A verbatim and in-app copy matches Annex A-2 verbatim (DES-33).
- *Given* legal or regulatory statements, *when* needed, *then* they are Client-supplied — never Developer-authored (DES-32).
- *Given* any platform-convention conflict, *when* found, *then* it is raised in writing with a recommendation per DES-04, not resolved unilaterally.
- *Given* **the navigation pattern**, *when* any proposed screen is reviewed, *then* it is reconciled to **Annex A-2's approved navigation bar**; Annex A-2 governs (DES-01) and every proposed placeholder showing a different pattern is corrected during approval.
- *Given* **the signing flow (SGN-1)**, *when* its designs are prepared, *then* they follow the Client's written determination on **open item #24** — design MUST NOT proceed on an assumed answer.
**In scope:** Design files for all DES-02 screens (D-04); Copy Deck (D-05) with readability report; approval workflow tracking; navigation-pattern reconciliation.
**Out of scope:** Annex A and Annex A-2 themselves (already approved and binding); translations (Client-supplied, Developer-implemented).
**Technical notes:** Run 1–2 sprints ahead of build throughout — this ticket stays open as a workstream until the last module design is approved. Track approval status per screen so build tickets can check their gate before starting.
**Definition of done:** All DES-02 designs approved in writing; Copy Deck v1 approved; both under version control; navigation pattern reconciled to Annex A-2.
**Dependencies:** FND-1 (token vocabulary).
**Blocks:** every ticket whose screens await DES-02 approval. The **signing-flow designs cannot be produced at all** until Annex E open item #24 is confirmed, which in turn blocks SGN-1.

### Epic: `LOC` — Localisation & Formats

---

**Title:** [LOC-1] Localisation architecture: Taglish-ready strings and Philippine formats
**Epic:** `LOC`
**TOR references:** NFR-LOC-01, NFR-LOC-02; SF-16; FR-SET-02; DES-18; AC-A-13, AC-N-05
**Problem / context:** All user-facing strings must be externalised (zero hard-coded display strings), the content architecture must accommodate English, Filipino and mixed-register Taglish without truncation or layout breakage (verified by pseudo-localisation with longest-string sampling on every screen at 200% font scale), and dates/times/currency must follow Philippine conventions throughout. **This ticket sits in the blocking wave**: building the ten onboarding screens first would embed strings and force a retrofit that contradicts NFR-LOC-01 and re-opens the QA-1 conformance pack.
**User story:** As a user more comfortable in Taglish, I want the app to speak my register everywhere — with nothing cut off or misformatted.
**Acceptance criteria:**
- *Given* the codebase, *when* linted, *then* no hard-coded display strings exist; all strings resolve from the externalised Copy Deck structure (NFR-LOC-01, AC-N-05).
- *Given* pseudo-localisation with longest-string sampling, *when* run on every screen at 200% font scale, *then* zero truncation or layout breakage (SF-16 + SF-03 combined test, AC-A-13).
- *Given* dates, times, currency and numbers, *when* displayed anywhere, *then* Asia/Manila, PHP, 12-hour AM/PM conventions apply (NFR-LOC-02).
- *Given* the language setting (FR-SET-02), *when* changed, *then* it applies app-wide immediately and persists; final language configuration per open item #10.
**In scope:** String externalisation + lint rule; locale plumbing; formatting utilities; pseudo-localisation CI job; the language-switch API that SET-1 surfaces.
**Out of scope:** Translation content (Client-supplied for approval, Sec. 3.6); the Settings UI itself (SET-1).
**Technical notes:** Land immediately after FND-1 — **before ONB-1** — so no screen is ever authored with embedded strings.
**Definition of done:** Standard + pseudo-localisation job green in CI; hard-coded-string lint rule active and enforced on every subsequent PR.
**Dependencies:** FND-1; DSG-1 (Copy Deck structure).

### Epic: `OBS` — Analytics & Crash Reporting

---

**Title:** [OBS-1] Crash reporting and analytics instrumentation (foundation)
**Epic:** `OBS`
**TOR references:** NFR-REL-01, NFR-REL-06; SEC-09; AC-N-07
**Problem / context:** OBJ-03 (reduced onboarding abandonment) is a programme-level success measure — it cannot be evidenced without a funnel, and a funnel instrumented **after** the onboarding screens are built has no data during M2 UAT. NFR-REL-06 therefore requires event emission to be built into the shared components and in place before the onboarding screens are accepted.
**User story:** As the product owner, I want the app already emitting the right events the first time a real user touches onboarding — so M2 UAT tells me where people drop off.
**Acceptance criteria:**
- *Given* crash reporting, *when* integrated, *then* builds are release-tagged with symbolicated stack traces (NFR-REL-01).
- *Given* the event dictionary, *when* agreed with the Client, *then* it defines every event the OBJ-03 funnel needs across ONB-1..10 — step view, step complete, drop-off, resume, retry, help invocation — plus the transaction events for later waves.
- *Given* the FND-1 components, *when* instrumented, *then* events fire from the shared components (button taps, step transitions) so screens inherit tracking rather than adding it per screen (NFR-REL-06).
- *Given* any emitted payload, *when* inspected, *then* it contains no personal data, document content or identity data; SDKs are listed in the Privacy Notice and consent-gated where required; data residency per open item #14 (SEC-09).
- *Given* vendor selection (INT-10 — open item #5), *when* still pending, *then* the app ships behind an abstraction so the vendor can change without re-instrumenting.
**In scope:** Reporting + analytics abstraction; event dictionary agreed with Client; instrumentation inside FND-1 components; consent gating.
**Out of scope:** Vendor procurement (Client); the funnel dashboard and production thresholds (OBS-2); marketing analytics (out of TOR scope).
**Technical notes:** Ship before ONB-1 so onboarding is instrumented from its first commit. AC-N-07 requires the funnel to be reporting from M2.
**Definition of done:** Standard + event dictionary approved; events verified emitting from the component gallery with zero PII in payloads.
**Dependencies:** FND-1.

---

**Title:** [OBS-2] Vendor integration, OBJ-03 funnel and production thresholds
**Epic:** `OBS`
**TOR references:** OBJ-03; NFR-REL-01; PERF-10, PERF-11 monitoring; INT-10; AC-N-07
**Problem / context:** With instrumentation in place from OBS-1, this ticket wires the selected vendor, builds the funnel the Client reads, and stands up alerting against the production reliability thresholds (≥ 99.5% crash-free sessions rolling 7-day; ≤ 0.47% ANR).
**User story:** As the product owner, I want a funnel I can open and an alert that reaches me — without ever collecting who the users are.
**Acceptance criteria:**
- *Given* the selected vendor (open item #5), *when* wired behind the OBS-1 abstraction, *then* no re-instrumentation of screens is required.
- *Given* the funnel, *when* viewed, *then* onboarding drop-off is visible step by step across ONB-1..10, with resume, retry and help-invocation rates, and is measurable against the OBJ-03 target (open item #3).
- *Given* production monitoring, *when* live, *then* crash-free session rate and ANR rate are tracked with alerting at the PERF-10/PERF-11 thresholds, feeding QA-4.
- *Given* SEC-09, *when* the integration is audited, *then* no personal data leaves the device through analytics or crash reporting.
**In scope:** Vendor integration; funnel dashboard; alerting; QA-4 threshold feed.
**Out of scope:** Vendor procurement (Client); instrumentation (OBS-1).
**Technical notes:** Confirm open item #3 (target completion rate) so the funnel has a line to measure against.
**Definition of done:** Standard + funnel visible end-to-end on staging with synthetic traffic; alerting verified firing.
**Dependencies:** OBS-1; INT-10; open items #3, #5.

### Epic: `AUTH` — Account, Auth & Session

---

**Title:** [AUTH-1] Sign-in, session lifecycle and secure storage
**Epic:** `AUTH`
**TOR references:** FR-AU-01, FR-AU-04, FR-AU-05, FR-AU-06, FR-AU-08; SEC-01..05; INT-02
**Problem / context:** Native bearer-token auth is a named backend-enablement gap (Sec. 3.5). Sessions must persist so routine reopening never forces re-auth; expiry must return the user to where they were with data preserved; tokens live only in Keychain/Keystore; no passwords stored on device. **This ticket is sequenced before ONB-6** because email verification issues a session — the session layer cannot follow the screen that depends on it.
**User story:** As a returning user, I want the app to simply open — and when my session does expire, to be told plainly and returned to where I was after signing in again.
**Acceptance criteria:**
- *Given* a valid session, *when* the app reopens, *then* no re-authentication is demanded (FR-AU-01).
- *Given* expiry, *when* it occurs mid-task, *then* a plain-language notice leads to sign-in and, after success, back to the prior context with in-progress data preserved where the backend permits (FR-AU-04); the pre-expiry warning and extension come from FND-6 (SF-23).
- *Given* sign-out, *when* confirmed, *then* all local session material, cached documents and tokens are cleared (FR-AU-05, SEC-05).
- *Given* storage inspection, *when* audited, *then* tokens exist only in Keychain/Keystore-backed encrypted storage, never in logs/analytics/backups (SEC-02..04); TLS 1.2+ only, no cleartext (SEC-01); no passwords or raw credentials on device (FR-AU-08).
- *Given* optional biometric unlock, *when* offered, *then* it is convenience-only, default off, and never substitutes for notarial identity verification (FR-AU-06).
- *Given* **email verification (ONB-6)**, *when* it succeeds, *then* this layer issues and persists the resulting session so the flow can advance to ONB-7.
**In scope:** Auth client; secure token store; expiry/return-path handling; sign-out purge; biometric unlock toggle; session issuance on email verification.
**Out of scope:** MFA (AUTH-2); recovery (AUTH-3); backend token endpoints (Client backend team — coordinate per Sec. 3.5).
**Technical notes:** Specify the exact client interface needed for bearer tokens and MFA to the backend team in week 1; track slippage in the risk register. **No insecure client-side substitutes** (e.g. storing raw credentials to replay sign-in).
**Definition of done:** Standard + secure-storage audit evidence attached.
**Dependencies:** FND-1..3, FND-6; INT-02.
**Screen reference:** `mock_signin.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `ONB` — Onboarding (Annex A, Screens 1-10)

---

**Title:** [ONB-1] Screen 1: Welcome (Qee introduction)
**Epic:** `ONB`
**TOR references:** FR-ON-01; FR-GEN-07; SF-17, SF-27; DES-06..09; SEC-10
**Problem / context:** First contact sets the tone for a user who may be anxious about technology. FR-ON-01 requires the Quanby Legal lockup, Qee's introduction, one primary action, a subordinate sign-in path, and — critically — no OS permission requests on first launch.
**User story:** As a first-time user, I want a warm, plain welcome that promises guidance so that I feel this app is for someone like me.
**Acceptance criteria:**
- *Given* first launch, *when* the screen renders, *then* it matches the attached Annex A screen: Quanby Legal logo + wordmark, "Your Electronic Notarization Guide", Qee waving, "Hi! I'm Qee" card with the reassurance copy, and one primary button ("Let's get started").
- *Given* a returning user with a valid session, *when* the app launches, *then* onboarding is bypassed and the app resumes at the correct state (FR-GEN-07, AUTH-1).
- *Given* first launch, *when* observed, *then* **no OS permission prompt appears** (SEC-10).
- *Given* a returning user without a session, *when* on this screen, *then* a visually subordinate sign-in entry with a full-size touch target is available.
- *Given* VoiceOver/TalkBack, *when* reading, *then* content is announced in logical order; text survives 200% scale (screenshots attached to PR).
**In scope:** Screen build; launch routing (session check); sign-in entry point.
**Out of scope:** Sign-in flow itself (AUTH-1); resume logic across steps (ONB-11).
**Technical notes:** Qee asset from the Client asset pack (DES-10 — no redraws). Logo per DES-06: exact mark, no recolouring or effects.
**Definition of done:** Standard + Design Conformance side-by-side at 100%/200%, both platforms.
**Dependencies:** FND-1..6, LOC-1, OBS-1, AUTH-1.
**Screen reference:** `01-welcome.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-2] Screen 2: How it works
**Epic:** `ONB`
**TOR references:** FR-ON-02; SF-15, SF-18, SF-20, SF-21
**Problem / context:** Expectation-setting screen. The four approved steps (Upload → Verify → Meet a notary → Receive) must read at Grade 5–6 level and survive 200% font scale by scrolling, never shrinking.
**User story:** As a user who has never notarized online, I want the whole journey shown in four short steps so that I know what I am agreeing to start.
**Acceptance criteria:**
- *Given* the screen, *when* rendered, *then* the four iconographic steps with connecting arrows match the attached screen, each one short sentence.
- *Given* 200% font scale, *when* content exceeds the viewport, *then* the screen scrolls vertically with "Continue" remaining reachable; **no horizontal scrolling ever**.
- *Given* back navigation, *when* used, *then* the user returns to Screen 1 with nothing lost (SF-21).
- *Given* the progress bar, *when* shown, *then* it reflects step position graphically **and as text** for screen readers (SF-20).
**In scope:** Screen build; step-list component reuse.
**Out of scope:** Copy authoring (Copy Deck, DES-31/33 — verbatim from Annex A).
**Technical notes:** Steps are informational, not interactive — keep them out of the tab/focus order except as readable content.
**Definition of done:** Standard + conformance screenshots.
**Dependencies:** ONB-1.
**Screen reference:** `02-how-it-works.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-3] Screen 3: Choose an option (intent routing)
**Epic:** `ONB`
**TOR references:** FR-ON-03; SF-10, SF-12; AC-F-08
**Problem / context:** The four approved intents route the entire post-onboarding experience. Options must be large single-column cards, individually selectable by touch and screen reader, and the recorded intent must demonstrably change the destination after Screen 10 — including the deferred-verification "just exploring" path. **Each of the four intents now has a real owning destination**; intent (b) routes to SGN-1, not to the notarization wizard.
**User story:** As a user, I want to say what I came to do in one tap so that the app takes me there without a maze of menus.
**Acceptance criteria:**
- *Given* the screen, *when* rendered, *then* exactly four card options appear as attached: Notarize a document / Sign a document / I was invited to sign / I'm just exploring — full-width, icon + label, SF-10 touch targets, generous spacing, one task per screen (SF-12).
- *Given* a selection, *when* made, *then* intent is recorded and transmitted to the backend, and determines the post-Screen-10 destination: **(a) → REQ-1 notarization wizard; (b) → SGN-1 signing flow; (c) → INV-1 invitation entry / deep-link resolution; (d) → NAV-1 browse-only home** with identity verification deferred until a real transaction (FR-ON-RES-03).
- *Given* a change of mind, *when* the user returns to this screen before completing onboarding, *then* the choice is changeable (reversible).
- *Given* screen reader use, *when* traversing, *then* each option is individually focusable and announceable.
**In scope:** Screen; intent persistence; destination routing contract consumed by ONB-10 and NAV-1.
**Out of scope:** The destination flows themselves (REQ-1, SGN-1, INV-1, NAV-1).
**Technical notes:** Intent drives ONB-10's button label ("Start my notarization") — store it where Screen 10 and NAV-1 can both read it.
**Definition of done:** Standard + routing demonstrated for all four intents in integration test (AC-F-08).
**Dependencies:** ONB-2.
**Screen reference:** `03-choose-option.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-4] Screen 4: Enter name
**Epic:** `ONB`
**TOR references:** FR-ON-04; FR-ON-RES-02; SF-06, SF-07, SF-13, SF-19
**Problem / context:** First data entry. Fields must be single-column, validated on submit (not per keystroke), with errors below the field in accessible colour **plus** a non-colour indicator, and copy explaining the name must match the government ID because it goes on the notarial record.
**User story:** As a user, I want to give my name once, plainly, and be told why it must match my ID so that verification later does not surprise-fail me.
**Acceptance criteria:**
- *Given* the screen, *when* rendered, *then* First name / Last name appear as separate labelled single-column fields with Qee writing illustration, matching the attached screen.
- *Given* the keyboard, *when* open, *then* the focused field scrolls into view and "Continue" remains reachable (SF-13); keyboard type = name, autocapitalise words, autocorrect off.
- *Given* invalid/empty input, *when* submitted, *then* a plain-language error appears directly beneath the offending field with **icon + text, never colour alone** (SF-06, SF-07); pattern: what happened → why → what to do (SF-19).
- *Given* back navigation, *when* the user returns, *then* entered values persist (FR-ON-RES-02).
- *Given* the legal note, *when* read, *then* it states plainly the name should match the government-issued ID and will appear on the notarial record.
**In scope:** Screen; field validation; persistence hookup.
**Out of scope:** Optional middle name/suffix unless present in Annex A (they are not — excluded).
**Technical notes:** Server-side name rules from the /api/v1 contract; validate on submit only.
**Definition of done:** Standard.
**Dependencies:** ONB-3.
**Screen reference:** `04-your-name.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-5] Screen 5: Enter email
**Epic:** `ONB`
**TOR references:** FR-ON-05; SF-19
**Problem / context:** Email is the account anchor. Duplicate addresses must route helpfully to sign-in with the address pre-filled — never a bare error — and format errors must teach, not scold.
**User story:** As a user, I want to give my email and be told exactly why it is needed so that I trust what will arrive in my inbox.
**Acceptance criteria:**
- *Given* the screen, *when* rendered, *then* it matches the attached: single email field, Qee with envelope, copy explaining the email secures the account and delivers updates.
- *Given* a malformed address, *when* submitted, *then* the message follows the approved plain pattern (e.g. "That email address doesn't look complete. It should look like juan@email.com.").
- *Given* an address that already has an account, *when* submitted, *then* the user is routed to sign-in **with the address pre-filled** ("You already have an account — sign in instead") — never a bare error.
- *Given* a valid new address, *when* submitted, *then* the verification email is triggered and the flow advances to Screen 6.
**In scope:** Screen; validation; duplicate-account routing.
**Out of scope:** Verification mechanics (ONB-6); sign-in (AUTH-1).
**Technical notes:** Keyboard type email; autocorrect/autocapitalise off. Duplicate detection via backend response, surfaced as a path not an error.
**Definition of done:** Standard.
**Dependencies:** ONB-4.
**Screen reference:** `05-your-email.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-6] Screen 6: Email verification (link)
**Epic:** `ONB`
**TOR references:** FR-ON-06; SF-22, SF-23, SF-26
**Problem / context:** The highest-abandonment step for non-technical users. The TOR requires automatic detection of verification (deep link **and** polling/push), a 60-second-max resend countdown, "Change email" with data preserved, and survival of backgrounding/force-close. Expired links must never dead-end.
**User story:** As a user, I want the app to notice by itself when I have clicked the email link so that I am not lost between my inbox and the app.
**Acceptance criteria:**
- *Given* the screen, *when* rendered, *then* it matches the attached: sent-state illustration, **the exact address used**, Qee-voice instructions including spam-folder reminder, "Open Email", and "Resend email / Change email" recovery links.
- *Given* the emailed link, *when* tapped on the device, *then* the deep/universal link returns the user into the app advancing to Screen 7, **with AUTH-1 issuing the session**; *and given* verification on another device, *then* polling or push advances the app without manual navigation.
- *Given* "Resend", *when* tapped, *then* it is enabled after a visible, screen-reader-announced countdown of at most 60 seconds and produces a new email.
- *Given* "Change email", *when* used, *then* Screen 5 reopens with the current value editable and prior data intact.
- *Given* an expired or used link, *when* opened, *then* a plain-language screen offers one-tap "Send me a new link" (SF-26 — no dead ends).
- *Given* backgrounding, force-close and relaunch, *when* the user returns, *then* the flow resumes here correctly; **no in-app timeout under 5 minutes** (SF-23, FND-6).
**In scope:** Screen; deep-link + polling/push detection; resend/change paths; expired-link recovery screen; Universal Links / App Links association files.
**Out of scope:** Link validity period (open item #7 — recommend 24h); mail template (Client); session issuance mechanics (AUTH-1).
**Technical notes:** Universal Links / App Links configuration is a store-submission dependency — set up signing and association files **now**, not at M6. INV-1 and AUTH-3 both reuse this infrastructure.
**Definition of done:** Standard + background/force-close survival test recorded.
**Dependencies:** ONB-5, **AUTH-1**.
**Screen reference:** `06-verify-email.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-7] Screen 7: Identity verification introduction + consent
**Epic:** `ONB`
**TOR references:** FR-ON-07; SEC-07, SEC-08, SEC-10; FND-5
**Problem / context:** Legal gateway to biometrics. Consent must be explicit, unbundled, affirmative (no pre-ticks), recorded server-side with timestamp and notice version; the camera permission may only be requested after this screen with a plain pre-permission explanation; denial must produce a recovery screen, never a dead end.
**User story:** As a user, I want to be told — before any camera opens — what will be captured, why the law requires it, and how it is protected, so that my consent is real.
**Acceptance criteria:**
- *Given* the screen, *when* rendered, *then* it matches the attached: explanation copy, Qee holding an ID, and the three assurance pills (Secure & private / Quick & easy / Legally compliant), plus the data-security notice component (FND-5) and accepted-ID list (open item #6).
- *Given* consent, *when* captured, *then* it is an **affirmative, unbundled action** linked to the Privacy Notice version, recorded server-side with timestamp; **pre-ticked consent is prohibited** (SEC-08).
- *Given* Continue after consent, *when* the camera permission is requested, *then* it is preceded by a plain-language explanation and occurs **only after this screen** (SEC-10).
- *Given* permission denial, *when* it happens, *then* a recovery screen explains the consequence and offers a one-tap OS-settings route **and** one-tap human help — no crash, no dead end.
**In scope:** Screen; consent capture + server recording; pre-permission and denial-recovery screens.
**Out of scope:** KYC SDK invocation (ONB-8); accepted-ID list content (Client).
**Technical notes:** The consent record is audit-relevant — confirm the /api/v1 consent endpoint contract early (backend enablement risk, Sec. 3.5). SET-1's consent view reads these records.
**Definition of done:** Standard + consent row verified server-side in integration test.
**Dependencies:** ONB-6, FND-5.
**Screen reference:** `07-identity-intro.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-8] Screen 8: Government ID photo capture
**Epic:** `ONB`
**TOR references:** FR-ON-08; INT-03; SF-10, SF-22, SF-29
**Problem / context:** Camera capture through the KYC provider's native SDK (incumbent HyperVerge — a known backend-enablement gap, Sec. 3.5). The approved checkmark tips must be reproduced exactly; rejections must translate provider errors into one specific corrective instruction; three attempts minimum before escalation to human help.
**User story:** As a user with shaky hands and an old phone, I want big controls, clear tips, and forgiving retries so that photographing my ID does not defeat me.
**Acceptance criteria:**
- *Given* the screen, *when* rendered, *then* it matches the attached: title, framed ID guide with corner marks, and the **exact approved checkmark tips** (all corners visible / avoid glare and shadows / text readable).
- *Given* the capture control, *when* measured, *then* it exceeds SF-10 sizing with generous margin from screen edges; live SDK guidance surfaces where supported.
- *Given* a capture, *when* taken, *then* a review step offers **equally discoverable** "Retake" and "Use this photo".
- *Given* an ID type requiring both sides, *when* flowed, *then* each side is its own one-task screen with its own guidance.
- *Given* a provider rejection, *when* shown, *then* the reason is plain language with **one** corrective instruction (e.g. "The photo was a bit blurry. Let's take it again — hold the phone steady and tap the button once.").
- *Given* three failed attempts, *when* reached, *then* human help is proactively offered (SF-29); a clearly-labelled gallery-select secondary action is available where the platform permits.
**In scope:** SDK integration (native invocation); capture/review UI; retry + escalation; rejection-message mapping table.
**Out of scope:** Liveness (ONB-9); SDK licence/keys (Client, INT-03).
**Technical notes:** Native (non-web) KYC SDK invocation requires backend enablement — specify the exact client interface needed and log slippage in the risk register per Sec. 3.5. **Do NOT work around with insecure substitutes.**
**Definition of done:** Standard + rejection-mapping table reviewed against provider error codes.
**Dependencies:** ONB-7; INT-03 credentials.
**Screen reference:** `08-id-verification.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-9] Screen 9: Liveness check
**Epic:** `ONB`
**TOR references:** FR-ON-09; SF-18, SF-23, SF-31, **SF-32**, SF-35; INT-03
**Problem / context:** The step most likely to exclude the users the product exists for. Instructions must come one at a time in large type, multi-modal (text + illustration, spoken + haptic where supported), with an unhurried readiness cue, ≥ 3 attempts, and — where the SDK cannot be made accessible — a documented assisted alternative reachable in one tap.
**User story:** As a user who cannot move quickly or see the screen well, I want unhurried, spoken, one-at-a-time instructions and a human fallback so that a machine check cannot lock me out of a legal service.
**Acceptance criteria:**
- *Given* the screen, *when* rendered, *then* it matches the attached: face circle, single large instruction ("Great! Now turn your head slightly to the right."), progress dots.
- *Given* instructions, *when* delivered, *then* **exactly one at a time** (SF-18), visually + illustrated, with spoken audio and haptic cues where supported, **honouring the feedback settings from FND-3 (SF-32)**.
- *Given* capture start, *when* imminent, *then* a clear readiness cue/countdown precedes it; **no inactivity timeout under 5 minutes** (SF-23, FND-6).
- *Given* Reduce Motion, *when* enabled, *then* the experience respects it (SF-31).
- *Given* a failure, *when* shown, *then* the reason is plain with ≥ 3 attempts and proactive human help on repeat failure (SF-29).
- *Given* an SDK accessibility gap, *when* identified, *then* the **assisted alternative** (one-tap support-completed verification) is implemented, reachable, and documented in the Accessibility Conformance Report (SF-35, QA-2).
**In scope:** Liveness SDK integration; instruction sequencing UI; assisted-alternative path; failure handling.
**Out of scope:** Provider choice (Client, INT-03).
**Technical notes:** Success advances to Screen 10; pending-manual-review outcomes flow to ONB-10's pending state.
**Definition of done:** Standard + assisted alternative demonstrated end-to-end.
**Dependencies:** ONB-8.
**Screen reference:** `09-liveness-check.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-10] Screen 10: Success ("You're all set!")
**Epic:** `ONB`
**TOR references:** FR-ON-10; SF-15; AC-F-08
**Problem / context:** The hand-off into the real product. The primary button must be labelled with the user's actual next action from their Screen-3 intent, and the pending-manual-review state must be honest about waiting time and notification.
**User story:** As a user who just finished verification, I want to be congratulated plainly and taken straight to the thing I came to do.
**Acceptance criteria:**
- *Given* instant approval, *when* rendered, *then* the screen matches the attached: celebration Qee, "You're all set!", confirmation copy, and a single primary action **labelled by intent** (e.g. "Start my notarization"), not a generic label.
- *Given* pending manual review, *when* rendered, *then* the screen says so plainly, states expected waiting time, and confirms the user will be notified (copy approved).
- *Given* completion, *when* recorded, *then* onboarding is marked complete server-side and never reappears on later launches.
- *Given* **each of the four intents**, *when* the button is tapped, *then* the destination matches ONB-3's routing contract — (a) REQ-1, (b) SGN-1, (c) INV-1, (d) NAV-1 browse-only — verified by integration test per intent (AC-F-08).
**In scope:** Both outcome states; intent-labelled routing; completion flag.
**Out of scope:** Destination flows themselves (REQ / SGN / INV / NAV epics).
**Technical notes:** Read intent from ONB-3 persistence; confetti/motion honours Reduce Motion (SF-31).
**Definition of done:** Standard + four-intent routing test green.
**Dependencies:** ONB-9, ONB-3.
**Screen reference:** `10-completed.png` — Annex A — approved screen (binding design reference)

---

**Title:** [ONB-11] Onboarding resume, persistence and exit paths
**Epic:** `ONB`
**TOR references:** FR-ON-RES-01..**05**; FR-GEN-07; SF-25; AC-F-04
**Problem / context:** A senior user interrupted by a call, a dead battery, or a confused week must never restart from zero. The server-derived step is the single source of truth for resumption across relaunch, reinstall and second devices; entered data must survive backgrounding; the "just exploring" path must resume verification at the right step when a real transaction begins; **and invitation context must survive the whole sequence** so an invited signer is not stranded after verifying.
**User story:** As a user who put the app down for three days, I want to reopen it exactly where I left off with everything I typed still there.
**Acceptance criteria:**
- *Given* relaunch, reinstall, or sign-in from another device, *when* the app opens, *then* it resumes at the **server-derived** onboarding step (FR-ON-RES-01).
- *Given* back navigation or backgrounding, *when* the user returns, *then* no previously entered value must be retyped (FR-ON-RES-02, SF-25).
- *Given* the exploring intent, *when* the user later starts a transaction, *then* verification resumes at the correct pending step and returns the user to the interrupted action (FR-ON-RES-03, NAV-1).
- *Given* **onboarding entered from an invitation (intent c)**, *when* the user completes verification — including across app termination and reinstall — *then* the invitation context survives and delivers them to the invited document or session (**FR-ON-RES-05**, INV-1).
- *Given* a mid-flow exit, *when* reminder communications are configured, *then* they follow the Client's consent policy (FR-ON-RES-04 — open item #17).
**In scope:** Resume state machine; local draft persistence; invitation-context persistence contract; interruption tests (call, force-close, low battery).
**Out of scope:** Reminder content/policy (Client); invitation resolution itself (INV-1).
**Technical notes:** This ticket owns the FR-GEN-07 behaviour every ONB screen relies on — **land its contract early** even though it closes the epic.
**Definition of done:** Standard + AC-F-04 device-switch test recorded; invitation-context survival test recorded.
**Dependencies:** ONB-1..10, AUTH-1.
**Screen reference:** `quanby-legal-onboarding-rebrand.png` — Annex A — full approved flow; resume must land the user on the correct screen with data intact

---

**Title:** [AUTH-2] OTP multi-factor flow
**Epic:** `AUTH`
**TOR references:** FR-AU-02, FR-AU-03; SF-19, SF-23
**Problem / context:** Where MFA is enabled, the OTP flow must meet the same senior-friendly bar as onboarding: large single-purpose entry, paste and OS auto-fill support, resend with countdown, plain errors, no timeout under 5 minutes, one-tap help.
**User story:** As a user receiving a code, I want it to fill itself in where my phone supports that, and big friendly boxes where it does not.
**Acceptance criteria:**
- *Given* an OTP challenge, *when* presented, *then* the entry screen is single-purpose with large targets, a resend countdown, and one-tap help (FND-4).
- *Given* the OS auto-fill capability, *when* the code arrives, *then* it auto-fills; **paste always works** (FR-AU-03).
- *Given* a wrong code, *when* submitted, *then* the error follows the plain pattern and never blames (SF-19).
- *Given* inactivity, *when* under 5 minutes, *then* no timeout fires; longer timeouts warn and offer the FND-6 extension (SF-23).
**In scope:** OTP UI; auto-fill integration both platforms; resend; error states.
**Out of scope:** Backend OTP issuance/lockout policy (backend-owned).
**Technical notes:** Mobile MFA is a listed backend gap — same coordination rule as AUTH-1.
**Definition of done:** Standard.
**Dependencies:** AUTH-1.
**Screen reference:** `mock_otp.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

---

**Title:** [AUTH-3] Account recovery ("I forgot how to get in")
**Epic:** `AUTH`
**TOR references:** FR-AU-07; SF-15, SF-22, SF-26
**Problem / context:** Recovery must be reachable from sign-in in one tap and completable unaided by a non-technical user — the TOR names this flow explicitly because lost access is a top senior-support driver.
**User story:** As a user who forgot my details, I want one obvious door back in, with a person to call if I still cannot manage.
**Acceptance criteria:**
- *Given* the sign-in screen, *when* viewed, *then* a recovery entry is one tap away, plainly labelled.
- *Given* the flow, *when* walked by a non-technical tester, *then* it completes unaided (feeds the QA-3 task set).
- *Given* any failure point, *when* reached, *then* a forward path exists — retry, alternative route, or human help; **no dead ends** (SF-26).
**In scope:** Recovery UI over backend flows; help escalation.
**Out of scope:** Backend recovery mechanics.
**Technical notes:** Recovery email/deep-link handling reuses ONB-6 infrastructure.
**Definition of done:** Standard.
**Dependencies:** AUTH-1, ONB-6.
**Screen reference:** `mock_recovery.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `NAV` — App Home & Navigation

---

**Title:** [NAV-1] App home and navigation shell (post-onboarding destination)
**Epic:** `NAV`
**TOR references:** **Module J; FR-NAV-01..07**; FR-ON-03 destinations; FR-ON-RES-03; FR-GEN-01..03, FR-GEN-09; SF-07, SF-10, SF-12; DES-01, DES-02
**Problem / context:** Every onboarding intent must land somewhere, and intent (d) explicitly requires a browse-only home where verification is deferred. TOR v1.0 named no home screen; **TOR v1.1 adds Module J (FR-NAV-01..07)** so this ticket now has a requirement anchor. Without it, "finish all tickets" produces flows with no front door: no place that greets the user, starts the primary action, shows recent documents, or hosts the app-wide navigation.
**User story:** As a user opening the app after onboarding, I want one calm home that shows my documents and the one big thing I came to do — so that I never feel lost inside the app.
**Acceptance criteria:**
- *Given* onboarding completion, *when* Screen 10's button is tapped, *then* the user lands per ONB-3's routing contract; **browse-only (intent d) users land on Home** with verification deferred until a real transaction (FR-NAV-04, FR-ON-RES-03).
- *Given* Home, *when* rendered, *then* it matches **Annex A-2 screen 1**: greeting, **one dominant primary action**, clearly subordinate secondary actions, recent documents with plain-language status, and Qee present — one primary action per screen preserved (FR-NAV-01, FR-GEN-01, SF-12).
- *Given* the navigation bar, *when* used anywhere in the app, *then* it reproduces **the approved Annex A-2 navigation pattern exactly** — Annex A-2 governs under DES-01 and any proposed placeholder showing a different tab count or arrangement is corrected during DSG-1 approval — with SF-10 touch targets, **text labels (never icons alone, SF-07)**, screen-reader labels and selected state, and the active destination conveyed **by more than colour** (FR-NAV-02).
- *Given* any Module B–I or K screen, *when* built, *then* it mounts inside this shell so the FND-4 support affordance and SUP-1 contextual help are inherited by default (FR-NAV-03).
- *Given* an unverified (browse-only) user, *when* they tap a transaction action, *then* the app explains plainly why verification is needed, resumes the deferred flow at the correct step, and returns them to the interrupted action on success (FR-NAV-05, ONB-11).
- *Given* empty states (no documents, no notifications, no invitations), *when* shown, *then* Qee guides the first action — **no blank screens** (FR-NAV-06, FR-GEN-09).
- *Given* the **route registry** (FR-NAV-07), *when* published, *then* FND-4's support-coverage audit and SUP-1's help mapping key off it, so coverage of new screens is verifiable rather than assumed.
**In scope:** Home screen; app-wide navigation shell + route registry; empty states; deferred-verification entry points.
**Out of scope:** The destination flows themselves (DOC / REQ / SGN / INV epics); notification badge logic (NOT-1).
**Technical notes:** Build immediately after the AUTH tickets — every Module C–K ticket mounts inside this shell. Design goes through DSG-1 approval before build (DES-02). **Note the reconciliation:** earlier proposed placeholders showed a 5-tab bar with a centre Notarize action; Annex A-2 is binding and governs.
**Definition of done:** Standard + all four ONB-3 intents land correctly in integration tests (AC-F-08); navigation walkthrough passes the screen-reader check; route registry published and consumed by FND-4 and SUP-1.
**Dependencies:** ONB-10, ONB-11, AUTH-1; DSG-1 approval.
**Screen reference:** `inapp_01-home.png` — Annex A-2 — approved in-app design, rebranded to Quanby Legal (binding reference)

### Epic: `DOC` — Document Upload & Management

---

**Title:** [DOC-1] Add a document: camera, files, cloud — with resilient upload
**Epic:** `DOC`
**TOR references:** FR-DOC-01..04; NFR-OFF-02; SF-10, SF-14
**Problem / context:** Three plainly-labelled routes on one screen (photo / device file / cloud picker), multi-page camera capture with per-page retake and reordering, client-side type/size enforcement stated before upload, and uploads that show real progress, survive backgrounding, and resume after connectivity loss.
**User story:** As a user with a paper document and a spotty connection, I want to photograph pages one by one and trust the upload to finish itself.
**Acceptance criteria:**
- *Given* the add screen, *when* rendered, *then* the three routes are large, plainly labelled options on one screen (FR-DOC-01).
- *Given* camera capture, *when* used, *then* multi-page with on-screen page count, per-page retake, and reordering via large controls **each with a simple-tap equivalent** (SF-14, FND-1); edge detection/de-skew where feasible (FR-DOC-02).
- *Given* an unsupported type or oversize file, *when* chosen, *then* the limit is stated in plain language **BEFORE any upload attempt** (FR-DOC-03; values = open item #8).
- *Given* connectivity loss mid-upload, *when* it returns, *then* the upload resumes or offers one-tap retry; **a multi-page capture is never restarted** (FR-DOC-04, NFR-OFF-02).
**In scope:** Add-document UI; capture pipeline; upload manager with progress/resume/background transfer.
**Out of scope:** Scan-status display (DOC-2).
**Technical notes:** Uploads must survive app backgrounding (FR-DOC-04) — use platform background transfer.
**Definition of done:** Standard + airplane-mode resume test recorded.
**Dependencies:** NAV-1, AUTH-1, FND-1..6.
**Screen reference:** `inapp_03-upload.png` — Annex A-2 — approved in-app design, rebranded to Quanby Legal (binding reference)

---

**Title:** [DOC-2] Document list, plain-language status and offline viewing
**Epic:** `DOC`
**TOR references:** FR-DOC-05, FR-DOC-06, **FR-DOC-09**; SF-07; **NFR-OFF-04**
**Problem / context:** Backend scan/processing states must surface as reassuring plain language ("being checked"), never errors; rejected files get an approved non-alarming explanation plus one-tap support; statuses are text + icon, never colour alone. **NFR-OFF-04 additionally requires the list to remain viewable offline** — a requirement TOR v1.0 left without an owner.
**User story:** As a user, I want to see each document's state in words I understand — "Waiting for your notary", "Ready to sign", "Notarized" — so that I never wonder what is happening.
**Acceptance criteria:**
- *Given* the list, *when* rendered, *then* each row shows legible title, plain status (**text + icon, never colour alone**, SF-07), and date (FR-DOC-06).
- *Given* a not-yet-cleared document, *when* shown, *then* it reads as "being checked", **is not actionable**, and never looks like an error (FR-DOC-05).
- *Given* a scan-rejected document, *when* shown, *then* the approved non-alarming explanation appears with one-tap support.
- *Given* a pending invitation, *when* listed, *then* it shows the plain status "You are invited to sign" (FR-DOC-06, INV-1).
- *Given* **no connectivity**, *when* the list is opened, *then* the last-retrieved list and statuses remain viewable with a plain indication that they may not be current (**FR-DOC-09**, NFR-OFF-04).
**In scope:** List UI; status mapping table (backend state → approved copy); offline cache + staleness indicator; empty states.
**Out of scope:** Preview/delete (DOC-3).
**Technical notes:** Status copy from the Copy Deck; map **every** backend state explicitly — unknown states fall back to a safe "being checked" + support.
**Definition of done:** Standard + offline list test recorded.
**Dependencies:** DOC-1.
**Screen reference:** `inapp_doc2_pair.png` — Annex A-2 — approved in-app design, rebranded to Quanby Legal (binding reference)

---

**Title:** [DOC-3] Document preview, rename and confirmed delete
**Epic:** `DOC`
**TOR references:** FR-DOC-07, FR-DOC-08; SF-24
**Problem / context:** Preview needs pinch-zoom and large page controls; delete must name the document and state irreversibility with the safe option first.
**User story:** As a user, I want to read my document comfortably and never delete anything by accident.
**Acceptance criteria:**
- *Given* preview, *when* open, *then* pinch-zoom works and page navigation uses large controls with tap equivalents (FR-DOC-07, SF-14).
- *Given* delete, *when* tapped, *then* the confirmation **names the document**, states it cannot be undone, presents the safe option first, and labels the destructive verb ("Delete document") — never a generic OK (SF-24, FND-1 confirmation component).
- *Given* rename, *when* used, *then* the new title appears in the DOC-2 list immediately.
**In scope:** Preview; rename; delete confirmation.
**Out of scope:** Notarized-document viewing (DEL-1).
**Technical notes:** Reuse the confirmation component from FND-1 — do not hand-roll a dialog.
**Definition of done:** Standard.
**Dependencies:** DOC-2.
**Screen reference:** `mock_doc_preview.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `REQ` — Request, Notary & Payment

---

**Title:** [REQ-1] Notarization request wizard (one task per screen)
**Epic:** `REQ`
**TOR references:** FR-REQ-01..05; SF-12, SF-20, SF-21, SF-25; NFR-LOC-02
**Problem / context:** The request flow must mirror onboarding's discipline: document → notarial act → mode → notary (ENP) selection or assignment → other signers → schedule → review, each its own screen with the same progress indicator. Acts (acknowledgment, jurat, others from backend) are explained in everyday terms with an optional "What's the difference?" helper. The review screen shows everything in large type with the total fee in PHP inclusive of all charges.
**User story:** As a user, I want to be asked one thing at a time and shown the full price before I pay so that nothing feels like a trick.
**Acceptance criteria:**
- *Given* the wizard, *when* traversed, *then* each step is one task with the onboarding-style progress indicator (FR-REQ-01, SF-12, SF-20).
- *Given* act selection, *when* shown, *then* each act has a one-line everyday explanation and an optional comparison helper (FR-REQ-02).
- *Given* notary selection, *when* the backend exposes a choice, *then* ENPs present as large single-column cards; where assignment is automatic, the step states plainly that a commissioned Electronic Notary Public will be assigned (FR-REQ-01).
- *Given* additional signers, *when* required, *then* they are added **one at a time** with a clear statement of what each will receive and do; invitations issued here resolve through INV-1 on the recipient's device (FR-REQ-03).
- *Given* scheduling, *when* shown, *then* slots are single-column date-then-time, **Asia/Manila, 12-hour AM/PM**; on-demand paths state expected waiting time plainly (FR-REQ-04, NFR-LOC-02).
- *Given* review, *when* rendered, *then* document, act, schedule, parties and **total PHP fee inclusive of all charges** show in large type before any payment (FR-REQ-05).
- *Given* back navigation at any step, *when* used, *then* no entered data is lost (SF-21, SF-25).
**In scope:** Wizard screens; act explanations (Copy Deck); ENP selection/assignment presentation; scheduling UI; review screen.
**Out of scope:** Payment execution (REQ-2); ENP assignment logic (backend).
**Technical notes:** Wizard state persists per SF-25; the progress-indicator component comes from FND-1 (DES-24).
**Definition of done:** Standard.
**Dependencies:** DOC-2, NAV-1, ONB-10.
**Screen reference:** `inapp_req1_pair.png` — Annex A-2 — approved in-app design, rebranded to Quanby Legal (binding reference)

---

**Title:** [REQ-2] In-app payment with explicit outcomes
**Epic:** `REQ`
**TOR references:** FR-REQ-06..09; NFR-OFF-07; INT-06
**Problem / context:** Every outcome — success, failure, cancellation, timeout, pending-verification — must resolve to a definite in-app state; the user must never be uncertain whether they paid. Duplicate submissions are prevented client-side; non-idempotent calls are never auto-retried.
**User story:** As a user paying a legal fee, I want an unambiguous answer — paid or not paid — and a receipt I can find again.
**Acceptance criteria:**
- *Given* hand-off to the gateway, *when* it occurs, *then* the app clearly signals the secure payment page and returns the user to a definite in-app outcome (FR-REQ-06).
- *Given* **each of the five outcomes** (success / failure / cancel / timeout / pending), *when* it occurs, *then* a distinct approved screen explains the state and the next step (FR-REQ-07).
- *Given* a submit, *when* tapped twice or retried on a flaky network, *then* duplicates are prevented client-side and **payment calls are never auto-retried without explicit confirmation** (FR-REQ-07, NFR-OFF-07).
- *Given* success, *when* confirmed, *then* a reference number shows and the official receipt is retrievable in-app (FR-REQ-08).
- *Given* cancellation/reschedule policy, *when* offered, *then* the applicable policy is stated plainly before confirmation (FR-REQ-09).
**In scope:** Gateway integration (INT-06 sandbox); five outcome screens; receipt retrieval; duplicate guard; cancellation/reschedule.
**Out of scope:** Fee computation (server-side); settlement (backend).
**Technical notes:** Merchant config/sandbox from Client. Pending states poll or push to resolution — never leave the user on an indeterminate screen.
**Definition of done:** Standard + all five outcomes demonstrated in sandbox.
**Dependencies:** REQ-1; INT-06.
**Screen reference:** `mock_req_review.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `SGN` — Signing Flow

---

**Title:** [SGN-1] "I want to sign a document": the signing flow (onboarding intent b)
**Epic:** `SGN`
**TOR references:** **Module K.1; FR-SGN-01..06** (owner); FR-ON-03 intent (b), FR-VID-06 signature control and FR-DEL-01..05 delivery (**consumer** — owned by ONB-3, VID-2 and DEL-1 respectively); SF-12, SF-20, SF-24; Annex E open item #24
**Problem / context:** ONB-3 offers *"I want to sign a document"* as a first-class option on an approved screen, but TOR v1.0 gave it no destination — a user choosing it had nowhere to go. TOR v1.1 adds Module K.1. **The shape of this flow depends on a Client determination that has not yet been made** (open item #24): either signing is a distinct non-notarial electronic-signature service, or it is a variant of the REQ-1 wizard. The Developer must not assume either.
**User story:** As a user who needs a signature — not a notarization — I want the option I chose to take me somewhere real, with the same one-thing-at-a-time clarity as the rest of the app.
**Acceptance criteria:**
- *Given* **open item #24**, *when* the Client confirms in writing which determination applies, *then* the flow is designed and built accordingly; **build MUST NOT start on an assumed answer** (FR-SGN-01) and the pending decision is tracked in the GOV-1 risk register.
- *Given* **determination (i)** — a distinct signing service — *when* built, *then* the flow follows one-task-per-screen with the standard progress indicator and covers: document selection or upload (reusing DOC-1), signer designation where applicable, signature placement and capture, review before submission, submission, and confirmation (FR-SGN-02, SF-12, SF-20).
- *Given* **determination (ii)** — a wizard variant — *when* built, *then* REQ-1 accepts the signing variant, suppresses steps that do not apply, and **never shows notarial-act choices irrelevant to signing** (FR-SGN-03).
- *Given* signature capture, *when* used, *then* it uses the same large, clearable, retry-without-penalty control as the notarial session and confirms before final submission (FR-SGN-04, SF-24).
- *Given* fees, *when* applicable to signing, *then* they follow the REQ-1/REQ-2 rules — full PHP total shown before payment, five explicit outcomes (FR-SGN-05).
- *Given* completion, *when* the signed document is ready, *then* it is delivered, viewable, downloadable and shareable under the DEL-1 requirements (FR-SGN-06).
- *Given* ONB-3 intent (b), *when* onboarding completes, *then* the user lands in this flow (AC-F-08).
**In scope:** The signing journey per the confirmed determination; signature capture reuse; routing from ONB-3/ONB-10; fee handling where applicable.
**Out of scope:** The invited-signer path (INV-1); notarial acts (REQ-1); backend signing mechanics and DocOnChain link behaviour beyond client presentation (INT-07).
**Technical notes:** Shares the signature control with VID-2 — build it once in FND-1 and consume it in both. Confirm the /api/v1 signing contract early; INT-07 behaviour is Client-supplied.
**Definition of done:** Standard + intent-(b) routing test green; the applied determination recorded in the RTM against FR-SGN-01.
**Dependencies:** DOC-1, REQ-1, NAV-1; **DSG-1 designs, which are themselves blocked on open item #24**.
**Screen reference:** *Pending DSG-1 — designs cannot be produced until open item #24 is confirmed (DES-02).*

### Epic: `INV` — Signer Invitation Flow

---

**Title:** [INV-1] "I was invited to sign": invitation resolution and the signer journey
**Epic:** `INV`
**TOR references:** **Module K.2; FR-INV-01..06**; FR-ON-03 intent (c); **FR-ON-RES-05**; FR-REQ-03 counterpart; FR-DOC-06; SF-26; INT-07
**Problem / context:** The app serves signers as well as owners, and Screen 3 explicitly routes "I was invited to sign" — but the invited party's journey (open the invitation from an email or link, get verified if required, reach the right document/session) had no owning ticket in TOR v1.0. TOR v1.1 adds Module K.2. Without it, intent (c) routes into nothing.
**User story:** As someone whose relative asked me to co-sign, I want the link in my email to take me — after any required verification — straight to the exact document waiting for me.
**Acceptance criteria:**
- *Given* an invitation link, *when* opened on a device **with** the app, *then* the deep/universal link resolves directly to the invitation (FR-INV-01).
- *Given* an invitation link, *when* opened on a device **without** the app, *then* the correct store listing opens and the invitation survives installation — via deferred deep linking, or by remaining resolvable from the original emailed link after install (FR-INV-02).
- *Given* an unauthenticated or unverified invitee, *when* the invitation opens, *then* onboarding runs with **intent (c) pre-set**, the invitation context is preserved throughout — including app termination and reinstall (**FR-ON-RES-05**, ONB-11) — and after verification the user lands on the invited document or session lobby (FR-INV-03).
- *Given* a signed-in user, *when* the invitation opens, *then* it resolves in **one step** to the pending item, which also appears in the DOC-2 list with a plain "You are invited to sign" status (FR-INV-04, FR-DOC-06).
- *Given* an invalid, expired, already-completed or revoked invitation, *when* opened, *then* a plain-language screen explains it and offers one-tap human help — **no dead ends** (FR-INV-05, SF-26).
- *Given* an invitation addressed to a different email than the signed-in account, *when* detected, *then* the mismatch is explained plainly with the approved resolution path (FR-INV-06).
**In scope:** Deep-link resolution incl. the deferred case; invitation-context persistence through onboarding; pending-invitation surfacing in DOC-2 and NAV-1; all error/edge screens.
**Out of scope:** Owner-side "add signers" (REQ-1); the signing act itself (SGN-1 / VID-2 / backend flow); invitation email content (Client).
**Technical notes:** Reuses ONB-6 link infrastructure and ONB-11 resume machinery; confirm the /api/v1 invitation-resolution contract early (INT-07). Whether invitations get their own navigation destination is **open item #25**.
**Definition of done:** Standard + end-to-end test: fresh device → email link → install → onboard → land on the invited document.
**Dependencies:** ONB-11, DOC-2, NAV-1, AUTH-1.
**Screen reference:** `mock_invite.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `VID` — Notary Video Session

---

**Title:** [VID-1] Pre-join lobby: device, connection and readiness checks
**Epic:** `VID`
**TOR references:** FR-VID-01..03; NFR-OFF-05; SEC-10; INT-04
**Problem / context:** Seniors fail video sessions at the join step. The lobby must verify camera, mic, connection quality and battery with a one-line fix per failed check and one-tap help; include self-view and audio test; and warn (with audio-only fallback where supported) when the measured connection is inadequate.
**User story:** As a user about to meet a notary on camera for the first time, I want the app to check everything with me first so that the meeting itself just works.
**Acceptance criteria:**
- *Given* the lobby, *when* entered, *then* camera, microphone, connection and battery checks run and report plainly; **each failure carries a one-line fix and one-tap help** (FR-VID-01).
- *Given* self-view and audio test, *when* used, *then* the user confirms being seen and heard **before** joining (FR-VID-02).
- *Given* readiness, *when* confirmed, *then* joining is a **single large unmistakable action** (FR-VID-03).
- *Given* a poor connection, *when* measured pre-session, *then* the user is warned and **audio-only fallback** is offered where the provider supports it (NFR-OFF-05).
- *Given* a permission that was previously denied, *when* re-checked here, *then* a recovery path with a one-tap OS-settings route is offered (SEC-10).
**In scope:** Lobby UI; permission re-checks with recovery; connection probe; LiveKit token handshake (INT-04).
**Out of scope:** In-session UX (VID-2).
**Technical notes:** Permissions requested at point of need with pre-prompts (SEC-10).
**Definition of done:** Standard.
**Dependencies:** REQ-2; INT-04.
**Screen reference:** `inapp_06-notary-ready.png` — Annex A-2 — approved in-app design, rebranded to Quanby Legal (binding reference)

---

**Title:** [VID-2] Live notarial session: essential controls, signature, reconnection
**Epic:** `VID`
**TOR references:** FR-VID-04..10; SEC-06, SEC-08; SF-07, SF-10, SF-18; TS-04; INT-04, INT-05
**Problem / context:** In-session controls are limited to the essential set with text labels; the document is viewable and signable in-session with instructions one at a time; disconnection auto-reconnects and is rejoinable with an approved recovery path; recording disclosure is shown and recorded before joining; the device must not sleep, and low battery warns.
**User story:** As a user in the meeting that makes my document legal, I want big labelled buttons, one instruction at a time, and a session that survives my connection hiccuping.
**Acceptance criteria:**
- *Given* the session, *when* live, *then* controls are limited to mic / camera / speaker / leave / help, SF-10 sized, **text-labelled — not icons alone** (FR-VID-04, SF-07).
- *Given* the notarial act, *when* signature is required, *then* the signature control is large, clearable and retryable **without penalty**, confirming before final submission; instructions arrive **one at a time** in large type (FR-VID-05, FR-VID-06, SF-18).
- *Given* a disconnection on either side, *when* it occurs, *then* the user is told plainly, auto-reconnect attempts, the session is rejoinable, and **the appointment is never lost** without the approved recovery path (FR-VID-07).
- *Given* an active session, *when* ongoing, *then* the device stays awake and low battery warns (FR-VID-08).
- *Given* Supreme Court-required recording, *when* applicable, *then* disclosure is shown **before joining** and the acknowledgement recorded (FR-VID-09, SEC-08).
- *Given* session end, *when* reached, *then* a definite outcome screen states what happens next and when the document arrives (FR-VID-10).
- *Given* the session and identity screens, *when* the platform supports it, *then* screenshot/recording protection applies, with any gap documented (SEC-06).
- *Given* device rotation, *when* it occurs during a session, *then* the session continues to function correctly (TS-04, per the GOV-1 orientation decision).
**In scope:** Session UI; signature capture (shared with SGN-1); reconnection state machine; recording disclosure; wake-lock and battery warning; screenshot protection.
**Out of scope:** Notary-side tooling (out of TOR scope, Sec. 3.3).
**Technical notes:** Realtime session state via the Socket.IO `/events` namespace (INT-05); media via LiveKit (INT-04).
**Definition of done:** Standard + forced-disconnect drill run in **both** directions (user side and notary side).
**Dependencies:** VID-1; INT-04, INT-05.
**Screen reference:** `inapp_vid2_pair.png` — Annex A-2 — approved in-app design, rebranded to Quanby Legal (binding reference)

### Epic: `NOT` — Notifications

---

**Title:** [NOT-1] Push and in-app notifications with contextual permission
**Epic:** `NOT`
**TOR references:** FR-NOT-01..06; SEC-10; SF-15; INT-08; AC-F-05
**Problem / context:** Push infrastructure is a named backend gap (Sec. 3.5). Permission must be asked at a meaningful moment (never first launch) with a plain pre-prompt; taps deep-link to the exact screen from any app state; a notification centre lists plainly-titled items; category preferences and quiet hours are honoured; lock-screen previews never expose sensitive content. **Sequenced before DEL-1**, which depends on this layer to announce a finished document.
**User story:** As a user, I want to be told when my notary is ready or my document arrives — and nothing else I did not ask for.
**Acceptance criteria:**
- *Given* device registration, *when* the user signs in, *then* the device registers for push and the token lifecycle is handled, **de-registering on sign-out** (FR-NOT-01).
- *Given* the permission ask, *when* shown, *then* it is contextual with a plain pre-prompt — **never on first launch** (FR-NOT-02, SEC-10).
- *Given* a notification tap, *when* the app is **foreground, background or terminated**, *then* it deep-links to the exact relevant screen (FR-NOT-03, AC-F-05).
- *Given* the notification centre, *when* opened, *then* items show plain titles, timestamps and read state (FR-NOT-04).
- *Given* preferences and quiet hours, *when* set, *then* they are honoured; only consented time-critical notices ("your notary is ready now") may override (FR-NOT-05).
- *Given* lock-screen previews, *when* shown, *then* **no sensitive document content appears** (FR-NOT-06).
**In scope:** FCM/APNs registration + token lifecycle; deep-link routing from all three app states; notification centre; category preferences and quiet hours.
**Out of scope:** Backend event emission (backend gap — coordinate per Sec. 3.5); the preference UI surface in Settings (SET-1 consumes this ticket's API).
**Technical notes:** Copy at SF-15 reading level, from the Copy Deck. Coordinate the missing `FCM_*` / `APNS_*` backend configuration in week 1 and track slippage in the risk register.
**Definition of done:** Standard + AC-F-05 three-state delivery test recorded on both platforms.
**Dependencies:** AUTH-1, NAV-1; INT-08.
**Screen reference:** `inapp_11-notifications.png` — Annex A-2 — approved in-app design, rebranded to Quanby Legal (binding reference)

### Epic: `DEL` — Notarized Document Delivery

---

**Title:** [DEL-1] Notarized document delivery, download, share and verification
**Epic:** `DEL`
**TOR references:** FR-DEL-01..05; SEC-05; **NFR-OFF-04**; INT-07
**Problem / context:** Completion must notify via push + in-app + email; the notarized document and its notarial/audit record must be viewable in plain language; download and OS-share must use large plain controls; any verification reference (including blockchain-anchored evidence) must be copyable with a one-line explanation of what it proves. **NFR-OFF-04 additionally requires a downloaded notarized document to remain viewable offline** — a requirement TOR v1.0 left without an owner.
**User story:** As a user, I want my finished notarized document where I can always find it, save it, send it, and prove it is real.
**Acceptance criteria:**
- *Given* completion, *when* the document is ready, *then* push + in-app + email notify and deep-link to it (FR-DEL-01, NOT-1).
- *Given* the document view, *when* open, *then* notarial details and any verification reference render in plain language with copy/share and a one-line "what this proves" (FR-DEL-02, FR-DEL-04).
- *Given* download/share, *when* used, *then* controls are large and plainly labelled and the OS share sheet is used (FR-DEL-03).
- *Given* a downloaded copy, *when* stored, *then* it follows SEC-05 — app-private encrypted storage, purged on sign-out, subject to the retention limit (open item #14) — **and remains viewable in-app while offline** (FR-DEL-05, NFR-OFF-04).
**In scope:** Delivery views; verification-reference presentation; secure local handling; offline viewing.
**Out of scope:** DocOnChain link mechanics beyond presentation (INT-07 contract, Client-supplied).
**Technical notes:** Coordinate INT-07 behaviour with the Client — the client app presents the reference, it does not compute it.
**Definition of done:** Standard + offline document-view test recorded.
**Dependencies:** VID-2, **NOT-1**, SGN-1 (signed-document delivery shares this surface).
**Screen reference:** `inapp_09-completed.png` — Annex A-2 — approved in-app design, rebranded to Quanby Legal (binding reference)

### Epic: `SET` — Settings, Profile & Privacy

---

**Title:** [SET-1] Settings, profile, consents and data-subject rights
**Epic:** `SET`
**TOR references:** FR-SET-01..06; SEC-12; SF-02, **SF-16** (language), SF-32 (feedback toggles)
**Problem / context:** Settings carries several contractual controls: the FND-2 text-size setting, language selection, notification and feedback toggles, and the Data Privacy Act rights — view/withdraw consents, request data copy, request deletion — each with plain consequence statements and a confirmed submission receipt.
**User story:** As a user, I want one calm place to make the app mine — bigger text, my language, my privacy choices — with each choice explained in plain words.
**Acceptance criteria:**
- *Given* Settings, *when* opened, *then* it contains: **Text Size** (FND-2), **Language** (LOC-1; open item #10, **SF-16**), notification preferences (NOT-1), **haptic and sound toggles** (FND-3, SF-32), Privacy, legal documents, version/build, and Contact us (FR-SET-01..05).
- *Given* Privacy, *when* used, *then* the user can view consents (the records ONB-7 created), withdraw where lawful, request a data copy, and request deletion — **each with a plain consequence statement and a confirmed submission receipt** (SEC-12, FR-SET-04).
- *Given* a legal-name edit, *when* attempted, *then* the user is warned plainly that re-verification may be required (FR-SET-06).
- *Given* any setting change, *when* made, *then* it applies immediately and persists across sessions.
**In scope:** Settings screens; data-subject-rights flows over backend endpoints; profile edit.
**Out of scope:** Legal copy (Client); backend rights processing; the text-size and language engines themselves (FND-2, LOC-1).
**Technical notes:** Consent views tie to the SEC-08 records created in ONB-7. Language switching consumes the LOC-1 API.
**Definition of done:** Standard + each data-subject-right flow demonstrated end-to-end with its receipt.
**Dependencies:** FND-2, FND-3, LOC-1, ONB-7, NOT-1.
**Screen reference:** `mock_settings.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `SUP` — Help Content

---

**Title:** [SUP-1] Contextual help, FAQ and How-it-works refresher
**Epic:** `SUP`
**TOR references:** FR-SUP-04, FR-SUP-05, **FR-SUP-07**; SF-15; **NFR-OFF-04**; DES-32
**Problem / context:** FND-4 delivers the chat/call affordance, but the TOR also requires per-screen contextual help answering the questions that arise at that step, plus an FAQ and a How-it-works refresher reachable from Settings and the support sheet — all at Grade 5–6 reading level, and **all viewable offline once retrieved**. Content help deflects load from the hotline the product depends on.
**User story:** As a user unsure what "jurat" means on the screen in front of me, I want help that answers this screen's questions — not a manual to search.
**Acceptance criteria:**
- *Given* any step, *when* its contextual help opens, *then* it addresses that step's likely questions in plain language (FR-SUP-04), with escalation to chat/call one tap away (FND-4).
- *Given* Settings and the support sheet, *when* opened, *then* the FAQ and a How-it-works refresher are reachable (FR-SUP-05).
- *Given* the readability report, *when* run over help content, *then* Grade 5–6 level is met (SF-15); content is Client-approved via the Copy Deck (DES-32).
- *Given* **offline mode**, *when* help opens, *then* previously retrieved help content remains viewable (**FR-SUP-07**, NFR-OFF-04).
- *Given* the **NAV-1 route registry**, *when* audited, *then* every screen has a mapped help entry or a documented exemption.
**In scope:** Contextual-help framework keyed by the NAV-1 screen registry; FAQ + refresher screens; offline caching.
**Out of scope:** Help copy authoring (Client-approved via DSG-1); chat vendor (INT-09).
**Technical notes:** Key help entries to the **same registry FND-4's inventory audit uses** — coverage then becomes checkable rather than assumed.
**Definition of done:** Standard + every screen has a mapped help entry or a filed exemption; offline help test recorded.
**Dependencies:** FND-4, NAV-1, DSG-1.
**Screen reference:** `mock_help.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `OPS` — Operability

---

**Title:** [OPS-1] Maintenance mode, forced update and feature flags
**Epic:** `OPS`
**TOR references:** FR-GEN-10; NFR-REL-02, NFR-REL-05; INT-05; AC-F-03
**Problem / context:** The platform has a maintenance kill-switch the app must honour with an approved, non-alarming screen including support contacts; a forced-update mechanism must exist for breaking API or store-policy changes; and risk-bearing features must sit behind flags disableable without a store release. None of this is visible in a demo — all of it is what keeps a live app safe.
**User story:** As the platform operator, I want to pause, update or partially disable the app remotely so that an incident never strands users in a broken experience.
**Acceptance criteria:**
- *Given* the maintenance switch, *when* active, *then* every session shows the approved plain-language maintenance screen **with support contact details**, and resumes normally when cleared (FR-GEN-10).
- *Given* a forced-update signal, *when* received, *then* an approved plain screen explains and routes to the store; the app is unusable below the minimum version but **help remains reachable** (NFR-REL-02).
- *Given* feature flags, *when* a risk-bearing feature (e.g. video, payment provider) is disabled remotely, *then* the app degrades gracefully with approved messaging — **no store release required** (NFR-REL-05).
- *Given* a flag/config fetch failure, *when* it occurs, *then* the app falls back safely to last-known-good (NFR-REL-05).
**In scope:** Remote-config client; maintenance + forced-update screens; flag registry for risk-bearing features; realtime maintenance banner via `/events` (INT-05).
**Out of scope:** Server-side switch administration (backend).
**Technical notes:** Wire the maintenance state early — **QA-5's AC-F-03 explicitly tests maintenance mode and forced update**.
**Definition of done:** Standard + drill: flip maintenance and force-update against staging, both platforms.
**Dependencies:** FND-6, NAV-1; INT-05.
**Screen reference:** `mock_maintenance.png` — Proposed design — extends the approved language; for DSG-1 Client approval (DES-02)

### Epic: `HRD` — Client Security Hardening

---

**Title:** [HRD-1] Client security hardening controls and the M2 MASVS pass
**Epic:** `HRD`
**TOR references:** SEC-01..06, SEC-11, SEC-14; **SEC-13 (first pass)**; AC-N-04
**Problem / context:** Security requirements are scattered as constraints across feature tickets but need one owner to implement the cross-cutting controls: TLS-only with pinning + rotation runbook, Keychain/Keystore-only secrets, zero sensitive logging, backup exclusion, encrypted cache with retention limits, a screenshot-protection matrix, root/jailbreak policy handling and synthetic-only test data. **SEC-13 requires a MASVS assessment at M2**, when the app first handles identity data — not only at M5 — which is why this ticket closes the blocking wave rather than sitting at the end.
**User story:** As the platform operator of a regulated legal service, I want the client hardened before it ever touches a real ID photo — not audited after the fact.
**Acceptance criteria:**
- *Given* network traffic, *when* inspected, *then* TLS 1.2+ only, cleartext disabled on both platforms, and pinning applies to Client API domains with a **documented rotation procedure** (SEC-01).
- *Given* device storage, *when* audited, *then* tokens/credentials exist only in Keychain/Keystore-backed encrypted storage; caches are app-private encrypted, purged on sign-out, and subject to the retention limit (open item #14) (SEC-02, SEC-05).
- *Given* logs, analytics, crash reports, screenshots and backups, *when* reviewed, *then* **no personal data, identity documents, biometrics, document content or tokens appear** (SEC-03); OS backup of sensitive data is excluded (SEC-04).
- *Given* the screenshot-protection matrix, *when* applied, *then* ID, notarized-document and session screens are protected to each platform's extent, **with gaps documented** (SEC-06).
- *Given* a rooted/jailbroken device, *when* detected, *then* the Client-decided policy applies (open item #15: block / warn / allow-with-logging) (SEC-11).
- *Given* testing, *when* performed, *then* it uses synthetic or Client-approved data only — **never production personal data** (SEC-14).
- *Given* the **M2 MASVS pass** (L1 baseline; L2 for identity + session components), *when* delivered, *then* findings are logged with owners and High/Critical items are scheduled for closure before production (SEC-13).
**In scope:** All listed controls; the M2 MASVS self-assessment and remediation log.
**Out of scope:** Final MASVS pass and SBOM automation (HRD-2); backend security; DPA/contractual clauses (SEC-15, contract-level).
**Technical notes:** Confirm open items #14 and #15 before this ticket starts — neither may be assumed.
**Definition of done:** Standard + M2 MASVS pass delivered; storage/logging audit evidence attached; screenshot matrix documented.
**Dependencies:** AUTH-1, ONB-8, ONB-9, REL-1; open items #14, #15.

---

**Title:** [HRD-2] Final MASVS assessment, SBOM automation and remediation closure
**Epic:** `HRD`
**TOR references:** **SEC-13 (second pass)**, SEC-16; D-13; AC-N-03
**Problem / context:** With the full application built, SEC-13 requires a second MASVS assessment, and SEC-16 requires a per-release Software Bill of Materials with licence and data-handling notes and no known High/Critical vulnerable dependencies. D-13 is only complete when both passes and the remediation log are delivered.
**User story:** As the platform operator, I want release approval to be a checklist, not a debate.
**Acceptance criteria:**
- *Given* each release, *when* built, *then* CI generates an updated **SBOM** with licence + data-handling notes, and the build fails on any known High/Critical vulnerable dependency (SEC-16).
- *Given* the final MASVS assessment (L1 baseline; L2 for identity + session components), *when* delivered, *then* it covers the complete application and its remediation log shows **zero open High/Critical findings** (SEC-13, AC-N-03).
- *Given* D-13, *when* submitted, *then* it presents both the M2 and the final pass, with every finding traced to closure or an accepted, Client-signed residual risk.
- *Given* open-source components, *when* declared, *then* no copyleft licence compels disclosure of Client proprietary code without prior written approval (Sec. 10.6).
**In scope:** Final MASVS pass; SBOM generation automated in CI (with REL-1); remediation closure; D-13 compilation.
**Out of scope:** Backend security; the controls themselves (HRD-1).
**Technical notes:** REL-2's store privacy declarations are cross-checked against this ticket's findings and OBS-1's payload audit.
**Definition of done:** D-13 accepted; zero open High/Critical; SBOM generated per release in CI.
**Dependencies:** HRD-1, REL-1, all feature epics.

### Epic: `QA` — Quality Gates

---

**Title:** [QA-1] Design Conformance Pack — Annex A and Annex A-2 (recurring wave gate)
**Epic:** `QA`
**TOR references:** DES-35, DES-36; AC-F-01; D-11
**Problem / context:** No milestone can be accepted until the Client confirms **in writing** that every approved screen delivered in it conforms to the binding design. TOR v1.1 extends this from Annex A's 10 onboarding screens to **all 21 approved screens** across Annex A and Annex A-2. The evidence pack is prescriptive: side-by-sides on both platforms at 100% and 200% font scale, greyscale renders, and contrast reports per screen. **This is a recurring gate, not an end-of-project ticket** — it runs at every wave boundary.
**User story:** As the Client's reviewer, I want a complete evidence pack so that conformance sign-off is a review, not an investigation.
**Acceptance criteria:**
- *Given* **each approved screen delivered in the milestone** (Annex A's 10 at M2; Annex A-2's 11 across M3/M4), *when* the pack is compiled, *then* it contains: approved design vs built side-by-side (**iOS + Android**), at **100% and 200%** scale, a **greyscale render** (SF-07 evidence), and a **contrast report** (SF-06 evidence).
- *Given* any deviation, *when* found, *then* it either carries written approval under DES-03 or **is fixed before submission** — design non-conformance is S2 by definition (DES-36, Sec. 9.6).
- *Given* the pack, *when* submitted, *then* the RTM rows for the delivered FR-* and DES-* requirements are updated with evidence links.
- *Given* M2, M3 and M4, *when* each is submitted, *then* a pack covering that wave's approved screens has been accepted before the milestone is accepted.
**In scope:** Automated screenshot generation reusing the FND-2 harness; pack assembly per wave; RTM updates.
**Out of scope:** Fixes found (routed to owning tickets as S2).
**Technical notes:** Reuse FND-2's snapshot harness rather than building a second capture path.
**Definition of done:** Client written confirmation per DES-36 at **each** wave gate.
**Dependencies:** ONB-1..11 (M2 pack); NAV-1, DOC-1..2, REQ-1 (M3 pack); VID-1..2, DEL-1, NOT-1 (M4 pack).

---

**Title:** [QA-2] Accessibility Conformance audit and report — WCAG 2.1 AA (recurring wave gate)
**Epic:** `QA`
**TOR references:** SF-35; AC-A-01..AC-A-13; D-12
**Problem / context:** All screens must evidence WCAG 2.1 AA: contrast, touch targets, screen-reader walkthroughs recorded, OS-setting resilience, timeout rules, gesture equivalents, pseudo-localisation resilience, and confirmation patterns — with every exception carrying a documented, tested alternative path (notably the liveness SDK). Run continuously from M2; the report is the final compilation.
**User story:** As the Client, I want a conformance report I can hand to a regulator or partner so that accessibility claims are evidenced, not asserted.
**Acceptance criteria:**
- *Given* the audit, *when* executed, *then* **AC-A-01 through AC-A-13** are each evidenced: zero layout defects at 3 font scales; zero contrast failures; greyscale proof; 100% target sizing and spacing; full recorded VoiceOver/TalkBack walkthroughs; OS-setting resilience; progress/back verification; **timeout and extension verification (AC-A-09)**; confirmation-pattern review; **gesture tap-equivalents (AC-A-12)**; and **pseudo-localisation with zero truncation at 200% (AC-A-13)**.
- *Given* any exception, *when* listed, *then* it includes its documented alternative path with test evidence (e.g. ONB-9 assisted verification).
- *Given* failures, *when* found, *then* each is filed against the owning ticket at **S2** and re-verified after fix.
- *Given* each wave gate, *when* reached, *then* a pass covering that wave's screens has been run before milestone acceptance.
**In scope:** Audit execution per wave; D-12 report compilation; remediation tracking.
**Out of scope:** The fixes (owning tickets).
**Technical notes:** Run continuously from M2, not only at M5 — the report is the final compilation, not the first look.
**Definition of done:** D-12 accepted; **no open S2 accessibility defects**.
**Dependencies:** All screen-bearing tickets.

---

**Title:** [QA-3] Senior-user testing round (mandatory acceptance gate — blocks M6)
**Epic:** `QA`
**TOR references:** SF-36..40; AC-S-01..07; D-10
**Problem / context:** The contract's defining test: ≥ 8 participants aged 60+, real devices, unassisted (moderator help logged as failure), with thresholds — ≥ 90% complete onboarding, ≥ 80% complete upload+request and video-join, 100% find human help within 10 seconds, ease rating ≥ 4.0/5, zero unresolved critical failures. Blocking findings are remediated and **re-tested with senior participants** before M5 acceptance; M6 cannot start before this passes.
**User story:** As the product owner, I want proof — not hope — that a 68-year-old with a mid-range Android can notarize a document alone.
**Acceptance criteria:**
- *Given* recruitment, *when* completed, *then* ≥ 8 participants aged 60+, varied smartphone familiarity, ≥ half not confident with technology, mixed Android/iOS (SF-36).
- *Given* sessions, *when* run, *then* real devices, preferred language/register, approved script, recorded with consent, the moderator is **not** the screen's designer/developer, and no procedural help before abandonment — **assistance logged as failure** (SF-37, Sec. 9.4 protocol).
- *Given* results, *when* scored, *then* AC-S-01..06 thresholds are met: onboarding ≥ 90%, core transaction ≥ 80%, video-join ≥ 80%, help located by 100% within 10s, mean ease ≥ 4.0, **zero unresolved critical failures**.
- *Given* blocking findings, *when* remediated, *then* they are **re-tested with senior participants** before milestone acceptance (SF-40, AC-S-07).
- *Given* the report (D-10), *when* delivered, *then* it includes per-task completion, time-on-task, error/assistance events, verbatim difficulties, and a remediation plan with committed dates (SF-39).
**In scope:** Protocol + script (Client-approved); execution; D-10 report; the re-test round.
**Out of scope:** Participant recruitment cost ownership (Client per Sec. 10.1 unless agreed); compensation policy (open item #18).
**Technical notes:** **Schedule two calendar slots** — initial round and re-test. This gate blocks M6 (TOR Sec. 8, constraint 2); AUTH-3's recovery flow is part of the task set.
**Definition of done:** All AC-S thresholds met and evidenced; Client sign-off.
**Dependencies:** QA-1, QA-2, QA-5, and all functional epics.

---

**Title:** [QA-4] Performance verification against Section 5.3 targets (M2 pass + final)
**Epic:** `QA`
**TOR references:** PERF-01..11; TS-03; AC-N-01; D-14
**Problem / context:** Performance targets are acceptance criteria measured on the approved device matrix — including the lowest tier: cold start ≤ 3.0s to first interactive screen, ≤ 300ms perceived navigation, 60fps primary flows, a stable 30-minute video session on a 3 GB-RAM device, upload of 10 MB over 3 Mbps without timeout, and production thresholds of ≥ 99.5% crash-free sessions and ≤ 0.47% ANR. **A first pass runs at M2** so architectural problems surface before M5, when they are most expensive.
**User story:** As a user on a 3-year-old budget Android, I want the app to open fast and my notary session to survive half an hour so that the phone I own is enough.
**Acceptance criteria:**
- *Given* **M2**, *when* the first pass runs, *then* PERF-01 (cold start) and PERF-02 (navigation) are measured on the lowest-tier device and any miss is filed as a remediation ticket before M3 begins.
- *Given* the approved device matrix (TS-03: low-tier ≤ 3 GB Android, mid-tier Android, smallest iPhone, one large/tablet — open item #4), *when* the full PERF suite runs, *then* PERF-01..05 and PERF-09 are met and evidenced **per device tier**.
- *Given* a 30-minute video session on the 3 GB device, *when* profiled, *then* memory is stable with no crash/OS termination (PERF-07) and battery consumption is measured and reported (PERF-08 — target open item #16).
- *Given* binary size, *when* measured, *then* it meets the confirmed ceiling (PERF-06 — open item #16; recommended 80 MB download per platform).
- *Given* production monitoring (OBS-2), *when* live, *then* crash-free ≥ 99.5% rolling 7-day and ANR ≤ 0.47% are tracked with alerting (PERF-10, PERF-11).
- *Given* D-14, *when* submitted, *then* results per device tier are documented with methodology, and **every miss carries a remediation ticket**.
**In scope:** Perf test suite + profiling; device-lab runs; M2 pass and final pass; D-14 report; remediation filing.
**Out of scope:** Fixes (owning tickets); backend latency (server-side).
**Technical notes:** Confirm open item #4 (device matrix) at M0 — the suite cannot be scoped without it.
**Definition of done:** D-14 accepted; AC-N-01 satisfied on the full matrix.
**Dependencies:** REL-1 (build lanes), OBS-2 (production thresholds), all feature epics.

---

**Title:** [QA-5] Functional test plan, end-to-end journey, negative paths, regression and UAT support
**Epic:** `QA`
**TOR references:** **D-09**; AC-F-02, AC-F-03, AC-F-04, AC-F-05, AC-F-07, AC-F-08; **AC-N-02**; NFR-REL-04; Sec. 9.2, 9.6, 9.7
**Problem / context:** The v1.0 backlog had no owner for **D-09 (Test Plan and Test Cases)**, the **end-to-end journey test (AC-F-02)**, the **full negative-path suite (AC-F-03)**, **cross-device functional regression (AC-F-07)**, defect triage, or the **named UAT support engineer (Sec. 9.7)**. QA-1 through QA-4 cover design, accessibility, performance and senior users — nothing covered functional correctness. This ticket closes that gap and runs as a recurring gate at every wave.
**User story:** As the Client, I want a documented test plan and a green end-to-end run before I am asked to accept anything — and a named engineer on the phone during UAT.
**Acceptance criteria:**
- *Given* D-09, *when* delivered, *then* it documents test cases for every MUST requirement, versioned per wave (v1 at M2, v2 at M3, final at M5), and is submitted with each milestone.
- *Given* **AC-F-02**, *when* run on a production-equivalent build, *then* the full journey passes: install → onboarding → identity verification → document upload → request → payment → live notarial session → receipt of the notarized document; **and the same journey exists as an automated integration test** (NFR-REL-04).
- *Given* **AC-F-03**, *when* the negative-path suite runs, *then* every listed path is handled without dead ends: denied permissions, failed ID capture, failed liveness, expired verification link, duplicate account, payment failure and cancellation, session disconnection, connectivity loss, expired session, **invalid or expired invitation**, maintenance mode and forced update.
- *Given* **AC-F-04**, *when* tested, *then* onboarding resumes correctly after force-close, reinstall and second-device sign-in, and invitation context survives the same interruptions.
- *Given* **AC-F-05**, *when* tested, *then* push notifications deep-link correctly from foreground, background and terminated states on both platforms.
- *Given* **AC-F-07**, *when* the cross-device regression runs on the full TS-03 matrix, *then* no platform-specific functional defects remain.
- *Given* **AC-F-08**, *when* tested, *then* all four onboarding intents land at their correct destinations, including browse-only and deferred verification.
- *Given* **AC-N-02**, *when* the offline suite runs, *then* every NFR-OFF-04 obligation is verified end-to-end: the document list (DOC-2), downloaded notarized documents (DEL-1), retrieved help content (SUP-1), and **the support hotline dialable with no connectivity** (FND-4).
- *Given* defects, *when* found, *then* each is triaged to the Sec. 9.6 severities and **no milestone is submitted with an open S1 or S2**.
- *Given* each UAT window, *when* it opens, *then* a **named engineer is available for UAT support during business hours** for its full duration (Sec. 9.7).
**In scope:** D-09 authoring and maintenance; end-to-end automated journey test; negative-path suite; cross-device regression runs; defect triage; UAT support staffing.
**Out of scope:** The fixes (owning tickets); accessibility cases (QA-2); performance cases (QA-4).
**Technical notes:** FND-6's fault-injection suite is the seed of the AC-F-03 evidence base — extend it rather than starting over. OPS-1 must be wired before the maintenance and forced-update cases can run.
**Definition of done:** D-09 accepted at each wave; end-to-end journey green in CI; negative-path suite green; zero open S1/S2 at each milestone submission.
**Dependencies:** FND-6, OPS-1, and all functional epics; REL-1 (CI lanes).

### Epic: `REL` — Build, Release & Stores

---

**Title:** [REL-1] CI/CD, signing, environments and test distribution
**Epic:** `REL`
**TOR references:** TS-03, TS-06, TS-07, TS-08; NFR-REL-03, NFR-REL-04; SEC-13/SEC-16 hooks; D-15
**Problem / context:** Everything ships through this: source in the Client's repository under the agreed branch/PR workflow; a reproducible CI pipeline producing signed .ipa/.aab and distributing TestFlight/Play-internal builds; per-environment config injection with zero secrets in the binary or source; lint passing with zero new warnings; and the 70% business-logic coverage gate with widget tests for all onboarding screens and an integration test of the primary end-to-end journey.
**User story:** As the Client's engineering lead, I want every milestone build to come off a pipeline I can run myself so that acceptance and eventual handover are non-events.
**Acceptance criteria:**
- *Given* the repository, *when* work proceeds, *then* it lives in the Client's repo with the agreed commit/PR workflow (TS-06).
- *Given* CI, *when* a release candidate builds, *then* it **reproducibly** produces signed .ipa and .aab and distributes to TestFlight and Google Play internal testing (TS-07, D-07).
- *Given* the binary and repo, *when* scanned, *then* **no secrets, keys or provider credentials exist**; configuration injects at build time per environment — dev, staging, production (TS-08).
- *Given* the quality gates, *when* a PR merges, *then* lint/format/analysis pass with **zero errors and zero new warnings** (NFR-REL-03), coverage stays ≥ 70% of business logic, all onboarding screens carry widget tests, the primary-journey integration test is green (NFR-REL-04), **and the hard-coded-string and raw-colour lint rules pass** (LOC-1, DES-12).
- *Given* a red pipeline, *when* a submission is made, *then* it is grounds for rejecting that submission without further review (Sec. 9.1).
- *Given* the runbook (D-15), *when* followed by a Client engineer, *then* they can build, sign and distribute **without Developer assistance**.
**In scope:** Pipeline; signing management; environment config; quality gates; SBOM + dependency-scan hooks (with HRD-2); D-15 runbook; device-matrix test lanes (TS-03).
**Out of scope:** Store production submission (REL-2); store/developer accounts (Client-owned).
**Technical notes:** **Stand this up in week one** — the TOR rejects any submission whose pipeline is failing, so it must exist before the first screen merges.
**Definition of done:** Green pipeline producing installable signed builds on both channels; a Client engineer completes a build from the runbook alone.
**Dependencies:** Client repo access + developer accounts (Sec. 10.1).

---

**Title:** [REL-2] Store readiness and publication on App Store and Google Play
**Epic:** `REL`
**TOR references:** DES-34; NFR-LOC-03, NFR-LOC-04; D-16; AC-N-06; Sec. 8 (10-day review buffers)
**Problem / context:** The engagement is only successful when both apps are live under the Client's accounts (Sec. 2.3). That requires brand-consistent icons, splash screens and store screenshots for approval; accurate privacy nutrition labels and data-safety declarations prepared for Client sign-off; compliance with then-current store policies; and surviving review with the mandated 10-working-day buffer per platform.
**User story:** As the Client, I want the launch to be a scheduled event, not a scramble — assets approved, declarations accurate, review risks pre-empted.
**Acceptance criteria:**
- *Given* store assets, *when* submitted for Client approval, *then* app icons, splash/launch screens, screenshots and previews are brand-consistent per DES-34 (Client supplies listing copy; Developer formats and submits).
- *Given* privacy declarations, *when* prepared, *then* the Apple privacy nutrition label and Google data-safety form **accurately reflect actual data practices** — cross-checked against HRD-2's findings and OBS-1's payload audit — and are Client-approved before submission (NFR-LOC-03).
- *Given* OS dark mode, *when* the app is not shipping a dark theme, *then* it still renders correctly and legibly (NFR-LOC-04; scope per open item #11).
- *Given* submission, *when* scheduled, *then* **≥ 10 working days of review buffer per platform** is planned; rejections are triaged same-day with a mitigation to the Client within 2 working days (Sec. 8).
- *Given* completion, *when* verified, *then* both apps are approved and published under the Client's developer accounts (D-16, AC-N-06).
**In scope:** Asset production; declaration drafting for approval; submission packages; review-cycle management; release notes.
**Out of scope:** Store listing copy authoring (Client); account fees (Client).
**Technical notes:** Age rating, encryption export declaration, and **background-mode justifications (video)** are common rejection points — prepare them explicitly. Universal Links / App Links association files come from ONB-6.
**Definition of done:** Both store listings live; AC-N-06 satisfied.
**Dependencies:** REL-1, HRD-2, OBS-2; **QA-1..QA-5 gates passed**.

### Epic: `CLO` — Handover & Closeout

---

**Title:** [CLO-1] Handover, documentation, knowledge transfer and closeout
**Epic:** `CLO`
**TOR references:** D-17, D-18, D-19, D-20, D-21; OBJ-07; Sec. 10.6; Sec. 12 (warranty start)
**Problem / context:** The engagement ends only at M7: support-staff user guide delivered and in-app help implemented, an Operations & Maintenance handbook (configuration, feature flags, troubleshooting, escalation), two recorded knowledge-transfer sessions, the final Requirements Traceability Matrix, and full transfer of source assets including the Qee set with IP assignment — leaving Client engineers able to build and release with no Developer in the room. Warranty (Sec. 12) starts at acceptance of this ticket's milestone.
**User story:** As the Client, I want to own and operate this product completely — code, assets, pipeline, knowledge — so that the Developer's exit changes nothing.
**Acceptance criteria:**
- *Given* the support-staff guide (D-17), *when* delivered, *then* QLegal support can walk a user through every flow, and the in-app help/FAQ content is implemented (with SUP-1).
- *Given* the O&M handbook (D-18), *when* followed, *then* a Client engineer can operate configuration, feature flags (OPS-1), troubleshooting and escalation unaided.
- *Given* knowledge transfer (D-19), *when* completed, *then* at least **two sessions are held and recorded**, and a Client engineer independently builds, signs and releases via the REL-1 runbook (OBJ-07).
- *Given* the final RTM (D-20), *when* submitted, *then* **every MUST requirement** maps to owning ticket, implementation, test case, result and evidence — **no orphan rows**.
- *Given* asset transfer (D-21), *when* executed, *then* all design files, exported assets and the **Qee asset set** transfer with IP assignment per Sec. 10.6, open-source components are declared in the SBOM with compliant licences, and the Developer **certifies secure deletion** of Client/user data.
**In scope:** All five deliverables; transfer verification; closeout checklist against TOR Annex D.
**Out of scope:** Post-warranty support package (Sec. 12.4 — optional, separately quoted).
**Technical notes:** Draft D-18 continuously from M4 rather than writing it retrospectively at M7.
**Definition of done:** M7 accepted in writing; warranty period commenced with **zero open S1/S2 defects** (Sec. 2.3).
**Dependencies:** All tickets; QA gates; REL-2 publication.

---

## 6. Changes from the v1.0 ticket draft

Every change below fixes a defect found by reconciling the v1.0 backlog against the TOR. Teams already working from the earlier draft should apply these.

| # | Change | Reason |
|---|---|---|
| 1 | **QA-5 added** (functional test plan, E2E journey, negative paths, regression, UAT support) | D-09, AC-F-02, AC-F-03, AC-F-07 and the Sec. 9.7 UAT engineer had **no owning ticket** — the coverage table folded D-06..09 into "all build tickets via REL-1", but D-09 is a standalone document deliverable |
| 2 | **SGN-1 added** (signing flow, intent b) | ONB-3 offers *"I want to sign a document"* but nothing owned that destination; TOR v1.1 adds Module K.1 (FR-SGN-01..06) |
| 3 | **OBS-1 split into OBS-1 / OBS-2**; OBS-1 moved to the blocking wave | Instrumenting the funnel at position 25 — after all ten onboarding screens — left OBJ-03 with **no data during M2 UAT**. NFR-REL-06 now requires instrumentation before onboarding is accepted |
| 4 | **HRD-1 split into HRD-1 / HRD-2**; HRD-1 moved to the blocking wave | SEC-13 requires a MASVS pass **at M2**, when the app first handles identity data — the v1.0 order deferred all security work to position 40 |
| 5 | **LOC-1 moved from position 24 to position 5** | Building ten screens before the localisation architecture guarantees hard-coded strings, contradicting NFR-LOC-01, and the retrofit re-opens the QA-1 conformance pack |
| 6 | **AUTH-1 moved ahead of ONB-6** | ONB-6 listed AUTH-1 as a dependency but was sequenced **before** it (positions 15 and 16) — email verification issues a session |
| 7 | **NOT-1 moved ahead of DEL-1** | DEL-1 listed NOT-1 as a dependency but was sequenced **before** it (positions 35 and 36) |
| 8 | **QA-1, QA-2, QA-4, QA-5 restructured as recurring wave gates** | QA-1 was titled "gate for M2" yet sequenced at position 41 in the M5/M6 wave; QA-2's own note said "run continuously from M2"; QA-4's said "run a first pass at M2". The sequence now matches the intent |
| 9 | **QA-1 extended from 10 to 21 screens** | Annex A-2's 11 approved in-app screens had **no conformance gate**; TOR v1.1 DES-35/36 now cover all 21 |
| 10 | **NAV-1 navigation pattern corrected to Annex A-2** | NAV-1's acceptance criteria specified a **5-tab bar** (Home / Documents / Notarize / Alerts / Profile) while DSG-1's own note recorded that **Annex A-2 uses a different, binding pattern** and governs under DES-01 — the ticket contradicted itself |
| 11 | **SF-23 timeout extension assigned to FND-6** | The warning, the one-tap "I need more time" extension and data preservation had no owner; TOR v1.1 FR-GEN-11 assigns them to the app shell |
| 12 | **NFR-OFF-04 offline scope assigned** — DOC-2 (list, FR-DOC-09), DEL-1 (downloaded documents, FR-DEL-05), SUP-1 (help, FR-SUP-07) | Only the offline hotline (FND-4) had an owner; the other three obligations were unassigned |
| 13 | **SF-10, SF-11, SF-14 and SF-24 centralised in FND-1** via FR-GEN-11 | Spacing minimums and the gesture tap-equivalent rule had no global owner — SF-14 appeared only inside DOC-1 |
| 14 | **ONB-9 citation corrected: SF-32, not SF-17** | SF-17 is the Qee-guidance requirement; haptic/audio feedback settings are SF-32 |
| 15 | **SET-1 citation corrected: SF-16, not SF-06** | SF-06 is contrast; language/Taglish support is SF-16 |
| 16 | **Standard Definition of Done defined** (Section 3) | Most tickets said "Definition of done: Standard" but no ticket defined what Standard meant |
| 17 | **Module J and Module K anchors added** to NAV-1 and INV-1 | Both cited "gap found in review" or engagement scope rather than a requirement ID; TOR v1.1 gives them FR-NAV-01..07 and FR-INV-01..06 |
| 18 | **Open items #24 and #25 added** and flagged as blockers on SGN-1 / DSG-1 and INV-1 | The signing-service determination and the invitation navigation destination were undecided but unlogged |

### Corrections from the structural verification pass

Found by machine-checking this document against the TOR — every ticket's dependencies against its build position, every cited requirement ID against the TOR text, and every TOR requirement against the ticket set.

| # | Change | Reason |
|---|---|---|
| 19 | **DSG-1 moved from slot 2 to slot 4, behind FND-1** | DSG-1 listed FND-1 as a dependency ("token vocabulary") but was sequenced two slots ahead of it — the same class of defect as items 6 and 7 |
| 20 | **DSG-1's dependency line split into Dependencies / Blocks** | It named SGN-1 in its dependency line, inverting the relationship: SGN-1 depends on DSG-1, not the reverse |
| 21 | **QA-1 given a numbered slot (44) for its final D-11 compilation** | QA-1 appeared only inside gate call-outs, so the one ticket that owns Deliverable D-11 had no position in the build sequence |
| 22 | **QA-2's reference `AC-A-01..**13**` corrected to `AC-A-01..AC-A-13`** | Bold markup inside the range broke the identifier, leaving AC-A-02, 03, 07, 08, 10 and 11 uncited by any ticket |
| 23 | **AC-N-02 assigned to QA-5**, with an offline-suite acceptance criterion | Verification of the NFR-OFF-04 offline obligations end-to-end — list, downloaded documents, help, hotline — had no owner even after item 12 assigned the implementations |
| 24 | **FR-GEN-06 cited in FND-1** against the confirmation component | The requirement was satisfied in substance through SF-24 but carried no ticket citation, so it would have shown as an orphan RTM row |

| 25 | **Signature-capture control added to FND-1's component set** | SGN-1's technical note said "build it once in FND-1 and consume it in both", but FND-1 never listed the control — VID-2 (FR-VID-06) and SGN-1 (FR-SGN-04) would each have built their own, and the TOR requires identical behaviour in both |
| 26 | **FND-5 named in the coverage table** | It was the one ticket that appeared nowhere in Section 4, so a reader auditing coverage would not have found its owner |

| 27 | **SGN-1 no longer claims FR-DEL-01..05 as owner** | SGN-1 and DEL-1 both claimed all five delivery requirements outright — either delivery gets built twice or each ticket assumes the other did it. SGN-1 is now marked a consumer |
| 28 | **Section 4.1 added: owner vs consumer for 16 shared requirements** | Sixteen requirements had 2–4 claimants with no designated owner, which would have produced ambiguous Annex C RTM rows — the TOR requires one row, one owner |

**Verification status of this document.** Machine-checked against the TOR on every point below:

| Check | Result |
|---|---|
| Distinct tickets defined | 50 |
| Tickets present in the numbered build sequence | 50 of 50 (51 slots — QA-1/2/4/5 recur at gates, QA-3 carries a re-test slot) |
| Build-order numbering | 1–51, no gaps, no duplicates |
| Dependency-order violations (a ticket depending on a later one) | **0** |
| Phantom ticket references | **0** |
| Phantom requirement IDs (cited but absent from the TOR) | **0** |
| TOR requirements uncited by any ticket | **0 of 255** |
| Tickets missing a required field | **0 of 50** |
| Epic-map keys unused / ticket prefixes without an epic row | **0 / 0** |
| Deliverables D-01..D-21 unowned | **0** |
| Annex E open-item citations out of range | **0** |
| Wave composition vs TOR milestone modules (M2/M3/M4) | matches |
| Reciprocal cross-ticket claims verified | 10 of 10 |
| Acceptance criteria in Given/When/Then form | 256 of 256 |
| Requirements with ambiguous ownership | **0** (16 shared requirements resolved in Section 4.1) |

---

**How a developer uses this package:** open your assigned ticket (**50 total**) → check that its DSG-1 design approval and any blocking Annex E open item are cleared → the referenced screen is the visual spec (Annex A / Annex A-2 screens are **binding** per DES-01; "proposed" screens await DSG-1 approval) → build from the acceptance criteria (each maps to a TOR MUST requirement and a UAT test) → satisfy the **Standard Definition of Done** in Section 3 → raise any design, platform or legal conflict **in writing** per DES-04 rather than resolving it unilaterally → update your Requirements Traceability Matrix row with evidence at submission. Every `[TO BE CONFIRMED]` item is tracked in TOR Annex E; **do not substitute assumed values.**
