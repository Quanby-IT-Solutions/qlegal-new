# QLegal Mobile App — PRD

Source: *Terms of Reference v1.1* — Design and Development of the Quanby Legal ("QLegal") Mobile Application, Quanby Solutions, Inc. Delivered as the reconciled ticket package: **50 tickets · 22 epics · 4 waves · milestones M0–M7**.
Stack: Flutter single codebase (iOS 15+ / Android 8+) in the Client monorepo, consuming the published `/api/v1` contracts only; KYC via native provider SDK (incumbent HyperVerge); media via LiveKit; realtime via Socket.IO `/events`; payment via gateway hand-off (INT-06).

## Problem
The Philippines' Supreme Court-accredited electronic notarization platform has no mobile client, and its primary users — including senior citizens with low technology confidence — cannot complete a legal act designed around desktop assumptions. The TOR makes senior-friendliness *contractual*: SF-01..40 are acceptance criteria, senior-user testing (≥ 8 participants aged 60+, unassisted) gates milestone M6, and two binding design references (Annex A onboarding, Annex A-2 in-app) define what "correct" looks like pixel by pixel.

## Goal
Both apps live on the App Store and Google Play under the Client's accounts (AC-N-06), with every MUST requirement traced to an owning ticket, a test, and evidence in the RTM (Annex C) — and a 68-year-old on a 3 GB-RAM Android able to notarize a document alone. Wave gates: BLOCKING → M2 (onboarding) · CORE → M3 (documents, request, home, signing) · SESSION/DELIVERY/ENGAGEMENT → M4 · QUALITY & RELEASE → M5/M6/M7.

## Primary users
Senior and low-tech-confidence Filipinos notarizing documents; invited co-signers arriving by email link; QLegal support staff walking users through flows; the Client's reviewers accepting each milestone against the TOR.

## Non-goals
- Backend services and enablement work (bearer tokens, mobile MFA, push infrastructure, native KYC invocation — Sec. 3.5 gaps are coordinated, never worked around client-side).
- Notary-side tooling (Sec. 3.3).
- Legal/regulatory copy, translations, brand assets, provider credentials, store accounts — all Client-supplied (Sec. 10.1).
- Fee computation, ENP assignment logic, OTP issuance policy — server-side.
- Any feature not traceable to a TOR requirement ID.

## Key constraints
- **Binding designs:** Annex A + Annex A-2 govern under DES-01; non-conformance is S2 by definition (DES-36). Screens without a client design are built only after written DSG-1 approval (DES-02).
- **One owner per requirement:** Annex C demands one RTM row per MUST; 16 shared requirements are resolved owner-vs-consumer in TICKETS §4.1. Shared capabilities (signature control, route registry, timeout service) are built once and consumed, never re-implemented.
- **Open items block, never assume:** any `[TO BE CONFIRMED]` (Annex E) is logged with owner + needed-by date; SGN-1 cannot start before open item #24 is decided.
- **Order is load-bearing:** LOC-1 and OBS-1 precede the first screen; AUTH-1 precedes ONB-6; NOT-1 precedes DEL-1; FND-1's tokens precede DSG-1's designs.
- **No milestone ships with an open S1/S2**; a red pipeline is grounds for rejecting a submission (Sec. 9.1).

## Non-functional requirements
- Performance on the lowest tier: cold start ≤ 3.0 s, ≤ 300 ms perceived navigation, 60 fps primary flows, 30-minute video session stable on 3 GB RAM, 10 MB upload over 3 Mbps (PERF-01..09); production ≥ 99.5% crash-free, ≤ 0.47% ANR (PERF-10/11).
- Every screen survives 200% font scale and pseudo-localisation with zero truncation (SF-03, AC-A-13); WCAG 2.1 AA evidenced (D-12).
- Offline: list, downloaded notarized documents, retrieved help, and the hotline all work with no connectivity (NFR-OFF-04, verified by AC-N-02).
- Security: TLS 1.2+ with pinning, Keychain/Keystore-only secrets, MASVS pass at M2 and final, per-release SBOM with no High/Critical dependencies (SEC-01..16).

## Definition of Ready
Ticket cites its TOR requirement ID(s); acceptance criteria in Given/When/Then; DSG-1 design approval and any blocking Annex E open item cleared; dependencies identified; screen reference attached with its tier (binding / proposed).

## Definition of Done
The **Standard DoD** (TICKETS §3, 14 items) plus ticket-specific items: criteria signed off by the Client's focal person · tests + ≥ 70% business-logic coverage · zero lint errors/new warnings · no hard-coded strings or raw colours · 3-scale screenshots · screen-reader pass · contrast + greyscale proof · target sizing · support affordance present · help entry mapped · analytics events emitted · negative paths tested · RTM updated with evidence · conflicts raised in writing (DES-04).

## Decisions made
**Business-fact (resolved with the Client):**
1. **Annex A-2 supplied and made binding** — the client's 11-screen in-app design was rebranded (colour + logo only, layout untouched) and now governs; QA-1 conformance extends from 10 to 21 screens.
2. **Navigation = Annex A-2's pattern** — the earlier proposed 5-tab bar with centre Notarize action is superseded; proposed screens are corrected during DSG-1 approval.
3. **Signing flow shape awaits open item #24** — distinct service vs REQ-1 variant is a Client determination; SGN-1 and its designs are blocked, tracked in the GOV-1 risk register.
4. **Browse-only intent (d) defers verification** — exploration lands on Home; verification resumes at the correct step when a real transaction starts (FR-NAV-04/05).

**Notable structural calls (TICKETS §6, 28 logged changes):**
- QA-1/2/4/5 run as **recurring wave gates**, not end-of-project activities; QA-3 carries a mandatory senior re-test slot.
- QA-5 added to own D-09, the end-to-end journey (AC-F-02), negative paths (AC-F-03) and the named UAT engineer — functional correctness previously had no owner.
- OBS and HRD each split foundation-vs-completion so instrumentation and the first MASVS pass land in the blocking wave (NFR-REL-06, SEC-13).
- Cross-cutting rules centralised via FR-GEN-11: FND-1 owns sizing/spacing/gesture/confirmation, FND-6 owns the SF-23 timeout extension.
- Ticket keys (GOV/FND/DSG/LOC/OBS/ONB/AUTH/NAV/DOC/REQ/SGN/INV/VID/DEL/NOT/SET/SUP/OPS/HRD/QA/REL/CLO) are distinct from TOR requirement IDs, so "FR-NAV-01" always means the requirement and "NAV-1" the ticket.