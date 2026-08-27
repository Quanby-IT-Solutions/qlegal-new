# Open Items Register — TOR Annex E

**Owner:** GOV-1 · **Opened:** 2026-08-27 (M0) · **Review:** weekly, per TOR Sec. 10.3 · **Presented:** every milestone review

Annex E lists 25 `[TO BE CONFIRMED]` items. TOR "How to Read This Document" forbids substituting assumed
figures, and TICKETS §2 sequencing rule 5 requires each to be logged with an owner and a needed-by date.
This register is that log. It is validated by `pnpm gov:check`, which fails if any Annex E item is missing,
unowned, or has no needed-by date.

**Reading the Status column**

| Status | Meaning |
|---|---|
| `Open` | Not yet confirmed. Any ticket depending on it is blocked or must ship behind an abstraction. |
| `Confirmed` | Client has confirmed **in writing**. Record the confirmation reference in Evidence. |
| `Superseded` | Overtaken by a Change Request; see `change-request-log.md`. |

> **No item below may be resolved by assumption.** Where a recommendation is shown, it is a *proposal for
> Client decision*, not a working default, and no ticket may build against it until Status is `Confirmed`.

---

## Register

| # | Item | TOR § | Needed by | Owner | Blocks | Status | Recommendation / notes | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1 | Reference number, issue date and proposal deadline | Cover | Issuance | Client — Project Owner | Contract execution | Open | — | — |
| 2 | Approving authority and technical focal person | Document Control | Issuance | Client — Project Owner | Sign-off on every DoD item 1 | Open | Required before any acceptance criterion can be "signed off by the Client's technical focal person" (Standard DoD 1). | — |
| 3 | Target onboarding completion rate (OBJ-03) | 2.2 | M2 | Client — Project Owner | OBS-2 funnel target | Open | The funnel has no line to measure against until this is set. | — |
| 4 | Approved device test matrix (TS-03) | TS-03 | **M0** | Client — Technical Focal Person | QA-4, PERF-01..11 | **Open — overdue at M0** | TOR requires at minimum: one low-tier Android (≤ 3 GB RAM), one mid-tier Android, the smallest supported iPhone, one large-screen/tablet. QA-4's suite cannot be scoped without it. Tracked as risk **R-08**. | — |
| 5 | Live chat vendor; analytics and crash-reporting vendors (INT-09, INT-10) | INT-09, INT-10 | M2 | Client — Project Owner | FND-4 chat, OBS-1/OBS-2 | Open | OBS-1 ships behind a vendor abstraction so selection does not force re-instrumentation; FND-4 ships the hotline path first. **FND-4 delivered:** chat sits behind a `SupportChatOpener` typedef, so selecting a vendor is one injection point and no screen changes. **OBS-1 delivered:** the analytics and crash-reporting instrumentation is complete and tested behind `AnalyticsSink`, a two-method interface; the shipped sink has no destination and a gate asserts nothing in `lib/core/analytics/` can reach the network at all. Selecting a vendor is one provider override — but it must not happen until #14 is also answered, because the two are halves of one question. See `WN-020`. | — |
| 6 | Accepted government ID list | FR-ON-07 | M2 | Client — Project Owner | ONB-7, ONB-8 | Open | Screen 7 lists accepted IDs; the list is legal/regulatory copy and is Client-authored (DES-32). **FND-5 note:** the security notice ONB-7 mounts beside its consent capture is delivered and takes its copy as parameters, so this list has a place to land without a code change. **ONB-7 delivered 2026-08-27:** the list has its heading and its place on screen 7, and while empty the screen says so and points at the support affordance rather than guessing. A test asserts the obvious guesses — Passport, Driver's licence, UMID, PhilSys, SSS — appear nowhere, because naming an ID the Client has not approved is the Developer authoring regulatory copy (DES-32), and getting it wrong sends someone to a notary with the wrong document. Answering this is a list of strings, not a code change. | — |
| 7 | Email verification link validity period | FR-ON-06 | M2 | Client — Technical Focal Person | ONB-6, AUTH-3 | Open | ONB-6 recommends 24 h. **Recommendation only** — not a default. | — |
| 8 | Supported file types and maximum upload size | FR-DOC-03 | M3 | Client — Technical Focal Person | DOC-1 | Open | FR-DOC-03 requires the limit stated in plain language *before* any upload attempt, so the value must be known at build time, not discovered from a server error. | — |
| 9 | Support hotline number and operating hours | FR-SUP-02 | M2 | Client — Project Owner | FND-4, SUP-1 | Open | Also required offline (NFR-OFF-04): the number is bundled into the app, so a late change costs a release. **LOC-1 handling:** `supportCallNumber` and `supportCallHours` are catalogue *parameters*, never literals, and a test asserts no number is baked in. **FND-4 delivered:** the affordance, the sheet, the dial intent, the hours display and offline dialling are all built and tested against a fixture; the shipped configuration (`SUPPORT_HOTLINE`, `SUPPORT_HOURS` in `config/*.json`) is **empty**, and a test asserts it stays empty until this item is answered. While empty the Call card explains itself and chat remains the forward path (SF-26). Answering this is a config value, not a code change — see `WN-017`. | — |
| 10 | Language configuration (English / Filipino / Taglish) | SF-16, FR-SET-02 | M2 | Client — Project Owner | LOC-1, SET-1 | Open | LOC-1 builds the Taglish-capable architecture regardless; the *shipped* locale set awaits this. **LOC-1 delivered:** the engine, the register model and the pseudo-localisation harness are complete and English ships. Adding a language is an ARB file, not a code change. The tag for Taglish needs a decision — see `WN-014`. | — |
| 11 | Dark mode scope | NFR-LOC-04 | M1 | Client — Project Owner | FND-1, REL-2 | Open | FND-1 delivers the dark-mode **legibility** check either way; whether a full dark theme ships is this decision. **FND-1 delivered:** the dark token set is built and all ten pairings are contrast-asserted; the app is pinned to light by `darkAppearanceEnabled = false`. Confirming this item flips one constant. See `WN-008`. | — |
| 12 | Licensed typeface family (DES-16) | DES-16 | M1 | Client — Project Owner | FND-1 type scale | Open | Licence must cover mobile app embedding on both stores. Explicitly out of scope for FND-1 until confirmed. **FND-1 delivered:** the scale is complete and names no family — `AppTypeScale.fontFamily` is the single swap point, and `AppTheme.light(fontFamily:)` gives the swap a tested path. | — |
| 13 | Brand asset pack and brand guidelines, incl. Qee asset set | DES-07, DES-10 | M1 | Client — Project Owner | FND-1, DSG-1 | Open | DES-10 forbids redrawing or re-posing Qee, so the approved set bounds every screen that needs a pose not yet in it. **FND-1 delivered:** `QGuidanceSlot` renders correctly with no artwork and takes the mascot as a caller-supplied widget. No stand-in Qee was drawn; no screen is blocked waiting for the pack. **Half resolved 2026-08-27:** the Quanby Legal lockup and mark were found in `apps/web/public/` — the Client's own production web app — and are Client-supplied brand material, so they satisfy DES-06 without anything being redrawn. They now ship in `apps/mobile/assets/brand/` at three densities, rendered by `QBrandLockup`, which has no tint or opacity parameter and so cannot breach DES-06's "no recolouring or effects". **Qee is still missing entirely** — no owl or mascot asset exists anywhere in the repository, and DES-10 forbids drawing one — as is **DES-07's clear space and minimum reproduction size**, which remain `[TO BE CONFIRMED]`. Those two are now the whole of this item. **Original ONB-1 finding:** the Annex A welcome screen is two-thirds lockup and Qee, DES-06 requires the mark exactly as supplied and DES-10 forbids re-posing, so there is nothing to build the top of the screen from. **DES-07 is itself `[TO BE CONFIRMED]`** — clear space and minimum reproduction size decide how the lockup behaves at 200% scale. A complete manifest is issued as `onb-brand-asset-manifest.md`: 4 lockup components and **8 distinct Qee poses**, each traced to the ticket that names it, plus formats, densities and the DES-11 classification each asset needs. Answering it once closes this item for the whole `ONB` epic. See `WN-022`. | — |
| 14 | Local document retention limit; data residency | SEC-05, SEC-09 | M2 | Client — Project Owner (privacy) | HRD-1, DEL-1, OBS-1 | Open | HRD-1's technical notes state this MUST be confirmed before HRD-1 starts. **OBS-1 note:** residency is unanswerable while #5 is open — there is no vendor to have a region — so OBS-1 ships with no network path out of the analytics layer at all, enforced by a gate rather than by convention. Answer #5 and #14 together before OBS-2 wires a sink; see `WN-020`. A related determination, whether the anonymous funnel needs consent before emission, is raised separately as `WN-019`. | — |
| 15 | Rooted/jailbroken device policy (block / warn / allow-with-logging) | SEC-11 | M2 | Client — Project Owner | HRD-1 | Open | HRD-1's technical notes state this MUST be confirmed before HRD-1 starts. | — |
| 16 | Binary size and battery consumption targets (PERF-06, PERF-08) | PERF-06, PERF-08 | M5 | Client — Technical Focal Person | QA-4 | Open | QA-4 recommends an 80 MB per-platform download ceiling. **Recommendation only.** | — |
| 17 | Abandonment reminder communications policy | FR-ON-RES-04 | M3 | Client — Project Owner | ONB-11 | Open | Consent policy for mid-flow exit reminders; interacts with SEC-08 consent recording. | — |
| 18 | Usability-test participant compensation policy | 9.4 | M5 | Client — Project Owner | QA-3 | Open | QA-3 gates M6 (TOR Sec. 8, constraint 2); recruitment lead time is the risk, not the policy. Tracked as **R-10**. | — |
| 19 | Full timeline and milestone dates | 7.2, 8 | Issuance | Client — Project Owner | The whole D-01 work plan | **Open — blocks calendarisation** | The D-01 work plan is therefore expressed in **weeks relative to contract commencement (T0)**, not absolute dates. It is calendarised on confirmation, with no other change. | — |
| 20 | Budget ceiling, payment split, retention, liquidated damages | 11 | Issuance | Client — Project Owner | Contract execution | Open | Out of scope for GOV-1 (Sec. 10.1, Client-owned). | — |
| 21 | Evaluation criteria weights | 11.3 | Issuance | Client — Project Owner | Contract execution | Open | Out of scope for GOV-1. | — |
| 22 | Warranty duration, support hours and channels | 12.1, 12.3 | Issuance | Client — Project Owner | CLO-1 | Open | Warranty commences on M7 acceptance; duration must be known before CLO-1 closes. | — |
| 23 | Post-warranty support and transition-assistance allowances | 12.4, 12.5 | M7 | Client — Project Owner | CLO-1 | Open | — | — |
| 24 | **Signing-service determination** — is FR-ON-03 intent (b) a distinct non-notarial e-signature service, or a variant of the Module D request wizard? | FR-SGN-01 | **M1** | Client — Project Owner | **DSG-1 signing designs → SGN-1 (hard block)** | **Open — hard blocker** | FR-SGN-01 states the Developer MUST NOT assume either. Designs cannot be produced at all, so the block is upstream of build. Tracked as risk **R-05**. | — |
| 25 | Do pending-invitation items get a distinct navigation destination, or appear only in the document list? | FR-INV-04, FR-NAV-02 | M1 | Client — Project Owner | NAV-1 nav bar, INV-1 | Open | Affects the Annex A-2 nav bar contents, which are otherwise binding — resolve before FND-1 codes the nav bar or accept a rework. **Neither was needed:** `QNavBar` takes its destinations as data, so a fifth is a list change and not a component rework (demonstrated by test). The *design* question stands and is now due before **NAV-1**, not FND-1 — see `WN-010`, and `WN-012` for the 200%-scale interaction. | — |

---

## Escalation

Per TOR Sec. 10.2.6 a blocker escalates within **two (2) working days**. An open item is a blocker once its
needed-by date passes or a ticket in the current wave depends on it, whichever comes first.

| Item | Escalation state as at 2026-08-27 |
|---|---|
| #4 (device matrix) | Needed by M0 — **escalate at M0 kick-off.** Raised as `WN-001`. |
| #19 (timeline) | Needed at issuance — **escalate at M0 kick-off.** Raised as `WN-001`. |
| #24 (signing determination) | Needed by M1, blocks a Wave-2 ticket and its Wave-1 designs — **escalate at M0 kick-off** to protect DSG-1's lead time. Raised as `WN-002`. |
| #2 (focal person) | Needed at issuance; without it no Standard DoD item 1 can be satisfied — **escalate at M0 kick-off.** Raised as `WN-001`. |

All other items are within their needed-by window and are reviewed weekly.
