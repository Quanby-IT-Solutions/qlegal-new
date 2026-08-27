# Written Notes Register (DES-04 / TOR Sec. 10.2.3)

**Owner:** GOV-1 · **Opened:** 2026-08-27 (M0) · **Presented:** weekly, and at every milestone review

DES-04 and TOR Sec. 10.2.3 require the Developer to raise **in writing** — with a recommendation — every
conflict between the approved design, platform conventions, accessibility requirements and legal
requirements, rather than resolving it unilaterally. This register is the log of those notes. A note is not a
decision; it stays `Open` until the Client answers in writing.

Where a note's resolution would change scope, design, timeline or cost, it becomes a Change Request
(`change-request-log.md`). Where it is a request for a missing input, it is also tracked in `open-items.md`.

| Status | Meaning |
|---|---|
| `Open` | Raised, awaiting the Client's written answer. |
| `Answered` | Client answered in writing. Record the reference. |
| `Converted` | Escalated into a Change Request. |

---

## Notes

| ID | Raised | Type | Subject | Status | Client response |
|---|---|---|---|---|---|
| WN-001 | 2026-08-27 | Missing input | Four Annex E items are past or at their needed-by date at M0 kick-off | Open | — |
| WN-002 | 2026-08-27 | Missing input | Open item #24 blocks design, not just build — needed earlier than its M1 date implies | Open | — |
| WN-003 | 2026-08-27 | Source-document conflict | `SF-20` and `FR-GEN-02` state the same progress-indicator rule but Annex F assigns them to different tickets | Open | — |
| WN-004 | 2026-08-27 | Platform / legal | TS-04 orientation policy: recommendation submitted for approval | Open | — |
| WN-005 | 2026-08-27 | Accessibility risk | Brand palette pairings need a contrast decision before FND-1 fixes the tokens | Open | — |

---

## WN-001 — Annex E items due at or before M0

**Conflict.** Four open items are needed at issuance or at M0 and are unconfirmed as at 2026-08-27:

| Item | Needed by | Consequence while open |
|---|---|---|
| #2 — approving authority and technical focal person | Issuance | Standard DoD item 1 requires sign-off *by the Client's technical focal person*. With no named person, **no ticket in the engagement can complete its Definition of Done.** |
| #4 — approved device test matrix (TS-03) | **M0** | QA-4's suite cannot be scoped. PERF-01..11 have no device tiers to be measured against. |
| #19 — full timeline and milestone dates | Issuance | The D-01 work plan cannot be calendarised. |
| #20 — budget, payment split, retention | Issuance | Client-owned; noted for completeness, out of GOV-1's scope. |

**Recommendation.** Confirm #2 and #4 at the M0 kick-off. For #19, the D-01 work plan is expressed in weeks
relative to contract commencement (T0) and converts to dates on confirmation with no other change — so #19
does not block M0 acceptance, only calendarisation. **No assumed values have been substituted for any of
these** (TOR reading rules).

---

## WN-002 — Open item #24 blocks design, not only build

**Conflict.** Annex E gives open item #24 a needed-by of M1, which is where SGN-1's *designs* sit. But DSG-1
runs one to two sprints **ahead** of build by design (DES-02), and TICKETS states plainly that "the
signing-flow designs cannot be produced at all" until #24 is confirmed. An M1 answer therefore arrives after
the point at which DSG-1 needed it, and compresses SGN-1's Wave-2 build window rather than DSG-1's.

**Recommendation.** Treat #24 as due at **M0 kick-off**, not M1. If a determination genuinely cannot be made
that early, re-baseline SGN-1 and its designs by Change Request at M1 rather than compressing the build. In
the meantime neither design nor build proceeds on an assumed answer (FR-SGN-01, TICKETS §2 rule 5).

---

## WN-003 — `SF-20` and `FR-GEN-02` assigned to different tickets

**Conflict.** `FR-GEN-02` ("Every onboarding screen MUST display the progress indicator showing current step
and total") and `SF-20` ("Every onboarding step MUST display a visible progress indicator showing the current
step and the total") state the same obligation. Annex F assigns `FR-GEN-02` to **NAV-1** and claims `SF-20`
for **ONB-2** and **REQ-1**. NAV-1 is the in-app navigation shell and is not where onboarding progress lives;
onboarding (Wave 1) also ships before NAV-1 (Wave 2).

The progress bar itself is a **FND-1** component ("gradient progress bar"), consumed by the onboarding
screens — which is a third answer again.

**Recommendation.** Assign both `FR-GEN-02` and `SF-20` to **FND-1** (the component that enforces the rule),
with ONB-1..ONB-10 and REQ-1 recorded as consumers. This matches the FR-GEN-11 principle that cross-cutting
layout rules are owned once by the component library and verified by measurement.

**Interim position.** The RTM records `SF-20 → ONB-2` (earliest Annex F claimant) marked `Provisional`, and
`FR-GEN-02 → NAV-1` as Annex F states. Neither is treated as settled. **This note is deliberately excluded
from CR-002** so the Client can direct it rather than approve a Developer choice inside a bulk erratum.

---

## WN-004 — TS-04 orientation policy

**Conflict.** TS-04 permits either supporting both orientations without loss of content or functionality, or
locking to portrait *with justification recorded in the Design Specification* — but requires that where
locked, **the video session screen MUST still function correctly when rotated**. Annex A and Annex A-2 are
supplied as portrait single-column layouts only, so there is no approved landscape design to conform to, and
DES-36 makes non-conformance to the binding references S2 by definition.

**Recommendation.** Lock the application to portrait, with the notarial video session (VID-1/VID-2) exempt
and functional in both orientations. Full justification is in decision record
[`decisions/TS-04-orientation-policy.md`](decisions/TS-04-orientation-policy.md).

**Status.** Recorded as a **proposed** decision. TS-04 requires the decision to be justified and approved, so
it is not treated as settled and the orientation lock is not applied in code until the Client approves it at
the M0 review.

---

## WN-005 — Brand palette contrast pairings

**Conflict.** SF-06 requires WCAG 2.1 AA contrast (4.5:1 normal text, 3:1 large text and non-text elements).
DES-12 fixes the brand palette; DES-14 forbids altering brand colours to solve a contrast problem and
requires the conflict be raised instead. Pink `#E0219E` on lavender `#F4F0F8` / `#F9F4FC` is the pairing most
likely to fail for normal-size text, and magenta `#B90173` is marginal.

**Recommendation.** FND-1 produces the full contrast report across every token pairing as part of its
Definition of Done. Where a pairing fails, the recommendation will be to restrict that pairing to large text
or non-text use — **not** to alter the brand colours — and any additional semantic token (error, success,
disabled) is submitted for written approval under DES-13 rather than added silently.

**Why raised now rather than at FND-1.** FND-1 is the next ticket but one, and DSG-1 designs against FND-1's
tokens. A contrast decision taken after DSG-1 has designed against the palette re-opens the designs.
