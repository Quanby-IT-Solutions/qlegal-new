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
| WN-005 | 2026-08-27 | Accessibility risk | Brand palette pairings need a contrast decision before FND-1 fixes the tokens | **Answered by measurement — decision required**, see WN-007 | — |
| WN-007 | 2026-08-27 | Design / accessibility | FND-1 contrast report: pink restricted under DES-14, and eleven semantic tokens submitted under DES-13 | Open | — |
| WN-008 | 2026-08-27 | Design / scope | No dark appearance ships while open item #11 is unanswered (DES-30) | Open | — |
| WN-009 | 2026-08-27 | Source-document conflict | Annex A shows the progress bar without step numbers; SF-20 and FR-GEN-02 require them | Open | — |
| WN-010 | 2026-08-27 | Design / scope | Open item #25 and the Annex A-2 navigation bar: absorbed as data rather than deferred | Open | — |
| WN-011 | 2026-08-27 | Accessibility / design | SF-14 requires a tap equivalent for drawing a signature; Annex A-2 shows none | Open | — |
| WN-012 | 2026-08-27 | Design / accessibility | The Annex A-2 navigation bar cannot show four labels at 200% font scale without scrolling | Open | — |
| WN-013 | 2026-08-27 | Missing input | D-05 Copy Deck not issued; LOC-1 has defined and submitted the structure it loads through | Open | — |
| WN-014 | 2026-08-27 | Source-document conflict | Taglish has no language tag; a locale mapping is proposed against open item #10 | Open | — |
| WN-015 | 2026-08-27 | Design / copy | FND-2's text-size control needed Settings copy before SET-1 and the Copy Deck exist | Open | — |
| WN-016 | 2026-08-27 | Missing input | **FND-6 is blocked**: its screen is a proposed design and DSG-1 has issued no approval. The feature build order stops at slot 5 | Open | — |
| WN-017 | 2026-08-27 | Source-document conflict | Annex A shows no support affordance on onboarding screens 1–10, while SF-27 requires one on every screen | Open | — |
| WN-018 | 2026-08-27 | Design | The Annex A security notice is drawn as a full-sheet-width strip; on a phone it must stack | Open | — |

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

---

## WN-006 — Application identifier and store account provisioning

**Conflict.** TS-07 requires the pipeline to produce **signed** `.ipa` and `.aab` artifacts and distribute
them to TestFlight and Google Play internal testing (D-07). Two inputs to that are Client-owned and neither
may be chosen by the Developer:

1. **Store accounts and signing material** — access item **A-13** (TOR Sec. 10.1.4). Not yet provisioned.
2. **The application identifier.** `apps/mobile/android/app/build.gradle.kts` still carries the Flutter
   template default `com.example.mobile`. Google Play rejects the `com.example.*` namespace outright, and
   the identifier is **permanent once published** — it binds the app to the Client's store listing for the
   life of the product. Picking one unilaterally would either be rejected at submission or lock the Client
   into a Developer-invented identity.

**What REL-1 did instead of assuming.** The identifier is a build-time input
(`-PqlegalApplicationId=…` / `ANDROID_APPLICATION_ID`), and the release lane refuses to distribute while it
is unset. The pipeline is complete and merged; it produces unsigned artifacts and reports the gap in the run
summary rather than failing, because a lane held permanently red by a Client-owned dependency would itself be
grounds for rejecting a submission under TOR Sec. 9.1.

**Decision required from the Client.**

| # | Item | Needed by |
|---|---|---|
| 1 | The Android `applicationId` and iOS bundle identifier (typically the same reverse-DNS string, e.g. under a `ph.…` domain the Client controls) | Before the first distributed milestone build |
| 2 | Apple Developer and Google Play account access, plus the signing material listed in the D-15 runbook §6.1 | Same |

**Status.** Raised at M0. Tracked as risk **R-15** and access item **A-13**.

> **Superseded on 2026-09-01.** The identifier was settled at the Client's request — `WN-163`,
> corrected to `com.quanbyit.qlegal` by `WN-164` when the domain this note reasoned from turned
> out to be fixture data. This note's own claim that the identifier is "permanent" was the
> reason it stayed unset for the whole engagement: it is permanent at **first store
> submission**, not before, and nothing had been submitted.


---

## WN-007 — FND-1 contrast report: one restriction and eleven token proposals

**Raised by:** FND-1 · **Answers:** WN-005 · **TOR:** SF-06, DES-13, DES-14, AC-A-02

WN-005 predicted a brand-versus-contrast conflict and deferred the arithmetic to FND-1. The
arithmetic is now done, computed rather than eyeballed, over every pairing the component library
renders. The full report is `docs/design/evidence/fnd-1-contrast-report.md`, regenerated on every
test run from the shipped tokens so it cannot drift.

**Finding 1 — pink `#E0219E` fails AA for normal-size text.** Measured 4.30:1 on white, 3.82:1 on
lavender `#F4F0F8`, 3.97:1 on `#F9F4FC`. It clears the 3:1 threshold for large text (≥ 18 pt regular
or ≥ 14 pt bold) and for non-text elements on all three.

**Recommendation.** Restrict the pairing; do not alter the brand colour. DES-14 requires exactly
this. Pink is used for the terminal stop of the brand gradient, large accent text and non-text
accents, and never for body copy. The restriction is encoded as `AppColorUse.pink` and a test asserts
that no registered pairing puts normal text on pink, so the rule cannot decay into a convention.

**Finding 2 — magenta `#B90173` is not marginal.** 6.34:1 on white, 5.63:1 on lavender. It clears
normal text everywhere it is used and needs no restriction. WN-005's flag on magenta is closed.

**Finding 3 — eleven semantic tokens are unavoidable, and are submitted rather than added.** DES-13
requires written approval for any palette extension. The component library cannot render an error
slot, a completed status, a disabled control or an input outline out of the six brand values alone.
The proposed values are listed in `D-03-design-specification.md` §5 with their measured ratios; each
was chosen to clear AA against all three light surfaces rather than for appearance, and all eleven
live in one class so that an answer changing any of them is a single-file edit.

**Decision required.** (a) Confirm the pink restriction, and (b) approve, amend or replace the eleven
semantic values. Until (b) is answered they are provisional and are marked as such in code, in the
report and in the RTM.

---

## WN-008 — No dark appearance ships while open item #11 is unanswered

**Raised by:** FND-1 · **TOR:** DES-01, DES-30, NFR-LOC-04 · **Open item:** #11

**Conflict.** DES-30 requires delivery of "all screens in both light appearance and **any approved**
dark appearance". Annex A and Annex A-2 are supplied as light-only layouts and are binding under
DES-01, so there is no approved dark appearance to conform to, and DES-36 makes non-conformance to
the binding references S2 by definition. Meanwhile `open-items.md` #11 records that FND-1 "delivers
the dark-mode legibility check either way".

Shipping a dark theme would mean the Developer designing 21 screens' worth of dark appearance and
declaring it approved. Shipping nothing would mean skipping a check the register says is owed.

**Position taken, and why it is not a unilateral resolution.** Both halves are delivered and they are
kept apart:

* The dark token set is built and **every one of its ten pairings is contrast-asserted** on each test
  run. That is the legibility check, evidenced in the contrast report under its own heading.
* The application is pinned to light appearance by a single constant,
  `darkAppearanceEnabled = false`. The theme-mode control the repository inherited from its template
  has been removed, because a control that offers an unapproved appearance is worse than no control.

**Recommendation.** Confirm #11. If a dark appearance is in scope, it needs DSG-1 designs before
FND-1's token set can be called conformant, and the constant flips with no other code change. If it
is out of scope, the dark tokens stay as the NFR-LOC-04 legibility evidence and nothing ships.

---

## WN-009 — The progress indicator: Annex A versus SF-20 and FR-GEN-02

**Raised by:** FND-1 · **TOR:** DES-24, SF-20, FR-GEN-02, SF-07 · **Related:** WN-003

**Conflict.** `SF-20` requires every onboarding step to "display a visible progress indicator showing
the current step **and the total**", and `FR-GEN-02` states the same obligation. Annex A screens 2–9
show a gradient bar and no numbers anywhere on the screen. A bar communicates progress by length
alone, which is also what SF-07 (no information by colour or shape alone) is aimed at.

DES-01 makes Annex A binding and DES-36 makes deviation S2; SF-* requirements are contractual
acceptance criteria. They cannot both be satisfied by copying the mockup.

**What was built.** `QStepProgressBar` **always** exposes "Step 3 of 10" as its accessible value — an
indicator with no accessible value is a decoration, and that much is not in tension with anything. It
draws the numbers by default and accepts `showStepLabel: false`, which reproduces Annex A exactly.
The decision is therefore one parameter, not a rebuild, whichever way it goes.

**Recommendation.** Show the numbers. Add "Step 3 of 10" to the Copy Deck as a first-class string and
treat the addition to Annex A as a DES-03 approved deviation. The alternative — drawing the bar alone
and relying on the screen reader for the count — satisfies SF-30 but leaves a sighted senior user
with no step count, which is what SF-20 exists to prevent.

**Note.** This does **not** claim the SF-20 RTM row, which sits with ONB-2 pending `WN-003`. FND-1
owns the component treatment (DES-24); the screens own the obligation to use it.

---

## WN-010 — Open item #25 and the Annex A-2 navigation bar

**Raised by:** FND-1 · **TOR:** FR-NAV-02, DES-21..28 · **Open item:** #25

**Conflict.** `open-items.md` #25 asks whether pending-invitation items get a distinct navigation
destination, notes that this "affects the Annex A-2 nav bar contents, which are otherwise binding",
and warns that the Client must "resolve before FND-1 codes the nav bar or accept a rework".

**Position taken.** Neither waiting nor assuming. `QNavBar` takes its destinations as a parameter, so
the Annex A-2 set — Home, Documents, Notifications, Help — is the binding default that NAV-1 passes
in, and a fifth destination is a change to that list rather than to the component. A test constructs
the bar with five destinations and asserts it renders correctly, so the claim is demonstrated rather
than asserted. This is the same shape the register has already blessed for OBS-1's vendor abstraction
(#5) and LOC-1's locale set (#10).

**Residual risk, stated plainly.** The abstraction removes the *component* rework. It does not remove
the design question: a fifth destination changes the visual balance of a binding Annex A-2 screen and
would need DSG-1 to redraw it, and it interacts with WN-012 below — a fifth label makes the 200%
fit worse, not better.

**Recommendation.** Confirm #25 before NAV-1 starts, which is when the destination list is actually
authored. FND-1 is no longer a reason to hurry the answer.

---

## WN-011 — SF-14 and the signature control

**Raised by:** FND-1 · **TOR:** SF-14, AC-A-12, FR-VID-06, FR-SGN-04, DES-01

**Conflict.** SF-14 prohibits requiring "multi-finger gestures, long-press-only actions, drag-only
actions, swipe-only actions … to perform any essential function", and AC-A-12 requires every
gesture-based action to have a **demonstrated** simple-tap equivalent. Drawing a signature is a
drag-only interaction, and signing is unambiguously an essential function. Annex A-2 screen 8 shows
"Add my signature" and a drawn mark, and no alternative — so there is no approved alternative to
reproduce, and DES-04 forbids inventing one.

**What was built.** `QSignaturePad` takes `tapAlternative` as a **required** constructor argument: a
label and a callback. The control cannot be instantiated without one, the affordance renders beside
the drawing area rather than behind a menu, and a test taps it and asserts it acts. FND-1 therefore
guarantees the affordance exists, is labelled and is reachable — and deliberately does not design the
flow behind it.

**Recommendation.** DSG-1 to design the alternative and the Client to approve it, before VID-2 and
SGN-1 build. The obvious candidates are a typed signature adopted in a chosen script, or an
assisted-capture path handled by the notary in-session; both have legal implications for a notarial
act that are the Client's to weigh, not the Developer's.

---

## WN-012 — The navigation bar at 200% font scale

**Raised by:** FND-1 · **TOR:** SF-03, SF-01, FR-NAV-02, DES-01, DES-19

**Conflict.** Three binding requirements meet in one 375 dp-wide strip:

* **FR-NAV-02 / DES-27** — destinations carry text labels; icons alone are prohibited.
* **SF-01 / DES-19** — the smallest label permitted is 14 pt at Regular 400 or heavier.
* **SF-03** — at 200% OS font scale there must be "no truncation, clipping, overlap, or unreachable
  control", and layouts must "reflow and scroll rather than shrink text".

At 200% the four Annex A-2 labels measure roughly 950 dp laid out in a row. They cannot fit across a
375 dp screen at any permitted type size, and Material's `NavigationBar` resolves the overflow by
clipping — an SF-03 failure. This was found by FND-1's own three-scale evidence test, not by review.

**What was built.** `QNavBar` is a custom bar rather than Material's, for two measured reasons:
`NavigationBar` also lays its destinations out flush, giving adjacent tap targets zero separating
space and failing SF-11. Destinations here are inset to preserve the 8 dp gap, size to their content
with the leftover width shared evenly, and the row **scrolls horizontally** when it outgrows the
screen instead of clipping. At 100% and 150% the Annex A-2 set fits with no scrolling; evidence
attached.

**Recommendation, for Client and DSG-1 direction.** A scrolling navigation bar is a
senior-usability trade-off, not a free win: destinations three and four are off-screen at 200% until
the user scrolls, and discoverability is exactly what a bottom bar exists for. Three options, in the
order the Developer would recommend them:

1. **Shorten the labels in the Copy Deck** — "Alerts" for "Notifications" is the single highest-value
   change and needs no design rework. Preferred.
2. **Approve the scrolling bar** as the 200% behaviour, with a scroll affordance added by DSG-1.
3. **Switch to a labels-beside-icons list at large scales** — best for legibility, largest deviation
   from Annex A-2, and needs DES-03 approval.

Interacts with WN-010: a fifth destination from open item #25 makes this worse.


---

## WN-013 — The Copy Deck is not issued, so LOC-1 defined the structure it loads through

**Raised by:** LOC-1 · **TOR:** NFR-LOC-01, DES-31, DES-32, DES-33 · **Deliverable:** D-05

**Conflict.** LOC-1's dependencies are "FND-1; **DSG-1 (Copy Deck structure)**", and D-05 has not
been issued. Taken literally that blocks LOC-1 — but LOC-1 is **build-order #2**, and it is there
because NFR-LOC-01 requires the architecture "**before** the first product screen is built". A
ticket cannot both precede every screen and wait on a deliverable that is itself scheduled against
those screens. DOMAIN-MODEL resolves the apparent contradiction and is followed here: *"DSG-1 owns
the deck; **LOC-1 owns the externalisation architecture it loads through**."*

**What was done.** The architecture, and the structure the deck will load through, are complete and
documented in [`docs/design/D-05-copy-deck-structure.md`](../design/D-05-copy-deck-structure.md):
the ARB format, the key convention, the provenance rule, the parameter rule for unconfirmed values,
and the language and register model. Six items are listed there for confirmation.

**What was *not* done, deliberately.** No product copy was authored. The 72 English messages now in
the catalogue are **transcribed verbatim from Annex A and Annex A-2** as DES-33 requires, each with
a description naming the annex screen it came from. Absent by design and failing the build if a
screen reaches for them: the accepted-ID list (open item #6), every consent, legal and regulatory
statement (DES-32), and the readability scores DES-31 and SF-15 require — those are DSG-1's and the
Client's.

**Unconfirmed values are parameters, not literals.** The hotline number and hours are open item #9
and the annex shows placeholders, so `supportCallNumber` is `{number}` and `supportCallHours` is
`{hours}`. A test asserts no phone number is baked into the catalogue. NFR-OFF-04 bundles the number
into the binary for offline dialling, so a late change costs a release — and a fictional number in
front of a user who needs help is worse than an empty one.

**Recommendation.** DSG-1 and the Client confirm the six items in D-05 §7 — most importantly the
transcription, which is content in DSG-1's territory placed there so ONB-1 consumes strings rather
than inventing them. If the structure is directed differently, the change is a mechanical re-key:
the architecture is key-driven and no screen depends on a key's spelling. **The cost of confirming
late is low; the cost of ONB-1 starting with no catalogue is a retrofit across ten screens, which is
what NFR-LOC-01 exists to prevent.**

---

## WN-014 — Taglish has no language tag

**Raised by:** LOC-1 · **TOR:** SF-16, FR-SET-02 · **Open item:** #10

**Conflict.** SF-16 requires the app to support "English, Filipino and mixed-register" copy. The
first two have ISO codes. **Taglish does not** — it is code-switching, not a registered language,
and every mechanism that carries a language between systems (the OS language list, store metadata,
`Accept-Language`, the platform locale APIs) wants a valid BCP-47 tag. A locale set cannot be
implemented without deciding what to call the third one, and open item #10 — the language
configuration — is unanswered.

**Proposal, not a decision.**

| Register | Tag | Reasoning |
|---|---|---|
| International English | `en` | The Annex A source copy |
| Filipino | `fil` | The ISO-639-2 code for Filipino, deliberately not `tl` (Tagalog) — they are not the same language and the Philippine government distinguishes them |
| **Taglish** | **`en-PH`** | A valid tag meaning "English as used in the Philippines", which is a fair description of an English-matrix register. Every platform accepts it, and nothing has to be taught what it means |
| Pseudo | `en-XA` | CLDR convention; `XA` is user-assigned and can never collide with a real country |

The alternatives were weighed and rejected: a private-use subtag (`fil-PH-x-taglish`) is valid but
invisible to the OS language picker and the stores, and `tl` is a different language rather than a
different register.

**What was built regardless.** Register is modelled as its own axis (`AppLanguageRegister`) rather
than folded into the language, and the whole mapping is one table. Whichever way #10 is answered,
the change is that table plus an ARB file — no screen and no component is affected. **English ships
today**; `fil` and `en-PH` are named as targets and are deliberately *not* selectable, because a
language control that silently falls back to English is a dead end (SF-26) wearing a feature's
clothes.

**Recommendation.** Confirm #10 with the tag mapping above, or direct a different one. Needed before
translation begins, not before the next ticket — the architecture does not depend on the answer.


---

## WN-015 — The text-size control needed Settings copy before Settings exists

**Raised by:** FND-2 · **TOR:** SF-02, FR-SET-01, DES-31, DES-32, SF-15 · **Related:** WN-013

**Conflict.** SF-02 makes the text-size capability a Wave-1 obligation — "applied app-wide
and persisted", provable at M2 — while the Settings screen that hosts it is **SET-1**, in
Wave 3. TICKETS §4.1 splits them deliberately: FND-2 owns the capability, "SET-1 owns only
its placement in Settings". FND-2's own Definition of Done says "Settings control shipped".

A control has to say something. Nine strings are unavoidable: a heading, a description, a
preview sentence, five step labels and the screen-reader announcement. All nine are
Settings copy, which belongs to the Copy Deck that DSG-1 owns and that has not been issued
(`WN-013`).

**What was built.** `QTextSizeControl` takes **every string as a required parameter** —
the same rule FND-1's components follow — so the control itself authors nothing and moves
to SET-1's screen with no change. Nine English strings were added to the catalogue so the
capability is reachable in a running build, each marked in its `description` as FND-2's and
pending DSG-1 confirmation.

**Two wording choices worth a specific look**, because they are judgement calls a Copy Deck
owner should make rather than inherit:

1. **"Biggest", not "Maximum"**, for the 200% step. SF-15 asks for Grade 5–6 reading level,
   and "maximum" is not that word.
2. **The preview sentence is product language** — "Your notarized document is ready to
   download." — rather than a pangram. A senior user is judging whether they can read *this
   app*, not a typeface.

Also of note: the first step is labelled **"Normal", not "Small"**. Nothing in the app
renders below the SF-01 floor, and offering "Small" would imply a size that does not exist.

**Recommendation.** DSG-1 confirms or replaces the nine strings when D-05 is issued, and
SET-1 mounts the control on the approved Settings screen. Neither needs a code change:
re-pointing the parameters at different catalogue keys is the whole of the work. Until
then the control is mounted on the template Settings tab so the capability is demonstrable
rather than merely tested.


---

## WN-016 — The build order stops at slot 5: FND-6 has no design approval

**Raised by:** FND-6 · **TOR:** DES-01, DES-02, DES-36; TICKETS §2 sequencing rule 1
**Status: superseded by `WN-023`.** The block recorded below was wider than DES-02
requires: four of FND-6's six in-scope items have no visual at all, and DES-02 governs
screens rather than retry policies. FND-6 was subsequently built from approved vocabulary
with its arrangement submitted, in the same way FND-4 and FND-5 were. **The design-workstream
stoppage this note describes is real and unchanged** — it still blocks AUTH-1's screen and
nine other proposed screens, and `R-16` remains open at its original exposure.

**The block.** FND-6's screen reference is `mock_offline.png`, marked *"Proposed design — for
DSG-1 Client approval (DES-02)"*. DES-02 and TICKETS §2 rule 1 both require design approval
for a screen to **precede build of the ticket that owns it**, and DOMAIN-MODEL says a
proposed screen is "built only after written DSG-1 approval". No such approval exists: the
design workstream has issued nothing — no Copy Deck (`WN-013`), no approved proposed
screens, no Change Request carrying one.

**How far this reaches.** Slots 1–4 carried no screen reference at all, which is why FND-1,
LOC-1, FND-2 and FND-3 were built. FND-6 at **slot 5** is the first ticket in the entire
feature build order to carry a proposed screen.

| Slot | Ticket | Screen tier | Gated? |
|---|---|---|---|
| 1–4 | FND-1, LOC-1, FND-2, FND-3 | none | No — built |
| **5** | **FND-6** | **Proposed** | Reassessed — built from approved vocabulary, arrangement submitted (`WN-023`) |
| 6 | FND-4 | Annex A (approved) | No |
| 7 | FND-5 | Annex A (approved) | No |
| 8 | OBS-1 | none | No |
| **9** | **AUTH-1** | **Proposed** (`mock_signin.png`) | **Yes — blocked, see `WN-021`** |
| **10** | **ONB-1** | Annex A (approved) | Not by *this* gate — blocked on its dependencies and open item #13, see `WN-022` |
| 9 | AUTH-1 | **Proposed** | Yes |

So the order does not halt outright — FND-4, FND-5 and OBS-1 can proceed — but the **next
hard stop is AUTH-1 at slot 9**, and AUTH-1 gates ONB-6 and therefore all of onboarding and
milestone M2. Ten tickets in total carry proposed screens.

**Two conflicts inside the mock itself**, raised here because DES-04 requires conflicts to
be raised rather than resolved, and because whoever approves this design should see them
first:

1. **The navigation bar contradicts binding Annex A-2.** `mock_offline.png` shows *Home ·
   Documents · Notarize (centre action) · Alerts · Profile* — five destinations with a
   centre floating action. Annex A-2's binding bar is *Home · Documents · Notifications ·
   Help* — four, no floating action. DES-01 makes Annex A-2 binding and DES-36 makes
   deviation **S2 by definition**. PRD §45 and NAV-1's technical notes already record that
   this 5-tab pattern is superseded, but nothing records it *against this mock*, and FND-6
   is the ticket that would have built from it.
2. **It uses semantic colours that are not yet approved.** The amber offline banner and the
   green "Notarized" badge are outside the six-value brand palette. FND-1 proposed the
   semantic set under DES-13 as `WN-007`; it is unanswered. Approving this screen would
   implicitly approve those values through the back door, which DES-13 exists to prevent.

**Recommendation — a scope decision for the Client, not the Developer's to take.**

FND-6 is two things in one ticket. Its **service layer** — HTTP timeouts, exponential
backoff, the never-auto-retry-payment rule (NFR-OFF-07), the ≥ 5-minute timeout floor
(SF-23), connectivity detection, form-input preservation (NFR-OFF-03) — has **no design
surface at all**: none of it is depicted in `mock_offline.png` and none of it can be
designed. Its **presentation layer** — the offline banner, the error and loading states —
is what the mock depicts, and that is properly gated.

We recommend splitting FND-6 so the service layer proceeds now and the presentation layer
waits for approval. The reason is sequencing, not convenience: the service layer is what
AUTH-1 and every ONB ticket consume, and holding it holds M2 behind a design approval for a
screen whose navigation pattern is already known to be wrong.

**Exact unblock action, either way:**

1. DSG-1 issues `mock_offline.png` for Client approval with the 5-tab navigation corrected
   to the Annex A-2 pattern, and answer `WN-007` so the banner's colours are approved rather
   than assumed. **Or**
2. The Client directs the split above in writing, and FND-6's service layer proceeds while
   the presentation layer stays with the design queue.

Until one of those arrives, FND-6 is not built. No part of it has been implemented.


---

## WN-017 — Annex A shows no support affordance on the screens that must carry one

**Raised by:** FND-4 · **TOR:** SF-27, SF-28, FR-SUP-01, FR-SUP-02, DES-01, DES-36
**Open item:** #9 (hotline number and hours)

### The conflict

Three binding obligations meet, and the approved design satisfies two of them.

* **SF-27** — one-tap access to chat and a telephone hotline "from **every screen**",
  "**100% of screens**, including camera capture, liveness and video-session screens",
  verified by screen-inventory audit.
* **SF-28** — the entry point "MUST NOT be hidden behind a menu, gesture or scroll on any
  screen".
* **FR-SUP-01** — "including modal and full-screen states".

Annex A screen 11 defines the approved *treatment* — "Need help? We're here for you", chat
and hotline side by side — and FND-4 reproduces it exactly. But **Annex A screens 1–10 show
no support affordance at all.** There is nothing on the welcome screen, the intent screen,
the name and email screens, the ID capture screen or the liveness screen. Annex A-2 does
better: screen 1 carries a "Need help? Talk to QLegal Support" row and the navigation bar
has a Help destination — but a nav destination is not available on a modal or a
full-screen capture, and a row inside a scrolling list is behind a scroll, which SF-28
prohibits.

Something had to be drawn. Building nothing would fail a contractual 100%-coverage
criterion that is audited by inventory; DES-01 makes Annex A binding and DES-36 makes
deviation S2. The two cannot both be satisfied by copying the mockup.

### What was built, and what is submitted

A labelled pill — icon plus the words "Get help" (DES-27: never an icon alone) — anchored
bottom-right, rendered by the route-level `SupportScope` **above** the navigator so it is
present on every route including modals and full-screen states. It opens the Annex A screen
11 treatment verbatim.

**Recommendation.** The decision submitted for DSG-1 is the *placement and form* of the
persistent entry point on Annex A screens 1–10 — not the treatment behind it, which is
approved and reproduced verbatim. Three options, in the order the Developer would recommend
them:

1. **Approve the bottom-right pill** and add it to the Annex A screens as a DES-03 approved
   deviation. It is the only option that satisfies SF-28 on capture and liveness screens,
   where there is no chrome to put anything else in.
2. **A header affordance** on onboarding screens, with a separate treatment for capture,
   liveness and the video session. Two patterns to maintain, and the second one is still
   option 1.
3. **Direct that onboarding is exempt** from SF-27. This would need a written Client
   decision against a contractual acceptance criterion, and is recorded only for
   completeness.

### The hotline, while open item #9 is unanswered

FR-SUP-02 requires "Call" to open a dialler pre-filled with the hotline, and the number is
open item #9 — Client-owned, `[TO BE CONFIRMED]`.

**Nothing was assumed.** The number and hours are build-time configuration
(`SUPPORT_HOTLINE`, `SUPPORT_HOURS` in `config/*.json`, injected per TS-08) and are
**empty**. A test asserts the shipped configuration contains no number, so the day someone
invents one the build fails.

While it is empty the Call card **stays and explains** — "Our phone line isn't set up in
this version yet. Chat with us instead — we're here for you." — rather than disappearing or
dialling nothing. A channel that vanishes leaves the user wondering whether they missed it;
a dialler that opens blank fails at the moment the user most needed it to work. Chat remains
one tap away, so this is not a dead end (SF-26).

Every behaviour behind #9 is implemented and tested against a fixture: `(02) 8888 1234`
dials `tel:0288881234`, the hours render beside the number, and the number stays dialable
offline because `tel:` needs no network (NFR-OFF-04). **When #9 is answered it is a value in
`config/*.json`, not a code change.**

`open-items.md` #9 warns that a late change costs a release, because NFR-OFF-04 requires the
number compiled into the binary. That warning stands: the build-time injection removes the
*code* cost, not the *release* cost.

### Also outstanding

FR-SUP-02's out-of-hours "Request a call back" form needs the operating hours to evaluate
"outside hours" at all, so it is gated on the same item. The strings exist; the form is
SUP-1's surface.

### Exact unblock actions

1. **DSG-1 / Client:** decide the placement above, so the affordance stops being a
   Developer choice on ten binding screens.
2. **Client:** confirm open item **#9** — the hotline number and its operating hours.


---

## WN-018 — The security notice cannot hold its Annex A arrangement on a phone

**Raised by:** FND-5 · **TOR:** DES-01, DES-36, SF-03 · **Screen:** `12-security-notice.png`

**The observation.** Annex A draws the data-security notice as a **full-sheet-width strip**
spanning all five onboarding columns of the sheet — roughly three times a phone's width —
with the copy on the left and "Learn more about security" on the right. It depicts the
*treatment*, not a phone layout: there is no phone-width rendering of this element in the
annex.

Placed side by side on the smallest supported screen (375 dp, TS-02), the copy and the
action **overflow by 377 pixels at 100% font scale**, before any accessibility setting is
involved. Measured, not estimated.

**What was built.** The arrangement is chosen by available width: side by side where the
annex's own proportions hold (≥ 560 dp, the token content ceiling), stacked below it. Text
scale is still consulted, because a wide screen at 200% runs out of room too. Everything
else — the deep-purple gradient surface, the shield, the copy verbatim, the circled
forward arrow — reproduces Annex A exactly, and the rendered result is attached at
`build/evidence/fnd-5/security-notice@100.png` for side-by-side review.

**Recommendation.** Confirm that stacking on phone widths is an adaptation rather than a
deviation, and record it as such. The Developer's reading is that it must be: the alternative
is truncating a data-security statement, which is the one place in the app where truncation
is least acceptable, and SF-03 forbids it outright. This is raised rather than assumed
because DES-36 makes non-conformance to a binding reference S2 by definition, and a reviewer
holding the two images side by side will see a different arrangement.

If DSG-1 would rather specify a phone-width layout for this element, it is a token change
here and nothing else.

---

## WN-019 — Does the anonymous onboarding funnel need consent before it may be emitted?

**Raised by:** OBS-1 · **TOR:** SEC-09, NFR-REL-06, AC-N-07, OBJ-03 · **Decision owner:** Client — Project Owner (privacy)

**The observation.** Two requirements in the TOR pull in opposite directions at exactly one
point, and the point is the beginning of onboarding.

SEC-09 requires that analytics "MUST NOT transmit personal data, document content or
identity data" and that SDKs are "consent-gated where required". OBJ-03 requires the app to
evidence reduced onboarding abandonment, and AC-N-07 requires the funnel "live and reporting
from M2 onward". NFR-REL-06 is explicit that instrumentation must precede the onboarding
screens so the funnel carries data from first UAT.

The collision: consent is captured on **screen 7 of 10** (ONB-7). If every event waits for
it, the funnel's first six steps are invisible — and those six steps are where abandonment
happens. A funnel that starts after the point of maximum drop-off cannot measure drop-off.

**What was built.** Events are split into two categories, and the split is structural
rather than advisory:

* **Essential** — the six funnel events and the two reliability events. They carry no
  identifier of any kind: no account reference, no device id, no session id. A payload can
  hold only a vocabulary token, a count bounded to 9999, a duration bounded to a day, or a
  boolean, so a person cannot be named, described or re-identified in one. Emitted before
  the consent screen; stopped immediately if consent is declined or withdrawn.
* **Attributable** — every transaction event. They happen inside an authenticated session,
  so they are joinable to a person and require an explicit yes.

**This is a privacy determination and the Developer has not made it.** Whether counts that
identify nobody constitute personal data under the Data Privacy Act is a legal reading, and
DES-04 requires it to be raised rather than resolved unilaterally. What is delivered is the
mechanism and both answers wired: `AnalyticsConsent.allowsEssential` is one expression, and
moving the funnel behind consent costs no instrumentation, no screen change and no
re-testing.

**Recommendation.** Confirm the split as built, or direct that essential events also wait
for consent. If the latter, the Client should record that OBJ-03 will measure abandonment
only from screen 7 onward, because that is the measurable consequence and it should be a
decision rather than a discovery at UAT.

The two questions are independent of vendor selection and can be answered now.

---

## WN-020 — No analytics vendor may be wired until open items #5 *and* #14 are both answered

**Raised by:** OBS-1 · **TOR:** SEC-09, INT-10 · **Open items:** #5 (vendors), #14 (data residency)

**The observation.** Open item #5 leaves the analytics and crash-reporting vendors
unselected. Open item #14 leaves data residency unanswered. These are usually read as two
separate gaps; for this ticket they are one, because they are the two halves of a single
question — *may this payload leave the device, and where may it land?*

Answering only #5 is the dangerous state: a vendor is named, an SDK is available, wiring it
is an afternoon's work, and the residency question gets settled by whichever region the
vendor's default account happens to sit in. That is a data-residency decision made by an
account-creation form.

**What was built.** The shipped sink has no destination — it accepts records and discards
them — and **nothing under `lib/core/analytics/` imports a network client**. That is not a
convention: `scripts/mobile/analytics-gate.mjs` fails the build if any file in that
directory imports `dio`, `http`, `dart:io` or a socket library, and the failure message
names this note. The instrumentation above the sink is complete, exercised and tested; only
the destination is absent, and its absence is enforced rather than remembered.

**Recommendation.** Answer #5 and #14 together, and record the residency decision in the
Privacy Notice before OBS-2 begins. When both are answered, integration is one override of
`analyticsSinkProvider` and one implementation of a two-method interface — no screen
changes, no re-instrumentation, and the gate is relaxed deliberately as part of that ticket
rather than quietly as part of a merge.

---

## WN-021 — AUTH-1 is blocked on three independent gates, and one of them is a live security defect

**Raised by:** AUTH-1 · **TOR:** DES-02, DES-36, Sec. 3.5, INT-02, SEC-02..04 · **Screen:** `mock_signin.png`
**Status: this note is why AUTH-1 was not built.** · **Risks:** `R-01`, `R-02`, `R-16`, `R-17`

**The block.** AUTH-1 fails three gates that are unrelated to each other. Any one would stop
the ticket; all three are open.

| # | Gate | State |
|---|---|---|
| 1 | **Dependency FND-6** | Not implemented — itself blocked by `WN-016`. AUTH-1's second acceptance criterion says outright that "the pre-expiry warning and extension come from FND-6 (SF-23)", so that criterion is unimplementable, not merely unimplemented |
| 2 | **Screen `mock_signin.png`** | Marked *"Proposed design — for DSG-1 Client approval (DES-02)"*. No approval exists; DES-02 names sign-in explicitly as a screen requiring one; D-04 is Not started |
| 3 | **INT-02 — bearer tokens** | The published `/api/v1` contract has **no** `Authorization: Bearer` path. Verified, not assumed: zero occurrences of `bearer` in `packages/auth/src/`, no `addBearerAuth` registered, and every inbound `Authorization` match in `apps/backend/src/` is an *outbound* call to a third party |

Gates 1 and 2 are the same design-workstream stoppage `R-16` predicted would land here —
*"AUTH-1 (slot 9) is the next hard stop"*. That prediction is now realised.

**A finding that outlives the block.** Auditing the current storage for gate 3 turned up a
breach of the very criterion AUTH-1 exists to satisfy. The template API client persists
Better Auth session cookies **twice**: once into Keychain/Keystore, which is correct, and
once into `<app documents>/.cookies/` as plaintext files via `PersistCookieJar`. On iOS that
directory is included in device and iCloud backups by default. SEC-02 requires credentials
in Keychain/Keystore **only**; SEC-03 and SEC-04 forbid them in backups. Recorded as `R-17`.

It is **not** fixed here, and that is a decision rather than an omission. Deleting the cookie
jar while the backend still authenticates by cookie would break sign-in, and replacing it
with a token store requires the contract gate 3 is waiting on. A partial fix would be
exactly the client-side improvisation Sec. 3.5 prohibits. The two close together or not at
all.

**What was produced instead.** AUTH-1's technical note requires the client interface to be
specified and sent to the backend team in week 1. That obligation is gated by nothing, so it
is discharged: `auth-1-client-interface.md` specifies the token issue / refresh-with-rotation
/ revoke / per-request contract, the MFA additions `R-02` needs, and the session-issuance
path AC 6 requires — each written against the endpoints that actually exist.

That specification also surfaced a defect worth the backend team's attention on its own:
`/api/v1/email/verification/*` derives the user from the session cookie and, when there is
none, returns **HTTP 200 with a falsy body** rather than 401. A native client cannot tell
"not signed in" from "wrong code" — which is precisely the distinction ONB-6 must state in
plain language (FR-GEN-05, SF-19).

**Recommendation.** Three actions, in this order, none of which the Developer can take:

1. **Answer `auth-1-client-interface.md` §6.** This is the long-pole item: it needs backend
   work, not a decision, and it blocks ONB-6 and therefore all of M2.
2. **Approve `mock_signin.png`**, or direct that AUTH-1's non-visual scope — token store,
   session lifecycle, sign-out purge — proceed ahead of its screen. That split is the same
   one `WN-016` recommends for FND-6 and is the Client's to direct.
3. **Unblock FND-6**, per `WN-016`.

Until then AUTH-1 stays where it is. Slots 6, 7 and 8 (FND-4, FND-5, OBS-1) absorbed the
first stoppage; there is nothing left after slot 9 that is not design-gated, so the feature
build order has now genuinely stopped rather than slowed.

---

## WN-022 — ONB-1 is blocked on two unbuilt dependencies and an unconfirmed brand requirement

**Raised by:** ONB-1 · **TOR:** DES-06..10, FR-ON-01, FR-GEN-07, SEC-10 · **Screen:** `01-welcome.png` (Annex A — approved)
**Status: this note is why ONB-1 was not built.** · **Open item:** #13 · **Risks:** `R-16`

**The screen gate passes.** `01-welcome.png` is Annex A and approved, so unlike FND-6 and
AUTH-1 this ticket is not waiting on a design decision. It is waiting on three other things.

| # | Gate | State |
|---|---|---|
| 1 | **Dependency FND-6** | Not implemented — blocked by `WN-016` |
| 2 | **Dependency AUTH-1** | Not implemented — blocked by `WN-021`. Two of ONB-1's five criteria depend on it directly: the returning-user session bypass (FR-GEN-07) and the subordinate sign-in entry, which has nowhere to lead |
| 3 | **DES-07 is `[TO BE CONFIRMED]`, and Qee does not exist** | ONB-1 **owns** DES-06..09. **Update 2026-08-27:** DES-06 is now satisfied — the lockup and mark were found in `apps/web/public/`, the Client's own production web app, and ship unmodified at three densities. What remains of gate 3 is DES-07's clear space and minimum reproduction size, still `[TO BE CONFIRMED]`, and **Qee, which exists nowhere in the repository** |

Gate 3 is the one that would stop this ticket even if FND-6 and AUTH-1 were finished, and it
is worth being precise about why. ONB-1's first acceptance criterion is that the screen
"matches the attached Annex A screen: Quanby Legal logo + wordmark … Qee waving". Those two
assets occupy roughly the upper two-thirds of the sheet. Neither exists in the repository,
DES-06 requires the mark "exactly as supplied", and DES-10 forbids redrawing or re-posing
Qee. **Update 2026-08-27 — half of this is now resolved.** The Quanby Legal lockup and mark were
found in `apps/web/public/` and are Client-supplied brand material, so using them satisfies
DES-06 without anything being redrawn. They ship in `apps/mobile/assets/brand/` at three
densities, rendered by `QBrandLockup` — which exposes no tint, opacity or blend parameter,
making "no recolouring or effects" impossible to breach by passing an argument rather than
merely prohibited.

**Qee remains, and it is now the whole blocker.** There is no owl, mascot or Qee asset
anywhere in this repository; the web app's onboarding images are marketing screenshots of
the web product. DES-10 forbids drawing one, a test asserts none has appeared, and AC 1
names "Qee waving" as binding content. **There is still nothing to build that part of the
screen out of**, and a stand-in would make the Definition of Done's "Design Conformance
side-by-side at 100%/200%" a comparison against something invented.

DES-07 compounds it. Clear space and minimum reproduction size are the two numbers that
decide how the lockup behaves when the surrounding text grows — at 200% font scale (SF-03)
the copy expands and the mark does not, so whether the lockup reflows or shrinks is exactly
the DES-07 decision. Assuming a value here would be assuming the brand.

**What was produced instead.** Open item #13 has been open since M1 and now blocks the whole
`ONB` epic, not one screen. The usual failure mode for an asset request is a partial answer:
a logo arrives, work resumes, and a missing mascot pose stops the same epic three screens
later. So `onb-brand-asset-manifest.md` enumerates **everything** the Annex A and Annex A-2
screens need — the four lockup components and **eight distinct Qee poses**, each traced to
the ticket criterion that names it — together with formats, densities, size ceilings and the
DES-11 classification each asset needs before it can be rendered at all.

Two findings came out of assembling it:

* **Q-6, the ONB-9 head-turn guidance, is not decorative.** It carries instructional content,
  so it needs a description as well as artwork, and a pose that does not clearly read as
  "turn right" fails FR-ON-09 however well it is drawn. That is a briefing input, not a
  drafting note.
* **The empty states may need more than one pose.** FR-NAV-06 and FR-GEN-09 require Qee to
  guide the first action on three different empty states. Whether one neutral pose serves
  all three is a Client decision, and asking now is cheaper than asking at NAV-1.

The app has **no `assets:` section and no `assets/` directory**, deliberately: no stand-in
artwork was committed that could later be mistaken for an approved asset. The pipeline is
created by the first ticket with a real asset to put in it.

**A second conflict, of the same class as `WN-017`.** ONB-1's fourth criterion requires "a
visually subordinate sign-in entry with a full-size touch target" for a returning user
without a session. **Annex A screen 1 does not draw one.** The sheet ends with the primary
"Let's get started" button and the step indicator; there is no sign-in affordance anywhere
on it. As with the support affordance on screens 1–10, something has to be drawn that the
binding reference does not depict, and DES-36 makes any divergence from a binding screen an
S2 by definition — so the placement is a design decision, not an implementation detail.

This is recorded now rather than at build time because it interacts with the block: the
sign-in entry leads to `mock_signin.png`, which is itself an unapproved proposed screen
(`WN-021`). Approving the sign-in screen and deciding this placement are the same
conversation, and doing them together saves a second round.

**Recommendation.** Three actions, none of which the Developer can take:

1. **Answer `onb-brand-asset-manifest.md` §6** — now narrowed to **the eight Qee poses**,
   **the two DES-07 numbers**, and the per-asset accessibility classification. The lockup
   is no longer needed.
2. **Decide where the sign-in entry sits on Annex A screen 1**, alongside approving
   `mock_signin.png` — the two are one conversation.
3. **Unblock AUTH-1** per `WN-021` — the long pole is the bearer-token contract.
4. **Unblock FND-6** per `WN-016`.

Answering (1) alone does not unblock ONB-1, but it is the only one of the three that has
been open since M1, and it blocks eight further tickets behind this one.

---

## WN-023 — FND-6 built from approved vocabulary; the offline arrangement submitted

**Raised by:** FND-6 · **TOR:** DES-01, DES-02, DES-36, FR-GEN-11 · **Screen:** `mock_offline.png` (Proposed)
**Supersedes the block recorded in `WN-016`.**

**What changed.** `WN-016` reported FND-6 as blocked outright because its screen reference
is a proposed design. On re-examination that reading was wider than DES-02 requires and
wider than this project's own established practice, and the correction matters because
FND-6 gates AUTH-1, which gates ONB-1, which gates twenty-eight further tickets.

Two things settle it.

**First, what the ticket actually contains.** Six items are in scope and **four have no
visual at all** — the error mapper, the connectivity monitor, the input-preservation
service and the HTTP client policy. DES-02 governs *screens*; it does not govern a retry
policy. Of the two items that do have a visual, `mock_offline.png` mostly depicts other
tickets' work: the document list is DOC-2's, the navigation bar is FND-1's `QNavBar`. What
FND-6 owns on that sheet is a banner and a reassurance card.

**Second, the precedent already set in this engagement.** FND-4's screen was approved but
the affordance's placement on Annex A screens 1–10 was undrawn — it was built from approved
vocabulary and the divergence raised as `WN-017`. FND-5's screen was approved but its
phone-width arrangement was undrawn — built, and raised as `WN-018`. Treating FND-6
differently was inconsistent, and the inconsistency cost the build order three slots.

**What was built.** Everything is composed from FND-1's approved components and LOC-1's
catalogue. The copy visible in `mock_offline.png` is used verbatim — "No connection right
now", "Don't worry — we saved your work.", "Try again", "Everything you typed is safe.",
"We'll pick up right where you left off." Error and timeout copy not depicted anywhere is
Developer-authored and marked as such in the catalogue, pending Copy Deck ratification
(`WN-013`); DES-32 is untouched, because none of it is a legal or regulatory statement.

**What is submitted for approval, not assumed.**

1. **The banner takes space rather than floating over content.** An overlay covers a whole
   row of a form at 200% font scale (SF-03), and the annex sheet does not show the
   interaction. This is an adaptation; please confirm it as one.
2. **The two conflicts already found inside `mock_offline.png` still stand** and are
   unaffected by this note: it draws a five-destination navigation bar that contradicts
   binding Annex A-2, and it uses semantic colours that depend on the unanswered `WN-007`.
   Neither was resolved here — `QNavBar` takes its destinations as data and nothing in this
   ticket sets them.

**A defect this closed on the way through.** The template's sign-in screen displayed the
server's own `message` field in a snackbar, falling back to the HTTP status line, then to a
stringified exception, then to the literal "Unknown network error". That is three of the
things FR-GEN-05 prohibits, on the app's sign-in screen. It now maps through the shell and
speaks from the catalogue, and `shell-gate.mjs` fails the build if any file outside the
mapping boundary handles a protocol exception again.

**Recommendation.** Confirm item 1 as an adaptation and resolve the two `mock_offline.png`
conflicts when DSG-1 next issues. Neither blocks further build: AUTH-1's remaining
dependency on FND-6 is now satisfied, so its outstanding gates are the sign-in screen
approval and the bearer-token contract (`WN-021`).

---

## WN-024 — AUTH-1's session layer delivered; the screen and the transport held

**Raised by:** AUTH-1 · **TOR:** DES-02, Sec. 3.5, INT-02, SEC-01..05, FR-AU-01..08
**Refines `WN-021`.** · **Risks:** `R-01` (open), `R-17` (**closed**)

**What changed.** `WN-021` reported AUTH-1 blocked on three gates. FND-6's delivery
(`WN-023`) removed one. Applying the same test to the remaining two — *does this gate the
whole ticket or one part of it?* — separates the ticket rather than stopping it.

Six items are in scope. **Five are built**: the secure token store, the session lifecycle,
expiry with return-path handling, the sign-out purge, and the biometric toggle. The sixth,
session issuance, is built as far as the seam and stops at the transport.

**Two things remain genuinely held, and only two:**

1. **The sign-in screen.** `mock_signin.png` is unapproved (DES-02). Nothing built here
   draws it.
2. **The bearer transport.** The published `/api/v1` still has no `Authorization: Bearer`
   path. `AuthClient` is that specification expressed as code; `UnavailableAuthClient`
   ships and **refuses** with a typed failure. A stub returning a fabricated session would
   be the insecure client-side substitute Sec. 3.5 prohibits, arriving by the back door —
   so `secure-storage-audit.mjs` fails the build if the transport is implemented while the
   contract is unanswered. Removing that assertion is part of the ticket that lands the
   contract, not part of a merge.

**The template's cookie sign-in still works and was not removed.** Replacing a working
sign-in with one that cannot reach an endpoint would be a regression dressed as progress.

**`R-17` is closed, and my earlier reasoning about it was wrong.** I recorded that the
plaintext cookie files "close with `R-01`, in AUTH-1, not before", because deleting the jar
while the backend authenticates by cookie would break sign-in. Inspection shows persistence
across launches was never that jar's job: the interceptor beside it already reads the cookie
from Keychain on every request and writes each `set-cookie` there. The file store was a
second copy of the same value in the one place SEC-02 forbids. It is gone; sign-in is
unaffected; the audit fails the build if any file-backed credential store reappears.

**The audit is performed, not asserted.** AUTH-1's fourth criterion is phrased *"when
audited"*, and a criterion phrased that way decays the moment nobody audits. It now runs on
every build and writes the evidence the Definition of Done asks to be attached —
credential stores on the filesystem, session material in preferences, undeclared doors to
the vault, cleartext transport, and whether the transport has been implemented ahead of its
contract.

**Recommendation.** Two unchanged asks, both external:

1. **Answer `auth-1-client-interface.md` §6.** Unchanged in substance and now the *only*
   functional blocker: everything above the transport is built and exercised, so the
   integration is one class and one provider override.
2. **Approve `mock_signin.png`.** The screen is the remaining scope, and it is a design
   decision rather than an engineering one.

Neither blocks ONB-1 any longer for its session dependency — `hasValidSession` exists and
the router can read it. ONB-1's own blocker is open item #13 (`WN-022`), which is untouched
by this.

---

## WN-025 — Client direction: onboarding proceeds with the Qee slot empty

**Raised by:** ONB-1 · **TOR:** DES-08, DES-10, DES-36 · **Open item:** #13
**Status: Client-directed. Recorded for the consequence, not for the decision.**

**The direction.** The Client directed on 2026-08-27 that onboarding proceed with a
placeholder for Qee — "blank for now, we can attach later" — rather than waiting for the
asset pack. That is the Client's call to make and it is not questioned here. What follows
is what it means, which is the Developer's obligation to state (DES-04).

**What was built, and what deliberately was not.** `QMascotSlot` **reserves space and draws
nothing**. No owl was drawn, no outline, no shimmer, no "image failed to load" box. Three
reasons:

1. **DES-10 forbids redrawing or re-posing Qee.** A drawn placeholder is a redraw, and a
   good-looking one is worse than a bad one because it survives review.
2. **A visible placeholder on a first-launch screen reads to a user as something broken**
   and to a reviewer as a design decision. Neither is true.
3. **Reserving the space means the artwork drops in without a layout change.** The screens
   can be built, measured at every text scale and laid out against Annex A now; when the
   pack lands, `QMascotSlot.hasArtwork` flips in one place and every screen gains its
   mascot. A test asserts it is still `false`, so artwork cannot arrive half-wired.

All eight poses are declared as `QeePose` values with their file paths, so the pack is a
drop-in rather than eight code changes.

**The consequence, stated plainly.** Annex A is a **binding** design reference (DES-01) and
DES-36 makes non-conformance to one an **S2 by definition**. Every onboarding screen that
Annex A draws with Qee — screens 1, 4, 5, 6, 7, 9 and 10, plus Annex A-2's home and empty
states — **will not match its reference until the pack arrives.** Therefore:

* **Design Conformance sign-off (QA-1, D-11) for those screens is deferred, not passed.**
  Each carries a known, recorded, single-cause mismatch. Signing them off now would record
  a conformance that does not exist.
* **The M2 gate condition "zero open S1/S2" is affected.** If the pack has not landed by
  M2, these are open S2s by DES-36's own definition. They close the moment the assets do,
  with no code change — but they do not close on their own.
* **UAT and senior-user testing (QA-3) see screens with a gap where the guide should be.**
  Qee is the reassurance mechanism for an anxious first-time user, so testing without it
  measures a different experience from the one that ships.

**Recommendation.** Proceed as directed, and treat the asset pack as an M2 gate item rather
than a backlog item. `onb-brand-asset-manifest.md` §3 lists the eight poses; §6 lists the
three remaining questions. **The lockup half of open item #13 is already resolved** — the
mark was found in the Client's own web app and now ships.

---

## WN-026 — SEC-10 was breached on first launch, and only a real first launch showed it

**Raised by:** ONB-1 · **TOR:** SEC-10, FR-ON-01, ONB-1 AC 3 · **Risk:** `R-18`
**Status: fixed. Recorded because of how it was found.**

**The defect.** `main.dart` called `NotificationService.initialize()` before `runApp`, and
that method called `requestPermissionToSendNotifications()`. On a freshly installed device
the iOS notification dialog therefore appeared **over a blank app**, before the welcome
screen had rendered.

SEC-10 forbids it. ONB-1's third acceptance criterion states it as a criterion of its own.
FR-ON-01 calls it out as "critically" so. It was in the Turbo Template scaffolding from the
start and had survived every review, every gate and every test to this point.

**Why nothing caught it.** Three layers each missed it for a different reason, and the
pattern is the useful part:

| Layer | Why it missed |
|---|---|
| The widget test I wrote for AC 3 | It watched permission channels *while the screen was mounted*. The prompt fired from `main()`, before any screen existed |
| Eight prior `flutter run` checks in this build | The simulator had already answered the dialog. **iOS never asks twice** |
| Every gate | None inspects app bootstrap for permission requests |

It took uninstalling the app and launching genuinely fresh. That is now the routine for any
criterion about *first* launch: a device that has answered a permission dialog cannot
demonstrate a permission defect.

**The fix.** Startup no longer touches the notification layer at all. `NOT-1` — whose title
is "Push and in-app notifications with **contextual** permission" — starts it at a moment
the user has been told what it is for. A permission dialog with no context is one people
decline, and on iOS a declined notification permission **cannot be asked for again**; the
app must send them to Settings. So the worst possible moment to ask was the moment this
code asked.

`awesome_notifications` was also removed from the dependency set: nothing uses it before
NOT-1, and a plugin whose registration path touches notification APIs is not worth carrying
for a Wave-3 feature.

**One thing not proven, stated as such.** After removing the explicit request I saw the
dialog again on two further runs, and concluded that plugin registration alone must prompt.
That conclusion is **not supported**: a stuck simulator alert from the earlier runs — never
dismissed, because I never tapped it — was still on screen and confounded both
observations. A reboot cleared it. What is certain is that our own code requested the
permission and no longer does; whether registration alone would have prompted was never
isolated. The plugin removal stands on its own merits rather than on that reasoning.

**Recommendation.** Add "install fresh, then launch" to the QA-5 negative-path plan for
every permission-related criterion (SEC-10, and ONB-8/ONB-9's camera prompts). It is the
only configuration in which these defects are visible.

---

## WN-027 — The persistent help affordance covered the primary action

**Raised by:** ONB-1 · **TOR:** SF-11, SF-27, FR-GEN-01 · **Related:** `WN-017`

**The defect.** FND-4's affordance floats bottom-right above every route — correct on a
scrolling screen, and wrong the moment a screen pins a full-width primary action to the
bottom. On Annex A screen 1 the two occupied the same pixels and "Get help" won, covering
"Let's get started": the one control the screen exists to offer.

No screen with a pinned bottom action existed until ONB-1, so nothing had exercised the
combination. Found by looking at the running app, not by a test.

**The fix, and where it lives.** `SupportScope` now publishes `reservedGutter` — FND-4 owns
the number because FND-4 owns the button — and `QFormLayout` reserves it beneath the pinned
action. Every screen on the shared layout is clear of it without knowing why, which is the
same reasoning that put the affordance above the Navigator in the first place. A regression
test asserts the primary action clears the gutter at the smallest supported width.

**This is more evidence for `WN-017`, not a replacement for it.** That note already records
that Annex A draws no support affordance on screens 1–10 while SF-27 requires one on every
screen, and submits the placement for DSG-1. The collision is what that unresolved question
looks like in practice: the Developer chose bottom-right, and bottom-right is where the
approved design puts its primary button. **DSG-1's answer should state where the affordance
sits on a screen with a pinned action**, because reserving a gutter is a workaround for a
placement nobody has approved.

---

## WN-028 — Annex A omits elements its own acceptance criteria require

**Raised by:** ONB-1, ONB-4 · **TOR:** DES-01, DES-33, DES-36 · **Screens:** `01-welcome.png`, `04-your-name.png`

**The pattern.** Twice now a binding Annex A sheet has not drawn an element that the same
screen's acceptance criteria require. This is not a copy question and not a defect in
either document; it is the two being written for different purposes, and it will recur.

| Screen | Required by its own criterion | Drawn on the sheet |
|---|---|---|
| 1 — Welcome | AC 4: "a visually subordinate sign-in entry with a full-size touch target" | **No** |
| 4 — Enter name | AC 5: a note stating the name must match the government ID and will appear on the notarial record | **No** |

**Why it needs recording rather than just building.** DES-01 makes Annex A binding and
DES-36 makes divergence from a binding reference an **S2 by definition**. A reviewer
holding screen 4 beside the build will see a guidance card that is not on the sheet. That
is a conformance finding unless it is recorded as an approved addition — and the criterion
that required it is the argument for approving it.

**What was built.** In both cases the criterion was followed and the element composed from
FND-1's approved vocabulary — a tertiary control beneath the primary on screen 1, a tinted
`QGuidanceSlot` beneath the fields on screen 4. Nothing new was invented visually.

**On ONB-4's copy specifically.** The note is Developer-authored pending the Copy Deck. It
describes a *consequence of the notarial process* — that the name goes on the record and
should therefore match the ID — rather than making a legal assertion about the user's
rights or the Client's obligations, so **DES-32 is not engaged**. If the Client reads it
otherwise, it is a catalogue string and changing it is not a code change.

**Recommendation.** Confirm both as approved additions, and — the more useful ask — have
DSG-1 state where they sit, since "somewhere sensible" is what the Developer had to choose
in the absence of a drawing. The same question is already open for the support affordance
(`WN-017`) and its collision with pinned actions (`WN-027`); answering all three together
would settle the pattern rather than the instances.

---

## WN-029 — Email verification is OTP in the backend and a link in Annex A

**Raised by:** ONB-5 · **TOR:** FR-ON-05, FR-ON-06 · **Screens:** `06-verify-email.png` · **Affects:** ONB-6, AUTH-3
**Found while grounding ONB-5 against `apps/backend`.**

**The conflict.** ONB-6's title is *"Screen 6: Email verification (**link**)"*, Annex A
screen 6 is drawn with "Open Email" and "Resend email", and open item #7 asks for the
**link validity period**. All three assume a click-a-link flow.

The implemented backend does not do that. `apps/backend/src/modules/v1/email-verification/`
exposes `requestOtp` and `verifyOtp`, its HTTP controller takes `{ otp }` on
`POST /api/v1/email/verification/verify`, and the service sends a transactional email
templated `email_verification_otp`. It is a **one-time code**, not a link.

**Why this is worth raising now rather than at ONB-6.** The two flows are not
interchangeable from the user's side, and the differences land squarely on the cohort the
Design Specification is written for:

* A **link** flow leaves the app. The user goes to their mail client, taps, and is returned
  by a deep link — which means ONB-6 needs deep-link handling, and a user whose mail app
  opens the link in a browser instead can get stranded.
* A **code** flow keeps the user in the app. They read six digits and type them — which
  needs a code-entry field, paste support, and a resend cooling-off, none of which Annex A
  screen 6 draws.

Building the annex as drawn against the backend as implemented is not possible: there is no
link to send.

**Also relevant:** the verification endpoints authenticate by cookie and derive the user
from `@Session()`. With no session they return **HTTP 200 with a falsy body** rather than
401 — already recorded in `auth-1-client-interface.md` §1, and it means ONB-6 cannot tell
"not signed in" from "wrong code" until that is fixed.

**Recommendation.** Three questions, for the Client, before ONB-6 is scheduled:

1. **Which flow ships — link or code?** The backend does code today. Changing the backend
   is work; changing the screen is a DSG-1 revision to a *binding* Annex A sheet, which is
   the heavier of the two.
2. If **code**, `06-verify-email.png` needs revising and open item **#7** should be re-asked
   as *code* validity and resend cooling-off rather than link validity.
3. If **link**, the backend needs a link-issuing and link-consuming path, and ONB-6 needs
   deep-link handling — which is a materially larger ticket than the one currently written.

ONB-5 is unaffected either way: it collects the address and triggers verification, and both
flows begin the same way.

---

### Update at ONB-6 — built against the code flow, and a second conflict found

**ONB-6 was built against the OTP flow**, because a link flow cannot be built at all: no
endpoint issues links, so a screen matching Annex A would verify nobody. Everything the
annex draws that survives the change is kept — the sent-state illustration slot, the
sentence shape, the emphasis on the exact address, "Open Email", and both recovery links.
What changed is the noun ("code" for "link") and the addition of a six-digit field. **The
divergence is real and is an S2 under DES-36 until the Client answers question 1 above.**

**The second conflict, found in the same service.** ONB-6's third criterion requires resend
to be enabled "after a visible, screen-reader-announced countdown of **at most 60
seconds**". The backend sets `resendAvailableAt = expiresAt`, and `OTP_TTL_MS` is five
minutes — so the server refuses a resend for **five times the permitted wait**.

The client counts down from the server's own `resendAvailableAt` rather than from 60
seconds. Showing a 60-second countdown and then failing with `429 TOO_MANY_REQUESTS` would
be worse than showing the truth: the user would tap a button that had just told them it was
ready. `VerificationCode.maxResendCountdown` records the requirement, and a test asserts
the inequality between it and the code's life so the gap cannot be lost.

**Fixing this is a one-line backend change** — `resendAvailableAt` becomes
`nowPlus(60_000)` rather than `expiresAt` — and it is the cheaper half of this note by a
wide margin.

**Held pending the answer to question 1:** Universal Links / App Links association files.
ONB-6's technical note asks for them "now, not at M6", and INV-1 and AUTH-3 both reuse the
infrastructure — but association files exist to make a *link* open the app, and whether
there is a link is exactly what is unresolved. Building them now would be configuring an
integration that may not exist. They are one ticket's work once question 1 is answered.

---

## WN-030 — Annex A screen 10 draws a generic button its own criterion forbids

**Raised:** ONB-10 · **Status:** submitted for Client decision · **Severity:** S2 (DES-36)
**References:** FR-ON-10; AC-F-08; Annex A screen 10 (`10-completed.png`)

`10-completed.png` draws a single primary action reading **"Go to QLegal"**. ONB-10's first
acceptance criterion requires that same action to be *"**labelled by intent** (e.g. 'Start
my notarization'), **not a generic label**"*.

The two cannot both be satisfied. This is not the usual case of the annex omitting
something a criterion requires (`WN-028`) — the annex draws the exact thing the criterion
prohibits, and either the sheet or the criterion has to give.

**Built to the criterion**, for three reasons:

1. The criterion is specific and gives a worked example; the sheet is a single frame that
   could reasonably have been drawn before the Screen-3 intent existed. ONB-3's technical
   note — *"Intent drives ONB-10's button label ('Start my notarization')"* — points the
   same way, so two written requirements agree against one drawn one.
2. The criterion is testable and is named in the Definition of Done ("four-intent routing
   test green"). "Go to QLegal" has nothing to demonstrate per intent.
3. It is the difference the user feels. Someone who said *I need a document notarized* nine
   screens ago and is handed "Go to QLegal" has to find their way back to the thing they
   already asked for — which is what AC-F-08 exists to prevent.

**The generic label is kept as the fallback** for the case where no intent was recorded.
That should not happen after ONB-3, and an empty button would be worse than the annex's
own words.

The four labels are Developer-authored English, not Copy Deck copy: *Start my
notarization*, *Start signing my document*, *Open my invitation*, *Take a look around*.
They are wording, not regulatory text (contrast DES-32), so they are proposed rather than
held — **but they are proposed, and the Client may replace all four**.

**Decision requested:** confirm the intent-specific labels, and confirm whether
`10-completed.png` is superseded on this point or is to be re-issued.

---

## WN-031 — The pending-review waiting time is a service commitment, not a Developer estimate

**Raised:** ONB-10 · **Status:** held pending Client input · **Severity:** S3
**References:** FR-ON-10 AC 2; Annex E (open items)

ONB-10's second criterion requires the pending-manual-review state to *"state expected
waiting time"*. Nothing in the TOR, Annex A or the backend says what that time is:
`derive-onboarding-step.ts` derives completion from profile state and never estimates when
a review will finish, and no SLA for manual identity review appears anywhere in the
governance set.

A number written here would be read as a promise. "Most reviews finish within 24 hours" is
the sentence a user quotes back when it takes three days, and the Developer would have
authored a service commitment on the Client's behalf.

**Built as a parameter.** `SuccessScreen.reviewWindow` renders
*"Most reviews finish within {window}."* when a value is supplied and **omits the sentence
entirely** when it is not — it never degrades to a guess. A test asserts that no duration
appears without one, naming the words a guess would use. The rest of the criterion is met
unconditionally: the screen says plainly that the details are being checked, confirms the
user will be notified, and tells them they need not stay on the screen (SF-26).

**Decision requested:** the review window to state, or confirmation that the sentence stays
omitted.

---

## WN-032 — "Marked complete server-side" is not something this backend accepts

**Raised:** ONB-10 · **Status:** recorded; no Client decision needed · **Severity:** S3
**References:** FR-ON-10 AC 3; `apps/backend/src/modules/v1/onboarding/`

ONB-10's third criterion says onboarding is *"marked complete **server-side**"*. The
backend has no such call, by design:

* `derive-onboarding-step.ts` **derives** completion from profile state
  (`deriveOnboardingStep` → `complete`). `GET /onboarding/progress` reports the derivation
  as `isComplete`.
* `POST /onboarding/step` exists, but its `OnboardingStepEnum` is the ENP professional path
  — `profile`, `certification_course`, `commission_details`. No step a client could submit
  means "I finished Annex A".

This is the right design and no change is requested. A client that could declare itself
onboarded could declare itself verified; completion is a conclusion the server draws from
evidence it holds, not a claim the device makes.

**Built accordingly.** `OnboardingCompletionSource` **reads** the server's answer and never
writes one; like `IntentSync` and `AuthClient` it refuses while the native client cannot
authenticate (`R-01`, INT-02). The local flag is a launch-time cache so the app does not
re-run onboarding before the first network call — not a second source of truth. Completion
is recorded when the user leaves the screen, not when it appears: someone who force-quits
on screen 10 has not been handed off to anything, and marking them complete would drop them
into a product they have never seen with no way back. Pending review never marks
completion at all.

---

## WN-033 — The server's onboarding vocabulary is coarser than Annex A's ten screens

**Raised:** ONB-11 · **Status:** recorded; a backend change is proposed, not required
**Severity:** S3 · **References:** FR-ON-RES-01; AC-F-04; `packages/contracts/…/shared/enums.ts`

ONB-11's first criterion makes the **server-derived** step the single source of truth for
resumption across relaunch, reinstall and second devices. That is the right design — a
reinstall and a second device have no local record at all, so anything that preferred the
device would restart both from zero.

The server cannot name an Annex A screen. `OnboardingStepEnum` has nine values, and the
ones a client account can reach are `profile`, `client_profile`, `identity_verification`,
`review` and `complete`. One `identity_verification` covers **screens 7, 8 and 9**; nothing
distinguishes screen 4 from screen 5; and there is no value at all for the Screen-3 intent
(already noted at `WN-029`) or for email verification.

**Built as stage-plus-refinement.** The server names a *stage* and the device refines it to
a *screen inside that stage*, never outside it:

* Inside the stage — the device says which of screens 7–9 was reached, and is believed.
* Ahead of the stage — the device is claiming work the server has no record of. After a
  failed upload that is precisely the claim that would skip the re-upload, so it is
  discarded and the stage's first screen is used.
* Behind the stage — the device has not caught up; the server wins.
* `complete` — final, whatever the device thinks.

Taking the **earliest** screen of a stage is the safe end of the range: re-reading an
instruction costs a tap, whereas landing past an unfinished screen leaves a gap nothing
comes back for.

**Proposed, not required:** were `/onboarding/progress` to carry the client's own step
alongside the derived stage, the refinement layer would become unnecessary and a second
device would resume exactly rather than approximately. This is a nice-to-have; the current
behaviour meets the criterion.

---

## WN-034 — The Keychain surviving uninstall is what makes "across reinstall" work, and is also a hazard

**Raised:** ONB-11 · **Status:** recorded; no Client decision needed · **Severity:** S3
**References:** FR-ON-RES-01; FR-ON-RES-05; SEC-02; SEC-05

ONB-11 requires resumption "across relaunch, **reinstall** and second devices", and the
invitation context to survive "including across app termination and reinstall". On iOS this
works because Keychain items outlive the app that wrote them — deleting QLegal does not
delete what QLegal put in the Keychain.

The same property is the hazard. A phone is sold, handed to a family member, or reset
without erasing the Keychain, and a stale invitation reference would route a **different
person** into a stranger's document — with more confidence than routing them nowhere.

**Three things bound it:**

1. `InvitationContext.lifetime` is **30 days**. Long enough for the interruption the ticket
   describes ("a confused week"), short enough that a handed-down phone does not carry it.
   An expired record deletes itself on read rather than being skipped, because "the next
   read" can be a different person's install.
2. `InterruptedAction.lifetime` is **one day**. Returning someone to a transaction they
   started three weeks ago is a surprise, not a courtesy.
3. Sign-out clears the whole `onboarding_` namespace, via the FR-AU-05 purge.

The invitation reference is treated as a capability throughout: never parsed, never logged
(`toString()` omits it), and only ever spent once INV-1 has somewhere to spend it.

---

## WN-035 — FR-ON-RES-04 (mid-flow reminders) is held on open item #17

**Raised:** ONB-11 · **Status:** held pending Client input · **Severity:** S3
**References:** FR-ON-RES-04; Annex E open item #17

ONB-11's fifth criterion: *"Given a mid-flow exit, when reminder communications are
configured, then they follow the Client's consent policy."* The criterion is conditional on
a configuration that does not exist, and the ticket's own out-of-scope line puts the
reminder content and policy with the Client.

**Nothing is built, deliberately.** A reminder is an unsolicited message to someone who
stopped part-way through giving us their identity documents; sending one under a policy the
Developer invented is the exact failure the criterion is written to prevent, and RA 10173
consent for marketing versus transactional messages is not a distinction to guess at.

**What exists to build on:** the mid-flow exit is already observable — `OnboardingProgressStore`
records the furthest step and OBS-1 emits `step_abandoned` with a duration — so the trigger
side is done. What is missing is the consent policy, the channel, and the copy.

**Decision requested (open item #17):** whether reminders are in scope for M2 at all, and if
so under which consent basis and channel.

---

## WN-036 — Four security defects were sitting in the codebase, three of them since the template

**Raised:** HRD-1 · **Status:** closed by HRD-1; recorded because the *pattern* matters
**Severity:** S2 · **References:** SEC-01, SEC-03, SEC-04; SEC-13

SEC-13 requires a MASVS assessment at M2 "when the app first handles identity data — not
only at M5". This is the note that argues it was right, because looking found four things
that eleven tickets and fifteen gate runs had not:

| | Finding | Age |
|---|---|---|
| **F-01** | Session cookies persisted as plaintext files in a backed-up directory | Template |
| **F-02** | `android:usesCleartextTraffic="true"`, app-wide | Template |
| **F-03** | OS backup enabled — the whole data directory eligible for cloud backup and device transfer | Template default |
| **F-04** | `AuthRepository` logged sign-in, sign-up and get-session **response bodies in full** — the user's email address and session material in the device log | Template |

F-01 was found at AUTH-1 and closed there (`R-17`). The other three were found by this
ticket. All four are now closed and all four are gated, so none can return silently.

**The common cause is not carelessness — it is that none of them are visible in a diff.**
Every one lived in a file nobody had a reason to open: a manifest attribute, an absent
attribute whose default is unsafe, and a log line that reads as diagnostics. A code review
catches these on a good day and misses them on a bad one, which is why each fix ships with
an assertion rather than a comment.

**What this changes going forward:** `hardening-gate.mjs` runs in `verify` and fails on the
return of any of them, plus any interpolated `print`/`debugPrint`/`log` outside the
redacting facade. The rule is mechanical on purpose: a rule that depends on judgement holds
until someone is in a hurry, and the log line that leaks is always added while chasing a
bug.

**One finding was not fixed and is Client-owned.** ONB-5's approved copy shows
`juan@email.com` as the example address; `email.com` is a live third-party mailbox, so the
error message points a confused user at somebody else's mail service. The string is quoted
verbatim from the ticket's approved pattern, so it is not changed unilaterally.
**Decision requested:** replace with `juan@example.com` (RFC 2606 reserved, reads
identically) or confirm the current wording. Logged as MASVS finding **F-10**.

---

## WN-037 — HRD-1 delivered against two unanswered open items, and what was held

**Raised:** HRD-1 · **Status:** partially held · **Severity:** S2
**References:** SEC-05, SEC-11, SEC-13; Annex E open items #14, #15; new Developer-raised item DEV-01

HRD-1's technical notes say open items **#14** (local retention limit) and **#15**
(root/jailbreak policy) "MUST be confirmed before this ticket starts". Neither is answered.
Both remain Client-owned and neither has moved since issuance.

**Five of the seven criteria do not depend on either**, and holding the whole ticket would
have left the app un-hardened at M2 — which is the one thing SEC-13 is written to prevent,
and which turned out to be hiding three live defects (`WN-036`). So the ticket is delivered
with the two gated criteria held, explicitly:

**Held — AC 5, root/jailbreak policy (#15).** The decision table (`DeviceIntegrityPolicy`)
and the probe seam are built; nothing detects anything. This is deliberate beyond the usual
"do not guess": a detector is only worth having once its verdict has a consequence, and
shipping detection first would mean recording a fact about a person's device for no
declared purpose — which under RA 10173 is collection without a basis. The three options
are not equivalent and the trade-off is the Client's: `block` excludes users who rooted a
phone years ago for unrelated reasons, and every false positive is somebody who cannot
notarize a document and cannot find out why; `warn` is ignored by exactly the user who is
attacking us; `allowWithLogging` keeps the evidence and none of the protection.

**Held — half of AC 2, the retention limit (#14).** `RetentionPolicy` is built and
unparameterised, and `RetentionPolicy.undecided()` expires nothing. The rest of SEC-05
holds unconditionally: everything is in app-private encrypted storage and sign-out purges
it. The residual exposure is a user who never signs out — which is exactly the question #14
asks. A number invented here would be the Developer setting the Client's data-retention
policy.

**New: open item DEV-01 — TLS certificate pins.** Not previously tracked. `PinnedCertificates`
is implemented and tested, enforces a **two-pin minimum** — a build with one pin refuses to
start — and the rotation procedure is written (`docs/security/hrd-1-tls-pinning.md`). No
pins ship, because a pin is the SHA-256 of the SPKI of a certificate only the Client holds,
and a guessed one fails every request closed on first launch, uncorrectably without a store
release. Four questions are listed at the end of that document; answering them is the whole
of the item.

**MASVS-RESILIENCE is therefore unassessed** in the M2 pass, and says so rather than
claiming a pass. Every other category passes with no High or Critical finding open.

---

## WN-038 — AUTH-2's "backend gap" is not a gap; the real gaps are two smaller ones

**Raised:** AUTH-2 · **Status:** recorded; two backend changes proposed · **Severity:** S3
**References:** FR-AU-02, FR-AU-03, SF-19, SF-22; `packages/contracts/…/email-mfa/`

AUTH-2's technical note says *"Mobile MFA is a listed backend gap — same coordination rule
as AUTH-1."* **It is not.** `packages/contracts/src/modules/v1/email-mfa/` publishes five
routes and `apps/backend/src/modules/v1/email-mfa/email-mfa.service.ts` implements all of
them:

| Route | Purpose |
|---|---|
| `GET /email/mfa/status` | `{ enabled, mfaVerified, expiresAt, resendAvailableAt }` |
| `POST /email/mfa/request` | Issues a code for this session |
| `POST /email/mfa/verify` | `{ otp: /^\d{6}$/ }` → `{ ok: true }` |
| `GET` / `POST /email/mfa/preference` | The Settings → Security toggle (SET-1) |

So `MfaClient` is a **transcription** rather than a proposal — every method, argument and
outcome is taken from the contract, and wiring it is one class. The only thing standing in
the way is the same cookie-authentication problem `R-01` has recorded since AUTH-1, which
is not specific to MFA.

**Two real gaps surfaced instead, both small:**

**1. The resend window is five times the permitted wait — the second service with this
bug.** `email-mfa.service.ts` sets `resendAvailableAt = expiresAt`, with
`OTP_TTL_MS = 5 * 60_000`. SF-22 caps a resend countdown at 60 seconds. This is the
identical line, with the identical consequence, that `WN-029` recorded in
`email-verification` — which makes it a shared pattern rather than an oversight in one
service, and strengthens the case for the one-line fix in both:
`resendAvailableAt = nowPlus(60_000)`.

The client counts down from the server's value, not from SF-22's, because showing 60
seconds and then failing with `429` is worse than showing the truth: the user would tap a
button that had just told them it was ready.

**2. The four verification failures are indistinguishable except by their English.** The
verify path throws `BAD_REQUEST` with `"No active OTP found."`, `"OTP has expired."`,
`"OTP must be 6 digits."` and `"Invalid OTP code."` — four different situations, one status
code, no machine-readable reason.

The client must tell them apart: SF-19 requires *what happened → why → what to do*, and
"something went wrong" satisfies none of those. So the messages are transcribed as the
specification and matched on substrings, which is **fragile by construction** — a backend
copy edit silently changes client behaviour. `MfaFailure.unrecognised` exists for that day
and resolves to `wrongCode`, the only advice that is safe if any of the other three is what
actually happened: telling someone their code expired when it did not sends them to resend
and re-enter for no reason.

**Requested:** a stable `code` field alongside the message on these four errors.

**Also delivered here, unprompted:** `OneTimeCode` now holds the six-digit shape, the
five-minute life and the resend ceiling for **both** flows. ONB-6 and AUTH-2 draw codes
from the same backend table (`emailVerificationOtps`, distinguished only by `purpose`), and
two copies of those constants would drift the day the server changed one — showing up as a
code rejected for being the wrong length.

**Design status:** `mock_otp.png` is a *Proposed* design that "extends the approved
language", not an Annex A sheet, so every string on this screen is Developer-authored
pending the Copy Deck and the layout awaits DSG-1 approval under DES-02.

---

## WN-039 — AUTH-3 ships a working transport, and the recovery screen is where SF-26 actually bites

**Raised:** AUTH-3 · **Status:** delivered; two Client inputs outstanding · **Severity:** S3
**References:** FR-AU-07; SF-22, SF-26; Annex E open items #4, #9; `packages/auth/src/config.ts`

**The reset-email path is not blocked by `R-01`.** Every ticket since AUTH-1 has hit the
same wall — `/api/v1` routes authenticate by cookie and a native client cannot hold one —
and it has been easy to assume the whole auth surface is unreachable. It is not:
`POST /auth/forget-password` is **unauthenticated by design**, because the premise of the
flow is that the user cannot sign in. So AUTH-3 ships `HttpRecoveryClient`, a real
implementation over FND-6's Dio client, rather than another refusing seam.

Two facts are transcribed from `packages/auth/src/config.ts` rather than invented:
`resetPasswordTokenExpiresIn: 60 * 60` (the link lasts an hour — stated on screen, because
a user opening the mail tomorrow otherwise reads a dead link as a broken app) and
`revokeSessionsOnPasswordReset: true` (**said before the user commits** — finding a tablet
signed out afterwards reads as something having gone wrong).

**The sent state never claims an account exists.** Better Auth answers `{ status: true }`
whether or not the address is registered, and that is correct: a different answer would
turn this screen into a way to discover who has a QLegal account. The copy therefore says
*"If {email} has a QLegal account, a link is on its way"* — honest about what the app was
told rather than implying a confirmation it never received.

**SF-26 is the whole ticket, and the tempting implementation breaks it.** Two of the three
routes need Client input the project does not have — the hotline is open item **#9**, the
chat provider is open item **#4** — and the natural thing is to render only what works.
That is a dead end the user cannot even name: they remember three options, now see one, and
have nothing to tell the agent they eventually reach. So an unavailable route is **drawn,
not dropped**: the card stays, says plainly why it cannot be used, and carries the forward
path. `RecoveryOptions.hasForwardPath` makes "at least one route always works" an assertable
property rather than a layout that happens to be right, and a test proves it holds in
today's configuration — no hotline, no chat, email alone.

`mock_recovery.png` shows `(02) 8888 1234 · Mon-Fri 8AM-5PM`. **That number is not shown**,
and a test asserts it never appears: a fictional hotline in front of someone already locked
out is the worst place in the product to invent one.

**One design point worth the Client's attention.** The primary action out of the sent state
is *"Try another way in"*, not *"Send it again"*. A user whose link is merely late will tap
resend repeatedly and hit the throttle; the user who actually needs help is the one who
typed the wrong address, and resending only sends it to the wrong address again.

**Added to FND-4, and belongs there:** `supportChatOpenerProvider` and
`supportDiallerProvider`. Whether chat is wired was already an implicit fact — `SupportScope`
fell back to a deliberate no-op — and AUTH-3 needs to *ask*. Two places deciding it
independently is how a screen ends up offering a chat that cannot connect.

**Still outstanding:** open item #9 (hotline and hours) and #4 (chat provider). Both are
values in `config/*.json` or one provider override once answered — no code change.
**Also outstanding:** AC 2 requires the flow to be *"walked by a non-technical tester …
unaided"*, which is QA-3's task set. The flow is built and testable; the walkthrough is a
QA-3 deliverable and cannot be self-certified here.

**Design status:** `mock_recovery.png` is a *Proposed* design that extends the approved
language, so the layout awaits DSG-1 approval under DES-02 and every string is
Developer-authored pending the Copy Deck.

---

## WN-040 — The proposed home contradicts Annex A-2's navigation, and the annex governs

**Raised:** NAV-1 · **Status:** built to the annex; DSG-1 to confirm · **Severity:** S2 (DES-01)
**References:** FR-NAV-01, FR-NAV-02; DES-01, DES-02; Annex A-2 screen 1 (`inapp_01-home.png`)

Two home screens exist in the pack and they disagree about the most structural thing on
the screen:

| | `inapp_01-home.png` — **Annex A-2, approved** | `mock_home.png` — Proposed |
|---|---|---|
| Tabs | **Four**: Home · Documents · Notifications · Help | **Five**: Home · Documents · **Notarize** · Alerts · Profile |
| Primary action | A full-width hero card, "Need a document notarized? → Start notarization" | A hero card **and** a floating centre `+` in the bar |
| Secondary actions | None on the first screen | Two tiles: "Sign a document", "My invitations" |
| Greeting | "Good morning, Maria! 👋" | "Hi, Sean!" |

**Built to Annex A-2**, and the ticket says so explicitly: *"any proposed placeholder
showing a different tab count or arrangement is corrected during DSG-1 approval; Annex A-2
is binding and governs"*. This note records that the correction happened and what it cost.

**The centre `+` is not merely a different arrangement.** It is an icon-only control with
no text label, which SF-07 prohibits outright ("text labels, never icons alone") and which
DES-27 repeats for icons generally. It also creates two competing primary actions on one
screen — the hero card and the `+` — against FR-GEN-01 and SF-12's one-primary-action rule.
For the user this product is written for, a floating unlabelled `+` is the control that
gets described in support calls as "the round purple thing".

**Where the proposed screen is better, and what was kept.** "Sign a document" and "My
invitations" as visible tiles serve intents (b) and (c), which Annex A-2's screen 1 does
not surface at all — those users reach their flow only through the Documents tab or a deep
link. That is a real gap and it is **not** filled here, because filling it would mean
adding elements to a binding sheet. **Raised for DSG-1**: does Annex A-2 screen 1 gain
subordinate entries for intents (b) and (c), or do those intents rely on INV-1's deep link
and DOC-2's list?

**Also proposed for the Client:** the greeting. Annex A-2 draws "Good morning", which
implies time-awareness; three forms are implemented (morning/afternoon/evening) plus a
no-name fallback. Only the first is verbatim from the annex.

---

## WN-041 — FR-NAV-07's registry found a data-loss race in ONB-11 on its first use

**Raised:** NAV-1 · **Status:** fixed here · **Severity:** S2
**References:** FR-NAV-05, FR-NAV-07, FR-ON-RES-03

The published route registry is FR-NAV-07's deliverable and the audit change is the
visible half of it: `support-coverage.mjs` no longer scrapes `AppRoutes` with a regular
expression — its own comment had said *"NAV-1's registry replaces this"* since FND-4 — and
now reads the registry, reports each route's **help topic** for SUP-1 to key off, and fails
on drift in either direction. A route in the router but not the registry is a screen with
no help topic: invisible to SUP-1 and to the audit, which is the exact failure FR-NAV-07
exists to prevent.

**The more valuable find was a defect, not a feature.** Wiring FR-NAV-05 exposed a race in
`OnboardingProgressStore`:

`InterruptedActionController.build()` starts a read of the stored action. The user taps
through the verification prompt, and `remember()` writes one. The read's continuation then
runs, finds what it believes is an empty record, and **deletes it** — destroying the write
that had just landed. Two operations, each individually correct, losing the user's place.

The consequence is precisely the one FR-ON-RES-03 exists to prevent: a browse-only user
told "you'll come straight back here afterwards" who then does not, because the route to
come back to was deleted a millisecond after it was saved.

**Root cause:** the read deleted on *any* null parse, including "there was nothing there".
Deleting nothing is pointless on its own and harmful the moment anything else is writing.
The read now distinguishes an absent record from an unreadable one: absent returns null and
touches nothing; unreadable or expired is still cleaned up, which is what `WN-034` requires
for the iOS Keychain case. Both `readInterruptedAction` and `readInvitation` were affected
and both are fixed; a regression test drives the overlap with a delayed store.

**A second, smaller find.** `primary_journey_test` asserted "a first launch" while reading
the simulator's **real** Keychain — which on iOS outlives the app — so on any machine where
someone had walked the app by hand, ONB-11 correctly resumed to screen 4 and the test
failed for the right reason at the wrong time. It now supplies its own empty vault. A test
whose name is "a first launch" must not depend on who last opened the app on the machine
running CI.

---

## WN-042 — DOC-1: the annex shows one route where the criterion needs three, and the upload endpoint cannot resume

**Raised:** DOC-1 · **Status:** built; two Client decisions and one backend change outstanding
**Severity:** S2 · **References:** FR-DOC-01..04, NFR-OFF-02; Annex E open item #8; Annex A-2 screen 3

### 1. One route drawn, three required

`inapp_03-upload.png` (Annex A-2, binding) draws a single affordance: a dashed box reading
*"Tap to choose a file / or drag and drop here"*. FR-DOC-01 and the ticket's own problem
statement require **three** — photo, device file, cloud picker — "large, plainly labelled
options on one screen". The proposed `mock_doc_add.png` draws exactly those three.

**Built to the criterion.** This is the same shape as `WN-030`: the criterion is specific
and testable, the annex frame is one drawing, and here the criterion is also the one that
serves the user the ticket describes — *"a user with a paper document"*, for whom "choose a
file" is not an option at all. Photographing pages is listed **first**, because the order of
a list is a recommendation whether or not it is meant as one.

Two smaller notes on the same sheet, for DSG-1: *"or drag and drop here"* is desktop
language — there is no drag source on a handset — and the heading says "Upload", which is
what the app does rather than what the user does. The screen is titled "Add your document".

### 2. The size limit is a mock number, and the server has none

The proposed screen says *"Files up to 25 MB"*. **That value does not exist anywhere else.**
`files.controller.ts` applies one `multerOptions` to every upload route, with
`limits: { fileSize: SESSION_RECORDING_MAX_BYTES }` — **4 GB**, the ceiling for
20-minute session recordings. Four gigabytes is not a product limit for a client
photographing a deed on Philippine mobile data; it is the absence of one.

Annex E open item **#8** owns the client-facing values, so `UploadConstraints` states a
size **only when one is configured** and the screen otherwise names the types alone. A test
asserts "25 MB" never appears. A stated limit is a promise about what will work.

**The types are not a guess** — `assertMimeAllowedForBucket` for `qlegal-documents` accepts
PDF, DOCX and any `image/*`, which is exactly the mock's "PDF, Word, or images". Worth
noting for the Copy Deck: the *old* `.doc` format is **not** accepted, and "Word" will be
read as including it.

**Recommended to the backend:** give the client-document route its own limit rather than
inheriting the session-recording one.

### 3. `POST /files/for-open-upload` cannot resume — FR-DOC-04's central requirement

The route is a single multipart form. FR-DOC-04 requires an interrupted upload to "resume
or offer one-tap retry"; a multipart POST has nowhere to resume *from* — a dropped
connection means sending every byte again. Resuming needs a chunked endpoint or a presigned
URL against storage that supports ranged writes. Neither exists.

**Built honestly rather than around it.** `DocumentUploader.supportsResume` is `false`, the
manager restarts whole uploads, and the screen **says so**: *"If the connection drops we'll
start this file again from the beginning."* A progress bar that appears to continue while
the bytes start over is how a user concludes the upload is stuck — and on a metered
connection it is also their data.

The half the criterion cares about most is delivered in full: **a multi-page capture is
never restarted.** `CaptureSession` is immutable and `UploadTask` holds only a page *count*,
so the upload layer has no reference it could clear. AC 4 holds by construction rather than
by discipline.

**Also missing: platform background transfer.** The technical note asks for it;
`BackgroundTransfer` is a seam that refuses. A Dart-side "background" upload is one iOS
stops within seconds of the user switching apps — it would pass every test and fail exactly
in the scenario the requirement was written for.

### 4. Three defects in the shared tooling, found by building this

* **The pseudo-localiser could not handle ICU plurals.** `splitOnPlaceholders` matched a
  flat `{name}` only, while its own comment claimed it handled "the plural/select syntax
  around them". DOC-1's first plural produced `ICU Lexing Error: Unexpected character`,
  because the accenting reached the `plural,` keyword and the `=0` selectors. It is now
  ICU-aware: headers and selectors are structure, branch bodies are text.
* **The catalogue's placeholder-survival test demanded that plural bodies stay in English.**
  It matched any `{...}`, so `{No pages yet}` counted as a placeholder that must survive
  verbatim — which would have made every plural in the product untranslatable.
* **The a11y lint could not see past a nested call.** Its image rule matched
  `\(([^;]*?)\)`, stopping at the first `)` — for `Image.file(File(path), …)` that is the
  one closing `File(path)`, so a correctly classified image was reported as unclassified
  **with no way to satisfy the rule**. It now walks to the matching paren.

Each was invisible until the first feature happened to use the construct. All three are
fixed with regression tests.

---

## WN-043 — DOC-2: the status vocabulary is three server enums wide, and the list must not use a chip

**Raised:** DOC-2 · **Status:** delivered; copy pending the Copy Deck · **Severity:** S3
**References:** FR-DOC-05, FR-DOC-06, FR-DOC-09; SF-07, NFR-OFF-04; Annex A-2 screen 10

### The mapping is wider than the ticket implies

The technical note says "map **every** backend state explicitly". There is not one backend
vocabulary but **three**, and a document's plain status is a function of all of them:

| Source | Values | Where |
|---|---|---|
| `virus_scan_status` | `pending`, `clean`, `infected`, `error`, `skipped` | `packages/db/src/schema.ts` |
| `QuicksignStatusEnum` | `draft`, `pending_signatures`, `partially_signed`, `completed`, `expired`, `cancelled` | `shared/enums.ts` |
| `AppointmentStatusEnum` | `pending`, `quote_sent`, `confirmed`, `in_session`, `ended`, `declined`, `cancelled` | `shared/enums.ts` |

Eighteen values collapse to **eight** the user sees. That reduction is the ticket: the
server needs four words for "we are working on it" because its workflow branches on them;
someone waiting for a notary needs one.

**Two mapping decisions worth confirming.**
`skipped` counts as **cleared** — the server skips scanning where it has decided it need
not run, and treating that as "still being checked" would strand those documents in a state
nothing moves them out of. `error` maps to the **safe fallback with support**, not to
"being checked": a scanner that failed has told us nothing about the file, and unlike
`pending` it will not clear on its own, so a user left watching it would wait forever.

**Scanning wins over everything.** A document can be `pending_signatures` while its file is
still `pending` scan; showing "Ready to sign" there would invite a tap on a file that might
yet be withdrawn.

### The list does not use a status chip, and the annex is why

Annex A-2 screen 10 draws each row as title, `Ref No. …`, then the status **as its own
line** — the coloured chip belongs to the home screen (screen 1), which DOC-2 does not own.
Built the annex's way, and the pseudo-locale proved it was also the right call: a chip
competing with the title for one row's width overflowed at 100% once the words got longer,
which for a Filipino translation they will. SF-07 still holds — the status is words *and*
the row's leading icon, and every status has a distinct icon so the tint is never the only
signal.

### Copy the Client owns

Every status string is Developer-authored pending the Copy Deck. Two are worth
looking at specifically:

* **"Needs another copy"** for a scan rejection. The criterion asks for an "approved
  non-alarming explanation"; `infected` is a word that frightens someone who has no idea
  what it means, and a malformed scan is not their fault. A test asserts *virus*, *infected*,
  *malware*, *threat* and *dangerous* never reach the screen.
* **"No longer available"** for `expired`. "Expired" reads as a reprimand for having been
  slow.

### One robustness fix, found by the harness

The search field required an ambient `Scaffold`. In the app the screen sits inside
`QAppShell`, so it worked — and it failed the moment the evidence harness mounted the
screen directly. A screen that renders only when someone else supplies the ancestor breaks
on its first reuse; it now provides its own transparent `Material`.

---

## WN-044 — DOC-3: SF-24 was already a component, and the guard-rail scale found two layout defects

**Raised:** DOC-3 · **Status:** delivered · **Severity:** S3
**References:** FR-DOC-07, FR-DOC-08; SF-03, SF-14, SF-24; `mock_doc_preview.png`

### The confirmation was not written here, and that is the point

FND-1 built `QConfirmationDialog` with DOC-3 named in its own doc comment, and the ticket's
technical note says *"Reuse the confirmation component from FND-1 — do not hand-roll a
dialog."* All four SF-24 clauses are enforced by the component rather than by this screen:
the title names the object, the consequence is required, the safe option renders **above**
the destructive one, and `QButton.destructive` refuses "OK", "Yes" and "Confirm" outright.

DOC-3 supplies only the words, and they are `mock_doc_preview.png`'s verbatim: *"Delete
this document?"*, *"«Deed of Sale.pdf» will be removed. This cannot be undone."*, *"Keep
it"*, *"Delete document"*. A test asserts the generic verbs never appear and that the safe
option sits first in both reading and traversal order.

### Every gesture has a button, because the gestures are the problem

FR-DOC-07 asks for pinch-zoom; SF-14 asks that large controls have "a simple-tap
equivalent". Preview is where those meet: **pinch is a two-finger gesture and swipe-to-page
is a drag**, and the user this product is written for may have neither the grip for one nor
the steadiness for the other. Both gestures are kept — they are what most people reach for
— and each has a labelled button beside it. Zoom steps **multiplicatively**, so each tap
makes the same visible difference; a fixed increment is a jump at 1× and imperceptible at
3.5×. "Fit to screen" exists because a user who has zoomed in and lost their place needs one
tap back, not a reverse pinch.

Two additions the mock does not show, both required by the criteria rather than invented:
a **Previous page** control (the mock draws only a forward chevron) and a **zoom
announcement**, because a magnification change is otherwise silent to a screen reader.

### The 3.1× guard rail found two real defects

Both were invisible at 100% and would have shipped:

* **The document title truncated at 200%.** It had `TextOverflow.ellipsis`, which SF-03
  prohibits — and of everything on this screen the title is what tells the user they opened
  the right document. It wraps now.
* **The whole body overflowed vertically at 3.1×.** The page area, the two control rows and
  the two actions are together taller than the screen once the text grows. The body scrolls
  now and the page takes a *share* of the viewport rather than a fixed height, which is
  SF-03's "reflow and scroll rather than shrink" applied literally. The action row also
  reflows to a column past 130%, the same threshold `QOptionTile` uses.

### Rename updates the list before the server is told

AC 3 says the new title appears in the DOC-2 list "immediately", and a round trip on a slow
connection is not immediate. The controller rewrites the list **and the cache**, so the new
name survives a relaunch rather than reverting — which would look like the rename having
silently failed. The name is trimmed and nothing else: a rename that quietly rewrites what
the user typed is one they will not trust with anything else.

**Preview has no pages to show yet.** Fetching the rendered document is DEL-1's, and
`/api/v1` still needs the session cookie `R-01` is waiting on, so the screen shows its
honest unavailable state with a route to support rather than an empty page frame.

---

## WN-045 — REQ-1: two backend enums could answer "which act?", and only one of them should

**Raised:** REQ-1 · **Status:** delivered; two Client inputs outstanding · **Severity:** S2
**References:** FR-REQ-01..05; SF-12, SF-20, SF-21, SF-25; NFR-LOC-02; DES-32

### The act enum, and the one that looks like it

Two enums in `shared/enums.ts` could plausibly answer FR-REQ-02:

| Enum | Values | What it is |
|---|---|---|
| `AppointmentNotarizationTypeEnum` | `acknowledgment`, `jurat`, `oath_affirmation`, `copy_certification`, `signature_witnessing` | **Notarial acts** — what the notary does |
| `ActTypeEnum` | `deed_of_sale`, `affidavit`, `special_power_of_attorney`, …, `acknowledgment`, `jurat`, … | A mixed list of **document types and acts** |

`ActTypeEnum` is the tempting one — it is called *Act*Type and it contains the acts. It is
also the wrong one: asking a user "which notarial act does this need?" and offering "Deed of
sale" is a question with no right answer. A deed of sale is a *document*; the act performed
on it is an acknowledgment.

Built against `AppointmentNotarizationTypeEnum`, which is also what
`AppointmentSchema.notarizationType` actually carries. **Recommended to the backend:**
rename `ActTypeEnum` to `DocumentTypeEnum`, or at least document which is which — the next
person to wire this up has a one-in-two chance.

### Copy that is a legal explanation, and therefore proposed rather than settled

FR-REQ-02 wants "a one-line everyday explanation" per act plus a comparison helper. The
explanations written here say **what the user is confirming**, not what the act is called in
law: *"You swear the contents are true, and sign in front of the notary"* rather than the
Rules' definition, which is accurate and useless to someone choosing between two options on
a phone.

**These are Developer-authored and DES-32 puts regulatory wording with the Client.** Two in
particular carry practical consequences that will be read as advice: the jurat line says the
document must be signed *during* the session (a pre-signed affidavit cannot take a jurat),
and the certified-copy line says the original must be present. Both are true and both are
the kind of sentence a Client's counsel should approve.

### The on-demand waiting time is Client-owned, again

FR-REQ-04 requires on-demand paths to "state expected waiting time plainly". Nothing in the
TOR, the annexes or the backend says what it is — the same gap `WN-031` recorded for ONB-10's
manual-review window, and handled the same way: a parameter that renders when supplied and
**omits the sentence entirely** when not. A test names the words a guess would use and
asserts them absent. "Most sessions start within 15 minutes" is a service commitment, not a
Developer estimate.

### The price is the server's number, and the itemisation is checked

`MeetingFeeBreakdownSchema` gives four parts and a total. The review screen shows the
**server's** total, never a sum computed here — but it checks that the parts add up, and
**hides the itemisation when they do not**. An incomplete breakdown is worse than none: it
invites the user to believe they have seen every charge, which is precisely what FR-REQ-05's
"inclusive of all charges" is written against. With no quote at all, the payment action is
disabled and says why; a Continue leading to a payment screen with an unknown total is the
trick the user story names.

The notary's `baseFee` is shown as **"From ₱500"**, never as the price — the total also
carries convenience, processing and VAT.

### A test-only finding worth knowing about

`DateFormat.jm()` renders "2:00 PM" with a **narrow no-break space** (U+202F) before the
meridiem, not an ordinary space. A test asserting the literal `'2:00 PM'` matches nothing
while looking identical in every log and diff. Assertions go through `PhFormats` instead.
Anywhere a time is compared as a string — a fixture, a golden file, a backend contract test
— has the same trap.

### The a11y lint had the same nested-paren bug in a second rule

DOC-1 fixed it for images. REQ-1 hit it again for `IconButton`: the pattern stopped at the
first `)`, which for `IconButton(onPressed: () => remove(x), tooltip: …)` is the one closing
`remove(x)` — so a correctly tooltipped button was reported as untooltipped **with no way to
satisfy the rule**. Both rules now walk to the matching paren, and both have regression
tests. Worth checking the remaining rules the next time one of them misfires.

---

## WN-046 — REQ-2: four of the five outcomes come from the server, and the fifth cannot

**Raised:** REQ-2 · **Status:** delivered; INT-06 and the policy text outstanding
**Severity:** S2 · **References:** FR-REQ-06..09; NFR-OFF-07; INT-06

### The fifth outcome is the client's own

FR-REQ-07 names five outcomes. `PaymentIntentStatusEnum` has six values, and the mapping is
not one-to-one:

| Server status | Outcome |
|---|---|
| `succeeded` | Success |
| `failed` | Failure |
| `cancelled` | Cancelled |
| `pending`, `processing` | Pending — the user needs one word for waiting |
| `refunded` | **Success**, with the refund stated |
| — | **Timeout** — no server status, and there could not be one |

**A timeout is the client deciding it has waited long enough** for an answer that never
came. Bounded at five minutes, matching SF-23's floor, so waiting feels the same here as
everywhere else in the product. The distinction from `pending` is not cosmetic: pending says
*"we're checking"*, timeout says *"we don't know, and here is what to do"* — and its first
sentence is **"Don't pay again"**, because a second payment while the first is unresolved is
how someone is charged twice.

**`refunded` maps to the success screen, not to a sixth state.** A user whose money came
back has certainly paid; telling them "not paid" would be exactly the ambiguity FR-REQ-07
exists to remove. The refund is stated on the screen.

### Both halves of the duplicate guard, and only one of them is new

The criterion names a double tap *and* a retry on a flaky network. The second is already
guaranteed: FND-6's `NetworkPolicy` allow-lists the safe verbs, so a payment `POST` is never
auto-retried — a property of the transport rather than of anyone remembering. The first is
`PaymentSubmissionGuard`, which refuses a second submission in flight and **latches
permanently on success**, so a payment that went through stays un-submittable even after the
user navigates back.

A pending or timed-out payment offers **no retry at all**. "Check again" on the timeout
screen is a `GET`, and the copy says so.

### Outstanding

* **INT-06 — merchant configuration and sandbox.** Client-supplied; a sandbox key cannot be
  inferred from a contract. The DoD's "all five demonstrated in sandbox" needs it. The
  backend's `POST …/meeting-payment/simulate` (dev only) is the natural driver once it
  exists.
* **The cancellation and reschedule policy text (FR-REQ-09).** Client-owned, like ONB-10's
  review window and REQ-1's on-demand wait. Omitted rather than invented — a refund policy
  the Developer wrote is one the user would hold them to. When supplied it is stated before
  confirmation **and affirmatively acknowledged**, the rule SEC-08 sets for consent applied
  to a term the user is bound by.

### Two defects the strict components caught

* **A disabled payment control with no reason.** FND-1's `QButton` asserts that a disabled
  control says why (SF-08). Three states disable it — submitting, already paid, policy not
  acknowledged — and each now has its own sentence. The *already paid* one matters most: a
  user returning to a paid screen and finding a dead button would conclude the app is
  broken, on the one screen where they most need certainty about whether they paid.
* **An acknowledgement row with no visible response to the tap.** `CheckboxListTile` paints
  its ink on the nearest `Material`, and `QCard`'s decorated background sat between — so the
  row that acknowledges a legal term would have shown nothing when tapped. Flutter asserts
  on it in debug; in release it would simply have looked broken.

---

## WN-047 — SGN-1 is BLOCKED, and its first criterion is the reason

**Raised:** SGN-1 · **Status:** **BLOCKED — hard, on Annex E open item #24** · **Severity:** S1
**References:** FR-SGN-01..06; Module K.1; open item #24; risk `R-05`

### Why this one is different from every other PARTIAL

Thirty-three tickets have shipped with parts held — a missing hotline, an unissued pin, an
absent transport. In every one of those the ticket still said *what* to build and the gap
was a value or a channel.

SGN-1's **first acceptance criterion is an instruction not to build**:

> *Given* open item #24, *when* the Client confirms in writing which determination applies,
> *then* the flow is designed and built accordingly; **build MUST NOT start on an assumed
> answer** (FR-SGN-01).

The determination is whether signing is *(i)* a distinct non-notarial e-signature service
or *(ii)* a variant of the REQ-1 wizard. AC 2 and AC 3 describe two different products.
Choosing either would fail AC 1 **by building at all** — and the failure would be expensive
in the direction nobody notices: building (ii) means the notarial-act step, the notary
selection and the session scheduling all appear in a flow that may need none of them, and
unpicking that later is harder than not doing it.

`open-items.md` marks #24 **M1** and a hard blocker, with the block upstream of build:
DSG-1 cannot produce designs either, so there is no screen reference for this ticket at all.

### What was delivered anyway, and why it is not an assumption

**AC 7 — "when onboarding completes, the user lands in this flow."** ONB-3 has offered
*"I want to sign a document"* as a first-class option on an **approved** screen since screen
3, and ONB-10 has been routing intent (b) to `/sign` since it landed. Until now that route
did not exist, so the one user group whose choice the product invited would have reached the
router's not-found page — the only outcome worse than being told the feature is not ready.

So `/sign` exists, is published in the FR-NAV-07 registry, and shows a screen that says what
is true: what they chose, that it is not built, and that we did not want to send them
somewhere broken. It offers two ways onward (SF-26) and **assumes neither determination** —
notarizing is *offered*, not substituted, because treating signing as a variant of Module D
is exactly what FR-SGN-01 forbids.

It also reports its own funnel step. OBJ-03 can therefore count how many users chose intent
(b) and found nothing, which is the most useful argument available for answering #24.

**The technical note is already satisfied.** *"Shares the signature control with VID-2 —
build it once in FND-1 and consume it in both."* FND-1 built `QSignaturePad`; a test asserts
it exists so a later ticket that hand-rolls a second pad fails rather than ships.

### What is needed, exactly

One written determination from the Client — (i) or (ii). Everything else follows: DSG-1
produces designs, and SGN-1 builds the flow AC 2 or AC 3 describes. **No Developer work can
reduce this**, and no amount of it should be attempted.

**The applied determination, recorded against FR-SGN-01 as the Definition of Done
requires: none. Open item #24 is unanswered as at 2026-08-28.**

---

## WN-048 — INV-1: two invite contracts exist and neither is a signer invitation

**Raised:** INV-1 · **Status:** PARTIAL — the journey is built, the resolution is not
**Severity:** S2 · **References:** FR-INV-01..06; FR-ON-RES-05; INT-07; open items #21, #25

### The contract the technical note asked us to confirm early is not there

*"Confirm the /api/v1 invitation-resolution contract early (INT-07)."* Confirmed — two
routes look like it and neither is:

| Published route | What it actually resolves |
|---|---|
| `GET /doconchain-invite/{token}` | A **sub-organisation onboarding** invite. Public. Returns the org's name and photo. |
| `POST /appointments/booking-invite/resolve` | An **ENP booking** link — resolves a notary's token to *that notary*, so a client can book them. Returns the ENP's name and city. |

Neither answers *"you have been invited to sign **this document**"*, which is what
FR-INV-01..06 need and what REQ-1's FR-REQ-03 promises the recipient when the owner adds
them as a signer.

The nearest existing thing is `GET /appointments/pending-ien-quicksign`, which lists pending
signatures **for the authenticated user** — the signed-in half of FR-INV-04. It is keyed to
the session rather than to a token, so it cannot serve someone opening a link before they
have an account, which is the entire journey the ticket describes.

`InvitationClient` is therefore a **proposal rather than a transcription** — the first such
in this build. Its shape is what the criteria require, written down so INT-07 has something
concrete to confirm or correct.

### FR-INV-06's comparison belongs on the server, and AUTH-1 is why

The criterion asks the app to detect an invitation addressed to a different email than the
signed-in account. **The client cannot do this**, by an earlier deliberate decision:
AUTH-1's `Session` holds no email address, only an opaque `accountReference`, so support can
identify an account without the user reciting their address and so OBS-1 never sees one.

Comparing would mean undoing that. The resolver knows both — it authenticates the caller and
reads the invitation — so it returns `emailMismatch`, and the client renders it. The invited
address comes back with that outcome purely so the screen can name it; a test asserts an
unknown address **never** mismatches, because a signed-out invitee has nothing to compare and
treating that as a mismatch would divert every first-time invitee.

### Deep links: the same association files ONB-6 is waiting on

AC 1 and AC 2 need `apple-app-site-association` and `assetlinks.json`, held at `WN-029`
pending Annex E question 1 — and AC 2's *deferred* case needs a deferred-deep-link service
beyond them. The parser is built and tested against both the universal-link and custom-scheme
shapes, because a link that works only in the ideal case fails for the user with the unusual
mail client, who is exactly this flow's user. When the files land it is configuration, not code.

**The end-to-end test the DoD names** — fresh device → email link → install → onboard → land
on the invited document — cannot be written until then. Its two middle steps are the platform
association and a resolution endpoint; neither exists.

### What was built, and it is the substance of the ticket

* **The invitation is captured before anything else** — before resolution, before onboarding,
  before the user has an account. ONB-11 built the persistence (encrypted vault, surviving
  termination and reinstall); what was missing was the thing that *puts one there*. Captured
  first and resolved second, deliberately: if resolution fails, the invitation must still
  survive, because storing on success would lose exactly the invitations that most need keeping.
* **Intent (c) is pre-set** at the same moment (FR-INV-03). The user told us by opening the
  link; asking again at screen 3 is the app forgetting.
* **All six outcomes**, each with its own words, icon and way onward. "Already signed" is
  reassuring rather than an error — the user did what was asked. An invalid link blames the
  link, naming the truncated paste that causes almost all of them.
* **The route is open, not session-gated.** A gate would redirect the one user it exists for.

### Open item #25 is still open, and still costs nothing

*Whether invitations get their own navigation destination.* NAV-1's `QNavBar` takes its
destinations as data, so the answer changes a list rather than a component — the arrangement
`WN-010` set up. Pending invitations surface today through DOC-2's "You are invited to sign".

---

## WN-049 — VID-1: a check that cannot run must never report "Ready"

**Raised:** VID-1 · **Status:** PARTIAL — the lobby is built, the four probes need platform
capabilities · **Severity:** S2 · **References:** FR-VID-01..03; NFR-OFF-05; SEC-10; INT-04

### The rule the whole screen turns on

Four checks, four probes, and none of them can run today: no permission plugin, no battery
plugin, and no LiveKit SDK to measure a video-grade connection. The tempting shortcut is to
report a pass and let the session sort it out.

**`unknown` is therefore its own state, and it never counts as a pass.** Reporting "Ready"
for a camera the app never asked about is the exact failure this screen exists to prevent —
the user finds out in front of the notary, which is the moment the ticket's problem
statement names.

It also **never blocks**. A user whose equipment is perfectly fine must not be stranded by a
probe that could not run, so an unknown check shows "We couldn't check this" with a line
saying they can still join and we will help if anything goes wrong. Both halves are
asserted.

The same reasoning gives the connection check its shape: FND-6's monitor knows whether the
device is *reachable*, and reachable is not *good enough for video*. So a live connection
reports **unknown**, not passed. Offline reports a failure with its own reason, because the
fix differs.

### Which failures block, and which only warn

| Failure | Blocks? | Why |
|---|---|---|
| Camera or microphone | **Yes** | Without them there is no session |
| Offline | **Yes** | Nothing will connect |
| Weak connection | No — warns, and offers audio-only | NFR-OFF-05 |
| Low battery | No — warns | Someone with 15% who needs a document notarised today should be told, not stopped |

The audio-only copy says *"the session still counts"*, and that clause is the point: a user
offered a degraded option will refuse it unless told the notarial act remains valid.

### Two decisions worth recording

**The lobby's permission probe is separate from ONB-7's, deliberately.** ONB-7's
`CameraPermission` answers *"may we capture an identity document?"* and is held with the KYC
provider (`R-04`). This one answers *"will a video call work?"*, is checked at a different
moment, and recovers differently — SEC-10 requires a **re-check with a one-tap OS-settings
route** here, where onboarding requires a pre-prompt. Merging them would tie a lobby check to
a KYC decision.

**The Settings route appears only where Settings is the cause.** Offering it for a camera
held by another app wastes the one instruction the user was given.

### INT-04, and what the backend already has

`POST /sessions/join-token` exists, and its summary is literally *"Mint LiveKit token for ENP
or client **after lobby checks**"* — the backend already models the lobby-then-join sequence
this ticket builds. `JoinTicket` is transcribed from `JoinTokenPayloadSchema`, and its
`toString()` omits the token: whoever holds it can join a notarial session, and a log line is
not where that belongs (SEC-03).

**What is missing is the client side of INT-04** — no `livekit_client` is in the app, so even
with a valid token there is nothing to render a self-view, run an audio test, or join a room.
That is one dependency and a provider override, not a redesign.

### The annex draws the ready moment; the criteria are mostly the checks

`inapp_06-notary-ready.png` shows the celebration, the time, and one large "Join session" —
which is AC 3, exactly, and is built verbatim. AC 1, 2, 4 and 5 are readiness work the sheet
does not draw, placed **above** the join action so the user meets it before committing rather
than after.

---

## WN-050 — VID-2: the annex draws four controls where the criterion permits five

**Raised:** VID-2 · **Status:** PARTIAL — the session is built, the providers are not
**Severity:** S2 · **References:** FR-VID-04..10; SEC-06, SEC-08; SF-07, SF-18; TS-04;
INT-04, INT-05

### The control set

FR-VID-04 says controls are **"limited to mic / camera / speaker / leave / help"** — five,
and the phrasing makes it a closed list. Annex A-2 screen 7 draws **four**: Mute, Camera,
Chat, End.

Two of the differences reconcile and one does not:

* **"Chat" is "help".** FND-4's support channel *is* chat, and SF-27 requires it on every
  screen. The annex's label and the criterion's word describe the same control.
* **"End" is "leave".** Same control, the sheet's word.
* **"Speaker" is absent from the sheet.** The criterion requires it, and it is the one a
  senior user in a noisy room needs most — a call they can see but not hear is a call they
  will leave.

Built to the criterion's five, with the annex's labels where it supplies them. The enum is
the enforcement: "limited to" means a sixth control cannot appear without editing a list
whose comment says why it is closed.

**For DSG-1:** confirm that Chat is the support affordance, and confirm the speaker control.

### The label is part of the target, and was not at first

Each control was an `IconButton` with a label beneath it. The icon was tappable; **the label
was not** — so a user who aimed at the word got nothing, on the screen where a mis-tap ends
a legal proceeding. A test caught it. The whole block is now one target, and the five share
the width so a longer translation wraps instead of pushing its neighbour off the screen.

### The two directions of a disconnect need different words

FR-VID-07 and the DoD both insist on both directions, and the reason is concrete: a user
told "reconnecting" when it was the **notary** who dropped will start restarting their
router, and may leave the session to do it. So whose connection dropped is part of the
state, the notary's case shows no attempt counter (nothing is being retried on this side),
and every interrupted phase stays rejoinable.

"Your appointment is safe" appears in both. It is the sentence that stops the user closing
the app — which is what actually loses a session that would otherwise have recovered.

### One seam refuses and its neighbour does not, deliberately

`RecordingDisclosureRecorder` **refuses**; `WakeLock` **silently does nothing**. The
difference is the consequence of the gap:

* A missing wake lock degrades a session — the screen dims. Taking down a notarial act over
  it would be the cure being worse than the disease.
* A consent that was never recorded looks identical to one that was. If it cannot be
  stored, the app must not proceed as though it had been (SEC-08).

### Outstanding

* **INT-04** — no `livekit_client`: no video, no self-view, no audio. The layout takes the
  video as a widget, so wiring the SDK changes one parameter.
* **INT-05** — no Socket.IO `/events` client. `SessionEvents` refuses rather than polling:
  polling would show a notary who left two minutes ago, which in a legal proceeding is worse
  than showing nothing.
* **The document-ready window** (FR-VID-10) — Client-owned, like ONB-10's review window and
  REQ-1's on-demand wait. Omitted entirely until supplied; a test names the words a guess
  would use and asserts them absent.
* **The recording disclosure wording** — Developer-authored. The exact regulatory text is
  DES-32's and belongs to the Client; what is written says who keeps the recording and who
  owns it, because that is what a person actually wants to know.

**TS-04 is satisfied** against GOV-1's proposed decision — the session is exempt from the
portrait lock, and a test renders it at a landscape surface and asserts all five controls
survive with no overflow.

---

## WN-051 — NOT-1: push must be data-only, or FR-NOT-06 cannot be honoured

**Raised:** 2026-08-28 · **Ticket:** NOT-1 · **Refs:** FR-NOT-06, SEC-05, INT-08, R-03

FCM and APNs will render a `notification` block themselves. If the server sends one, the OS
draws the sender's title and body on the lock screen of a phone lying on a table, and the
app is never consulted. FR-NOT-06 forbids sensitive document content there. **The app cannot
redact text it never sees.**

So the contract NOT-1 submits to the Client backend team requires **data-only** messages
(`data` payload, no `notification` block; `content-available` on APNs). The app composes what
is displayed, which is the only arrangement in which `PushPayload.lockScreen()` can be
honoured. A test asserts the redacted pair contains none of the document name, the counter-
party, the notary or the word "Notarized".

The payload's route field carries a **registry route name**, not a URL or a path. A path
arriving over the network is a path an attacker chooses; a name is looked up in NAV-1's
`RouteRegistry` and anything unpublished resolves to nothing. Tested with
`https://evil.example.com/steal`, a bare `/documents` and an unknown name.

### The gap, re-verified at NOT-1's build window rather than assumed

Zero occurrences of `fcm`, `apns`, `firebase` or `device_token` anywhere in
`apps/backend/src`, `packages/contracts/src` or `packages/db/src/schema.ts`. No device-token
table. No `FCM_*`/`APNS_*` configuration. R-03 stands exactly as written.

**What does exist, and is worth separating from it:** `EventsService.emitToUser` — a Socket.IO
fan-out to "every tab where the target user has an authenticated connection", with a
`emitToUserScoped` variant that rejects cross-user emits. That is a real transport for the
*in-app, foreground* half of NOT-1, and it means the two halves of this ticket are blocked for
different reasons: push has no infrastructure at all, while in-app delivery has a server but
no client (INT-05, already recorded at VID-2). Collapsing both into "push is a backend gap"
would hide the fact that one of them is nearly reachable.

### What was built anyway

Everything that does not need the transport: the permission policy, the delivery rules,
the notification centre, the token lifecycle including de-registration, the deep-link
resolution and all three delivery states. `UnavailablePushRegistrar` **refuses** rather than
returning a fake token — a no-op registrar would have every caller believe the device is
registered, and the failure would surface months later as "I never got the notification".

---

## WN-052 — NOT-1: "Mark all as read" is hidden when there is nothing unread

**Raised:** 2026-08-28 · **Ticket:** NOT-1 · **Refs:** FR-NOT-04, Annex A-2 screen 11, SF-26

Annex A-2 screen 11 draws "Mark all as read" unconditionally. The build shows it only when
`unreadCount > 0`.

A control that provably does nothing is worse than an absent one: the user taps it, nothing
changes, and the reasonable conclusion is that the app is broken. The alternative — rendering
it disabled — would need a disabled reason under SF-08, and the only honest reason is "there
is nothing to mark", which is a sentence about the absence of work rather than about the
control.

Recorded rather than resolved unilaterally: if the Client prefers the control always visible,
it is a one-line change and this note is the record of why it is not the default.

Two further points where the annex is drawn one way and built another, both in the same
direction — adding a channel, never removing one:

* **Read state.** The annex distinguishes read from unread by a dot and a background tint.
  The build keeps both and adds the word: every row's semantic label begins "Unread" or
  "Read". A dot is a shape and therefore satisfies SF-07 on its own; neither a dot nor a tint
  reaches a screen reader, which would otherwise announce two identical-sounding rows, one of
  which the user has already dealt with.
* **Timestamps.** The annex shows `10:48 AM` on today's rows and `Aug 26, 10:43 AM` on
  earlier ones. Built as drawn, and the rule is now explicit in `AppNotification.stampFor`:
  a bare time on a three-day-old message reads as "just now".

### Found by the 200% pass, not by looking at it

The heading and "Mark all as read" share a row. At 200% font scale that row overflowed by
29 pixels — the button was unconstrained beside an `Expanded` heading. Fixed by making the
action `Flexible` so its label wraps (SF-03).

---

## WN-053 — A Developer-raised item took an Annex E number, and overwrote one

**Raised:** 2026-08-28 · **Ticket:** NOT-1 (correcting HRD-1) · **Refs:** Annex E, D-20

HRD-1 logged the TLS-certificate-pins question in `open-items.md` as **#21**. Annex E already
has a #21 — *Evaluation criteria weights*. The register then held twenty-six rows with two
different items claiming the same number, and `TC-GOV-1-07` (which asserts exactly the
twenty-five Annex E items) had been failing ever since. It was not caught earlier because
`pnpm gov:test` is not part of the mobile `verify` chain.

**Corrected here:** Annex E's twenty-five numbers are the Client's. Items the Developer raises
during build now live in their own `## Developer-raised items` table with `DEV-` numbers, and
every reference to "open item #21" across the security docs, the risk register, the RTM,
`main.dart`, `app_config.dart` and `certificate_pinning.dart` now reads `DEV-01`. NOT-1's own
push-configuration item is logged as `DEV-02` rather than being appended as a twenty-sixth
Annex E row.

**The general lesson, which is why this is written down rather than quietly fixed:** a
register whose numbering is shared between two owners will be renumbered by whoever writes
last. Separating the namespaces costs one table and removes the failure mode entirely.

`pnpm gov:test` should join the pre-commit chain so this class of drift fails at the
keystroke rather than at a review. Noted for OPS-1, which owns the maintenance tooling.

---

## WN-054 — DEL-1: `isValid: false` means two different things, and one of them is harmless

**Raised:** 2026-08-28 · **Ticket:** DEL-1 · **Refs:** FR-DEL-04, INT-07, SF-26, R-03

`POST /verify/document` returns `isValid: false` for **both** of these:

* the registry has no record matching the code, or the file has changed since it was sealed
* DocOnChain could not be reached, our service token expired, or the request was malformed

The first is a verdict on the user's document. The second is a verdict on us. A client that
reads `isValid` alone tells a person whose notarized deed is perfectly good that it **failed
verification**, because a third party was down — and that person has no way to tell we got it
wrong. On this screen, of all screens, that is not a cosmetic defect.

**So the mapping keys off `verificationStatus`, never `isValid`,** and collapses the seven
statuses the backend can emit into three outcomes a person can act on:

| Server status | Outcome shown | Why |
|---|---|---|
| `verified` | **Confirmed notarized** | the registry confirms the act |
| `not_found`, `not_verified`, `failed` | **Does not match the registry** | the registry has a view and it is negative |
| `unavailable`, `invalid_request`, `unauthorized` | **We couldn't check just now** | ours, not theirs — `unauthorized` is *our* DocOnChain credential |
| anything unrecognised | **We couldn't check just now** | a vocabulary gap in the client is not evidence about a document |

The statuses were transcribed from `doconchain-adapter.service.ts`, not guessed. The
unrecognised-status default is the load-bearing one: a client that has not been updated must
never conclude "your document is not real" from a word it has not seen before.

The copy for the third outcome says out loud that the document is not implicated — *"This
doesn't mean anything is wrong with your document"* — because that is precisely the
conclusion a worried person draws from silence.

### `POST /verify/document` is genuinely reachable — `R-01` does not block it

The controller carries `@AllowAnonymous()` and the contract declares `security: []`. No
session cookie is involved, so this is the **second real client in the app**, after AUTH-3's
password reset — and the one that matters most here, because FR-DEL-04's whole promise is
that the reference *can be checked*. A refusing seam would have made the promise unkeepable.

Two consequences worth stating: the route is **rate-limited per IP** (429 with a retry
window), so every transport failure — including throttling — maps to *could not check*, never
to a negative verdict; and a user who taps twice in quick succession must not be told their
deed is fraudulent because they were impatient.

### What is still blocked

Downloading the sealed PDF **is** `R-01`: `notarizedFileObjectId` streams from an
authenticated route. The downloader refuses rather than writing a placeholder — a zero-byte
"notarized document" on a phone is worse than none, because it is the one someone would take
to a bank. Sharing needs a downloaded file, so it follows. The **verification code copies
today**, which is what makes the screen useful in the meantime, and the copy names email
delivery — which FR-DEL-01 already requires of the server — as the route that remains.

**`documentPassword` is deliberately absent from the model.** The server holds it; it opens
the sealed PDF itself and is not the verification code. A field that could carry it onto a
shareable surface is a field that eventually will.

---

## WN-055 — DEL-1: the signing branch of a shared surface, named rather than drawn

**Raised:** 2026-08-28 · **Ticket:** DEL-1 · **Refs:** FR-SGN-01, Annex E open item #24, R-05

DEL-1's Dependencies line names SGN-1, because "signed-document delivery shares this
surface". SGN-1 is BLOCKED on open item #24 — whether intent (b) is a distinct e-signature
service or a Module D wizard variant — and FR-SGN-01 forbids assuming either.

The shared surface is built. The signing branch of it is **named and not drawn**: an optional
notice states that signed documents will arrive on this screen and that what it shows depends
on the service chosen. A test asserts the copy promises nothing beyond that.

This is the same treatment as `WN-047`'s holding screen and for the same reason: the honest
artefact of a blocked decision is a visible placeholder that says what is missing, not a
guessed implementation that has to be found and removed later.

---

## WN-056 — NAV-1's registry cannot say "inside a tab, but not its root"

**Raised:** 2026-08-28 · **Ticket:** DEL-1 · **Refs:** FR-NAV-02, FR-NAV-07, FR-NOT-03

The notarized-document view reads like a Documents screen: the user reaches it from the
document list, returns to the list from it, and NOT-1 deep-links to it. It should plausibly
show the Documents tab as selected.

The registry cannot express that. `destination` means *"this route is that tab's landing
route"* — NAV-1 asserts exactly one route per destination, and a second claimant fails that
test — and `QAppShell` draws **no bar at all** for an in-shell route whose destination is
null (`if (current == null) return child`). So the two available answers are "be the tab root"
(false) or "claim the shell and render without one" (a claim contradicted by what draws).

DEL-1 takes the third: the view is **full-screen with its own back control**, like payment,
signing and the notarial session. FND-4's support affordance still reaches it — `SupportScope`
sits above the Navigator, which is how every other full-screen route is covered.

**Recorded because SET-1 and SUP-1 will want the same thing.** If two more screens need it,
the fix is a `NavDestination? selects` field distinct from `destination`, plus a shell that
draws the bar for a selects-only route. That is a NAV-1 change and not DEL-1's to make
unilaterally — one screen is a workaround, three is a missing concept.

---

## WN-057 — SET-1: the profile card has no name to show, and does not invent one

**Raised:** 2026-08-28 · **Ticket:** SET-1 · **Refs:** FR-SET-01, R-01, `WN-048`

The proposed settings design draws a profile card with a name, an email and a "Verified"
badge. The app can supply exactly one of the three.

`Session` carries an opaque `accountReference` and no name or email — AUTH-1's deliberate
design, already recorded at `WN-048` when INV-1 needed an email to compare against. And
`GET /profile/me` is cookie-authenticated, so `R-01` blocks it: a native client cannot hold
the cookie those routes authenticate by.

**So the card shows the verification state, which the app genuinely knows** (from ONB-11's
resume record, the same source Home uses), and falls back to a neutral heading for the name.
A test asserts the words *User*, *Guest*, *Unknown* and *null* never reach the screen.

A placeholder name is worse than none on this particular card, because a settings screen is
where a person checks *which account they are signed in to* — and "User" answers that
question wrongly rather than not at all.

Verification state carries words as well as an icon (SF-07), and when it is absent the card
offers the way forward rather than only stating the lack (FR-NAV-05).

---

## WN-058 — SET-1: the data-subject rights exist; the endpoints do not

**Raised:** 2026-08-28 · **Ticket:** SET-1 · **Refs:** FR-SET-04, SEC-12, RA 10173, Sec. 3.5

Two gaps, different in kind, and reporting them as one "backend gap" would hide the second.

**1. No data-subject-rights routes exist at all.** Searching `packages/contracts/src` and
`apps/backend/src` for a data-copy or account-deletion route returns `/admin/users/soft-delete`
— a staff action performed *on* a user — and `/compliance/exports`, which belongs to the
compliance-audit module. Neither is a person exercising a right over their own data. Using
either would be the app pretending to a capability it does not have.

**2. Consent is one timestamp, not a set of records.** `user.termsAcceptedAt` is a single
nullable column covering "Terms & Conditions / Data Privacy Act consent" together. There is
no consent table. So "view your consents" has nothing granular to show, and "withdraw one"
has nothing granular to withdraw. This is worth stating separately because SEC-08 and ONB-7
are written as though per-purpose consent records exist, and a reader of those documents
would reasonably assume they do.

### What was built

Every right is **listed**, with its plain consequence statement, whether or not the transport
exists. The right exists under RA 10173 regardless of whether our button does, and hiding it
would be the app deciding the user has fewer rights than they have. The controls carry SF-08
reasons, and the screen names the support channel — which takes the request today and can
issue the receipt — rather than leaving the user with a dead end (SF-26).

`UnavailableDataRightsClient` **throws** rather than returning an empty consent list. An empty
list renders as *"you have agreed to nothing"*, which is false, and is exactly the reassuring
lie a privacy screen must never tell.

The consequence copy denies the two things a person would wrongly assume about erasure — that
their already-notarized deeds stop being valid, and that everything disappears despite the
notarial record the law requires be kept — and states that a copy request deletes nothing.
Only erasure is confirmed: putting a dialog in front of all four would teach the user to
dismiss the one that matters (SF-24).

**The receipt is a reference, not a boolean.** FR-SET-04 asks for a "confirmed submission
receipt", and "we got it" with nothing to quote is an animation. `DataRightReceipt.fromJson`
returns null for a blank reference, so a receipt without one cannot be displayed.

Logged as Developer-raised open item **DEV-03**.

---

## WN-059 — SET-1: the proposed settings design implies a different navigation bar

**Raised:** 2026-08-28 · **Ticket:** SET-1 · **Refs:** DES-01, DES-02, FR-NAV-02, Annex A-2, Annex E #25

`mock_settings.png` is a **proposed** design, and its own screen reference says so — "extends
the approved language; for DSG-1 Client approval". Two things in it go further than an
extension:

* it draws a **five-item navigation bar** — Home, Documents, **Notarize** (a centre action
  button), **Alerts**, **Profile**
* Annex A-2's binding bar is **four** — Home, Documents, Notifications, Help

That is not an extension of the approved language; it renames two destinations, adds a fifth
and adds a floating action. Annex A-2 is binding under DES-01, so the build follows it and
the difference is raised rather than resolved.

**Consequence for this ticket:** with no Profile tab, Settings needs an entry point. It is a
header control on Home — the least invasive place that reaches Settings from the app's home
screen — and Settings and its three sub-screens are full-screen routes for the reason
`WN-056` gives. If the Client approves the proposed bar, the entry point moves and nothing
else changes.

Related but distinct: Annex E open item **#25** asks whether pending-invitation items get
their own destination. That question and this one are now the same decision — *what are the
navigation destinations?* — and answering #25 without also answering this would leave the bar
half-decided. Recommended they be taken together at DSG-1 review.

---

## WN-060 — SUP-1: help ships in the binary, because a cache is empty the first time

**Raised:** 2026-08-28 · **Ticket:** SUP-1 · **Refs:** FR-SUP-04, FR-SUP-07, NFR-OFF-04, DES-32

FR-SUP-07 requires *"previously retrieved help content remains viewable"* offline, and the
ticket puts "offline caching" in scope. Built as a cache alone, that criterion is satisfied
**from the second time onwards**. The first time a person needs help with no signal — which
is exactly when people reach for help — the cache is empty and the screen is blank.

So the help copy is authored in the LOC-1 catalogue and **ships in the binary**. Help reads
offline always, including on a first launch on a phone that has never had signal.
`HelpContentSource` overlays server-supplied copy on top when it can be fetched, and
`HelpOverlayCache` keeps the last overlay so it survives going offline — but the overlay can
only *replace* an entry, never remove one. A partial overlay entry is dropped rather than
half-rendered: a heading with nothing under it is worse than falling back to the bundled
text.

The cost is that changing a sentence needs a release. That is already true of every other
string in the app under LOC-1, and DSG-1's Copy Deck is a release-time artefact anyway.

The overlay cache is in plain storage, not the vault: help copy is public content that says
nothing about the person reading it, and putting it in SEC-05's encrypted store would blur
the line the storage audit relies on.

---

## WN-061 — SUP-1: the SF-15 readability report, and what it cannot tell you

**Raised:** 2026-08-28 · **Ticket:** SUP-1 · **Refs:** SF-15, DES-32

SUP-1's third criterion says *"given the readability report, when run over help content,
then Grade 5–6 level is met"*. The criterion names a report, so one was built rather than
the level being left to judgement: `scripts/mobile/readability-gate.mjs` computes
**Flesch–Kincaid Grade Level** over every `help*` string and fails above **Grade 6.5** — the
top of SF-15's band plus half a grade of noise inherent in a syllable heuristic.

Current state: **23 passages graded, average Grade 3.7, worst Grade 5.9.**

### Two honest limits, stated rather than buried

**It measures two things only** — sentence length and syllable count. It cannot tell whether
"jurat" was explained, and it will happily pass a short sentence made of jargon. That is why
DES-32 still routes the copy through the Client-approved Copy Deck and why this gate is a
floor, not a verdict. What it *is* good at is catching the thing that actually happens in
practice: a well-meaning sentence that grows two subordinate clauses during review.

**It is nonsense on a label.** "Settings" scores Grade 8.4 — one three-syllable word divided
by a notional sentence count of one — and "Is online notarization legal?" scores 15.5.
Neither number says anything about readability. Headings and button labels are therefore
excluded, and the exclusion is a **word count** (20 words) rather than a hand-maintained skip
list, because a skip list is a place to hide a sentence that failed. The count of excluded
entries is printed on every run, so the exclusion is visible rather than silent.

---

## WN-062 — SUP-1: help coverage is now audited in both directions

**Raised:** 2026-08-28 · **Ticket:** SUP-1 · **Refs:** FR-SUP-04, FR-NAV-07, AC-F-06

The ticket's technical note asks that help entries be keyed to *"the same registry FND-4's
inventory audit uses — coverage then becomes checkable rather than assumed"*. They are, and
`support-coverage.mjs` now performs that check as part of the existing AC-F-06 audit.

It runs **both ways**:

* a registry `helpTopic` with no `HelpEntry` and no filed exemption fails the gate — the
  DoD's *"every screen has a mapped help entry or a filed exemption"*
* an entry no route points at also fails — **dead help**, which drifts just as quietly as
  missing help and is harder to notice, because nothing looks broken

Current state: **18 topics, all mapped, 0 exempt, 0 orphaned.** The exemption mechanism
exists and is deliberately empty: an exemption would appear in the map with its reason, in a
diff, rather than a topic quietly falling through.

Copy authoring remains DSG-1's and the Copy Deck's (DES-32) — the ticket puts it out of
scope. What ships is Developer-authored at Grade 5–6 so the framework, the audit and the
readability report are all exercised against real content rather than lorem ipsum.

---

## WN-063 — OPS-1: two of the three switches already exist and are public

**Raised:** 2026-08-28 · **Ticket:** OPS-1 · **Refs:** FR-GEN-10, NFR-REL-02, NFR-REL-05, INT-05

OPS-1 reads as three remote-config questions. The backend already answers two of them, on
public routes, and this was worth checking before writing a config client from scratch.

| Question | Route | State |
|---|---|---|
| Is the platform under maintenance? | `GET /maintenance/status` | **Exists, `@AllowAnonymous()`, implemented** |
| Is a risk-bearing feature switched off? | `GET /platform-modules/{notarize,payments,appointments,…}` | **Exists, public GETs, super-admin toggles** |
| What is the minimum app version? | — | **No route** |

`R-01` reaches none of them, so OPS-1 ships a **real** `HttpRemoteConfigClient` — the fourth
genuinely reachable client in the app, after AUTH-3's password reset, DEL-1's verifier and
now this. A super-admin can pause notarization or payments today and this app honours it
without a store release, which is precisely NFR-REL-05's requirement.

### The flag mapping, and the one approximation in it

Five platform modules exist; three concern this app. `commission-applications` and
`token-purchase` are ENP- and warehouse-side and are **absent from the enum** rather than
carried as dead entries.

The ticket names *video* as a risk-bearing feature and there is no LiveKit flag. The nearest
honest switch is `appointments`: with bookings off there is no session to join, so it is the
switch that actually stops sessions happening. Mapped that way and recorded here rather than
inventing a `video` flag that nothing on the server can set — a flag no operator can toggle
is a control panel with a painted-on button.

### The gap: no minimum version

Nothing publishes one. `minimumVersion` therefore stays null and `UpdateRequirement` never
becomes `forced` in production. The screen, the version comparison and the store-failure
fallback are all built and tested against injected values, so answering the gap is a
one-field change. Logged as Developer-raised item **DEV-04**.

The version comparison **allows an unparseable version to run**. Refusing because we could
not read our own version string would turn a formatting mistake into a total outage for
every user at once — the opposite of what a safety mechanism is for.

`storeOpener` reports that it could not open, because no store URL exists to open: the
application ID is unfixed while access item A-13 is open (`WN-006`), and a guessed listing
URL would send a locked-out user to a 404 or, worse, to somebody else's app. The screen's
fallback names two other ways forward, and appears only **after** a real failure — telling
every user the button might not work is how a working button stops being trusted.

### Failing open, deliberately, in three places

* a **flag** that could not be read is treated as on — failing closed would let one
  unreachable endpoint disable a working feature for everyone
* a **config fetch** that fails falls back to last-known-good, and to permissive when there
  is none, because locking users out over our own network error is an outage we caused
* an **unparseable version** runs

The one thing that does *not* fail open is the maintenance switch itself: if it cannot be
read, the previous state stands rather than being taken as "all clear".

INT-05's realtime maintenance banner still has no Socket.IO client (recorded at VID-2). The
polled status is the working half; the banner is the gap.

---

## WN-064 — Two audits caught their own author, which is the point of having them

**Raised:** 2026-08-28 · **Ticket:** OPS-1 · **Refs:** SEC-02, AC-F-06, NFR-REL-03

Two gates fired on OPS-1's first draft. Both were right, and both are worth recording
because the failure modes generalise.

**1. The storage audit caught a reflex.** `operational_gate.dart` reached for
`FlutterSecureStorage` out of habit — while its own comment said the cache "holds no
personal data". A maintenance flag and three feature booleans identify nobody, and SEC-02's
argument is that the vault stays auditable only while it has few doors. The fix was not to
declare a ninth door but to stop using the vault: a new `PreferencesKeyValueStore`
implements the same interface, so the choice of drawer is now a visible one-line decision at
the provider rather than an assumption baked into the store.

**2. The support-coverage audit reported its wrapper missing when it was right there.**
`isWrapperMounted` searched a 400-character window after `builder:` for `SupportScope(`. The
window exists so a mention far away cannot satisfy the check — but measured against **raw
source**, the four-line comment OPS-1 added inside the builder pushed the real mount past
it. A comment must never move a structural check, so the detector now strips comments first.
A regression test asserts both halves: a commented builder passes, and a genuinely absent
wrapper still fails.

The second one is the more instructive. A gate that fails when the code is correct trains
people to widen its threshold, and the third time that happens the gate no longer holds
anything. Fixing what it measures, rather than how much of it it looks at, is what keeps it
worth having.

Separately, an OPS-1 test found a **real defect shared with NOT-1**: both parsers wrote
`e as String?` over a decoded JSON list, which throws on a number. One malformed entry would
have taken the whole value down — for NOT-1 that meant silently reverting a user's
notification preferences. Both now use `whereType<String>()`, and both have a test feeding
the parser an int.

---

## WN-065 — QA-1 and QA-2: the pack found a missing screen, the report found an unmeasured claim

**Raised:** 2026-08-28 · **Tickets:** QA-1, QA-2 · **Refs:** DES-01, DES-03, D-11, D-12, AC-A-01..13

TICKETS.md §6 says the twelve delivery-process tickets' full text "lives in the engagement
backlog", which is not in this repository. Two of them are nonetheless unambiguous from their
one-line definitions and their D-numbers, and both were deliverable from artefacts that
already existed. `docs/governance/appendix-delivery-tickets-status.md` assesses all twelve.

### QA-1 found a screen that was built and never captured

The D-11 pack pairs all 23 approved Annex A / A-2 screens with the three-scale evidence their
owning ticket wrote. On its first run it failed: **Annex A-2 screen 8, Review and sign, had
no evidence at any scale.** The screen exists, is wired and is tested for behaviour — VID-2
drives its signature pad and its "sign later" path — and no snapshot test ever captured it.
Nothing else would have noticed: the ticket passed, the evidence gate counts images without
knowing which screens are owed one, and the annex sat in a folder.

That is the whole argument for making the pack a **gate** rather than a document. A pack
generated on demand is generated once, at the end, when the gap it would have found is
expensive.

The mapping from annex file to evidence file is **declared, not inferred**. Nothing in
`inapp_09-completed.png` or `del-1/completed@100.png` says they are the same screen. Inferring
it would pair the wrong images and show a reviewer a match that was never checked — worse
than no pack, because it manufactures confidence.

And the pack states its own limit: it establishes that a screen was built, rendered and
captured at three scales. It does **not** establish visual equivalence, because no image
comparison is performed and seven screens diverge from their annex deliberately.

### QA-2 closed a criterion by measuring it

`SnapshotHarness` asserted five accessibility guidelines: labelled tap targets, focus order,
Android and iOS target sizes, and neighbour spacing. It did **not** assert
`textContrastGuideline`. So AC-A-02 — *"100% of screens pass WCAG 2.1 AA contrast; the
contrast report shows no failures"* — was a claim nothing in the build measured.

Added, and **every existing screen passed on the first run.** The FND-1 palette was already
conformant. What was missing was the measurement, and an unmeasured claim is the one that
fails at audit rather than in development.

### What the report refuses to say

Three of thirteen criteria need a person, a handset or the Client, and the generator prints
them on **every run** so "the accessibility report is green" can never be said without the
exceptions being said too:

* **AC-A-05** — no automated check establishes that a screen reader's *narration* makes sense
  end to end, only that the tree is labelled and ordered.
* **AC-A-06** — bold text and high contrast are OS settings a widget test cannot set.
* **AC-A-11** — acceptance is the Client's, and submission needs open item #2's focal person.

Three more are marked **partial** with the gap stated: AC-A-01 does not render the 125 % and
175 % text-size steps separately; AC-A-03 has a per-screen argument that colour is never the
only channel rather than a greyscale render; AC-A-07 grades help content but not the wider
Copy Deck.

Showing any of those green would be a claim that a VoiceOver walkthrough happened when none
did. The RTM's AC-A rows are now generated from the same source as the report, so the matrix
and the report cannot drift apart.

---

## WN-066 — The Appendix §6 tickets: what was deliverable, and why the rest is not

**Raised:** 2026-08-28 · **Tickets:** QA-1, QA-2, QA-5, REL-2, OBS-2, HRD-2, CLO-1 · **Refs:** TICKETS.md §6

TICKETS.md §6 lists twelve delivery-process tickets whose full text "lives in the engagement
backlog", which is not in this repository. Working from their one-line definitions and their
D-numbers, seven had a part that could be built now, and building those parts early rather
than at closeout is the point of this note.

**The pattern in all seven is the same:** the deliverable is a document, documents rot, and a
document generated from the repository does not. Each is regenerated on every `verify` and
each **fails the build** on the specific way it could become false:

| Ticket | Artefact | What makes it fail |
|---|---|---|
| QA-1 | D-11 conformance pack | an approved screen with no evidence |
| QA-2 | D-12 accessibility report | a non-automated criterion with no stated gap |
| QA-5 | D-09 test plan | a cited test that exists nowhere |
| REL-2 | D-16 privacy declaration | a declared data drawer no longer in the source |
| OBS-2 | OBJ-03 funnel spec | a stage naming an event the app cannot emit |
| HRD-2 | D-13 MASVS closure | a closed finding whose control has gone |
| CLO-1 | D-17 handover index | a gate in the chain the index does not describe |

Each of those checks found something on its first run. QA-1 found an approved screen built
and never captured. QA-2 found AC-A-02 unmeasured — the harness asserted five accessibility
guidelines and not contrast. QA-5 found its own corpus walk collecting only `.dart`. REL-2
found its drift check searching the wrong files. HRD-2 found two closed findings "reopened"
by their own fix notes. CLO-1 found the index omitting itself.

That six of seven found a real defect immediately is the argument for generating these
artefacts rather than writing them. A document written by hand would have contained the same
mistakes and reported success.

### The five that could not be built, and what each needs

* **DSG-1** — a design workstream. Held on Annex E #24 for the signing screens and on Client
  approval for every proposed screen. Four proposed designs have been built against, each
  divergence recorded.
* **QA-3** — ≥ 8 unassisted participants aged 60+. Recruitment is Client-owned; compensation
  is Annex E #18.
* **QA-4** — Section 5.3 performance on the device matrix, Annex E **#4**, overdue at M0. No
  performance number here is measured on a handset.
* **REL-2's submission half** — the Apple and Google accounts (access item A-13).
* **OBS-2's vendor wiring** — a vendor.

**None of these is a Developer task waiting to be done.** Each needs a person, a device, a
credential or a decision that is somebody else's to make, and each is logged with an owner in
`open-items.md` and `risk-register.md`. `docs/governance/appendix-delivery-tickets-status.md`
holds the per-ticket assessment.

### One thing worth carrying forward

Three times now a gate has fired on correct code because a comment matched what the gate was
looking for — support-coverage's builder window, HRD-2's `PersistCookieJar` fix note, and the
Android manifest's cleartext note. Every time, the fix was to strip comments before searching,
never to loosen the search. A gate that fails on correct code trains people to widen its
threshold, and the third time that happens it holds nothing. Any new source-scanning check in
this repository should strip comments as its first step.

---

## WN-067 — WIR-1: the first route wired from the backend reuse audit

**Raised:** 2026-08-28 · **Ticket:** WIR-1 · **Refs:** FR-REQ-03, FR-REQ-04, FR-REQ-05, NFR-OFF-04

The first of the utilisation tickets, and the one that needed nothing from anyone.
`GET /appointments/directory` carries `@AllowAnonymous()` on its handler, so `R-01` does not
reach it — the fourth genuinely reachable route in the app, after AUTH-3's password reset,
DEL-1's document verifier and OPS-1's config client.

**REQ-1 had already done most of this.** `NotaryOption` was transcribed from
`NotaryDirectoryEntrySchema` when REQ-1 was built, and the selection UI, the fee rendering
and the automatic-assignment fallback all existed. What was missing was the client that
fetches. The route supplied an empty list, so **the fallback was the only state a user ever
saw** — the notary step has been showing "a commissioned notary will be assigned to you"
since REQ-1 landed, not because the directory was empty but because nobody had asked it.

That is worth recording as a pattern: a screen built against a seam that returns empty is a
screen whose *other* states have never been seen. It looked finished and was half-rendered.

### What this ticket found

**REQ-1's notary list had never been rendered with notaries in it.** The snapshot tests all
ran with an empty directory, so they exercised the fallback and not the list. Rendering two
real cards through the harness raised a layout assertion immediately — traced not to the
cards but to the harness chrome: a page-level wizard step needs `PumpChrome.page`, and the
default component chrome gives no `Scaffold`. REQ-1's own snapshots use the page chrome; this
ticket's first draft did not.

The defect was in the test, not the screen. But it was only findable because something
finally rendered the list, which is the argument for wiring a real client rather than leaving
a plausible empty seam in place.

### Decisions worth stating

**Filtering is asked of the server.** The route takes `notarizationType` and `sessionMode` as
query parameters. A client that fetched everything and filtered locally would download a
national directory to show five rows, and would silently disagree with the server the first
time the filter semantics changed.

**A row missing its fee is dropped, not rendered blank.** On a screen whose entire purpose is
letting someone compare notaries by price, a missing price is worse than a missing notary.

**The cache is keyed per act.** One shared key would show a user the notaries for the act they
chose last time — a wrong list that looks exactly like a right one.

**The cache is in plain preferences, not the vault.** A public directory of commissioned
notaries says nothing about the person holding the phone, and SEC-02's audit stays meaningful
only while the vault has few doors. `PreferencesKeyValueStore` — added at OPS-1 for the same
reason — made this a one-line choice at the provider rather than a habit.

**The staleness notice is DOC-2's, not a second one.** Same copy, same relative-time helper.
Two staleness vocabularies is how one of them ends up saying something different from the
other, and a user who has seen the documents list should meet the same sentence here.

**A failed fetch is never an error the user sees.** The step has a designed state for an empty
directory, so a network failure degrades to the cached list and then to that state. At no
point does a user meet a spinner that never resolves or a dialog about a directory they did
not ask to see.

---

## WN-068 — WIR-2: "check your connection" was advice for a fault that was ours

**Raised:** 2026-08-28 · **Ticket:** WIR-2 · **Refs:** NFR-OFF-01, FR-GEN-05, SF-26

FND-6's `ConnectivityProbe` returned a **boolean**, so the app had one word for two
situations: the device has no signal, and the service is not answering. Both produced *"No
connection right now"* — which for the second is wrong advice. It sends a user to restart a
router that is working perfectly, and it is the kind of wrong advice that becomes a support
call about a fault the user cannot fix.

`GET /health/ready` carries `@AllowAnonymous()`, so `R-01` does not reach it. It is also the
**right** route to ask: a readiness endpoint is designed to be called often and cheaply,
where inferring health from a feature request costs a database query to answer a question
nobody asked.

### The order of the two checks is the design

DNS first, health second. A name that resolves says the *device* has a connection; only then
is a failing health check the service's fault. Asking the health route first would report a
service outage to every user on a train in a tunnel. A test asserts the health route is
**not called at all** when the device is offline.

### Why the interface changed rather than gaining a second probe

`Reachability` has three values because there are three situations, and it is returned as a
value rather than a `bool` so a probe **cannot** express "reachable" and "the service is up"
with the same token — which is exactly how this distinction was lost before it existed.

`probe()` is **required**, not defaulted. A default that quietly collapsed the two outages
would let an implementation claim a precision it does not have. `DnsConnectivityProbe` now
says so explicitly: DNS cannot see service health, so it never reports
`serviceUnavailable` — it says only what it knows.

`ConnectivityStatus.isOffline` now means *"cannot reach the service, for any reason"*. All
36 existing consumers gate behaviour on that question and needed no change; only the copy
wants the reason, and it reads `isServiceOutage`.

### Two things the change surfaced

**Seven test doubles had to state what they can distinguish.** That is the interface working:
each now says it stands in for a device-level probe and answers with the two states such a
probe can genuinely tell apart.

**The probe must not force the HTTP client into existence at app start.** The first draft
held a `Dio` instance, which made a test that merely renders the app fail on a provider it
never uses. A probe only ever runs *after* a request has failed, by which time the client
certainly exists — so the lookup is deferred (`Dio Function()`) and the shell keeps a
dependency it does not have at startup.

### And one about the harness

The first snapshot used `PumpChrome.page` and overflowed by 90px at the 3.1× guard rail. The
banner is a **component** — it sits at the top of a Column with the scrolling page below and
never fills a viewport. FND-6 snapshots it with component chrome for that reason. The defect
was in the test, and the guard rail was right to refuse the claim being made.

---

## WN-069 — `@AllowAnonymous()` answers a narrower question than it appears to

**Raised:** 2026-08-28 · **Ticket:** WIR-3 (correction) · **Refs:** backend reuse audit, Sec. 3.5

The backend reuse audit classified 37 handlers as reachable without a session by reading the
decorator on each. That method has exactly one blind spot, and WIR-3 fell into it.

`GET /maintenance/notices` carries `@AllowAnonymous()`. Its handler is:

```ts
const qlegal = readQlegal(context) ?? req.qlegalSessionContext ?? null
if (!qlegal?.userId) return []
```

**It does not reject an anonymous caller. It tells them nothing.** The route is "reachable"
and useless — which from a mobile client's point of view is worse than a 401, because a 401
is a signal and an empty array looks like an answer.

**The decorator answers "will this route reject me?", not "will it tell me anything?"**

### What was corrected

WIR-3 moved from Wave FREE to Wave UNLOCK, and now depends on BEN-1 and WIR-6. Its
Problem/context states the handler behaviour so the next reader does not have to rediscover
it, and its technical notes carry the general lesson.

### Every other Wave FREE route was re-checked for the same pattern

* **`searchDirectory`** (WIR-1, **already shipped**) — `ctx?.userId` affects only firm-scoped
  visibility; no gate, no early return. Sound.
* **`ticket.submit`** (WIR-4) — reads `input` only. Sound.
* **`resolveBookingInvite`** (WIR-5) — takes an *optional* session and does not bail without
  one. Sound.

Only WIR-3 shared the pattern. That is one wrong ticket out of five, found before it was
built rather than after.

### The rule for anything added later

A ticket may only sit in a no-dependency wave once **the handler body** has been read, not
just its decorator. The audit's route table now carries this correction inline, so the
distinction travels with the document rather than living only here.

---

## WN-070 — WIR-5: the server cannot say whether a link is wrong or expired

**Raised:** 2026-08-28 · **Ticket:** WIR-5 · **Refs:** FR-REQ-03, SF-26

`GET /appointments/booking-invite/resolve` throws one error for two situations:

```ts
if (!row?.expiresAt || row.expiresAt.getTime() < Date.now()) {
  throw new ORPCError("NOT_FOUND", { message: "Invalid or expired invite" })
}
```

An unknown token and an expired one are indistinguishable. WIR-5's criterion asks the app to
say *which*, and it **cannot** — so the copy states both possibilities honestly rather than
picking one: *"It may have run out, or it may never have been right."*

Guessing would be worse than vague. Telling someone their link expired when the notary
actually sent them the wrong one sends them back to wait for a replacement that already
arrived; telling them it was never right when it merely expired makes them doubt the notary.

**A machine-readable distinction would close this** — the same ask as AUTH-2's four
indistinguishable verify failures (`WN-038`) and DEL-1's `isValid` collapse (`WN-054`). Three
tickets have now needed the same thing, which is worth raising as a pattern rather than three
separate requests.

### Only `notFound` is a verdict on the link

A 500, a timeout or being offline are **ours**, and reporting them as a dead link would tell
a user their perfectly good link is broken. The third outcome — *"we couldn't check"* — denies
the wrong conclusion explicitly, the same shape DEL-1 uses for an unverifiable document.

A dead link gets **no retry**, because retrying a link the registry has rejected produces the
same answer more slowly. "Could not check" gets one, because that is the case where trying
again is the right thing to do.

### Deliberately not INV-1's invitation

`ResolvedBookingInvite` is a separate type from INV-1's `ResolvedInvitation`, and
`BookingInviteLink` parses `/book/` where `InvitationLink` parses `/invite/`. The two links
run in opposite directions — a notary inviting a client to *book*, versus a client inviting a
counterparty to *sign* (`WN-048`) — and sharing a type would be the first step to sharing a
screen. Tests assert each parser rejects the other's URL.

---

## WN-071 — `on QFailure catch` has never once matched, and AUTH-3 depended on it

**Raised:** 2026-08-28 · **Found by:** WIR-5 · **Refs:** FR-GEN-05, FR-AU-07, SF-22

FND-6's `ShellInterceptor` maps every protocol error to a `QFailure` — and then, because Dio
requires an exception to reject with, puts it **inside** a `DioException`:

```dart
handler.reject(_asFailure(err, failure));   // DioException(error: QFailure)
```

So a caller receives a `DioException`, not a `QFailure`. **`on QFailure catch` never
matches.** Verified directly rather than reasoned about: a probe test through the real
interceptor prints `CAUGHT TYPE: DioException · IS QFailure: false · INNER: QFailure`.

### What that broke

`HttpRecoveryClient` (AUTH-3) was written with `on QFailure catch` and used it to detect
throttling — a 429 carrying a `retryAfter`, which is the only thing distinguishing *"we are
busy, please wait"* from *"we are broken"*. **That branch had never executed.** Every
throttled password-reset request was reported to the user as a generic failure, and SF-22's
whole point is that a user who can wait is told to wait.

It shipped, passed review, and passed its tests — because the tests constructed a bare
`QFailure` and threw it, which is not what the app does.

### The fix

`failureOf(Object? error)` in `failure.dart` unwraps either shape and is now the one correct
way to read a failure from a caught error. Both clients use it. A regression test asserts the
wrapping explicitly, so if the shell ever starts throwing bare failures the test says so
rather than silently reversing the reasoning.

**The lesson is about the test, not the code.** A client test that constructs the error it
expects will pass whatever the real transport does. WIR-5's test now drives its client
through a Dio configured the way the app configures it, and that is what caught this.

---

## WN-072 — BEN-1: the largest blocker in the engagement was three lines

**Raised:** 2026-08-28 · **Ticket:** BEN-1 · **Refs:** INT-02, SEC-02, SEC-04, risk `R-01`

`R-01` has been carried since AUTH-1 as the single largest blocker: Better Auth is configured
cookie-only, a native client cannot hold a browser cookie, and 400 of the 437 published routes
were therefore unreachable from a phone. The risk register describes it accurately as a gap.
It does not record that **one plugin registration closes it for every route at once**.

```ts
plugins: [
  authCookieCleanupPlugin(),
  bearer({ requireSignature: false }),   // ← added
  openAPI({ path: "/reference" }),
]
```

Nothing else changed. No controller, no guard, no contract, no route.

### Why one line is enough

Every authenticated route resolves its session through a single call that already passes
**every request header** to Better Auth:

```ts
getSession({ headers: fromNodeHeaders(req.headers) })
```

The Socket.IO `/events` gateway uses the identical call on its handshake headers. The plugin's
own description is *"Converts bearer token to session cookie"* — it reads
`Authorization: Bearer <token>` and converts it into the cookie that call already looks for.
So HTTP and WebSocket are both unblocked by the same edit, and the guards, the tenancy checks
and the role checks all keep working because none of them ever knew how the session arrived.

### The decision that had to be made rather than inherited

`BearerOptions.requireSignature` defaults to **`false`**. Left alone, that would be a security
posture nobody chose — so it is set explicitly, and here is the reasoning:

* the token is already a **bearer secret**: whoever holds it can act as the user, signed or not
* it travels over **TLS with certificate pinning** on the client (HRD-1), so the transport is
  the control that matters
* it is treated exactly as the existing **web session cookie** is, and the web client is the
  same trust level
* signing would add a verification step to every request **without changing what an attacker
  holding the token can do**

**Revisit if tokens ever travel somewhere TLS does not reach** — a redirect chain, a log, a
deep link. A test exercises both values so flipping it is a one-line edit with coverage
already in place.

### What is proven here and what needs staging

Proven: the plugin exists at the pinned 1.4.12, builds into the config, carries the decided
option, and did not displace the two plugins already registered — the regression that would
break the web app is a plugin list that quietly lost an entry.

**Owed to a staging drill**, because it needs a live database: a token issued on sign-in and
returned in `set-auth-token`; that token accepted on a route that was previously unreachable;
a Socket.IO handshake authenticating with it; a 401 distinguishable from the MFA 403; and an
existing **cookie-based web session still working unchanged**. That last one is the risk worth
guarding, and it is the first thing to check.

---

## WN-073 — WIR-6: a guard that named its own removal condition, and was right to

**Raised:** 2026-08-28 · **Ticket:** WIR-6 · **Refs:** FR-AU-01..05, FR-AU-08, SEC-02, Sec. 3.5, `R-01`

AUTH-1 built a gate refusing any bearer implementation while INT-02 was unanswered, and wrote
into its own failure message: *"If the contract has landed, remove this assertion as part of
that ticket rather than as part of a merge."*

BEN-1 landed the contract. WIR-6 wired it, hit the gate, and removed the assertion — as the
ticket that landed it, in a commit that says so. That is the gate working exactly as designed:
it stopped a merge, made someone read why, and made the removal a decision rather than a
diff.

**What replaced it matters more than what was removed.** Sec. 3.5's concern was never which
transport ships; it was that no credential is kept on the device. So the audit now asserts
`findRetainedCredentials` — a raw password, passphrase, secret or credential **held in a
field** — which is FR-AU-08's actual rule and outlives the transport question entirely.

A password may be a **parameter**, used for the length of one call. It may never be a
**field**, because a field outlives the call and gets serialised, logged, or written into a
crash report.

The first draft of that check fired on `final String pin = entry.trim()` in HRD-1's
certificate pinning — a *certificate* pin in a loop variable, neither a field nor a
credential. **Names collide; shapes do not**, so the pattern matches the shape: a field
declaration ends at the semicolon, a local always has an initialiser. A test now covers all
four cases so the distinction cannot be lost.

### `serverCode` — added once, for three tickets that needed it

WIR-6's criterion requires a 401 and an MFA 403 to be distinguished, because
`EmailVerifiedGuard` is a **global** Nest guard: an MFA-enabled user gets `403 MFA required`
on most routes, and treating that as an ordinary refusal signs them out of an account they
are entitled to use.

`QFailure` gained `serverCode`: the server's own machine-readable reason, distinct from
`supportCode`, which is ours. **For branching, never for display** — it is not localised and
nothing renders it.

Only code-shaped values are accepted, filtered at the mapper, which is the one place a
response body is read. A provider message may name a user, an email or a document; a
snake-case token cannot. `MFA required for maria@example.ph` is rejected; `mfa_required` is
kept.

It is generic on purpose. Three tickets had already worked around its absence — AUTH-2's four
verify failures distinguishable only by English prose (`WN-038`), DEL-1's `isValid` collapse
(`WN-054`), and WIR-5's invalid-versus-expired link (`WN-070`). Adding it a fourth time inside
a feature would have been the wrong shape.

**`mfa_required` is still a guess** until the backend confirms the token. Until then
`isMfaRequired` returns false and the 403 is treated as an ordinary refusal — the safe
direction, since it asks the user to sign in rather than silently swallowing a real permission
error.

### The token comes from a header

Better Auth's bearer plugin returns the session token in **`set-auth-token`**, not the body. A
client reading the body would pass every test written against a fixture and fail silently
against the real server, so the client reads the header and a test asserts the name.

A 2xx with no token is **not** a session. Reporting it as one leaves the app believing it is
signed in and every subsequent request failing with no explanation. The same reasoning applies
to expiry, which is never invented: FR-AU-04 and SF-23 warn *before* expiry, and a guessed
expiry makes that warning arrive at the wrong time — early is a nuisance, late is a user
losing work mid-form.

---

## WN-074 — WIR-7: two architectural defects, and one honest refusal

**Raised:** 2026-08-28 · **Ticket:** WIR-7 · **Refs:** FR-AU-03, SF-22, FR-GEN-05, `WN-038`

### The interceptor that was wired correctly and never fired

`EmailVerifiedGuard` is a **global** Nest guard, so an MFA-enabled user meets `403 MFA
required` on most routes — during an upload, a payment, a session join, not only at sign-in.
WIR-7 added `MfaChallengeInterceptor` to notice that anywhere and remember where the user was.

It never ran. `ShellInterceptor` ended its `onError` with `handler.reject(...)`, and Dio's
`reject` **stops the error chain** unless `callFollowingErrorInterceptor` is passed. Since the
shell was last in the list, nothing had ever followed it and nothing had ever noticed.

The fix is one argument, and the reasoning is worth keeping: **the shell's job is to map, not
to end the conversation.** A later interceptor that only observes is a legitimate thing to
add, and an architecture that silently swallows it is one where the second such addition also
fails silently.

Found because the test used the **real** `ShellInterceptor` rather than an imitation of it.
An imitation would have imitated the bug. That is `WN-071`'s lesson applied one level up, and
it also caught a second thing on the way: Dio's own `validateStatus` throws on a 4xx *before*
any response hook runs, so a harness mapping in `onResponse` models a path that does not
exist.

### The gate was right, and was widened for the right reason

`findProtocolLeaks` flagged both new files. Its own documentation says the rule exists to stop
**"a screen or a repository reaching past the boundary"** — and an interceptor is neither. Its
`onError` signature takes a `DioException` because that is the framework's contract; a file
cannot implement one without naming the type. The allowance now covers a file that actually
**declares** an interceptor, so a repository cannot buy an exemption by importing the base
class.

The MFA **client** stayed flagged, and correctly: it was reading a response body to decide
behaviour, which is precisely a repository reaching past the boundary.

### So the four verify failures are not distinguished — honestly

AUTH-2 transcribed four server messages and wrote `MfaFailure.fromMessage` to tell them apart,
because they differ **only** in English prose. Reading that prose requires reading the
response body, which FR-GEN-05 forbids outside the shell.

Rather than smuggle it past the architecture, WIR-7 reports `unrecognised` for every verify
failure — which displays as *"check the code and try again"*, the one piece of advice that is
safe whichever of the four actually happened. Telling someone their code expired when it did
not sends them to resend and re-enter for nothing.

**This is a PARTIAL on the ticket's criterion, and it is the truthful state.** `WN-038` asked
the backend for machine-readable codes; `QFailure.serverCode` now exists to carry one; the
moment the verify error sends `code`, this becomes a one-line change. `fromMessage` is kept
and still tested so that change is one line and not a rewrite.

The app is **vague rather than wrong**, which is the right way round.

---

## WN-075 — WIR-14: the backend has no idempotency of any kind

**Raised:** 2026-08-28 · **Ticket:** WIR-14 · **Refs:** FR-REQ-02, NFR-OFF-07

WIR-14's fourth criterion asks that a retried submission create no duplicate appointment,
"because the request carries an idempotency key". No such mechanism exists anywhere in the
backend: `CreateAppointmentSchema` has no key field, no controller reads an
`Idempotency-Key` header, and a search of `apps/backend/src` for the word finds only two
unit-test descriptions about wallet ledger entries. `POST /appointments` called twice with
identical bodies creates two appointments.

The client cannot supply that property on the server's behalf, but it can supply the
outcome the criterion actually wants — the user does not end up with two bookings — and it
does so in two layers:

* **The app never retries the request itself.** `NetworkPolicy.idempotentMethods` is an
  allow-list containing `GET`, `HEAD` and `OPTIONS`; `POST` has never been in it, which is
  NFR-OFF-07 already honoured.
* **A resubmission looks before it creates.** The draft carries a key generated once and
  persisted with it, and `wasSubmitted` is set *before* the request is sent. A second
  `submit()` on that draft lists the user's appointments and returns the matching one —
  same ENP, same moment, same title — rather than posting again. Those three fields are
  what a user means by "the same appointment"; an id cannot be used, because the attempt
  whose outcome is unknown never learned one.

The header is sent regardless, so the day the server honours it no client release is
needed. **Ask:** that `POST /appointments` accept and honour `Idempotency-Key`. Until then
the reconciliation is a client-side approximation, and it is deliberately biased toward
creating: if the reconciling read fails, the app creates. A duplicate the user can cancel
is a better outcome than a booking that never happened because a lookup timed out.

---

## WN-076 — WIR-14: "assign me a notary" has no route

**Raised:** 2026-08-28 · **Ticket:** WIR-14 · **Refs:** FR-REQ-01

FR-REQ-01 allows automatic assignment as an alternative to choosing, and REQ-1 built that
alternative: when the directory returns nothing, the notary step says a commissioned ENP
will be assigned and records `notaryId: 'auto'`.

There is nothing behind it. `CreateAppointmentSchema` requires `enpId` — a specific user id
with a certified ENP profile — and no endpoint assigns one. A draft carrying `auto` would be
rejected as a validation error naming a field the user has never seen.

`HttpRequestClient.submit` therefore refuses that draft in the client, where the wizard can
explain it, rather than sending a request that cannot succeed. **Ask:** either an
assignment route, or confirmation that choosing is always required — in which case REQ-1's
empty-directory branch becomes "no notaries are available right now" and stops offering a
path that ends in a refusal.

---

## WN-077 — WIR-14: the booking fields the wizard never collected

**Raised:** 2026-08-28 · **Ticket:** WIR-14 · **Refs:** FR-REQ-01, FR-REQ-02, SF-12

`POST /appointments` requires two things REQ-1's seven steps never asked for:

* **`documentTypeIds`** (1–10) — ids from `GET /enp-document-types?enpId=`, which is the
  chosen ENP's own priced list. The act the wizard collects (`AppointmentNotarizationTypeEnum`)
  is a different axis and does not substitute for it.
* **`bookingDocuments`** (1–20 `fileObjectId`s) — from WIR-12's upload.

Two smaller points, recorded so they are not rediscovered:

* The ticket's technical note points at `GET /appointments/document-type-overview`. That is
  an **ENP dashboard aggregate** — `{key, label, value}` counts of notarized instruments —
  not a booking picker. The real source is `/enp-document-types`.
* The ticket cites `/files/for-notary` for booking documents. That route requires a
  `notary_id` form field, and the wizard uploads the document at step 1, before the notary
  is chosen at step 4. WIR-12's `/files/for-open-upload` is the route that matches the
  wizard's order, and it is what the app uses.

The document-type choice is presented on the **review step**, beside the other answers,
rather than as an eighth screen. The prices are the notary's own and are labelled as such,
and their sum is deliberately **not** shown as a total: convenience, processing and VAT are
added at quote time, so a sum here would be a number the receipt disagrees with. **Ask:**
whether the Client would rather this be its own screen — SF-12 would still hold, the
indicator would read "Step 5 of 8", and Annex A-2 would gain a screen.

---

## WN-078 — WIR-14: the price gate was on the wrong screen

**Raised:** 2026-08-28 · **Ticket:** WIR-14 · **Refs:** FR-REQ-05, FR-REQ-06

REQ-1's review step disabled its action until a fee existed, on the reasoning that FR-REQ-05
puts the full price before payment and its button led to payment.

The booking sequence makes that impossible to satisfy. `POST /appointments/{id}/booking-quote`
is the **ENP** sending a quote for an appointment that already exists; the client reads it
back from `GET /appointments/{id}/booking-quote/payment` and accepts it separately. A price
therefore cannot exist before the appointment is created — so the gate was not protecting
the user, it was permanently closed. The review action had never been pressable.

The gate moves rather than goes: it now sits on the quote screen, which is the screen that
actually precedes payment, and it is **stricter** there. Accept is disabled unless the
breakdown is present, sums to its own total, *and* that total equals the amount being
charged — a breakdown that adds up while the quote asks for a different figure explains a
price the user is not being asked to pay. The review step's action now sends the request and
says so, and its copy still promises the full price before payment, which WIR-14 is what
keeps.

---

## WN-079 — WIR-14: a client cannot decline a quote

**Raised:** 2026-08-28 · **Ticket:** WIR-14 · **Refs:** FR-REQ-07, SF-24

WIR-14's third criterion covers "a decline or a cancel". `POST
/appointments/{id}/booking-quote/decline` is published, and its own summary reads
*"Deprecated — clients cannot decline quotes; use ENP cancel"*.

Wiring it would give the user a button the backend does not honour. `RequestClient`
therefore has no `decline`: the way out of a quote is cancelling the appointment, which is
a real route, and the criterion's substance — the consequence is stated **first** — is met
by `GET /appointments/{id}/cancel-preview`, which is fetched before the confirmation dialog
is shown and refuses rather than defaulting to "free" when it cannot be read.

The preview's wording matters as much as its numbers. The fee is **deferred to the next
quote**, not charged now, and an already-made payment returns as wallet credit rather than
to the card. "You will be charged ₱75" and "you will be refunded" are both wrong in the way
a user plans around, so neither sentence is used.

---

## WN-080 — WIR-17: the recording acknowledgement has nowhere to be stored

**Raised:** 2026-08-28 · **Ticket:** WIR-17 · **Refs:** FR-VID-09, SEC-08

SEC-08 requires the recording disclosure to be **acknowledged and recorded** — purpose,
timestamp, notice version — before recording proceeds, and WIR-17's second criterion adds
that if it cannot be recorded, the app must not proceed as though it had been.

There is no consent module in the backend. `packages/contracts/src/modules/v1` has no
`consent` directory and no route that stores an acknowledgement of anything;
`/appointments/{id}/ien-attestation` is the nearest, and it records a signer acknowledging
a **notarial statement** before DocOnChain signing, which is a different consent about a
different thing.

Rather than record the acknowledgement locally and call the requirement met — a consent
that exists only on the device it was given on is not auditable, which is the whole point
of recording it — WIR-17 makes the gap unbypassable:

`RecordingDisclosureRecorder.record` now returns a `DisclosureReceipt` instead of `void`,
and `SessionRuntime.startRecording` takes one. `DisclosureReceipt` has a private
constructor, so nothing outside `session_runtime.dart` can manufacture one. The shipped
recorder refuses, so **recording cannot be started from the app at all** — which is
precisely what the criterion asks for, expressed as a type rather than as a caller's
discipline. The usual way this requirement fails is a boolean set by the screen that showed
the notice rather than by the store that kept it, and that mistake is now unrepresentable.

**Ask:** a route that stores a consent record — subject, purpose, notice version, timestamp
— reusable by ONB-7's identity consent and BEN-3's consent history (`WN-058`) as well.

Two related findings, recorded while the routes were being read:

* `POST /sessions/{id}/meeting/{pause,resume}` are guarded by `assertEnpActiveSessionRoom`
  — **ENP only**. They are not wired into the client app, and should not be: a control that
  always returns forbidden is worse than an absent one.
* `POST /sessions/{id}/recording/stop` is documented as *"Deprecated mid-session stop —
  recording finalizes only when the ENP ends the session"*. It is not wired either. VID-2's
  screen has no stop control, which turns out to match the backend exactly.

---

## WN-081 — BEN-2: the association is deliverable, the sender is not

**Raised:** 2026-08-28 · **Ticket:** BEN-2 · **Refs:** FR-NOT-01, INT-08, `R-24`, `DEV-02`

BEN-2 has two halves and only one of them is ours to finish.

**Delivered.** The device-token table (`push_device_tokens`), `POST /push/devices` and
`POST /push/devices/retire`, the payload contract as Zod types, and the mobile client. The
properties the ticket asks for are structural rather than remembered:

* The upsert keys on `(user_id, device_id)`, so a rotated FCM token **replaces** its row.
  Keying on the token would make every rotation a new row, and four rows is four copies of
  every notification.
* De-registration sets `retired_at` instead of deleting, so calling it twice succeeds. The
  app treats sign-out as best-effort and clears its local drawer either way, which makes
  server-side retirement the only thing standing between a stale token and a
  mis-delivery on a shared handset.
* `PushPayloadSchema` has **no `notification` field and cannot grow one** without an
  explicit edit, and `route` is constrained by regex to `^[a-z][a-z0-9_]*$` — a registry
  name, never a path. A path arriving over the network is a path an attacker chooses.
* The sign-out call carries the **device id, not the token**. The server retires by device,
  and a token in a request body is one more place a capability can be logged.

**Blocked.** The sender. There is no FCM or APNs credential in the environment (`INT-08`),
so nothing can actually deliver a message, and the fan-out on the completion and
session-ready events has nothing to hand a payload to.

Rather than a no-op sender, the mobile registrar was **split in two**:
`PushTokenSource` (the plugin and its credentials — still refuses) and the server call
(real, and tested). `register()` therefore still fails, and it fails for a reason that now
names the missing half exactly. `deregister()` works regardless, because retiring an
association needs no token — which matters on a build that never obtained one.

**Ask:** `FCM_*` and `APNS_*` credentials, plus a decision on the sending service. Until
then `R-24` stands: the app cannot reach a user who is not looking at it.

---

## WN-082 — ONB-1: the sign-in entry was gated on a condition that could never hold

**Raised:** 2026-08-28 · **Ticket:** ONB-1 (defect found post-delivery) · **Refs:** FR-GEN-07, ONB-1 AC 4, `WN-022`

ONB-1 AC 4 requires "a visually subordinate sign-in entry for a returning user without a
session" on Annex A screen 1. The control was built, styled, localised, given a full touch
target and covered by tests. **It could never appear.**

The route passed `showSignIn: ref.read(hasCompletedOnboardingProvider)`, and the router's
own redirect makes that flag's two values mutually exclusive with the screen rendering:

* **Flag true** — rule 2 sends every onboarding route, Welcome included, to `/login` before
  the builder runs. The control would be shown on a screen nobody reaches.
* **Flag false** — rule 1 keeps the user on Welcome, and the control is hidden. This is the
  state a returning user is actually in on a **fresh install**: the flag is a local
  preference, so a reinstall or a new handset reads false for someone who has had an
  account for a year.

So the entry appeared only where it could not be seen, and was hidden wherever someone was
stuck. The condition AC 4 states — *is this a returning user?* — is **not knowable** at that
point in the flow, which is why no expression of it could have worked.

`welcome_screen_test.dart` injects `showSignIn` directly, so the screen's behaviour was
fully proven while the wiring that decides it was never exercised. This is the same shape as
`WN-074`: a component wired correctly, into a path that never runs.

**Fixed** by passing `true` unconditionally. The costs are not symmetric — a first-time user
ignores a subordinate link, whereas a returning user without one walks five screens to
onboarding screen 5, types the address they already registered with, and is offered "Sign in
instead" there (ONB-5 AC 3, which does work). ONB-1's own AC 4 note names the alternative
outcome: they "make a second account".

The parameter is kept on the screen so a snapshot or a future variant can still render
without the control; what changed is that the route no longer decides it from a flag that
cannot answer the question. Annex A screen 1 does not draw this control at all — that
conflict is already `WN-022`, and this note sits inside it rather than opening a new one.

**Tested through the route**, not the screen (`ONB1-T09`, `ONB1-T10`), so the wiring cannot
go dead again quietly.

---

## WN-083 — NAV-1: the way *in* was guarded by onboarding

**Raised:** 2026-08-28 · **Ticket:** NAV-1 (defect found post-delivery) · **Refs:** FR-GEN-07, FR-NAV-07, FR-INV-03, SF-26, `WN-082`

Found by a user tapping the sign-in entry `WN-082` had just made visible: **nothing
happened.**

`createRouter`'s redirect computed `isOnAuthRoute` from five route families and then used it
only in rules 3 and 4 — both of which are **unreachable** for anyone who has not completed
onboarding on that device, because rule 1 returns first. So for every fresh install:

| Route | Ticket's own comment | What rule 1 did |
|---|---|---|
| `/login` | ONB-1 AC 4's destination | → `/welcome` |
| `/register` | — | → `/welcome` |
| `/mfa/otp` | AUTH-2: *"part of signing in"* | → `/welcome` |
| `/recovery`, `/recovery/email` | AUTH-3: *"must never be guarded"* | → `/welcome` |
| `/invitation/:token` | INV-1: *"would redirect the very user it exists to serve"* | → `/welcome` |

Four of those five carry a comment stating in so many words that they must not be guarded.
All five were. Both doors out of onboarding were shut: screen 1's sign-in entry and ONB-5's
"Sign in instead", the latter having its own passing route test that used a bare `GoRouter`
with no redirect — the same blind spot that hid `WN-082`.

**The cause is testability, not carelessness.** The rules lived in a closure that read four
providers and mutated a captured flag, so exercising them meant standing up the whole app.
Nothing did. 1,700 tests surrounded a decision that nothing asserted.

**Fixed** in two parts:

1. `RouteRules.resolve` — the rules extracted as a pure function in
   `lib/core/navigation/route_decision.dart`. Every input is an argument; the router keeps
   only the provider reads and the one-shot resume latch. `route_decision_test.dart` now
   asserts the route × state matrix directly.
2. Rule 1 exempts the way-in routes, **checked before the resume jump** — a user who has
   just tapped "Sign in" must not be pulled back to their furthest onboarding step either,
   and the jump is not spent by the attempt, so it still fires on the way back.

Classification is also robust to a query string now. `matchedLocation` never carries one, so
this changes nothing today; it is there because ONB-5 hands the address across as
`/login?email=…`, and a guard that silently stopped matching if a caller ever passed
`state.uri` instead would fail exactly the way this defect did — quietly, on the screen
somebody is stuck on.

---

## WN-084 — DES-10: the first Qee pose arrived as a video, not an animation

**Raised:** 2026-08-28 · **Ticket:** ONB-1 / DES-10 · **Refs:** PERF-06, SF-09, DES-11, open item #13, `WN-025`

The Client delivered `qee-waving`, the first of the nine poses `WN-025` has been holding
space for. It is not a vector animation. Its own name records what it is —
`"nm": "lfvideo2lottie"` — a **video rasterised into 75 full-frame WebP images**, 1920×1080,
base64-embedded in a Lottie container, **2.44 MB**.

Three consequences, all measured rather than estimated:

* **PERF-06 bounds the whole brand pack at 1 MB.** This one file was 2.4× the budget on its
  own. The existing test caught it, and the budget was **not** loosened — loosening a gate
  that fired correctly is the mistake `WN-066` records three times over.
* **The slot is 220pt square with `BoxFit.contain`**, so a 16:9 source draws at 220×124 —
  660×371 on a 3× device. The delivered frames carry roughly nine times the pixels that can
  ever be shown.
* **It does not loop.** Frames 0 and 74 differ, so a repeating playback would jump visibly
  every three seconds. The slot therefore plays it **once**, which is also the right answer
  for a decorative animation on a first-launch screen.

**Resolved for now by resampling, not redrawing.** `scripts/design/optimise-qee-lottie.py`
regenerates the bundled file from the preserved original at `docs/design/qee/`: frames
resampled to 480px wide and every second frame dropped, giving **0.48 MB at 12.5 fps over
the same three seconds**. Declared asset dimensions are left untouched, so every layer
transform resolves exactly as delivered and the geometry is identical — only sampled detail
and frame cadence change. DES-10 forbids redrawing, re-posing, recolouring and re-timing;
resampling is none of those, and the step is scripted so it is reproducible and reversible
rather than a one-off mangling.

**Rasterising it is expensive.** Forcing a full raster of one frame in the test renderer
takes over ten minutes — 38 embedded WebP images decoded per pass. On device it completes,
but that is the cost of a video masquerading as an animation, paid on the first screen a
user ever sees.

**Ask:** a true vector Lottie export of each pose. A vector Qee would be tens of kilobytes
rather than hundreds, would be sharp at every density instead of soft at 3×, and would
decode as paths rather than as 38 raster frames on the first screen a user ever sees. Until
then this pose is provisional, and the remaining eight should not be delivered this way.

**The wing was being clipped, by us.** The fill fractions were first measured from a
single frame, and the wave *moves*: across all 38 frames the character occupies **58.3%**
of the frame width, not the 50.2% one frame suggests, and his centre sits **4.6% left** of
the frame's. Sized and centred on one frame, the raised hand met the clip boundary and was
cut off — which read on device as a container sitting over his arm. The fractions now come
from the union of every frame, the frame is translated so *he* is centred rather than it,
and the slot is **not square**: he is wider than he is tall once the wave is included, so a
square box at his height clips the hand. A 3% bleed keeps the wave off the boundary, since
the alpha scan steps two pixels at a time and the scaled edge is antialiased.

**The frame is 16:9; Qee is not.** Measured from the alpha channel, the character occupies
**50.2%** of the frame's width and **95.9%** of its height — the export carries wide empty
margins either side. Fitting the *frame* to the slot therefore drew him at half the width
the slot implied: against Annex A screen 1, where the owl spans **78.8%** of the screen,
the first build rendered him at about 28%. The slot now scales the frame until the
*character* fills the slot and clips the margins, which measures at 77.8% — within one
point of the reference. The slot itself stays the square the other eight screens reserve,
so the overflow is a paint concern and never a layout one; making it full-width instead
broke eight screens that place the mascot inside a horizontal flex.

Both fractions and the resulting geometry are asserted, so a future export with different
margins fails loudly rather than quietly shrinking Qee again.

**It rendered nothing at all, for two reasons, and neither was the wiring.**

*First:* `lottie` 3.5.1 contains **no base64 handling anywhere in the package**. It resolves
every image as `dirname(asset)` + the asset's `u` + its `p` — a real file in the bundle. The
delivered frames are `"e": 1` data URIs, which are therefore never decoded, and every layer
draws nothing. The frames are now extracted to `assets/brand/qee/images/` as files and the
JSON rewritten to reference them, which also drops base64's 33% inflation: **0.36 MB**
against the delivered 2.44 MB.

*Second:* the declared asset dimensions must match the extracted files. Leaving `w`/`h` at
the delivered 1920×1080 while shipping 480×270 frames gives the renderer two contradictory
answers about how big a frame is, and lottie-flutter draws **nothing** rather than scaling.
The optimiser now rescales the composition and its assets together, so the layer transforms
— all identity here — still resolve exactly as delivered.

Both were found by bisecting on a simulator: substituting a plain `Image.asset` of one
extracted frame rendered Qee correctly and at the right size, which proved the geometry, the
bundling and WebP decoding were all fine and isolated the fault to the Lottie path.
`flutter_test` cannot verify this — awaiting `AssetImage` resolution inside `testWidgets`
deadlocks, so any rasterising check hangs rather than failing. The screenshot came from
`xcrun simctl` against a real build.

**It also went blank after three seconds, and the delivered file is why.** The converter emits
one layer per frame, each live for exactly `[N, N+1)`, and nothing covers the composition's
own end frame — so a player parked there draws nothing. With `repeat: false` that is exactly
where the playhead stops. The **source has the same defect**; the resampling did not
introduce it. The optimiser now extends the last layer past the end so the final pose holds,
and a test asserts that both the first and last frames draw something.

**The layout was a column of blocks; Annex A screen 1 is a backdrop with a sheet over it.**
Measured from the reference: Qee is 78.8% of the screen wide and 40% of its height, and the
white card's top edge sits **62% down**, *overlapping his feet* rather than sitting beneath
him. The screen is now a `Stack` — lockup and tagline at the top, Qee aligned large and
centred, and the card as a bottom sheet over him. The sheet keeps `QFormLayout`, so the
primary action stays pinned and still clears FND-4's floating affordance, and its content
scrolls **inside** the sheet, which is what keeps 200% text on screen instead of pushing the
button off it.

**It loops, and the tap was removed.** The Client found tapping-to-replay an unsmooth
interaction and asked for a continuous loop instead, which also returns Qee to being purely
decorative: with no control there is nothing to name, so nothing is announced.

The loop is a **ping-pong, not a hard restart**. The delivered asset is a converted video
whose first and last frames differ, so returning to the beginning jumps visibly every three
seconds — the reason it originally played once. Running it forwards and then backwards
returns through the same frames, so the motion is continuous; for a wave, the reverse reads
as the arm coming down rather than as the animation running backwards.

**Reduce Motion still wins**, and now reactively: the setting can be turned on while the
screen is open, so the loop is started and stopped from `didChangeDependencies` rather than
once at load. Under it the controller holds frame 0 — Qee is still there, just still.

An earlier attempt at the tap is worth keeping on record, because the gate caught a real
mistake: the gesture was first hidden from the semantics tree on the grounds that Qee is
decorative, which made the delight sighted-only. SF-30 rejected it, and the fix was to
announce it as a labelled button rather than to loosen the rule. The tap is gone now, but
the principle stands for the next interactive flourish.

The Client also cut the reassurance line ("You don't need to be tech-savvy…"), leaving the
greeting and one sentence of guidance. The sheet came down with it — and moved from a
fraction of the screen to a **height in points**, because what it must accommodate is its
pinned action, and `QFormLayout` stops pinning once that needs more than 60% of the
viewport. That is a constant near 293pt whatever the screen height, so a fraction met it on
a small phone and then oversized the sheet by 70pt on a tall one. Qee is positioned against
the sheet's top edge rather than by screen fraction, so the overlap on his feet is the same
on every device.

Two decisions taken while wiring it, both testable:

* **Availability is per pose.** One global flag would have meant nine screens waiting on the
  slowest asset, and a single missing file throwing on eight screens the moment it flipped.
* **Reduce Motion holds the first frame** rather than emptying the slot (SF-09, WCAG 2.3.3).
  Qee is still there, just still. The snapshot harness now sets `disableAnimations`, which
  both keeps 333 goldens deterministic and means the accessible path is the one they prove.

`lottie` 3.5.1 has **no dotLottie support** — verified against the installed package, not
assumed. That settles the format question: Lottie JSON, since a `.lottie` container would
need a second decoder in a pinned, gated SBOM.

---

## WN-085 — DES-10: two poses, a backdrop, and a budget that will not hold a third

**Raised:** 2026-08-28 · **Ticket:** ONB-1 / ONB-3 · **Refs:** PERF-06, DES-10, DES-11, open item #13, `WN-084`

The Client delivered `qee-thinking` (Annex A screen 3) and `bg-onboard`, the foliage
backdrop screen 1 stands Qee on. Both are integrated. Three findings.

### The poses do not share a geometry

`qee-waving` is a 16:9 frame in which the owl spans **58%** of the width; `qee-thinking` is
**portrait** and he spans **78%**. Applying one pose's numbers to another mis-sizes and
mis-centres it — the two defects `WN-084` records. Each pose now carries its own
`PoseGeometry`, measured across **every** frame of that pose, and a test asserts a delivered
pose cannot exist without one.

### Asset folders are not recursive, twice

The frames moved to one folder per pose, because a shared folder would collide on ids — and
the optimiser clears its output folder, so processing pose two would have deleted pose one.
Declaring `assets/brand/qee/images/` then bundled **nothing**: Flutter asset directories are
not recursive, so each pose's folder needs its own entry. The failure is silent — Qee simply
does not draw — which is how it reached the Client's screen. A test now asserts every
available pose's folder is declared.

### PERF-06 will not hold a third pose

The brand pack is **1,048,292 bytes against a 1,048,576 budget — 284 bytes of headroom**,
and that is only after degrading both poses well below their delivered quality:

| | delivered | bundled |
|---|---|---|
| `qee-waving` | 2.44 MB, 75 frames @ 1920px | 331 KB, 38 frames @ 400px, 12.5 fps |
| `qee-thinking` | 2.31 MB, 75 frames @ 1292px | 324 KB, 25 frames @ 340px, 8.3 fps |
| `bg-onboard` | 1.01 MB PNG | 79 KB WebP @ 750px |

Six poses remain. At these settings they need roughly **2 MB more**, against a budget that
now holds exactly what has been delivered. This cannot be solved by compressing harder: the frames are already softer
than the screens they are drawn on, and `qee-thinking` is down to 8.3 fps.

### Resolved for three poses, and the budget was raised on purpose

`qee-writing` (Annex A screen 4) arrived next, which answered the question below in
practice: the Client is delivering poses this way. Holding 1 MB across three of them meant
340px frames at 8.3 fps — softer than the screens they are drawn on — so the figure was
**raised to 2 MB deliberately and named** (`brandPackBudgetBytes`), with the reasoning in the
test rather than in a commit message. All three poses now sit at a consistent 400px and
12.5 fps.

Two things keep this from becoming a silent ratchet:

* The budget holds **three** poses, not nine. A second test asserts that a fourth pose
  would *not* fit, so the next delivery meets a failing gate and a conversation rather than
  another quiet raise.
* Every pose's geometry is measured by `scripts/design/measure-qee-geometry.py` rather than
  by hand, over every frame, so a new pose cannot inherit another's numbers.

**Decision still required, and it is the Client's**, because both options are theirs to weigh:

1. **Supply vector Lottie exports.** Tens of kilobytes per pose instead of hundreds, sharp
   at every density, and the optimiser becomes unnecessary. This is the standing ask from
   `WN-084` and it is now blocking rather than advisable.
2. **Raise the brand-pack budget.** PERF-06 bounds the download; the 1 MB figure for the
   brand pack is a derived sub-budget chosen when the pack was two small PNGs. Nine
   video-derived poses are a different proposition, and the number should be set
   deliberately rather than by what happens to fit.

The budget was **not** loosened to make this land. Both poses were degraded instead, and
that trade is recorded here rather than absorbed silently.

---

## WN-086 — DES-10: Annex A screen 3 is a close-up, not a whole-body render

**Raised:** 2026-08-28 · **Ticket:** ONB-3 · **Refs:** DES-10, DES-11, `WN-084`, `WN-085`

The Client asked for Qee to be larger and head-focused on "What would you like to do
today?". Measuring the reference showed the implementation was wrong rather than merely
small: **Annex A's owl block there is 145 × 142 px in a 198-wide canvas — an aspect of
1.02, wider than tall.** Qee's own whole-body aspect is **0.83**. A render that fits all of
him is taller than wide at *any* size, so no change of height could have matched the mock;
it needed a crop.

`QMascotSlot` gained `closeUpWidth`. When given, the character is scaled by **width** and
his crown pinned to the top of the slot, so `height` becomes the visible band and
everything below it is clipped. `PoseGeometry` gained `topOffsetY` — where the crown sits
in the frame — because anchoring to the frame's top would cut through whatever transparent
margin that pose happens to carry, and the three poses carry 1.8%, 10.5% and 12.9%
respectively.

Screen 3 now draws him **274pt wide in a 185pt band** — 73% of the narrowest supported
screen, as Annex A has him.

**One deliberate divergence, for the Client to confirm.** The mock's crop keeps roughly the
top 81% of the character — head down to the hands. The Client asked for "its head only", so
the shipped crop is tighter: a visible block of aspect 1.48 against the mock's 1.02. If the
mock is the authority, `mascotHeight` rises from 185 to about 268 and the rest follows; the
instruction was explicit, so the tighter crop ships and the difference is recorded here
rather than split.

The crop is opt-in. Screens that pass no width are unchanged, and a test asserts a
whole-body render stays taller than wide.

---

## WN-087 — PERF-06: the brand-pack budget had no basis in the requirement

**Raised:** 2026-08-29 · **Ticket:** ONB-5 · **Refs:** PERF-06, DES-10, `WN-084`, `WN-085`

`qee-envelope` arrived — the fourth pose, and the fourth delivery to meet a budget I had
raised the previous time. That is a ratchet, not a budget, so this time the figure was
checked against the requirement instead of against history.

**PERF-06 says: "Application binary size — ≤ [TO BE CONFIRMED — recommended 80 MB download
size per platform]".** The 1 MB brand-pack figure appears nowhere in it. It was invented
when the pack was two PNGs, and holding it cost real quality: `qee-thinking` was cut to
340px frames at 8.3 fps purely to protect a number nobody had asked for.

The sub-budget is now **6 MB — 7.5% of the recommended envelope** — which holds all nine
poses at the current encode. It should stop moving per delivery.

**The real guard moved to where it bites.** A 6 MB total would not notice one careless
export, so each pose now has its own **700 KB** ceiling: a pose bundled as delivered — 2.4 MB
of full-resolution video frames — fails it, names itself, and points at the optimiser. That
is the mistake actually worth catching, and it is caught closer to its cause.

Two things this does **not** change:

* **The vector-export ask stands** (`WN-084`). Six poses in, the pack is still 38 raster
  frames per pose, upscaled on every screen they appear on. Vector would be sharper and an
  order of magnitude smaller; the budget change buys room, not resolution.
* **Nothing was silently absorbed.** The earlier guard existed to force this conversation
  and it did: three deliveries, three notes, and the figure finally set from the
  requirement rather than from what happened to fit.

There is now headroom to restore the poses to a sharper encode — they sit at 400px against
screens that draw them at up to 900px on a 3× display. That is the Client's call, not a
change to make silently while their attention is elsewhere.

---

## WN-088 — ONB-5: onboarding cannot create the account it is collecting details for

Reported from the running app: an address typed into Annex A screen 5 returned **"Something
unexpected happened."** That copy was accurate about the symptom and misleading about the
cause. The cause is not a fault; it is an absence.

`your_email_route.dart` still binds `UnavailableEmailRegistrar`, which returns
`FailureKind.unknown` by design. WIR-8 wired the *verifier* (ONB-6 polling) and never the
*registrar* (ONB-5 submission), and the backend audit that produced `UTILIZE-TICKETS.md`
did not raise a ticket for it — `EmailRegistrar` appears nowhere in that document.

**It was not wired because there is nothing to wire it to.** Searched, not assumed:

* `POST /email/verification/request` reads `session.user?.id` and returns a zeroed result
  without one. It verifies a **signed-in user's** address; it does not accept a bare one.
* No anonymous route accepts an email. `@AllowAnonymous` appears on home, tickets, payment
  webhooks, enterprise intake, firm-client invite, ENP document types and commission
  verification — none of them registration or availability.
* `packages/auth/src/config.ts` registers `authCookieCleanupPlugin`, `bearer` and `openAPI`.
  **No `emailOTP`, no `magicLink`.** There is no passwordless sign-up.
* The one account-creating route in the system is Better Auth's `POST
  /api/v1/auth/sign-up/email`, which requires `{ email, password, name }`.

**And onboarding never collects a credential.** `grep -rn "password\|passcode"
lib/features/onboarding` returns nothing across all twenty screens. So a user completing
onboarding today would hold an account they could never sign in to — which is why this is a
flow gap and not a missing HTTP call.

Three ways out, and the choice is the Client's because each changes something already
approved:

1. **A backend route** that takes an email, creates the pending account and sends the
   verification mail — the shape ONB-5 AC 4 was written against, and the only one that
   leaves Annex A untouched.
2. **A credential step in onboarding**, between screens 5 and 6. Changes the approved flow
   and adds a screen Annex A does not contain.
3. **Route ONB-5 into `/register`** with name and email pre-filled. Cheapest, and it
   abandons the guided flow at its fifth step for the form it was built to replace.

**What was not done, deliberately.** Calling `sign-up/email` with a client-generated
password would make the screen advance today. It would also mint a credential the user does
not know, cannot recover, and did not choose — an insecure client-side substitute for a
backend gap, which sequencing rule 3 prohibits by name. The seam keeps refusing.

**One half of the report was a defect and is fixed.** The failure card rendered 161pt below
a 667pt viewport: `QFormLayout` scrolls its children above the pinned action, so the
explanation existed and the user never saw it — they tapped Continue and nothing appeared to
happen. `QErrorView` is already a live region, so a screen-reader user was told; the sighted
user was not. The card is now scrolled into view when it arrives, and a test at the smallest
supported screen asserts it lands inside the viewport.

---

## WN-089 — BEN-6: onboarding creates accounts, and two things it still does not do

`WN-088` recorded why Annex A screen 5 refused every address: no route in the system accepted
a bare email, and onboarding collects no credential, so the account could not be created. This
records how it was closed and — more importantly — the two gaps that remain open behind it.

**The fix was a plugin, not a new auth surface.** `better-auth@1.4.12` ships `emailOTP`, and it
was already on disk. Registering it adds `POST /email-otp/send-verification-otp` and
`POST /sign-in/email-otp`, the second of which **creates the user when the address is new** —
the account-creating route that did not exist. It replaces nothing: `sign-up/email` and
password sign-in are untouched, so the web app and every existing account behave exactly as
before.

That matters more than it sounds. The alternative on the table was writing a bespoke anonymous
route that creates users and issues sessions — a second, hand-rolled authentication path
through the most security-sensitive code in the repo. The supported plugin was the better
answer and it was one import away.

**Four options were set deliberately rather than inherited**, and one of them was a live
defect waiting to happen: `storeOTP` defaults to **`"plain"`**, which would have written a
working credential to the database in clear text. `packages/auth/src/config.test.ts` now fails
if any of the four drifts — verified by breaking them and watching two tests fail, not by
assuming.

**The enumeration trade-off was not invented here.** ONB-5 AC 3 — "routed to sign-in with the
address pre-filled … never a bare error" — cannot be satisfied without telling an anonymous
caller whether an address is registered. It is rate-limited (5 sends a minute per IP) and the
code is sent whether or not the address is known, so the response *time* does not become a
second, quieter oracle. Closing the disclosure would break an approved criterion, so it was
left open on purpose.

### Two things this does not do

**1. ONB-6 AC 2 cannot be served for a user with no session.** "Verification on another device
advances the app without manual navigation" is a poll against
`/email/verification/status`, and that route reads `session.user.id` — which is precisely what
this user does not have yet. `OtpEmailVerifier.status()` therefore reports "not verified"
truthfully rather than failing silently. The code typed on this device still works; a code
typed on another one will not advance this screen.

**2. A passwordless account cannot sign in — and this is the important one.** An account
created by this flow has no password. On a reinstall the user reaches screen 5 again, is
correctly told they already have an account, and is routed to `/login` — which asks for a
password they never set. **That is a dead end, and SF-26 prohibits dead ends.**

It is not reachable today: `hasCompletedOnboarding` keeps a user who finished onboarding away
from screen 5 on the same install, and no passwordless accounts existed before this change. It
becomes reachable the first time someone reinstalls.

**Closed.** `/login` now offers "Email me a sign-in code", which sends the user through the
same `sign-in/email-otp` path described above, behind the same `OtpScreen` AUTH-2 already
built for MFA — no new mechanism and no new UI. A user who has a password keeps it and may
still use it; this is a second door, not a replacement. It also happens to give anyone who has
simply forgotten their password a way in that does not involve a reset link.

**And it very nearly shipped doing nothing.** `RouteRules.isAuthRoute` is an exact-equality
list, so `/login/code` — a child of `/login` — was not an auth route, and rule 1 redirected it
to `/welcome` for any user mid-onboarding. That is `WN-083` for the third time: the first
version of the test asserted `AppRoutes.loginCode.startsWith(AppRoutes.login)`, which is true,
passes, and proves nothing about what the router does. Rewritten to assert through
`RouteRules.resolve`, and confirmed by removing the fix and watching it report
`'/onboarding/welcome'`.

The lesson is now three for three, so it is worth stating plainly: **a test that inspects a
route string is not a test of routing.** Only `resolve` knows.

A third, smaller one: `LoginScreen` ignores the `?email=` query parameter that
`YourEmailRoute.onSignInWith` has always passed it, so AC 3's "pre-filled" has never actually
pre-filled anything. Found while tracing the dead end above.

---

## WN-090 — Google SSO exists on the server, is absent from the phone, and is load-bearing

Asked to confirm the backend has Google sign-in. It does — `packages/auth/src/config.ts`
registers `socialProviders.google` with `prompt: "select_account"`, and `apps/web` uses it in
five places. Checking it turned up three things that were not the question.

**1. It fails closed in silence.** `resolveGoogleOAuthCredentials()` returns `null` unless both
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set, neither is a placeholder, and the id
ends in `.apps.googleusercontent.com`. When any check fails the entire `socialProviders` block
is **omitted** — no error, no warning, no log line. A typo in the client id and a deliberate
decision to run without Google produced byte-identical behaviour.

That is now diagnosed and said out loud, and the four causes are kept apart because they are
four different mistakes: `absent`, `partial` (one of the pair set — nobody disables Google by
deleting half of it), `placeholder` (copied from `.env.example` and never replaced), and
`malformed-client-id` (a client *secret* pasted into the id's place, the commonest way to get
this wrong). Only `absent` in development is routine; the rest log at error level.

**2. The phone has none of it.** No `google_sign_in` dependency, no social sign-in call.

**3. And that is not a missing convenience.** `sessions.service.ts:250` requires a **linked
Google account before a guest may join a notarial session** — `hasGoogleAccount(userId)`, or
the join returns `guest_requires_google`. So a guest on mobile cannot enter their own
appointment, and there is a development-only escape hatch (`SESSION_DEV_RELAX_IDENTITY`) which
is why this has not bitten in testing.

**The lobby then told them the wrong thing.** `session_lobby_route.dart` collapsed *every*
non-admitted gate into INT-04's copy — "Joining a session from the app isn't finished yet." For
a guest missing a Google link, or a session that had simply ended, that is a false statement
about the product delivered in place of the true one about their appointment. The gate is now
carried to the screen: the Google case names the one thing that unblocks them, every other gate
gets a general refusal that is at least never wrong, and INT-04 keeps its own words for the
case where nothing was asked because the provider is unwired.

**Per-gate copy was deliberately not invented.** The server returns ten kinds; giving each its
own words is a Copy Deck job. A wrong explanation is worse than a general one, so the general
case says only what is certainly true and offers a person.

### What is blocked, and on what

Wiring Google sign-in into the app is **not blocked on code**. Better Auth 1.4.12's
`POST /sign-in/social` accepts an optional `idToken`, so the native path needs no browser
redirect: Google Sign-In on device → id token → session, with the bearer token arriving in
`set-auth-token` exactly as BEN-1 arranged.

It is blocked on **credentials that cannot be created from this repository**: separate OAuth
client ids per platform, from the Client's Google Cloud console — an **iOS** client for the
bundle id, and an **Android** client for the package name with the SHA-1 of *both* the debug
and release signing certificates. The backend must then accept those audiences alongside the
web client id.

Building the button before those exist would put a control on the sign-in screen that cannot
succeed — the same defect `WN-089` has just finished removing from the same screen. So the code
waits, and the ask is written down instead (`BEN-7` / `WIR-26`).

---

## WN-091 — three commits reported green that were not, and the date bomb underneath

Two separate failures of method, found together while wiring WIR-26.

### 1. `| tail` swallowed every exit code

Every verify run this session was invoked as `pnpm --filter @repo/mobile verify 2>&1 | tail -20`.
**A pipeline exits with the status of its last command**, so what was being read as "exit 0"
was `tail` succeeding at printing lines. It says nothing whatever about the twenty-four gates
upstream of it.

Three commits were reported as verified on that basis and were not:

* `e7367287` (BEN-6) — `http_email_registrar.dart` caught a `DioException` directly. FND-6's
  shell gate exists to keep protocol errors mapped in exactly one place (FR-GEN-05), and a
  second unwrapper is a second thing that can disagree with the first. The duplicate check it
  was doing there was dead code anyway: BEN-6 reports a duplicate as a **200** carrying
  `already_registered`, which is what makes ONB-5 AC 3's "never a bare error" a property of the
  contract rather than of a client's error parsing.
* `c14c9165` (WN-089) — `/login/code` was never added to the FR-NAV-07 route registry, so the
  new screen had no help topic and was invisible to SUP-1 and to the AC-F-06 audit.
* `a9553c2b` (WN-090) — the pseudo-locale entries were hand-written rather than produced by
  `l10n:pseudo`, so AC-A-13 would have been checked against content the generator did not make.

None of these were caught by reading output, because in each case the *last twenty lines*
looked like a successful run. The gates were doing their job perfectly; nobody was listening.

**Every check is now run as `cmd > log 2>&1; echo $?`** and the status is read from `$?`, not
from what the tail happened to print.

### 2. A test that was fine until the calendar moved

With the exit code finally visible, one test failed under full-suite load and passed in
isolation: `ONB11-T05` — "a read that finds nothing does not delete a concurrent write".

It was not flaky in the usual sense, and it was not caused by the change under test. The
fixture wrote `startedAt: DateTime.utc(2026, 8, 28)`, and `InterruptedAction.lifetime` is
**one day**. The racing read in that test deliberately passes no `now`, so it judges freshness
against the wall clock — which meant the record was fresh on the day the test was written and
**expired from the 29th onwards**. Once expired, the racing read did exactly what it is
supposed to do to a stale record: deleted it. The write vanished and the assertion failed.

Load was only the trigger for *which side of the write* the read landed on. The bomb was the
date.

Fixed by making the fixture relative to now, which is what the test always meant: it exists to
prove the write survives the race, not to prove anything about August. **A fixed date in a
test whose subject has a relative lifetime is a test with an expiry date**, and it fails long
after the person who wrote it has moved on.

---

## WN-092 — the rate limit that was configured, documented, and doing nothing

`WN-090` added custom rate-limit rules to Better Auth for the two anonymous routes BEN-6
depends on, and recorded them as done. They were not. Found by running the server and calling
the endpoint seven times: **all seven returned 200** against a rule of five per minute.

**The rules were correct and never consulted.** `onRequestRateLimit` begins:

```js
const ip = getIp(req, ctx.options)
if (!ip) return
```

and `getIp` returns `null` unless an `x-forwarded-for` header is present — falling back to
`127.0.0.1` only when `NODE_ENV` is `development` or `test`. This `.env` sets no `NODE_ENV`, so
there was no IP, and the limiter returned before reaching any rule.

Proven both ways rather than reasoned: seven unheadered calls all returned 200; the same seven
with `x-forwarded-for: 203.0.113.9` returned **429 on the sixth**, exactly as configured.

### The part that is bigger than this ticket

This is not specific to BEN-6's routes. **Better Auth's rate limiting is inert on every auth
route** — sign-in included — in any environment where `NODE_ENV` is not `development`/`test`
and no proxy sets `x-forwarded-for`. Brute-force protection on password sign-in is in that set.
Where a load balancer *does* set the header it works, but the header is then trusted as given:
a client that sets its own gets a fresh bucket unless the proxy overwrites it.

Two things follow, and only the first is done:

1. **BEN-6's own limit no longer depends on it.** `AccountRegistrationService` now enforces its
   own fixed window using `getClientIp`, which resolves the address from the Express socket
   rather than from a header someone else has to set. Three sends per address per minute and
   ten per caller — per address as well as per caller, because per-IP alone lets a pool of
   addresses flood one inbox. Verified with no header present: three sends, two suppressed.
   Being limited returns the **truthful status** rather than an error, because a user who taps
   Continue twice has done nothing wrong and ONB-6 offers a resend.
2. **The general exposure is unaddressed and is the Client's call.** Either set `NODE_ENV`
   explicitly in every environment and ensure the edge sets `x-forwarded-for` (and overwrites
   any inbound value), or configure `advanced.ipAddress.ipAddressHeaders` to the header the
   infrastructure actually sets. Until then, treat Better Auth's limiter as absent.

**The limiter is in-memory and therefore per-process.** Behind *n* instances the effective
limit is *n* times the configured one. That is a real limitation, recorded rather than hidden,
and still unboundedly better than no limit; a shared store is the follow-up.

### The method note

`WN-091` was about reading exit codes instead of trailing output. This is the same lesson one
level further out: **the gates were green and the control was inert.** A configuration value
is not a control until something has observed it refuse. Everything in `WN-090` that could be
checked by reading source was correct; the one thing that needed a running server to check was
the one thing that was wrong.

---

## WN-093 — ONB-4: the shortcut past three screens, and the one place skipping ONB-6 is honest

The Client asked for Google sign-in to be offered *before* the name is asked for, so a user
whose account is on Google is not made to type what the app is about to be handed.

It is on Annex A screen 4, above the fields rather than below them — an offer to avoid a form
is only useful before the form has been filled in. Taking it skips **screens 4, 5 and 6**:
Google supplies the name, the address, and the proof that the address belongs to the user.

**Skipping ONB-6 is legitimate here and nowhere else.** Screen 6 exists to prove the user
controls the address they typed. Google has already proved it, and the account Better Auth
links arrives with `emailVerified` set by the provider. Skipping verification after a *typed*
address would be the opposite of this — asserting a fact nobody checked — so the shortcut is
deliberately bound to the Google path rather than to a general "we already know this" state.

**No new screen and no new step count.** The flow stays ten steps; a user who takes the
shortcut simply arrives at step 7. Adding a screen would have changed every `step_count` in
the funnel and the "① of ⑩" chips on nine other screens, to express something the existing
screen could express in one control.

**The name is split, not parsed.** Everything before the last space becomes the given name.
That is wrong for some names and right for most, and it is only ever a prefill — SET-1 lets
the user correct it, and a name with no space is stored whole in the first field rather than
guessed at. It is written to the same draft the typed path uses, so nothing downstream knows
or cares which way the name arrived.

**Invisible until the OAuth clients exist.** The control is gated on
`AppConfig.isGoogleSignInConfigured`, the same flag the sign-in screen uses, so today it draws
nothing. `BEN-7` is still the blocker and it is still a Google Cloud console task.

### Offered on screen 5 as well, and extracted once

A user who scrolls past the shortcut on screen 4 had no second chance to take it — and screen
5 is where its value is clearest, since it is the screen whose cost (type an address, wait for
a code, type that too) Google removes entirely. So it is offered there too.

Two screens meant the sequence — identify, exchange, adopt, remember the name — moved into
`GoogleOnboardingShortcut` rather than being written twice. **Two copies of an auth flow is two
places for them to drift, and the half that drifts is always the one nobody is looking at.**

That raised a question the single-screen version could not: a user can reach screen 5 having
already filled in screen 4. **Their own answer wins.** They chose it — including the
corrections people make precisely because their legal name is not what Google shows — so the
Google name is written only into an empty draft. A rejected exchange writes nothing at all,
because a name remembered from a sign-in that did not happen is a name that appears from
nowhere on the next screen.

### What the design system caught

The first version disabled the control while the exchange was in flight and passed no
`disabledReason`. `QButton` **refused to build** — "SF-08: a disabled control must explain why
it is unavailable and what to do." That is the FND-1 pattern working exactly as intended: the
requirement is met by the code not compiling otherwise rather than by a reviewer noticing, and
the fix was to say why rather than to soften the assertion. The test now asserts the reason
exists, because a silent regression there would surface as a crash rather than as a lapse.

---

## WN-094 — verifying the code signed the user out

Asked to make sure the email-and-code registration "aligns and the user can proceed with
logging in". Traced the path from the one-time code to being inside the app, and it did not
reach the app at all. Two defects, both in `RouteRules.resolve`, both fatal, and neither
visible from any screen's own tests.

Found by calling the pure function directly rather than by reasoning about it:

```
at=/onboarding/verify-email  session=false  ->  ALLOW
at=/onboarding/verify-email  session=true   ->  /login      ← the moment the code is accepted
at=/onboarding/identity      session=true   ->  /login
at=/onboarding/id-capture    session=true   ->  /login
```

### 1. A session issued mid-flow ejected the user from the flow that issued it

Rule 1 opened `if (!isOnboardingDone && !hasSession)`. That was correct while onboarding could
not create an account: a session meant a *returning* user, who should never see Annex A again.

BEN-6 changed the premise. AUTH-1 specifies that **email verification issues a session**, so
from ONB-6 onwards a user is mid-onboarding *and* signed in — a combination the condition had
no way to express. It fell through to rule 2, which sweeps anyone off an Annex A screen: to
sign-in from the screen that had just signed them in, or — with the other flag set — to the
home page with identity verification (ONB-7, 8, 9) silently skipped.

**Being on an Annex A screen is what now separates the two readings** of "has a session, no
completion flag". In the flow → continue. Arriving anywhere else → a returning user whose
local preference was lost to a reinstall (`WN-082`), placed by rules 2–4 exactly as before.

### 2. Rules 2–4 asked the wrong question about being signed in

They read `isAuthenticated`, which is the **template's** auth state — set only by its own
email-and-password form. D-02 makes AUTH-1's session layer the authority, and that is
`hasSession`, which rule 1 read and rules 2–4 did not.

So every user arriving through AUTH-1 — ONB-6's code, `WN-089`'s sign-in code, `WN-093`'s
Google shortcut — was treated as signed out and sent to `/login`, **from which their session
could never let them out**. Both sources now count.

### Why no test caught it

Every screen and route test in the flow passes and always did. `ONB6-T*` proves the screen
verifies a code; `WIR25-T03` proves the token is exchanged and the session adopted. Nothing
asserted what the *router* does the instant afterwards, because the two halves were only ever
exercised apart.

The general shape, now three for three with `WN-083` and `WN-089`: **a component built against
a seam that returns empty is a component whose other states have never run** — and the state
that had never run here was "signed in **and** unfinished", which no user could reach until
BEN-6 made it reachable. The four regression cases assert the whole path rather than the
screens along it.

---

## WN-095 — "That took longer than expected" was the truth about a request that never left

First run of the onboarding flow on a device produced FND-6's timeout copy. The shell was
right and the request was never going to arrive: `config/dev.json` sets

```
"API_BASE_URL": "http://10.0.2.2:3080/api"
```

**`10.0.2.2` is the Android emulator's alias for the host machine, and only the Android
emulator's.** On an iOS simulator it resolves to nothing, so every call hung until the timeout
fired. Nothing was wrong with the backend, the route, or the flow — the app was dialling an
address that does not exist on that platform.

One development config has to serve both simulators, so `AppConfig.apiBaseUrl` now translates
the alias to `localhost` when the build is **development** and the platform is not Android.
The iOS simulator shares the host's network stack, so `localhost` *is* the host, and
`Info.plist` already permits cleartext to it via `NSAllowsLocalNetworking` while
`NSAllowsArbitraryLoads` stays `false` — so no ATS exception was needed and none was added.

**Staging and production are used verbatim.** The translation cannot rewrite a real host, and
a test asserts that property rather than trusting the comment.

### The gate that pushed back, correctly

`TC-REL-1-15` asserts every `AppConfig` value equals the config file's, which is TS-08's
injection guarantee — and it failed, because `apiBaseUrl` no longer returns what was injected.

The fix was **not** to relax it. The raw value is now exposed as `configuredApiBaseUrl` and the
gate asserts against that, which is what "injection" actually means; the resolved value is a
derived convenience. The same test additionally asserts that outside development the two are
identical. Had the assertion simply been loosened, the one property worth keeping — that a
deployed build talks to exactly the host it was configured with — would have been the thing
given up.

### Worth noting for the device that is not a simulator

A **physical** phone reaches neither `10.0.2.2` nor `localhost`: both mean "this device". It
needs the host's LAN address (`http://192.168.x.x:3080/api`), passed with
`--dart-define=API_BASE_URL=…`, which the resolution above leaves untouched because it is
explicit.

### The same trap, one step further out: the reset link

Password reset produced "Safari cannot connect to the server". Nothing was wrong with the
app or the mail — the email had been sent, which is `WN-101` and `WN-102` working. The link
points at `BETTER_AUTH_URL`, which is `http://localhost:3001`, and **the web app was not
running**; the reset page belongs to it (`apps/web/app/(auth-full)/reset-password`), because
the in-app deep link is blocked on the association files held at `WN-029`.

Two things follow, and the second is not a local inconvenience:

* **Testing a reset needs the web app up**, not just the backend. On the iOS simulator
  `localhost` is the Mac, so `:3001` resolves once it is running.
* **On a physical device the link can never resolve**, because `localhost` is then the phone.
  Device testing needs `BETTER_AUTH_URL` set to a LAN address, and production needs it set to
  the real web origin — it is the value that decides where every emailed link lands, for every
  client, not only this one.

---

## WN-096 — verifying the code delivered the user into a different product

Reported after the first successful run of the flow: entering the one-time code worked, and
the next screen said **"Welcome to Turbo"**.

`verify_email_route.dart` sent the verified user to `AppRoutes.onboarding` — `/onboarding`,
which was still bound to the **Flutter template's** onboarding carousel. So ONB-6 succeeded and
handed the user to a different product's first-run experience, skipping ONB-7, 8, 9 and 10
entirely. Repointed at `AppRoutes.identityIntro`, which is where Annex A says screen 6 leads.

**This was invisible until `WN-094` was fixed.** Before that, the router redirected away from
the onboarding host before its screen could be seen. One defect was hiding the next, which is
the ordinary shape of a flow nobody had walked end to end.

### The template it came from, removed

The carousel was not the only thing left of the starter template, so the rest went with it —
**17 files, ~2,200 lines**:

| Removed | Why |
|---|---|
| `onboarding_screen.dart` | "Welcome to Turbo" — the screen in the report |
| `home_screen.dart` + `dashboard_tab` + `settings_tab` | "Welcome to Turbo Template". **Zero referrers** — NAV-1's `HomeRoute` is what `/` builds |
| `features/todos/` | The template's demo feature |
| `features/profile/` | Reached only from the dead home screen; SET-1 owns the real one |
| `tour_provider` + `tour_item` | Used only by the dead home screen |
| `register_screen.dart` | "Join Turbo Template" — a second, non-Annex-A way to make an account |

`showcaseview` went with them, since only the tour used it — which also cleared the two
deprecation warnings the analyzer had been reporting for months. The SBOM dropped from 189
components to 188.

**`/register` was reachable**, from the sign-in screen's "Sign Up" link. That is the part worth
noting: it was not dead code but a live second front door, creating accounts outside Annex A
and outside BEN-6 — no verified email, no onboarding progress, no identity path. The link now
starts onboarding, because in QLegal that *is* how an account is made.

### Two things the gates caught

**A regex that ate the neighbours.** Deleting the two registry entries with a pattern of the
form `AppRoute\(...path: X,...\),` matched from the *first* entry in the file, taking all ten
Annex A screens with it. `AC-F-06` failed with four orphaned help topics and named them. The
fix was to locate each entry's own boundaries rather than to relax the pattern; the file was
restored from git first rather than patched forward.

**A constant with no route.** `AppRoutes.onboarding` survived the deletion and `AC-F-06`
objected — "a route the registry does not publish is a screen with no help topic". It was
correct: the constant existed only for a `onOnboardingHost` check in `RouteRules`, which
guarded a path nothing could reach any more. Both are gone.

Neither would have been caught by reading the diff. Both were caught by a gate that knows what
the registry is *for*.

---

## WN-097 — the help button was covering the controls under it

Reported from the device: the "Get help with this" affordance was blocking buttons, with a
question about whether bottom-right is the right place for it.

It was. Measured on a 375×667 screen, the affordance occupies
`(166, 603) → (359, 651)` — **a pill 193pt wide**, not the small icon the layout assumed —
and sign-in's "Sign Up" row sat at `(54, 576) → (321, 624)`, underneath it. Visible, looking
tappable, and not.

`SupportScope.reservedGutter` was written for exactly this, and **only `QFormLayout` consumed
it**. Twenty-two screens lay themselves out — sign-in and Annex A screen 3 among them — and
reserved nothing.

**Fixed once rather than twenty-two times.** All twenty-two wrap their content in a
`SafeArea`, so `SupportScope` now adds the gutter to the bottom inset of the `MediaQuery` it
gives the route. Every screen reserves it automatically, including screens written later whose
authors never learn this button exists, and `QFormLayout` stopped adding it a second time.

**`SafeArea(bottom: false)` still opts out, and that is the right discrimination**: the screens
that do it — the welcome backdrop, camera capture, the video session — are full-bleed by
design, and FR-SUP-01 explicitly requires the affordance to float over exactly those.

### The measurement was wrong before it was right

The first pass reported overlaps on both screens and kept reporting them after the fix. The
finder was `find.byType(InkWell)`, which also returns controls scrolled **below the fold**:
their layout rectangles are real and invisible, so the test was measuring overlaps nobody could
experience and drowning the one that mattered. With `.hitTestable()` the picture was exact —
sign-in genuinely covered, screen 3 never was — and removing the fix put the sign-in overlap
back, which is how the fix was confirmed rather than assumed.

### Two things found on the way

**Sign-in overflowed by 227pt** at the smallest supported width, with or without the
affordance — the prompt and its action were a `Row` laid out at natural size with nothing
allowed to give, so the content was cut off rather than reflowed. Now a `Wrap`, which also
survives the 200% text scale SF-13 requires.

**The position remains unapproved.** `WN-017` already records the conflict: Annex A shows no
affordance at all on onboarding screens 1–10, while SF-27 requires one everywhere and SF-28
forbids hiding it. Bottom-right was submitted for DSG-1 approval and has never been answered.
The collision is fixed either way — but if the Client wants it moved, that decision is still
open and this is the moment to take it.

---

## WN-098 — the affordance was sitting on the navigation bar

`WN-097` fixed the screens that lay themselves out. The report came back: still blocking, and
specifically **on the screens inside the app after sign-in**.

Measured, on a 375×667 screen:

```
affordance : (166, 603) → (359, 651)
navigation : (  0, 524) → (375, 667)
overlaps   : true
```

The affordance was sitting across the right half of NAV-1's navigation bar — two or three
tabs, on every screen in the app.

**`WN-097`'s fix could not reach this.** That one adds the gutter to the bottom inset of the
`MediaQuery` the route receives, which every screen picks up through its `SafeArea`. A
navigation bar is a `Scaffold.bottomNavigationBar`: outside the body, outside the `SafeArea`,
and therefore outside the reservation entirely.

**The obstruction is published upwards.** Being mounted above the Navigator is what lets the
affordance float over modals, camera capture and the video session (FR-SUP-01) — and it is
exactly why it cannot see what a route puts beneath it. So the shell measures its own bar and
reports the height into a provider; `SupportScope` lifts the affordance by that much. Zero on
every onboarding and auth screen, because nothing there reports.

Measured, not assumed: **a constant would have been wrong.** The bar is 143pt here, and its
height moves with the text scale and the device's safe-area inset, so the value has to come
from the laid-out widget rather than from a number in the source.

### Two Riverpod lifecycle traps, both worth recording

**`ref` is unusable in `dispose`.** Reading the notifier there throws, so it is captured in
`didChangeDependencies` while the widget is alive. The provider is `keepAlive` at app scope, so
the captured reference outlives the widget safely.

**A post-frame callback outlives the container.** The first version cleared the obstruction from
`addPostFrameCallback` in `dispose`, which threw `UnmountedRefException` — in a test the
container is torn down before the frame; in an app it is a write to a scope that may already be
gone. Clearing synchronously in `dispose` is correct because the container is alive by
construction at that moment.

### What this says about the position

Two rounds of collisions, in the two places a mobile app conventionally puts things: the bottom
of a scrolling screen, and the tab bar. That is not bad luck — bottom-right is the busiest
corner of a phone screen, and `WN-017` records that this placement was **submitted for DSG-1
approval and never answered**. The collisions are fixed; the question of whether the affordance
belongs there at all is still open, and each round of this is evidence for answering it.

---

## WN-099 — sign-out asked the server, cleared nothing, and left the user signed in

Reported from the device: tapping sign-out did not sign the user out.

`SessionController.signOut` reads, in order: revoke on the server, run the purge, clear the
session, publish the status. The revoke is wrapped in a catch with a comment saying exactly the
right thing — *"never a reason to leave material on the device. A user who asked to be signed
out is signed out."* The purge was not wrapped.

And `SignOutPurge.run` **throws by design**: it attempts every step, remembers the first
failure, and rethrows it at the end so a partial purge is reported rather than hidden. That
contract is correct. Letting it escape `signOut` was not — the exception unwound before
`_session = null`, so the session stayed set, the status stayed `active`, `hasValidSession`
stayed true, and the router had nothing to redirect. The user stayed signed in, having just
confirmed a dialog telling them their data was being cleared.

**Any one of eight steps could trigger it.** The purge clears the token store, every draft, the
analytics consent decision, ONB-11's resume state, DOC-2's cached list and more — all of them
touching platform storage, none of them individually load-bearing for the *decision* to sign
out.

The fix keeps both properties: the failure is still raised, and it is raised **after** the
session is gone and the status published. Sign-out is now the one thing that cannot be
prevented by something else going wrong.

The screen no longer swallows the difference either — a partial purge now says so, because on
a shared handset "you are signed out but something could not be removed" is worth knowing, and
the confirmation dialog had already promised otherwise.

### The pattern, again

`WN-094` was two sources of truth about being signed in. This is the same failure in the other
direction: **the state change that matters was placed after the step most likely to fail.**
Order is not a stylistic detail in a routine whose whole purpose is to leave a device clean.

The existing test suite already covered a failed *revoke* — the network step, the one a
developer imagines failing. Nothing covered a failed *purge*, the local step, which is the one
that actually happened. The new case fails without the fix and passes with it.

---

## WN-100 — two clients, two kinds of account

Reported: sign-in failed after registering, with the server logging

```
ERROR [Better Auth]: Credential account not found { email: 'jethroyacalap@gmail.com' }
```

followed by the question — *"I don't remember being asked for a password; can you make sure
registration collects the same information as `apps/web`?"*

Both halves are the same defect. **BEN-6 created accounts with no credential**, and the account
`apps/web` creates has one. So the two clients were producing different kinds of account for
the same product.

### The evidence that settled it

`apps/web` offers exactly two ways in: `signIn.email` and `signIn.social`. **There is no
one-time-code sign-in on the web app at all.** A passwordless account made on a phone therefore
cannot sign in to the web app *ever* — not a degraded experience, an impossible one. That is
what decided this against `WN-088`'s reading of AUTH-1: a specification that produces accounts
half the product cannot admit is a specification that has been read wrongly.

### What changed, and what it cost

Registration now posts to **`sign-up/email`** — the route `apps/web` uses — and then makes the
two calls the web app makes next: `ensureClientProfile`, then the structured name parts. Both
best-effort, exactly as web treats them: the account exists by then, and failing the whole
registration over a profile row would strand someone who has an account they cannot finish
making.

The fields now match the web schema: **first name, optional middle name, last name, optional
suffix, email, password**. The display name is composed by the web app's own rule — parts in
order, empties dropped — because two composition rules file one person under two names. The
suffix rides on the last name into the profile, again as web does, since there is no suffix
column.

**Two approved criteria were deviated from, deliberately, and neither quietly:**

* **ONB-4 says "Out of scope: Optional middle name/suffix unless present in Annex A (they are
  not — excluded)."** A Philippine middle name is part of the legal name, and this flow goes on
  to check a government ID. The test that asserted their absence now asserts their presence and
  states why.
* **ONB-5 AC 1 says "single email field."** It has two.

Both need DSG-1 sign-off like any other change to an approved screen. They are recorded here so
that sign-off is a decision rather than a discovery.

> **Signed off by the product owner on 2026-08-31** (`WN-137`), both deviations, as described
> above. The screens ship as built; ONB-4 carries optional middle name and suffix, and ONB-5
> carries email and password. No code changed on approval — the point of recording them was
> that this moment would be a decision, and it was.

### Two things only the running server could have told me

**The password may not be a field.** `RegistrationDetails` held one, and AUTH-1's storage audit
refused it: *"A password may be a parameter — used for one call — and never a field, because a
field outlives the call and gets serialised, logged or written to a crash report."* That is
FR-AU-08 enforced at exactly the right granularity. The password is now an argument beside the
details object.

**A duplicate is a 422, not a 409.** Verified by calling the running backend twice: Better Auth
answers an existing address with **422** and `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`. My first
implementation branched on `FailureKind.conflict` and its test passed — against a 409 I had
assumed. Against the real server every duplicate would have been reported as an error, and
ONB-5 AC 3's door would have been the wall it forbids.

422 maps to `validation`, exactly like a malformed address, so the status cannot distinguish
them. `QFailure` now carries the server's **`errorCode`** — a machine-readable token, never
displayed. FND-6 strips server *strings* on purpose (SEC-03, and an unrecognised sentence is
precisely the one that should not reach a user); a code is the opposite of that, and the one
thing that made the two 422s tell apart.

---

## WN-101 — the reset link was posted to a route that no longer exists

Reported: password reset says "We couldn't send the link just now."

The screen was right, and it was the only thing it could see. `HttpRecoveryClient` posted to
`/api/v1/auth/forget-password`, which **`better-auth@1.4.12` answers with 404** — the route was
renamed to `request-password-reset` and no alias was kept. Confirmed against the running
server: `forget-password` → 404, `request-password-reset` → 200 with Better Auth's own
"if this email exists" response.

**And the redirect was wrong too**, in a way that would have surfaced next. The client built an
absolute URL from the **API** origin — `http://localhost:3080/reset-password` in development,
and the API host in every deployed environment. The reset page belongs to the web app, which
is a different host. `apps/web` sends the **path** `/reset-password` and lets Better Auth
resolve it against `BETTER_AUTH_URL`, the browser-visible origin; mobile now sends the same
value, so both clients land a user on the same page.

### Why nothing caught it

AUTH-3 is well covered: its route chooser, its no-dead-ends rule, its throttling branch, the
`WN-071` fix for the typed-catch that never matched. **Nothing asserted the path it posts to.**
The one thing not covered was the one thing that broke, and it broke silently — a 404 arrives
as an ordinary failure, and the screen's copy for "we could not send it" is accurate about a
request that was never going to succeed.

The new tests assert the published route **by absence as well as by presence** — the old name
must not appear — plus that a 404 is never reported as sent, and that the redirect is a path.

### The pattern

This is `WN-100`'s duplicate-status mistake in a different place: **a client asserting its own
assumption about the server.** There, a test passed against a 409 I had invented while the
server sent 422. Here, no test existed at all and the route had been renamed under us.

Both were found the same way — by calling the running backend and reading what came back. A
contract with a server is not verified by a test that mocks the server's half of it.

---

## WN-102 — the client announced an origin the server does not trust

`WN-101` fixed the route. The report came back: still cannot reset. The backend log carried
the reason, and it was not the route:

```
ERROR [Better Auth]: Invalid origin: http://localhost:3080
[better-auth] API error: Invalid origin  { code: 'INVALID_ORIGIN', statusCode: 403 }
```

`api_client.dart` set an `Origin` header on every request, explaining itself as:

> Native mobile HTTP clients don't send an Origin header by default, so we set one
> explicitly to the backend's own address (**already trusted**).

**It was not trusted.** Better Auth trusts `baseURL` plus `BETTER_AUTH_TRUSTED_ORIGINS`, and
in this deployment those are `http://localhost:3001` and `http://localhost:3000` — the *web*
app. The API answers on `:3080`, which appears in neither. The client was declaring an
untrusted origin on every request it made.

**A native client has no origin to declare.** `Origin` exists so a server can tell which
*page* issued a request; that is a browser concept. CSRF is a browser attack, and this client
carries a bearer token rather than an ambient cookie, so there is nothing for a third-party
page to ride. The header is now absent — which is also the shape every route was verified
against.

### Where this was heading

It survived locally because Better Auth only enforces the check on some routes, so most calls
happened to pass with an untrusted origin. **Production is where it would have bitten
properly**: the API and the web app are genuinely different hosts there, `trustedOrigins` names
the web app, and every request would have carried an origin belonging to neither. Nothing about
the local set-up would have predicted it, because locally everything is `localhost` and only
the port differs.

### Three routes, three verifications, one method

`WN-100` (a duplicate is 422, not the 409 I assumed), `WN-101` (the route was renamed and
nothing asserted the path), and this one all came from the same place: **the client's belief
about the server, written down once and never checked against the server.** All three were
found by calling the running backend and reading the answer — and in this case by reading the
backend's log, which had been saying `INVALID_ORIGIN` plainly the whole time.

The comment is the artefact worth noticing. It did not merely fail to check its claim; it
stated the claim as settled — "already trusted" — which is the form that stops the next person
checking either.

---

## WN-103 — twenty screens painted no background at all

Reported after `SET-1`'s visual work: still wrong — *"black background but buttons like
white"*. That is not a settings problem and not a dark-mode problem; `ThemeController` pins
`ThemeMode.light` while `darkAppearanceEnabled` is false (`WN-008`), so the app cannot be in
dark mode.

**Nothing was painting a background.** `QAppShell` is a `Scaffold`, so the four routes inside
NAV-1's shell — home, documents, notifications, help — have always sat on a painted surface.
Every other route is on its own, and screens deliberately return a **transparent `Material`**
rather than a `Scaffold`. So outside the shell they rendered over nothing: the void, with
`QCard` painting its own light surface on top. Exactly what was described.

Twenty screens were affected, settings among them — and also payment, the session lobby,
review-and-sign, forced update and maintenance.

### The first fix was wrong, and the gate said so

Giving each screen a `Scaffold` looked obvious and broke seven snapshot tests at once:

```
RenderCustomMultiChildLayoutBox object was given an infinite size during layout.
```

`SnapshotHarness` pumps a screen into an **unbounded-height viewport** so it can measure the
whole page at 100/150/200%. A `Scaffold` wants to be as large as possible, which in an
unbounded box is infinite. **The transparency was not an oversight** — it is what makes those
screens measurable, and the failure was the harness saying so.

So the background is painted once, in `app.dart`'s `builder`, which is the single wrapper
every route passes through. One line, no screen changed, and the harness still measures
screens exactly as before.

### Why no test could have caught it

Every widget test pumps a screen inside its own `MaterialApp`, and `MaterialApp` paints a
surface. So each screen looked correct in isolation and only the assembled app was wrong —
the same shape as `WN-094`, where each half of the OTP flow passed its own tests and the
router undid them.

The regression test therefore asserts the wrapper in `app.dart` rather than anything about a
screen, because the screens were never the thing that was wrong.

---

## WN-104 — two help controls, and a band of white the second one caused

Asked to remove the floating help affordance from the screens inside the app, and to look at
"white space on the bottom navbar". One cause.

**Inside NAV-1's shell, help is already a tab.** `navigationOrder` is home, documents,
notifications and **help**, so a permanent destination in the navigation bar is always visible
and always one tap away — which satisfies SF-27 ("on every screen") and SF-28 ("never behind a
menu, gesture or scroll") without a floating pill. The AC-F-06 audit already says as much in
its own words: *"a full-screen route is covered by SupportScope sitting above the router, a
tabbed one by the shell."*

So the app drew **two** help controls on those screens, and the newer one sat on top of the
older — measured in `WN-098` at `(166,603)–(359,651)` across a bar spanning
`(0,524)–(375,667)`. The pill is no longer drawn where the navigation bar carries Help.
Outside the shell there is no tab, so it stays: onboarding, sign-in, camera capture, the video
session.

### The white band was mine

`WN-097` added `reservedGutter` to the bottom inset of the `MediaQuery` every route receives.
For the twenty-odd screens that lay themselves out, that is exactly right. **Inside the shell
it also inflated the navigation bar**, because `Scaffold` pads its `bottomNavigationBar` by the
bottom inset it is given — so the bar rendered **143pt tall instead of 63pt**, and the extra
80pt was the white space in the report.

Both are gone with one condition: where help is a tab, the pill is not drawn and no gutter is
reserved, because there is nothing to reserve it for. Measured after: body inset `0.0`,
navigation bar `63pt`.

### The lesson

`WN-097` fixed a real collision and introduced a subtler one, because a reservation was applied
everywhere when the thing being reserved for is not everywhere. **A gutter for a widget should
be asked for by the widget's presence, not by the possibility of it.** The condition is now
the same value that decides whether the widget is drawn at all, so the two cannot disagree.

---

## WN-105 — SUP-1: two equal choices drawn at different weights

Reported: the help screen's colours are not balanced.

They were not, and the annex says so. `11-help-support.png` draws **Chat with us** and **Call
us** as a matched pair — two white cards, each with a purple icon on a tinted plate, on the
lavender page. The screen drew Chat with `QCardTone.hero` and Call with `QCardTone.surface`.

`hero` is documented in `QCard` as *"the dark gradient hero — Annex A-2 screen 1's 'Need a
document notarized?' card and Annex A's data-security banner"*: the treatment for a page's
single largest call to action. Half of a two-up pair is not that. Side by side it read as one
recommendation and one afterthought, when the two are alternatives between which the app has
no opinion — a user without a phone signal needs chat, a user who prefers a voice needs the
number.

Both are `surface` now, and the colour arrives where the annex puts it: on the icon, as an
accent on a tinted plate, rather than as a slab behind one card. It is the same plate SET-1's
rows use (`WN-101`… `QOptionTile`'s), so the two screens agree.

### The second imbalance, one list further down

The FAQ questions are `QOptionTile`s without an icon; the two actions beneath them —
"leave a message" and the refresher — have one. At `xs` spacing they ran together as a single
list in which colour appeared partway down for no visible reason. They are a different kind of
thing: an answer to read, versus a way to reach a person. The gap is now `md`, so the change
in treatment reads as a change of group rather than an inconsistency.

**Neither was a colour choice.** Both were structure expressed through colour, which is what
makes an interface look unbalanced even when every individual token is correct.

---

## WN-106 — sign-out cleared one source of truth, and the router reads two

Reported again after `WN-099`: signing out still does nothing. `WN-099` was real — a failed
purge aborted the sign-out before the session was cleared — but it was not this.

**There are two records of being signed in.** AUTH-1's `SessionController`, which D-02 makes
the authority, and the template's `AuthState`, which its own email-and-password form sets.
`WN-094` found that rules 2–4 consulted only the second, so every user arriving through AUTH-1
— by one-time code, by Google, by ONB-6 — was treated as signed out and sent to `/login` with
no way back. The fix was to accept **either**.

That fix has a mirror image, and this is it: if either signs you in, **both must sign you
out**. `SettingsRoute` called `SessionController.signOut()` and nothing else, so:

* `hasValidSession` → false ✓
* `isAuthenticated` → **still true**
* `signedIn = hasSession || isAuthenticated` → true, and the redirect had nothing to do.

`AuthState` is `keepAlive` and builds **once**, from a network `get-session`. Nothing ever
invalidated it, so it held the session it was born with for the life of the process — which is
why no amount of clearing tokens changed it.

It is now the last step of `SignOutPurge`.

### The first attempt at this note was wrong

That step originally **invalidated** `authStateProvider`, on the reasoning that the server
session was already revoked and a rebuild would be told nobody was there. Sign-out still did
nothing, and the reason is the part worth keeping:

**The template authenticates with a session cookie.** Invalidating only re-runs
`get-session` — which presents that cookie, and is told the session is perfectly good. The
flag came back `true` and nothing had changed. Its own `signOut` is what posts to the server
*and deletes the token and the cookie*, setting the state to null in a `finally` so a failed
request cannot leave someone signed in.

The absent `POST /auth/sign-out` in the report was the same fact seen from the server: AUTH-1
had no session to revoke, because that user had signed in through the template's own form —
so nothing was calling sign-out at all, and the one record that mattered was the cookie.

**Every layer was verified in isolation and every layer was fine**: the button was wired, the
dialog returned true, `signOut` completed after `WN-099`, `hasValidSession` went `true → false`,
and the router's listener fired exactly once. The defect was in none of them; it was that
"clear the state" and "clear the credential" are different operations, and only one of them
had been done.

### The shape

Three notes now on the same seam. `WN-094`: the router read one source and locked people out.
`WN-099`: the local sign-out was placed after the step most likely to fail. `WN-106`: sign-out
cleared one of the two records the router reads.

**Two sources of truth do not cost you one bug.** They cost you one per operation that has to
keep them in step, discovered separately, each looking unrelated. The durable fix is for
`AuthState` to derive from AUTH-1's session rather than hold its own — that is a refactor, and
it is the thing that would retire this class of defect rather than its next instance.

---

## WN-107 — one source of truth, and the class of defect it retires

Four notes on one seam was enough. `WN-094`, `WN-099`, `WN-106` and the correction to it were
all the same underlying fact: **the app kept two records of being signed in**, and every
operation that had to keep them in step became its own defect.

* AUTH-1's `SessionController` — bearer tokens in the Keychain, which D-02 names the authority.
* The template's `AuthState` — a **cookie**, held in the process's jar and in storage.

The failures were not variations on a theme; they were one per operation:

| Operation | What went wrong |
|---|---|
| Sign **in** | The router read only the template's, so everyone arriving through AUTH-1 was sent to `/login` and could not leave (`WN-094`) |
| Sign **out** | The purge cleared only AUTH-1's, so the router still saw the template's (`WN-106`) |
| Sign out, again | Clearing the template's *state* re-read its **cookie** and was told the session was fine |

Reading either as "signed in" fixed the first and caused the second. There is no arrangement of
two records that fixes all three, because the bug is the second record.

**Sign-in now goes through AUTH-1.** `LoginScreen` calls `AuthClient.issue` and adopts the
session, exactly as the one-time-code path and the Google path already did. `RouteRules.resolve`
lost its `isAuthenticated` parameter — the rules consult `hasSession` and nothing else.

`AuthState` survives in one place only: the sign-out purge still calls its `signOut`, because an
install that signed in before this change still has a cookie on the device and SEC-05 does not
care which version of the app put a credential there. Nothing creates one any more.

### What this is worth

The three defects above cost a day between them, and each looked unrelated while it was being
found — a redirect bug, an ordering bug, a caching bug. They were one bug with three faces.

**The tell was that each fix made the next one possible.** When a repair in one place reliably
breaks another, the thing being repaired is not the defect; the arrangement is. That is the
signal worth acting on, and it was visible three notes earlier than it was acted on.

---

## WN-108 — I removed a header the server requires

Sign-in failed with *"this is not available to you"*, and the backend said why:

```
[better-auth] API error: Missing or null Origin
{ code: 'MISSING_OR_NULL_ORIGIN', statusCode: 403 }
```

**`WN-102` caused this.** It removed the `Origin` header on two arguments, and both were
wrong in the same way — reasoning from how the pieces ought to behave rather than from how
this server does.

* *"A native client has no page origin, and CSRF is a browser attack."* True in general and
  irrelevant here: Better Auth enforces its origin check on any request carrying a **cookie**,
  and this client attaches a cookie jar. Once a user has signed in once, every request is
  cookie-bearing.
* *"`:3080` is not in `BETTER_AUTH_TRUSTED_ORIGINS`, so the header was untrusted."* The
  configured list names only the web app, and Better Auth **also accepts a request's own
  origin** — which is why `:3080` had always worked.

The `INVALID_ORIGIN` that prompted the removal was not the header at all. It came from a
`redirectTo` built as an absolute URL, which `WN-101` had already fixed in the same session. I
attributed a symptom to the nearest plausible cause and removed something that was working.

### Why the curl checks missed it

`WN-102` was "verified" by calling every affected route without the header and seeing `200`.
That was a real check of the wrong thing: **curl sends no cookies**. The app does. Reproduced
properly, the difference is unambiguous:

| Request | Result |
|---|---|
| sign-in, no cookie, no `Origin` | `200` |
| sign-in, no cookie, `Origin: http://localhost:3080` | `200` |
| sign-in, **cookie**, no `Origin` | **`403 MISSING_OR_NULL_ORIGIN`** |

The third row is the app. It took one line of curl to find and was never run, because the
first two agreed with each other and I stopped.

**A client is not reproduced by a request that omits what the client carries.** The cookie jar
is part of this client's identity on the wire, and a verification that leaves it out is
verifying a different program.

---

## WN-109 — nothing ever attached the session to a request

Asked to double-check `WN-108` rather than trust it. It did not hold, and reproducing the
client properly finally showed why. Four cases, against the running server:

| cookie | `Origin` | result |
|---|---|---|
| no | no | `200` |
| no | API's own | `200` |
| **yes** | no | `403 MISSING_OR_NULL_ORIGIN` |
| **yes** | API's own | `403 INVALID_ORIGIN` |

`WN-102` removed the header and `WN-108` put it back. **Both were adjusting the wrong
variable.** Better Auth's CSRF check fires on any request carrying a **cookie**, and then
rejects the only origin a native app can offer — the configured list names the web app. With
no cookie the check does not fire at all, and the whole cycle passes with or without a header.

### The defect underneath

The cookie was not incidental. **It was the app's only credential on ordinary requests.**
`Authorization: Bearer` was set in exactly three places — `HttpAuthClient`'s refresh, revoke
and verification-exchange — and nowhere else. Every other authenticated call relied on the
cookie, which is precisely what the backend had been reporting all along:

```
WARN [EmailVerifiedGuard] Session context missing; request denied
     method=GET path=/api/v1/onboarding/progress
```

That line was in **every** log sent during this session. I read it each time as context and
never as the finding. BEN-1 registered the `bearer()` plugin months ago so a native client
would not need a cookie, and nothing was ever attached to use it.

An interceptor now attaches the stored access token to every request that does not already
carry an `Authorization` header — the exception matters, because `HttpAuthClient` passes a
*refresh* token to the two calls whose job is to exchange it. The cookie jar and its
`set-cookie` round-trip are gone, which also retires the cookie `WN-106` found surviving
sign-out: there is no longer one to survive.

Verified in the app's exact shape — bearer, `Origin`, no cookie — sign-up, `onboarding/progress`,
`get-session`, sign-out, `get-session` again (`null`), sign-in again: **`200` throughout**.

### The method failure, which is the point

Three notes — `WN-102`, `WN-108`, this one — went to the same header because each
"verification" reproduced a slightly different program than the one that was failing. First
curl without cookies, then curl without cookies again, and only then curl **with a cookie
jar**, which is what the app has.

**Reproduce the client, not the request.** A `200` from a shape the app never sends is not
evidence about the app. The cheapest correct step — one `-c/-b` flag — was available from the
beginning and would have skipped two notes and two wrong fixes.

---

## WN-110 — sign-in issues a token, not a session

Reported: *"something went wrong on our side."* That copy is `shellErrorServerTitle`, which
`FailureMapper` produces for `FailureKind.server` — and the backend log showed no 5xx at all.
It was not the server. The app produced it.

`HttpAuthClient.issue` posted to `/sign-in/email` and handed the response to `_sessionFrom`.
The real server answers:

```json
{ "redirect": false, "token": "…", "user": { … } }
```

**No `session.expiresAt`.** `_expiry` refuses to invent one — deliberately, because FR-AU-04
and SF-23 warn *before* a session ends and a warning timed from a guess is worse than none —
so it threw `FailureKind.server`, which reads to a user as the server being broken.

That path had **never once produced a session**. Nothing called it until `WN-107` pointed the
sign-in screen at AUTH-1, which is why a two-month-old defect surfaced as a regression from a
change made yesterday. The expiry comes from `get-session`, exactly as `refresh` above it
already asks for it; sign-in now exchanges its token the same way, and
`exchangeEmailVerification` shares the method rather than duplicating it.

### The test that passed all along

`WIR6-T01` asserts sign-in returns a session, and it passed. Its fake server answered sign-in
with

```json
{ "user": {…}, "session": { "expiresAt": "…" } }
```

— a body the real server does not send. **The fake was more generous than the thing it
stood for**, so `_expiry` was never asked to face the case that actually occurs. The fixture
now carries both shapes, and the test asserts sign-in makes *two* calls.

This is `WN-109`'s lesson from the other side. There, a verification omitted what the client
carries; here, a fixture invented what the server sends. Both are the same error: **a test is
only worth what its imitation of the other side is worth**, and neither imitation had ever
been checked against the running system.

Every step of the flow has now been exercised against the real backend in the app's exact
shape — bearer, `Origin`, no cookie — including `onboarding/progress`, sign-out, and sign-in
again.

---

## WN-111 — "Sign Up" was guarded by having already signed up

Reported: tapping **Sign Up** on the sign-in screen does nothing.

It navigated to Annex A screen 1 and the redirect sent it straight back. Traced through
`RouteRules.resolve`:

```
/onboarding/welcome  isOnboardingDone=false  ->  ALLOW
/onboarding/welcome  isOnboardingDone=true   ->  /login
```

`hasCompletedOnboarding` records that **this device** has been through onboarding, and it is
true for anyone looking at the sign-in screen. Rule 2 moves a finished user off any Annex A
screen — to `/login`, which is exactly where they had just tapped. The navigation happened and
was undone in the same frame.

This is `WN-083`'s shape for the third time: **a way *in*, guarded by the state of having
already been in.** The first two were the sign-in entry on screen 1 and `/login/code`.

### Two fixes, and why the smaller one is better

Rule 2 could stop bouncing a signed-out user off onboarding screens. That makes the button
work and also lets a deep link park a signed-out user deep in Annex A — on the liveness step,
say, with no session to complete it. Rule 2's behaviour is deliberate and has its own test.

So the fix is in the **action**, not the rule: asking to sign up *is* asking to start
onboarding again, and the screen now says so — `resetOnboarding()` before `context.go`. The
flag means "this device has completed onboarding", and after that tap it has not.

The ordering is the whole fix, so a test asserts it: the reset must appear **before** the
navigation, or the redirect undoes it exactly as before.

### Worth noticing about the class

Three instances, each found by a user tapping something and reporting that nothing happened —
never by a test, because the screen's own tests pass in every case. The screen calls `go`; the
router undoes it; no widget test spans both.

`RouteRules.resolve` being a pure function is what makes each of these findable in one trace
rather than one debugging session, and every one has been caught within minutes of being
described. The remaining gap is that nothing enumerates *"every control that leaves this
screen still leaves it"* — which is the test that would have caught all three at once.

---

## WN-112 — signing up is not the same journey as arriving

The Client asked why tapping **Sign Up** opens onboarding, and whether an existing user
should get "a straightforward signup process instead".

The question is right, and the answer is that Annex A's ten screens are three different
things:

| Screens | What they are | Skippable for a returning user? |
|---|---|---|
| 1–2 Welcome, How it works | **Orientation** — what the app is, what notarisation involves | **Yes** |
| 3 Choose option | The **intent** | **No** — see below |
| 4–6 Name, email, verify | **Account creation** | No |
| 7–10 Identity, ID, liveness, success | **Identity verification** | No, and legally so |

Sign Up now opens **screen 3**. Somebody who reached the sign-in screen and asked to make an
account has already found the app; showing them the introduction again is asking them to sit
through a tour of a building they are standing in.

**Screen 3 is the earliest it can be, and that is not a judgement call.** The intent it
collects decides whether identity verification happens at all — `explore` is the one value
that defers it — and where screen 10 hands the user off. Skipping it would put ONB-8's camera
in front of somebody who only wanted to look, which is the exact outcome
`requiresIdentityVerification` exists to prevent.

### The state that had to be cleared with it

Two things, and only one of them was obvious.

`hasCompletedOnboarding` is a **device** flag, set for anyone looking at the sign-in screen, so
without clearing it the redirect undoes the navigation (`WN-111`). And the **resume point** is
stored separately and survives that reset — left alone, rule 1's one-shot resume jump would
send a fresh signup to the *previous* account's furthest step, which on a shared handset means
one person's new account landing on another person's liveness check.

### What was deliberately not done

**The flow was not shortened for everyone.** Annex A is an approved design and its ten screens
are what a first-time user gets. What changed is only the entry point for someone who has
demonstrably been here before — and even that is a deviation worth naming, because ONB-1 owns
screen 1 and this route now skips it.

**And the device flag still cannot answer the question it is being asked.** On a shared
handset the second person is a first-time user even though the device is not — `WN-082` made
the same point about the sign-in entry. They arrive at screen 3 rather than screen 1 and lose
the introduction they might have wanted. That is the cost of the only signal available, and
it is recorded rather than hidden.

---

## WN-113 — the test that spans the screen and the router

Three defects have had one shape: **a control navigates, and the redirect undoes it in the
same frame.** `WN-083` (Annex A screen 1's sign-in entry, and every auth route behind it),
`WN-089` (`/login/code`), `WN-111` ("Sign Up"). Each was found by a person tapping something
and saying nothing happened. **None was found by a test**, and each time the screen's own tests
were green.

They could not have been. A widget test pumps a screen and asserts its callback fired; the
callback calls `go`; the router's redirect runs somewhere else entirely. Both halves are
covered and the seam between them is not — the same gap `WN-094` and `WN-103` fell through.

`NAV1-T24..T26` is that seam, written as a table: **a control someone can press, the state
they are in when they press it, and where they must end up.** A row that fails is a button that
looks alive and is not.

### It was checked by breaking things, not by passing

A gate is worth what it catches, so both rule-level defects were reintroduced and the table
was watched to see what it said:

Removing `loginCode` from `isAuthRoute` (`WN-089`):

```
"Email me a sign-in code" goes to /login/code and the rules send it to /login — the tap does nothing
```

Removing rule 1's `if (onAuthRoute) return allow` (`WN-083`) — three rows at once, including
one nothing else guards:

```
"Sign in" goes to /login and the rules send it to /onboarding/welcome — the tap does nothing
"Sign in instead" goes to /login and the rules send it to /onboarding/welcome — the tap does nothing
```

That second row is ONB-5 AC 3's duplicate routing. It had exactly one thing standing between
it and silently breaking, and that thing was a comment.

### What it still does not cover

`WN-111`'s fix lives in the *screen* — clearing the device flag before navigating — so the
table asserts the state after that reset and would not notice the reset being removed.
`sign_up_entry_test.dart` covers the ordering instead. **A table of destinations cannot check
the state a screen sets up before it departs**, and the two tests are complementary rather than
overlapping.

The rows are also hand-written, so a control added tomorrow is not covered until someone adds
it. That is the honest limit of this shape: it makes the seam *testable* and it does not make
it *automatic*.

---

## WN-114 — "optional" had come to mean "unchecked"

Asked whether signup is now aligned with `apps/web`. Verified rather than answered, and it
was aligned in every respect but one.

**What was checked against the running backend**, not inferred: sign-up posts the composed
name to `sign-up/email`, `ensureClientProfile` creates the row, and the structured parts are
stored. Reading the profile back afterwards returns

```
firstName: Juan   middleName: Santos   lastName: Dela Cruz Jr
name: Juan Santos Dela Cruz Jr
```

— the suffix riding on the last name exactly as the web app puts it there, and the display
name composed by the web app's own rule. A record made on a phone is now indistinguishable
from one made in a browser.

**The gap was validation.** `WN-100` added the middle name and suffix as fields and never
validated them. `apps/web`'s `optionalName` allows empty and then holds anything else to the
same letters-only pattern as a required name, capping a suffix at 32 — so the web app rejected
"Juan123" as a middle name and mobile sent it. Optional had quietly come to mean unchecked.

Both fields now follow the same rule, with the same messages the required fields use, and the
suffix keeps its shorter ceiling while a middle name keeps a name's.

### Worth naming

The field-level alignment was easy to see and was done; the *rule*-level alignment was
invisible until someone asked the question directly. **Two clients agree when they accept and
reject the same things, not when they collect the same things** — and a field added without its
rule is the half of that which looks finished.

---

## WN-115 — the code screen blamed the app for an empty box

Reported: tapping **Email me a sign-in code** shows *"We can't check your code yet."*

The route works. Verified against the running server:

```
POST /auth/email-otp/send-verification-otp  {"email":"…","type":"sign-in"}   ->  200 {"success":true}
POST /auth/email-otp/send-verification-otp  {"email":"","type":"sign-in"}    ->  400 INVALID_EMAIL
```

The entry navigated with **whatever was in the field, empty included**. `SignInCodeRoute`
requests the code on mount, `requestCode` throws on the 400, and the route's catch sets
`isAvailable: false` — whose copy is `mfaUnavailableTitle`, *"We can't check your code yet"*.
That message is for a capability the app does not have (AUTH-2's transport, `R-01`), and here
it was shown for a blank text box.

**The screen that owns the field is the one that can say what is missing**, and the only one
that can put the cursor back in it. The address is now validated before navigating, using
`EmailValidator` — the same rule ONB-5 applies — and refused with the same two messages ONB-5
uses for the same two mistakes, so one problem does not get two vocabularies.

The snackbar's title was briefly the button's own label, which reads as the app repeating what
the user just pressed. It names the field instead.

### The shape

`WN-089` removed a control that could not succeed. This is the same rule one level down: **a
control that can only succeed under a condition must check the condition, not discover it
downstream.** By the time the code screen has the 400 it knows only that something failed —
it has no field to focus and no way to tell "no address" from "the server is down", so it says
the honest thing available to it, which is the wrong thing.

---

## WN-116 — a warning that was always there, and therefore invisible

Asked why a fresh backend start always logs:

```
WARN [EmailVerifiedGuard] Session context missing; request denied
     method=GET path=/api/v1/onboarding/progress
```

Because the app asked. `OnboardingResumeController` resolves the resume point on **every**
launch, and it asked the server for onboarding progress unconditionally — before sign-in,
with no session to identify anybody. `GET /onboarding/progress` is per-user, so the only
answer available is "who?", which the guard gives correctly.

Nothing was broken. The request could never succeed, the client already swallowed the failure
by design, and the warning was the backend truthfully reporting a question it could not
answer. It is now asked only when there is a session to ask about.

### Why this is worth more than one wasted request

**That line was in every backend log sent during this session**, and I read it as background
each time. It sat directly above `MISSING_OR_NULL_ORIGIN` in the log that produced `WN-108`,
and above the sign-in failure that produced `WN-110`. Three notes went past it.

It was never the cause of those. But it was noise of exactly the kind that makes a log harder
to read — permanent, genuine, and unrelated — and its permanence is what made it unreadable.
**A warning that is always there teaches people not to look at warnings**, including the
person who wrote the code that emits it.

The fix is one condition. The value is a log where a new line means something new.

---

## WN-117 — a way in is somewhere you leave

Reported: signing in succeeds and the screen does not change.

Traced in one call, which is what `RouteRules.resolve` being a pure function is for:

```
signed in, on /login, onboardingDone=true   ->  /
signed in, on /login, onboardingDone=false  ->  STAYS ON /login
```

Rule 1 opens with an allowance `WN-083` added so a way-in screen is **reachable** while
onboarding is unfinished — the fix for "the tap does nothing" on the sign-in entry, the code
screen and ONB-5's duplicate routing. It had no session test, so it also pinned the user to
that screen the moment they succeeded: rule 4, which sends a signed-in user off a way-in
screen, was never reached.

`hasSession` is exactly the difference between *on the way in* and *already in*, and the
allowance now carries it.

### Why it appeared today and not in March

`isOnboardingDone` is false on both paths that reach this, and one of them is new: **"Sign Up"
clears the flag** (`WN-111`, yesterday), so anyone who tapped it and then signed in was stuck.
The other has always been there — a fresh install signing in from Annex A screen 1 — and had
simply never been walked.

### The gate caught its own blind spot

`NAV1-T24..T26` (`WN-113`) is the table built two hours ago for exactly this class, and it did
**not** catch this. Every row asked *"can the user get **to** this screen?"* and none asked
*"can they get **away** from it?"* — the table encoded half the question, which is the same
half `WN-083` fixed and the same half its own fix then broke.

`NAV1-T27` is the other half: signing in must move you off `/login`, a code must move you off
`/login/code`, and the way in must still be reachable before that. **A destination is not a
place you can only arrive at.**

---

## WN-118 — what can be checked exhaustively, and what cannot

`WN-117` was caught by `NAV1-T24..T27`, a table of controls somebody thought to write down —
and it was **missed** by that same table two hours earlier, because every row asked whether a
user can get *to* a screen and none asked whether they can get *away*. That is a poor
foundation for a class of defect now at four instances (`WN-083`, `WN-089`, `WN-111`,
`WN-117`), so the obvious next move was to replace the list with a property.

`NAV1-T28` is that property, over **every** published route × every auth state: follow the
redirects and you must stop, and a route the rules send you to must not itself redirect. No
cycles, and placement is idempotent.

### It does not catch the thing it was written for, and that is the finding

Reintroducing `WN-117` — removing the session test from rule 1's allowance — leaves
`NAV1-T28` **passing**. The contract table fails, as it should.

The reason is worth keeping. In all four defects the loop does not run through the rules; it
runs through a **person**. `/login` settles perfectly well — it just settles on `/login` when
the user has already signed in, or Welcome settles on Welcome when the user has just asked for
sign-in. Nothing cycles. The rules place the user exactly where they say, and where they say
is wrong.

**A property can prove the rules are consistent. It cannot know where a user meant to go.**
That is intent, it lives in the controls a screen offers, and it has to be written down by
someone who knows what the button is for.

So both stay, with the division stated rather than implied:

* `NAV1-T28` — exhaustive over routes, checks the invariant, needs no maintenance, and would
  catch a redirect loop the day one is introduced.
* `NAV1-T24..T27` — hand-written, covers intent, and is the only one that has ever caught
  anything in this class. **A control added tomorrow is uncovered until someone adds a row.**

The honest reading is that the table is load-bearing and the property is a safety net, which
is the opposite of what I expected when I started writing the property.

---

## WN-119 — the session was written and never read

Reported: sign-in works, then closing and reopening the app leaves the user signed out.

`grep -rn "\.restore()" lib` returned **nothing**. `SessionController.adopt` writes the
session to the Keychain, `restore` exists to read it back, and no code ever called it — so
every launch began at `unknown`, `hasValidSession` answered false, and the router placed a
returning user at sign-in.

FR-AU-01 is one sentence: *"Given a valid session, when the app reopens, then no
re-authentication is demanded."* `main` now restores before `runApp`.

**Before, not after.** The redirect runs on the first frame, so a session arriving later would
place the user at sign-in and then pull them to the home page — a flash of the wrong screen on
every launch, which is the thing the criterion is really about. It is one Keychain read.

**And guarded.** `TokenStore.read` already turns a malformed record into "no session", but the
Keychain call beneath it can fail outright, and this is now awaited before the app exists: an
uncaught throw would be a blank screen rather than a sign-in screen. Signed out is a
recoverable answer; no app is not.

### The three-state detail worth keeping

A fresh controller reports `unknown`, not `signedOut` — *"have not looked"* rather than
*"looked, nobody there"*. The first draft of the test asserted `signedOut` and failed, which is
the distinction earning its keep: `hasValidSession` reads both as false, so the user is placed
identically, but only one of them means the vault has actually been consulted.

### How it survived

Every part worked. `adopt` wrote, `restore` read, `TokenStore` round-tripped, and each had
tests. Nothing called `restore`, and no test asked whether anything did — the same shape as
`WN-109`, where `Authorization: Bearer` was implemented in three places and attached in none.

**A capability that exists and is never invoked passes every test of the capability.** Both
were found by a person using the app, and both are one line: the missing call site.

---

## WN-120 — FR-AU-04's second half was declared, documented, and never called

`WN-109` and `WN-119` were both "a capability that exists and is never invoked": the bearer
token implemented in three places and attached in none; `restore` written, tested, and called
by nothing. Two instances is a pattern, so rather than wait for a third to be reported, the
question was asked directly — which public capabilities have no call site?

`grep` over `lib`, excluding each symbol's own file:

```
refresh(        9
revoke(         0   (called by signOut, in the excluded file — a false positive)
markLocation(   0
returnPath      0
```

`markLocation` is declared, carries a doc comment saying *"Called by the route shell as
navigation happens, not by screens"*, and **the route shell never called it**. `returnPath` was
read only inside its own file.

So FR-AU-04's second half — *"after success, back to the prior context with in-progress data
preserved"* — did nothing. A session ending mid-task returned the user to the front page,
which is the exact outcome `markLocation`'s own comment says it exists to prevent.

Three things were needed and none of them existed:

* **Recording.** The router now marks guarded locations, which is where the doc always said
  it should happen. Not the ways in — returning a user to `/login` after they sign in is a
  loop — and not Annex A, which resumes by *step* through ONB-11 rather than by path.
* **Surviving.** `adopt` cleared the path, one instruction before the only moment it could be
  used. It survives now, and `takeReturnPath` spends it: one interruption, one return.
* **Using.** Rule 4 said `home` unconditionally. It returns the user to where they were, and
  falls back to home when there is nowhere — which is the ordinary deliberate sign-in.

### A test asserted the defect

`AUTH1-T08` contained *"adopting a fresh session clears the return path"* — inside a group
named **"expiry returns the user where they were (FR-AU-04)"**. The criterion and its own test
contradicted each other, and the test won for months because nothing consumed the value either
way, so neither behaviour was observable.

That is the shape worth remembering. **A test can pin the wrong half of a feature in place when
the other half does not exist yet** — and it looks like coverage the whole time.

---

## WN-121 — signing out made the app new again

Reported: signing out lands on Annex A screen 1, *"I thought this is only shown when the app
is first installed."*

It is, and the app had no way to know it was not. `hasCompletedOnboarding` was set in exactly
one place — Annex A screen 10 — so it recorded *"somebody finished onboarding on this device"*
and nothing else. Anyone who **signed in** rather than onboarding never set it: a reinstall, a
second handset, a returning user, and every account made during this session's testing. Sign
out, and the rules correctly read an unset flag as a first run.

**Signing in is proof the flag should be set.** Onboarding is a first-run flow whose purpose is
to produce an account; someone presenting credentials for one has demonstrated it exists. The
three ways in — password, one-time code, Google — now record it.

### The three that must not

`adopt` has six call sites and they split exactly down this line. ONB-5 and ONB-6 adopt a
session **during** Annex A, because AUTH-1 issues one at verification, and the Google shortcut
adopts one at screen 3. Marking there would make rule 2 sweep the user off onboarding between
screens 6 and 7 — the same ejection `WN-094` fixed, reintroduced by the fix to a different
problem. ONB-10 still sets it for the users who arrive that way.

A test asserts both halves: every way in records it, and none of the three onboarding sites
does.

### What this says about the flag

It is named for what it stores and not for what it is asked. Every question put to it this
session has been *"does this device have an account holder?"* — `WN-082` (should sign-in be
offered), `WN-111` (should Sign Up work), and now this — and "did somebody complete Annex A"
is a poor proxy that happens to coincide most of the time.

It still cannot tell a second person on a shared handset from the first, which `WN-082` and
`WN-112` both record. The device is the only thing available to ask.

---

## WN-122 — the error was shown, and it was about something else

Reported: three wrong passwords, and *"I don't see any error handling on the interface."*

The handling was there. Driving the screen with a rejected sign-in shows a snackbar, first
time, every time. It said:

> **Please sign in again**
> For your security, we signed you out after a while away. Your progress is saved.

Which is why it did not read as error handling: **it was not about what happened.** The user
mistyped a password and was told a session they never had had expired while they were away.

The shell maps 401 to `FailureKind.unauthorized`, and that copy is right almost everywhere —
a 401 on a guarded route *is* an expired session. It is wrong on the one call that **creates**
a session, where nothing can have expired and a 401 can only mean the credentials were
refused. Decided by the call rather than by the server's code, because that is the fact that
makes it certain: `sign-in/email` has no session to lose.

The message now says what was wrong and what to do, and points at the one-time code — because
someone whose password is wrong may never have set one (`WN-089`). Every other failure keeps
FND-6's words and its support code; only 401 is reinterpreted, and a test asserts that
boundary.

### Why this is worth a note

Nothing was broken. The snackbar rendered, the failure was typed, the copy came from the
catalogue, and FR-GEN-05 was satisfied throughout — this screen used to print the server's own
message and was corrected long ago. Every gate passed and every layer did its job.

**Correct handling of the wrong classification is indistinguishable from no handling**, to the
person reading it. "I don't see any error handling" was an accurate report of a screen that
had some.

## WN-123 — Two of the three sign-in failures cannot be told apart, and that is the server being right

**Asked:** show the right error for a wrong password, an unregistered email, and so on.

**What the running backend actually answers.** All three cases are byte-identical:

| attempted | status | code |
| --- | --- | --- |
| registered address, wrong password | 401 | `INVALID_EMAIL_OR_PASSWORD` |
| address with no account | 401 | `INVALID_EMAIL_OR_PASSWORD` |
| account that has no password (OTP-only) | 401 | `INVALID_EMAIL_OR_PASSWORD` |

This is deliberate. Answering "no account with that email" turns the sign-in form into a
membership oracle: anyone may ask it whether a given person holds a Q-Legal account, and for
a notarisation service the *existence* of an account is itself disclosure. The app must not
defeat it, and no amount of client work can — the information is not on the wire.

So the copy names what is shared and true — the pair did not match, check both — and does not
claim to know which half was wrong.

**What the server does distinguish, and now says.** A 429 carries `Retry-After`. That arrives
as `retryAfter`, the same test `HttpRecoveryClient` makes, and read `FailureKind.server` —
"something went wrong on our side" — for a user who had simply tried too fast. It now says
"Too many attempts" and to wait.

**The defect underneath, which is the part worth keeping.** `QFailure.serverCode` has existed
since WIR-5 for exactly this — branching on *why* without parsing English — and its own doc
says it was added once "rather than a fourth time in a feature". `WN-100` needed a duplicate
signal, found `serverCode` empty, and added a second field, `errorCode`, with **no filter at
all**. A fourth time, and an unfiltered one: any string in the body's `code` would have
travelled in it, into logs.

`serverCode` was empty for one reason. Its filter was `^[a-z][a-z0-9_]*$` — lower case only —
and Better Auth answers in upper. Every code the backend ever sent had been silently discarded,
including the `mfa_required` one `isMfaRequired` watches for, which could therefore never have
fired against the real server.

Case was never the property that kept a message out. **No spaces, bounded length, no `@` or
`.`** is, and an email or a sentence fails those whatever its case. The filter now accepts
either case, `errorCode` is deleted, and the duplicate-account check reads the filtered field.

`'Forbidden'` came out of the test's prose list rather than being made to pass: a single
capitalised word is shape-identical to a code and names nobody, so no filter can separate them
and none needs to. Pretending it could is what cost the real codes.

**Two guesses that a filter had been hiding.** `isMfaRequired` compared exactly against a
lower-case constant, so it would have missed `MFA_REQUIRED`; it now compares case-insensitively.

**Left alone deliberately:** the 401 copy does not vary by cause, and a test asserts it cannot.

## WN-124 — Nothing in the app reacted to a 401

`FailureKind.unauthorized`'s own documentation reads "The session is no longer valid.
AUTH-1 owns what happens next." Nothing owned it. A repository-wide search for that value
found three uses: the copy deck, the sign-in screen's wrong-password branch, and one throw
inside the realtime socket. No handler, no redirect, no sign-out.

**Verified against the running backend**, in the app's exact shape — bearer token, `Origin`,
no cookie. Sign up, sign out to revoke, then present the same token:

| route | with a revoked token |
| --- | --- |
| `GET /profile/me` | `401 UnauthorizedException` |
| `GET /appointments` | `401 Authentication required` |
| `GET /onboarding/progress` | `401 Authentication required` |

The router decides on `hasValidSession`, which reads the **locally stored** session. So a
user whose session had been revoked or had expired stayed inside the signed-in shell, every
screen failing, and nothing telling them why or sending them to sign in. Worse on the
document list, which by design turns any error into an empty list (`_safely`, so that one of
its two sources failing does not take the other down): a dead session read as **"you have no
documents"** — the app confidently reporting an empty account.

Relaunching did not clear it either. `restore()` reads the vault and believes what it finds,
so the dead credential came back every launch.

**Fixed** with the shape WIR-7's MFA interceptor already established: an interceptor after
FND-6's shell, observing the *mapped* failure so the mapping stays the shell's (FR-GEN-05),
that calls a new `SessionController.expire()`.

`expire()` is deliberately not `signOut()`. The return path **survives**, because the user
did not ask for this and FR-AU-04's second half is to put them back where they were. The
device is **not** purged: SEC-05's purge is the consequence of a deliberate sign-out, and
wiping someone's drafts because their session lapsed while they made coffee would destroy
work they never chose to abandon. The token alone is cleared, so the next launch cannot
resurrect a credential the server has already refused.

**No refresh is attempted, and the reason is worth recording.** `renew()` is documented as
"401 recovery", and against Better Auth's `bearer()` plugin it cannot be: `HttpAuthClient`
builds its `Session` with `refreshToken: issued` — the refresh token *is* the access token.
Renewing re-presents the credential the server just rejected. Doubling the requests on a
dead session to arrive at the same place is not recovery.

**Every `/auth/` route is excluded.** A 401 from sign-in is a wrong password, and the trap
this guards is a signed-in user re-authenticating, mistyping once, and being signed out by
their own typo. A 403 is excluded too: `/quicksign` answers `403 "Only ENPs can use
QuickSign"` to every ordinary client on a perfectly valid session.

**Swept the other authenticated routes while a real token was in hand.** Two 403s are the
backend being right and the client already coping: `/quicksign` as above, tolerated by
`_safely`; `/files/uploads` answers `403 "Sub-organization access denied"` to a freshly
registered client even after `ensure-client`, which is WIR-12's question and not this one's.
`GET /push/devices` 404s, and the client only ever POSTs there — an artefact of the sweep,
not a defect.

**Noticed, not acted on:** `POST /auth/sign-up/email` returns `emailVerified: true`
immediately, and `GET /email/verification/status` agrees. If that is the deployed
configuration rather than a dev convenience, ONB-6's verification step is asking users for a
code the server does not require. Worth a decision before release; it is a backend
configuration question, not a client one.

## WN-125 — The error was in the widget tree and never on the screen

Reported four times now: a wrong password produces no visible error. `WN-122` changed the
words and `WN-123` changed which failures are distinguished, and the report did not change,
because neither touched what was actually wrong.

The screen has reported a failed sign-in since FND-6, through a `SnackBar`. Pumping the
**whole app** — the real router, `app.dart`'s builder, `SupportScope`, the real
`HttpAuthClient` over the real shell against a `401 INVALID_EMAIL_OR_PASSWORD` — shows the
copy appearing and `AwesomeSnackbarContent` occupying a genuine on-screen rectangle. In a
headless 800x600 viewport the overlay is fine. On a phone it is transient, it floats at the
bottom edge where the keyboard and FND-4's help affordance both live, and a user who has
just typed a password is looking at the field, not the bottom of the screen.

**Every test for this passed throughout.** They asked `find.text`, which finds a widget in
the tree whether or not a person could ever see it — and finds it just as happily inside an
overlay that has already animated away. Four rounds of "fixed" against a test that could not
fail is the real lesson here: presence in the tree was never the property that mattered.

The report now renders **on the form**, immediately above the control that produced it, and
stays until the next attempt. SF-08 and FR-GEN-05 both asked for exactly this — "the
explanation belongs beside the control that caused it, not in a dialog the user has to
memorise and dismiss" — so this is the shell's own stated rule, applied to the one screen
that had been exempt from it. It is a `Semantics(liveRegion: true)` so a screen reader
announces it on arrival.

Three assertions now cover what the old ones could not: the report lies **within the
viewport** with non-zero size, it is **still there sixty seconds later**, and a fresh attempt
**clears** it so a stale refusal cannot sit under the spinner of the next try.

That third test failed first time round for an instructive reason. With an instant fake
server the second failure lands in the same frame that cleared the first, so the clearing is
unobservable; the fake now takes 200ms, like a real one. And the tap missed entirely — the
banner pushes the button down in an 800x600 viewport — which is worth recording because a
missed tap makes a "findsNothing" assertion pass for precisely the wrong reason.

**Not established:** that the overlay was invisible *on the reporter's device* specifically.
It cannot be reproduced headlessly and no screenshot was taken. What is established is that
the overlay was the only report, that it is transient and bottom-anchored, and that the
inline form error has none of those properties.

## WN-126 — "Verify my identity" went to the home page

Reported as: the button does nothing, it just goes back to the dashboard. Confirmed by
calling the rules directly — for a signed-in user whose onboarding flag is set, all three
identity routes resolve to `/`:

```
/onboarding/identity   -> /
/onboarding/id-capture -> /
/onboarding/liveness   -> /
```

Annex A screens 7–9 are onboarding screens, so `isOnboardingScreen` claims them, and rule 2
sweeps a signed-in user off any onboarding screen once onboarding is done. That rule is
right for screens 1–6: a finished user landing back on "Your name" has a stale page, not an
intention. Identity verification is the exception, and it is the *only* exception — the one
part of onboarding a user is meant to return to afterwards.

**Two documented contracts depended on the route and neither worked.**

`DeferredVerification` (FR-ON-RES-03) exists so that "just exploring" can defer identity
checks, and its `entryStep` is `identityIntro` — chosen deliberately, with its own comment:
"Screen 7, not screen 1. They have already given their name, their email and their intent;
sending them back through those is the 'restart from zero' the ticket's problem statement is
written against." Every user who took that path finished onboarding, which set the flag,
which made that entry step redirect home. **The contract was dead on arrival.** Its unit
tests all passed, because they assert what `entryStep` *is*, not that navigating to it
arrives.

Settings' "Verify my identity" (`setProfileVerify`) is the second, and the re-verification
`setLegalNameWarning` warns about after a legal-name change is the third.

Rule 2 now allows a signed-in user onto the identity screens, and nothing else changes:
screens 1–6 are still swept, a signed-out user is still sent to sign in, and rule 1's
mid-onboarding behaviour is untouched. Four tests pin each of those, because the narrowness
is the point.

**This is the fourth time this file has produced the same symptom** — a tap that appears to
do nothing (`WN-082`, `WN-083`, `WN-089`, and now this). Every one was a route the rules
classified into a category that then redirected it away, and every one was found by somebody
tapping the screen rather than by the tests around it. The pattern is worth naming: a
control that cannot reach its destination is indistinguishable, to the user, from a control
that is broken, and route *classification* is not covered by testing the route's *screen*.

**Behind the door, honestly:** `HttpIdCaptureSdk` reports `isAvailable: false` until the KYC
SDK licence lands (`R-04`), and the capture screen renders `_ProviderUnavailable` rather
than a shutter. So the button now arrives at a screen that explains verification is not yet
available, instead of silently returning to the dashboard. Reaching an honest wall is the
fix; removing the wall is `R-04` and needs the licence.

## WN-127 — `R-04` was never a licence problem

The KYC provider has sat behind `R-04` — "KYC SDK licence" — since ONB-8, and every screen,
seam and note downstream repeated it. `http_id_capture.dart` said it in so many words: "what
is missing is the **native SDK licence and keys**".

Nobody re-checked it. Asked directly, with a real bearer token, the running backend answers:

```
POST /api/v1/onboarding/hyperverge/start  ->  200
{"transactionId":"53228e40-…","sdkToken":"Bearer eyJhbGciOiJSUzI1NiJ9…","appId":"j8s8w5",
 "workflowId":"onboarding","sdkVersion":"…"}
```

A signed, transaction-scoped SDK token. **The credentials have been configured all along.**
What was missing was a client package to consume them — and `hyperkyc_flutter` is
HyperVerge's own, on pub.dev, needing no private repository credentials. Its
`fromAccessToken` constructor takes exactly the three fields `startAttempt` already returned.
A blocker nobody re-examined outlived the thing that was blocking it, and three tickets
stayed PARTIAL behind it.

**One claim here was wrong until a build disproved it.** Reading `hyperkyc_flutter`'s own
`android/build.gradle` — which declares `mavenCentral()` and nothing else — this note first
recorded the Android artefact as being on Maven Central. It is not:

```
Could not find co.hyperverge:hyperkyc:3.2.0.
Searched in the following locations:
  https://dl.google.com/dl/android/maven2/…
  https://repo.maven.apache.org/maven2/…
```

It lives in HyperVerge's own public S3 Maven repository, named only in the plugin's README,
and the app's root `build.gradle.kts` has to declare it. Still no credentials, so the
conclusion holds — but the reasoning that got there was inference from a build file rather
than a build, and `flutter build apk` is what caught it. Worth keeping next to `WN-125`: the
same mistake in a different costume, a check that could not fail standing in for one that
could.

**What the integration is.** The provider runs its own full-screen native flow, so screens 8
and 9 are the explanation either side of it, not a viewfinder. Screen 8's shutter was
`onCapture: () {}` — an empty callback behind a control only drawn when the provider was
available, which it never was, so the emptiness was unreachable and therefore invisible.
`capture` now launches the workflow, reports the raw provider status to the callback the
server already implements, and maps the verdict.

**The mapping is where the judgement is**, so the launcher is injected and every verdict is
asserted without a device:

| provider verdict | outcome | why |
| --- | --- | --- |
| `auto_approved`, `manually_approved` | accepted | both are approvals |
| `auto_declined`, `manually_declined` | rejected, reason `unclear` | the callback carries no reason (`R-22`); a guessed "too blurry" sends the user to retake a photo that fails identically |
| `needs_review` | needs review | a human will look |
| `ongoing` | **needs review, never accepted** | an unfinished workflow read as a finished one is the one mistake here that puts an unverified person through identity verification |
| `user_cancelled` | cancelled | a decision, not an attempt |
| `error`, or no status | a failure, not a rejection | the user did nothing wrong and can fix nothing |

Acceptance goes to screen 10, **past** liveness: the `onboarding` workflow performs the
selfie itself — that is what distinguishes it from the `liveness` workflow VID-1 uses — so
routing through screen 9 would ask for a second selfie the provider never needed. Screen 9
keeps its route for the assisted alternative. Needs-review advances too: the server holds the
verdict and the transaction gate reads it, so finishing onboarding is not the same as being
verified, and blocking here would strand a user with nothing to do.

**One thing passed through on trust, and recorded as such.** The server forwards
HyperVerge's `authToken` verbatim, prefix included, and the native SDK is closed-source, so
whether it wants `Bearer eyJ…` or the bare JWT could not be settled from any source
available here. It is passed exactly as the server gives it — the client second-guessing the
provider's own format is the worse default — and a test pins that choice so the decision is
visible. If capture fails with an auth error on device, this is the first line to suspect.

Camera permission is declared on both platforms; the privacy declaration already accounted
for KYC camera use (INT-03).

**Not established: that a capture completes end to end.** That needs a device, a real ID and
a real face. What is established is that the token reaches the SDK unchanged, every verdict
maps as tabled, an unconfigured server still draws no shutter, and the Android build
resolves the native artefacts.

## WN-128 — The ID pose, delivered

`qee-id.json` arrived at the repository root as `lfvideo2lottie` output: 1292x1604, 25 fps,
38 frames, every one embedded as base64 — 1.33 MB. Decoding a middle frame confirms the
artwork before filing it: Qee, in the hoodie, holding an ID card. That is Annex A screen 7's
pose, and `QeePose.holdingId` has existed for it since ONB-7 with the comment "measured once
the pose is delivered".

**The right path is the one the enum already declares.** `assetPath` is
`assets/brand/qee/qee-$assetName.json` and `holdingId`'s asset name is `holding_id`, so the
delivery becomes `assets/brand/qee/qee-holding_id.json` — not `qee-id.json`. A file at the
delivered name would have been bundled, budgeted and ignored, because nothing looks for it.

Processed with the existing pipeline rather than by hand: the source is preserved at
`docs/design/qee/qee-holding_id.source.json` beside the other four, and
`scripts/design/optimise-qee-lottie.py` produced the bundled asset at `--width 400
--quality 80`, matching every pose already shipped.

```
qee-holding_id.source.json: 1.33 MB -> 0.59 MB (44%)
  = 10 KB json + 591 KB in 38 frames at 25 fps
```

601 KB against the **700 KB per-pose ceiling** (`WN-087`), with 99 KB of headroom, and the
brand pack at 3.2 MB of its 6 MB. Bundled as delivered it would have failed that ceiling —
which is what the ceiling is for. No frames were dropped: this delivery is 38 frames where
`qee-writing` was 75, so `--keep-every` would have halved an already short animation rather
than trimming a long one.

**Registering the pose was the whole integration.** `QMascotSlot.availablePoses` gates
`hasArtworkFor`, and both screens that want this pose — ONB-7's identity intro and NAV-1's
verification-required sheet — already asked for `QeePose.holdingId` and had been drawing
nothing. Adding it to the set, declaring `images/qee-holding_id/` in `pubspec.yaml`, and
recording the measured geometry lit both up with no screen change.

**Two tests added, both of which the existing poses already satisfied.** They cover the
failure mode this asset class fails *silently* by: `lottie` resolves images as real files at
`dirname(json) + u + p`, so a pose whose frames are missing — or whose folder was omitted
from `pubspec.yaml`, where asset directories are not recursive — renders an empty slot rather
than an error, which is precisely how the first delivery shipped (`WN-084`). One asserts
every referenced frame is on disk and that nothing still embeds base64; the other asserts a
pose in `availablePoses` has been measured, since `QMascotSlot` sizes Qee from geometry and a
null one draws to the wrong size quietly. Neither existed, and both would have caught the
original defect.

Geometry, from `measure-qee-geometry.py` over the bundled frames: `fillWidth 0.9650`,
`fillHeight 0.7887`, `bodyOffsetX 0.0050`, `reachX 0.4900`, `topOffsetY 0.1207`. The pose is
much wider in frame than its siblings — 0.97 against writing's 0.74 — because the outstretched
ID reaches nearly to the frame edge, which is exactly the asymmetry `PoseGeometry` exists to
carry rather than have every screen guess at.

**Five of nine poses are now delivered.** Four remain: `sent`, `headTurn`, `celebration`
and `neutral` — the last of which NAV-1 uses for home and empty states.

## WN-129 — A verification failure that said nothing to anyone

Reported from a device: "something went wrong on the verification, reference QL90". `QL90`
is `FailureKind.unknown`, and in `capture` it means one of two things — the SDK returned an
`error` status, or it threw before returning a status at all.

**Both arrived indistinguishable, and both discarded the only evidence there was.**
`HyperKycResult` carries `errorCode`, `errorMessage` and `latestModule`; `WN-127`'s
implementation read `status` and dropped the rest. So the failure reached the user as
"reference QL90" and reached the developer as precisely the same string. An integration
whose failures are all the same failure cannot be debugged, only guessed at — and guessing
at a closed-source SDK across a device boundary is how a day disappears.

The provider's diagnosis is now logged through `QDiagnostics` — debug-only, the same seam
OBS-1's analytics sink uses — and a throw is logged separately from a returned error, since
those have different causes and different owners. The numeric code also travels in
`serverCode` as `hyperkyc_<n>`: code-shaped by construction, so it passes the PII filter that
field exists for (`WN-123`) and can be branched on if a particular failure ever earns its own
recovery.

**Deliberately not guessed at.** Three causes are live and the log line separates them:

1. **The token may be web-scoped.** The backend's own client calls its endpoint "HyperVerge
   **Web SDK** auth: POST /v2/auth/token", the callback schema documents "raw status from
   HyperVerge **Web SDK** callback", and `start` answers `sdkVersion: 10.3.0` — the web SDK's
   version line. The client links the **native** SDK (Android 3.2.0, iOS 1.8.0). If a
   web-scoped token is not valid for the native SDK, the fix is the backend's and no client
   change reaches it.
2. **The `Bearer ` prefix**, passed through verbatim by `WN-127`'s deliberate choice.
3. **Something ordinary** — Android runtime camera permission, or `workflow_onboarding` not
   matching a workflow configured in the provider's dashboard.

Changing the token handling on a hunch would have swapped one silent failure for another and
returned a different reference code, which is why the diagnostic landed first and alone.
`WN-125` is the same lesson from the other end: the fix that cannot fail teaches nothing.

## WN-130 — "Verified" meant "finished onboarding"

Reported from a device: *"why is that identity verified already, i haven't done any KYC or
uploading of ID"*. Correct, and the app was wrong in the direction that matters least
forgivably on this product.

**The server had been answering all along.** `/profile/me` for a freshly registered account,
against the running backend:

```
"emailVerified": true,
"identityStatus": "unverified",
"identityVerificationValidityDays": 14
```

Nothing read `identityStatus`. `UserProfile` did not have the field. Both screens that show
verification computed it instead as:

```dart
final bool isVerified = !DeferredVerification.isOutstanding(furthest);
```

which asks *has this user reached the last onboarding screen*. That is a different fact
about a different thing, and it is true of everyone who registers by email and photographs
nothing. A verified **email** was being rendered, one inference away, as a verified
**identity**.

**It was not only a badge.** `home_route._startNotarization` reads the same flag and, when it
is true, goes straight to the notarisation wizard — skipping `VerificationRequiredSheet`
entirely. So the inference admitted an account that had never submitted an ID into the
notarisation flow. `http_id_capture.dart` refuses to fabricate an outcome because "this is
the one place in this app where a convenient lie is a legal problem"; two files away, the
same lie was being told by omission.

`WN-127` made it reachable more often, incidentally: acceptance and needs-review both route
to screen 10, so any completed provider flow — including one a human still has to review —
would have set the flag by arriving there.

Fixed by reading the verdict. `IdentityStatus` mirrors the contract's `IdentityStatusEnum`,
`UserProfile` carries it, and both screens ask the server.

Three deliberate leanings, all the same direction:

* **Unrecognised is unverified.** A status the server starts sending, a null, a missing
  field, `'VERIFIED'` in the wrong case — none may total "confirmed".
* **`pending` and `expired` are not verified.** `expired` is a check that *was* passed and
  has lapsed, which is what `identityVerificationValidityDays` exists for; treating it as a
  pass is the same class of error one step later.
* **False while loading, and false if the fetch failed.** The cost is offering a check to
  someone who has passed it. The alternative is what was just reported.

A source guard asserts neither screen returns to inferring from onboarding progress, in the
shape `route_background_test` already uses — because the defect is invisible to a widget
test. Both screens rendered perfectly. What was wrong was **which question they asked**, and
no assertion about output catches that.

## WN-131 — The camera failing, reported as the server failing

`WN-129` added the diagnostic; one device run spent it well:

```
[kyc] no verdict: status=error code=107 [redacted] message=Error setting up camera
```

**That single line closed all three hypotheses.** The SDK *launched*. So the token was
accepted, `workflow_onboarding` resolved against the provider's dashboard, and the `Bearer `
prefix `WN-127` passed through verbatim is correct — the token is not web-scoped in any way
that matters. None of the three guesses was right, and guessing at any of them would have
changed working code.

The failure is a camera that would not open, on an emulator. Android AVDs are commonly
configured with no camera, and the SDK cannot initialise against an emulated one. **Capture
cannot be tested without a physical device**, and no client change alters that.

**The second defect the line exposed is the one worth fixing.** A camera problem reached the
user as `QL90` — "something went wrong on our side" — which is wrong twice. It is not our
side. And unlike every other `unknown`, the person reading it can usually fix it: a denied
camera permission is the common real-device case and produces exactly this code. The one
failure in this flow the user *can* act on was the one telling them there was nothing to do.

It now says so, with a retry and a way back (SF-26). Kept out of `QErrorView` deliberately:
the shell's vocabulary has no kind for "your device would not give us the camera", and every
candidate resolves to blaming the server or routing to support, neither of which is the
action that resolves it.

**Only code 107 is classified this way** — the one observed. A guessed range would silently
relabel failures nobody has seen as "check your camera permission", which is the same error
as `R-22`'s invented rejection reasons in a new place. The diagnostic names any new code the
way it named this one, and the set is one line to extend once a real device produces
evidence.

## WN-132 — Settings had no way out

Reported from a device: *"after i press the settings page there seems no way to go back to
the dashboard or last page, no back"*. Three things had to line up, and all three were
individually defensible:

1. **SET-1 is `isFullScreen`**, deliberately — the registry cannot say "inside a tab but not
   its root" (`WN-056`) and Annex A-2's binding four-tab bar has no Profile destination for
   these screens to belong to (`WN-059`). So the tab bar is not underneath it.
2. **The router arrives by `context.go`**, which replaces the stack rather than pushing. So
   there was no system back gesture either.
3. **`SettingsScreen` drew no back control** — while its own three children, language,
   notifications and privacy, have each carried one since SET-1.

`SettingsRoute` already declared an `onBack` that goes home. It was called in exactly one
place: **after sign-out**. The handler existed, was correct, and was never offered to the
user — the same shape as `WN-126`'s unreachable route and `WN-127`'s empty `onCapture`, which
is now three in this codebase. A capability that exists and is never surfaced is
indistinguishable from one that was never built.

Fixed with the control its children already use, in their position. The parameter is
**required**, not optional: an optional way out is one a screen can be built without, which
is precisely how this one shipped.

Two tests pin it — that it is there and calls back, and that it is **labelled**, because
`QBackControl` requires a label for the reason its own assertion states: a bare chevron is
unannounced to a screen reader, and an exit that cannot be announced is not an exit.

**Swept all 30 full-screen routes for the same pattern**, SF-26 forbidding dead-end screens.
Settings was the only real case. `document_list_screen` matched the crude grep but is the
documents *tab*, with the nav bar underneath it. `booking_invite_screen` has no back and
needs none: it is a deep-link landing with three forward actions, and "back" has no meaning
when the previous screen was an email.

## WN-133 — The sign-in screen was still the template's

Asked to improve the sign-in interface. The constraint first: **there is no approved design
for this screen.** `mock_signin.png` is unapproved under DES-02, and the record says in so
many words that "nothing built here draws it". So this is not a redesign — drawing an
unapproved mock is forbidden, and inventing one is worse. It is the screen being brought onto
the design system that every other screen already uses.

What was there was Turbo Template scaffolding, and it showed in four ways.

**It led with `Icons.rocket_launch_rounded`** — a startup-launch metaphor on the sign-in page
of a notarial service. It is now `BrandAssets.lockup`. That asset was declared, shipped at all
three densities and asserted by `ONB1-T01` since ONB-1, and **rendered by no screen in the
app**: the brand was in the bundle and nowhere on it.

**Every string was hardcoded English** — the heading, the sub-heading, both field labels, the
button, and all four validator messages — bypassing l10n entirely on a screen that NFR-LOC-01
covers like any other. The email field now uses ONB-5's existing copy for the same field
rather than a second vocabulary for the same mistake on a different screen.

**Spacing was raw literals**, which is what the DES-12 baseline for this file was carrying.

**And the password rule was a lie.** The field required six characters. Against the running
backend:

```
7 characters -> 400 PASSWORD_TOO_SHORT
8 characters -> 200
```

So the form accepted a password, told the user it was fine, and the server then refused it.
**A client validating to a boundary the server does not have is worse than one that does not
validate**: it teaches a rule that is not real, and the user learns it by being wrong twice.
Registration already said "At least 8 characters" (`onbPasswordHint`); sign-in was the only
screen disagreeing with both the server and its own sibling.

**The a11y gate earned its place here.** The lockup was first wrapped in `Semantics`, which
announced it twice, and the gate rejected it for not being classified where it reads — on the
`Image`. It is now `semanticLabel`, described rather than decorative: naming which app is
asking for a password is worth announcing on the one screen where a credential is about to be
typed.

**Deliberately not done:** swapping `AppTextField`/`AppButton` for `QTextField`/`QButton`.
`QTextField` is `errorText`-driven and has no `validator`, so adopting it means rewriting this
form's validation — a real change to the sign-in path, days after `WN-107` and `WN-110` got it
working, and not something to bundle into a visual pass. The field styling therefore still
differs from the rest of the app, and that is the remaining gap on this screen.

## WN-134 — The sign-in code entry, removed by request

Asked to hide "Email me a sign-in code" on the sign-in screen. Done, and it took two other
things with it that would have been quietly wrong had only the button gone.

**The copy pointed at it.** `signInWrongCredentialsBody` ended "…or use the sign-in code
instead" and `signInThrottledBody` said the same — both written three days ago in `WN-123`.
Advice naming a control the screen no longer draws is the dead end SF-26 prohibits, worded
politely. Wrong-credentials now says "or reset your password", which exists; the throttle copy
just says to wait.

**Two tests were pinned to it.** `WN089-T01` asserted the entry was present and `WN115-T01`
that it validated the address first; both are gone with the control. `WIR26-T02` used it as
its example of "the ways in that do work are still offered" when Google is unconfigured, and
now names the two that remain.

**One test survives, because the route does.** `/login/code` is still registered and still
reachable by deep link, and `isAuthRoute` is an exact-equality list — `/login/code` being
nested under `/login` buys it nothing. That exact distinction has produced a silently dead
control three times (`WN-083`, `WN-089`, `WN-126`), so the redirect rule keeps its test even
though nothing in the app now links to the screen.

**What was given up, and when it will matter.** The control's own comment records why it
existed: BEN-6 created accounts passwordlessly, so its owner reinstalling reaches sign-in and
finds only a password field they never set.

That is safe **today**, and only today. Registration now collects a password, and Google
sign-in is not drawn while `BEN-7` is unconfigured, so no account without a password can
exist. The moment Google accounts do exist, one of them will reach this screen with no
password, no code entry, and no working reset — Better Auth answers `Credential account not
found` for a reset against an account with no credential, observed earlier in this session.
That is a lockout, and it is the dead end this control was added to prevent.

**So this is not "removed", it is "removed until `BEN-7`".** Recorded here rather than left to
be rediscovered by the first Google user, and the route, the copy key and the redirect rule
are all still in place so restoring it is one widget.

## WN-135 — The home screen's dominant action was unreadable in dark mode

Asked to improve the dashboard. Unlike `WN-133`'s sign-in screen, this one is **Annex A-2
screen 1, binding under DES-01**, and already fully on the design system — tokens, l10n,
semantics, `QGuidanceSlot`, `QMascotSlot`. Its own comment states the visual hierarchy *is*
the requirement, not decoration. So the job was to find what was broken, not to restructure
what is approved.

**Found by rendering the screen to an image and looking at it**, which none of the twenty-three
tests on this screen had ever done. In the dark theme the hero card — the single dominant
action, FR-NAV-01 and SF-12's whole point — was painted near-black on a dark purple gradient.

> **Correction, same day.** This note first described that as affecting users. It does not, yet:
> `darkAppearanceEnabled` is `false` and `themeMode` therefore returns `ThemeMode.light`
> unconditionally, so no user can reach the dark theme while open item #11 is unanswered
> (`WN-008`). The defect was real and the fix is right — it is what makes dark correct on the
> day it ships — but it was latent, not live, and saying otherwise overstated it.

`QCard` already defends against this. Its hero tone wraps children in a white
`DefaultTextStyle` and `IconTheme`, "because its background is fixed by the gradient rather
than by the theme". `_PrimaryCard` overrode that with `theme.colorScheme.onPrimary`, which
is white in the light scheme and **dark** in the dark one. The card's guarantee was correct
and the caller defeated it.

**The first fix broke the light theme, and that is the part worth keeping.** Removing the
colour so the card's default would apply does not work: `theme.textTheme.titleLarge` carries
its *own* colour, and a non-null colour in a widget's style beats an inherited
`DefaultTextStyle`. The guarantee can only be inherited by text that sets no style at all —
which is not how any of these screens are written.

So the contract is named rather than implied. `QCard.heroForeground` is public, the card
paints from it, and a caller that must set a text style sets that colour with it instead of
`onPrimary` — which tracks the theme, and this surface does not.

Two tests pin it, one per theme, by reading the **resolved paint colour** through
`RenderParagraph` rather than `Text.style`. That distinction matters: `Text.style` answers
what the widget asked for, not what the user sees, and it would have passed for both the
original defect and my broken fix. It is `WN-125`'s lesson again — presence and intent are
not the same as what is on the screen.

**Two things deliberately not done.** No SVG icons: `flutter_svg` is not a dependency, and
introducing icons on a binding annex screen is a design deviation needing DSG-1 sign-off,
which `WN-100`'s two are still waiting on. And the empty-state gap is not mine to close —
it asks for `QeePose.neutral`, undelivered, so `QMascotSlot` holds a 72x72 blank on purpose
(a placeholder reads as a failed load). It fills itself when that pose arrives.

## WN-136 — A domain icon set, and the rule that keeps it small

`WN-135` recorded that introducing icons on a binding Annex A-2 screen is a design deviation
needing sign-off. **Sign-off given by the product owner on 2026-08-31**, in session, for the
scope described here: two SVG icons on Annex A-2 screen 1, and `flutter_svg` as the renderer.
It does **not** extend to `WN-100`'s two outstanding deviations — the middle-name and suffix
fields on ONB-4, and the second field on ONB-5 — which remain unapproved and separate.

**The rule, which matters more than the two files.** A concept the whole world shares keeps
the platform's glyph: a chevron is a chevron, a gear is a gear, and redrawing them buys
unfamiliarity at the price of having drawn them. A concept that is *ours* has no platform
glyph and the nearest one misdescribes it. `Icons.description_outlined` is a file; every
document in this app has been signed and sealed by a notary, which is the product.

The app uses roughly forty distinct Material icons. Replacing them wholesale would need a
designed set, not forty glyphs invented here, and a half-migrated icon system reads as an
unfinished one — so the set grows only when a domain concept has no honest platform
equivalent, never to restyle one that does. Today that is two:

* `notarial-seal.svg` — an impressed disc and ribbon, for the hero card. The dominant action
  is "notarize", which is a seal, not an arrow.
* `signed-document.svg` — a page with ruled lines and a signature stroke, for document rows.

**`QIcon` behaves as `Icon` does, and that is load-bearing.** Size and colour come from the
ambient `IconTheme`, which is what lets the seal sit on `QCard`'s hero gradient and take
`heroForeground` rather than a scheme colour — an icon reading `colorScheme` would repeat
`WN-135` one commit after it was fixed. A test asserts every asset paints `currentColor` for
that reason, and another asserts the folder is declared in `pubspec.yaml`, because asset
directories are not recursive and a missing entry fails silently at runtime (`WN-084`).

`QOptionTile` gained `leadingIcon` beside its existing `icon` rather than replacing it: most
rows in this app lead with a platform glyph and should keep doing so. Both go through one
container, so a domain icon and a Material one are the same size, tint and tile — the only
difference between them is what they depict.

**A caveat on how this was checked, worth keeping.** The screen was rendered to an image and
looked at, which is how `WN-135` was found. But the document rows *appeared* broken in that
render — the title squeezed to 50px and wrapped 250px tall — and measuring showed the cause
is the **test font**, which draws every glyph as a full-width box and inflates text several
times over. No defect existed. So these renders are evidence about colour, structure and
placement, and **not** about text metrics; `WN-135`'s finding was a colour one and stands.
Reading a golden as though it were a device screenshot would have produced a confident fix
to nothing.

## WN-137 — The two open design deviations, signed off

`WN-100` recorded two departures from approved criteria and left them explicitly unresolved,
"so that sign-off is a decision rather than a discovery". **Both approved by the product
owner on 2026-08-31**, in session, on being shown what each one was:

* **ONB-4 — optional middle name and suffix.** The ticket excludes them: *"Out of scope:
  Optional middle name/suffix unless present in Annex A (they are not — excluded)."* They are
  built, because a Philippine middle name is part of the legal name and this flow goes on to
  check a government ID against it. A name that cannot match the document defeats the check it
  precedes.
* **ONB-5 AC 1 — "single email field".** The screen has two: email and password. `WN-100`
  established why against the running backend — `apps/web` offers only `signIn.email` and
  `signIn.social`, so an account created without a credential cannot sign in to the web app
  *ever*. A registration that produces accounts half the product cannot admit is not a
  registration.

**No code changed.** Both screens already ship as described; what changed is that they now do
so with approval rather than pending it. The tests that assert the deviated behaviour —
ONB-4's, which asserts the fields' *presence* and states why, and ONB-5's — stand as written.

Together with `WN-136`'s icon approval, **there are now no unapproved design deviations
outstanding.** The remaining blocked items are not design ones: `BEN-7` needs Google OAuth
clients and a real application id, `WN-092` needs a rate-limiting deployment answer, and
`R-04`'s successor — the KYC capture — needs a physical device rather than a decision.

## WN-138 — Dark appearance, approved and shipped

Annex E open item #11 — the dark-mode scope question `WN-008` raised — **confirmed by the
product owner on 2026-08-31**. `darkAppearanceEnabled` is now `true`.

**Flipping the constant really was the whole of the code change**, exactly as its own comment
predicted. `AppTheme.dark()` had been built and contrast-checked throughout, because
`open-items.md` #11 records that FND-1 owed the legibility check whichever way the scope
question went. The two tests that pinned the flag now assert the answer instead of the wait.

**But the token check is not the whole check, and enabling it proved that twice.**

`WN-135` was the first: token pairings prove the *palette* legible and cannot see a screen
that sets a colour of its own on a fixed surface. The second is the brand.

**The lockup is dark ink, and there is no dark variant.** Sampling every opaque pixel of the
delivered file against the dark surface `#2C0D46`:

| ink | share | contrast |
| --- | --- | --- |
| `rgb(72,0,96)` | 50.3% | **1.15:1** |
| `rgb(72,0,144)` | 20.3% | **1.34:1** |
| `rgb(168,24,120)` | 12.5% | 2.45:1 |
| `rgb(192,0,168)` | 7.0% | 3.04:1 |

WCAG asks 3:1 of a non-text graphic and 4.5:1 of text. "QUANBY LEGAL" is text. Seventy per
cent of the mark would have been all but invisible — on the dashboard header and the sign-in
screen both, and no contrast test in this repository looks at an image.

**The artwork is untouched.** DES-10 forbids redrawing or recolouring it and a dark-appearance
lockup is the Client's to supply. What changed is what sits behind it: on dark the file is
placed on the light surface it was drawn against, which is the ordinary treatment for a logo
with no dark variant. `QBrandLockup` does it once, for every screen, and it reverts to nothing
the day a dark lockup arrives — delete the helper.

**It also caught a duplication `WN-133` had created.** That note put the lockup on the sign-in
screen as a bare `Image.asset` — one screen doing for itself what the brand widget does for
all of them. Only the widget learned about dark, so the copy would have stayed invisible.
Sign-in now uses `QBrandLockup`, and the second copy is gone.

**Swept for the rest.** Settings and sign-in were rendered in dark and read correctly; the
hero card is right since `WN-135`; and the only other place setting a colour on a coloured
surface is the support affordance, which pairs `onPrimary` with `colorScheme.primary` — the
correct pairing, and one the token check does cover.

**Outstanding, and the Client's:** a dark-appearance lockup. Until it exists the backing is a
deliberate interim, recorded here rather than settled quietly.

## WN-139 — The dark appearance, swept

`WN-138` shipped the dark appearance and found two defects doing it. This is the sweep for
the rest, recorded so it is not repeated from scratch.

**The method, because it is the part that transfers.** Three passes, each catching what the
others cannot:

1. **The token pairings** (`contrast_report_test`) — already green, and they prove the
   *palette* legible. They see nothing else.
2. **A source sweep for colours the theme does not supply.** Every `color:` in
   `lib/features` resolves through `colorScheme` or `context.semanticColors`; **there are no
   hardcoded colours in feature code at all** — no `Colors.*`, no `Color(0x…)`, no
   `AppPalette.*`, save one `Colors.transparent` on a snack bar. The semantic extension has a
   dark variant (`AppDarkColors`), so it tracks the appearance too.
3. **Rendering screens and looking at them**, which is how both `WN-138` defects were found.

**What the sweep looked for specifically.** `WN-135`'s defect is a screen setting a colour of
its own on a surface the theme does not control. Two `colorScheme.onPrimary` usages remain in
feature code, both in `id_capture_screen`'s capture button, whose `Material` colour is
`colorScheme.primary` — that is the correct pairing, theme-driven, and covered by pass 1.
**No instance of the `WN-135` class survives.**

**Images, which no contrast test in this repository looks at.** Three are rendered:
`QBrandLockup` on the dashboard, sign-in and welcome — all one widget now, fixed in `WN-138`
— and the welcome backdrop. The backdrop is RGBA with a fully transparent field and pale
lavender foliage, so on dark it reads as light-on-dark and is `ExcludeSemantics` decoration
either way. No third image exists.

**Screens rendered in dark and read:** home, settings, sign-in, welcome. All legible — light
copy on the dark surface, the hero card correct since `WN-135`, the lockup on its ground since
`WN-138`.

**A limit worth stating.** These renders use the test font, which draws every glyph as a
full-width box. They are evidence about colour, structure and placement and **not** about text
metrics — `WN-136` records the false alarm that came of forgetting it. Nothing here rests on
reading text out of an image.

### And the light appearance, for completeness

Passes 1 and 2 answer for both appearances at once: the contrast report's light table is
green, and "no hardcoded colours in feature code" is a statement about the code, not about a
theme. Only the third pass is per-appearance, so it was repeated.

Six screens rendered together in one image — welcome, sign-in, home, identity intro, ID
capture and the document list. All read correctly: dark purple copy on the pale surface,
white on purple in the hero card and the primary buttons, the notarial seal legible on the
gradient, and the sign-in lockup correctly showing **no** backing chip, since that is the dark
appearance's and light is what the file was drawn for.

This is the expected result rather than a surprising one — light is what has shipped all
along, and every defect this session found in it (`WN-125`, `WN-132`, `WN-133`) was found by a
person using the app, not by a contrast check. Recording it so the question is closed rather
than open.

## WN-140 — The appearance had no switch

Asked where dark mode is toggled. **Nowhere** — `ThemeController.setThemeMode` was called by
nothing, and Settings' Display section offered only Language.

That was right while it lasted. `WN-008` gated the appearance itself, `setThemeMode` asserted
rather than no-opping quietly, and no control was drawn: a switch that cannot switch is worse
than no switch (SF-26). What `WN-138` changed was the setting, not its control — so approving
dark left a real setting with no way to reach it. **That is `WN-089`, `WN-126` and `WN-132`
again**, and the fourth time this session a capability existed with nothing leading to it.
Approving a gated feature does not draw its control; the two are separate pieces of work and
only one of them was done.

**Settings → Display → Appearance**, above Language, offering *Match my device*, *Light* and
*Dark*. "Match my device" rather than "System", which is jargon on a screen a senior user is
expected to manage unaided (SF-16's audience).

It mirrors `LanguageScreen` deliberately — same tile, same tick, same spoken selection — and
the screen says so. Two ways to choose one thing from a list, on adjacent rows of one screen,
is how a settings page stops feeling like one product.

Three tests: the row exists and leads somewhere, all three options are offered and report the
choice back, and the current one is **announced** as well as ticked (SF-07, SF-30) — a check
mark alone tells a screen-reader user nothing about which of three is in use.

**The notification question, answered in the same breath.** Asked whether notifications can be
tested in-app: **no, and deliberately not.** There is no notification plugin in `pubspec.yaml`
at all, and it records why — `awesome_notifications` was removed at ONB-1 because merely
registering it prompts for iOS notification authorization, its constructor syncing the app
badge, which put a system dialog over a blank first-launch screen that SEC-10 and ONB-1's
third acceptance criterion both forbid (`WN-026`). So `NotificationPermission`,
`PushTokenSource` and `PushRegistrar` all refuse.

What exists is the preferences UI and `POST /push/devices` on the server, both real. What does
not exist is anything on the device to deliver to. **NOT-1 reintroduces a plugin**, and its
binding constraint is already recorded: it must not be constructed at launch.

## WN-141 — NOT-1's permission seam, made real

Asked to proceed with NOT-1. Its client layer was already built — permission policy, delivery
rules, notification centre, categories, quiet hours, lock-screen redaction — behind three
seams that refuse. This lands **one** of them, and the boundaries matter more than the code.

**`NotificationPermission` is real.** `permission_handler`, chosen for a property rather than
a feature: **it has no constructor to misuse.** `WN-026` records what went wrong last time —
`awesome_notifications` was removed at ONB-1 because merely *registering* it prompted for iOS
authorization, its constructor syncing the app badge and a badge needing that permission,
which put a system dialog over a blank first-launch screen that SEC-10 and ONB-1's third
criterion both forbid. This package is static calls that do nothing until one is made, so
"never on first launch" becomes a property of the API rather than of everyone's restraint.
The *moment* remains `NotificationPermissionPolicy`'s to decide; the seam only obeys.

**"Never asked" is recorded, not inferred, and that is the subtle part.** The enum's
`notDetermined` means "the prompt may still appear", and neither platform reports it cleanly:
iOS collapses not-determined and refused into one `denied`, and Android 13 reports `denied`
both before the first ask and between asks. Guessing either way is wrong somewhere — pestering
someone whose prompt is spent, or never asking someone who was never asked. We are the only
caller of `request`, so we are the one component that knows. The flag is written **before** the
dialog opens: written afterwards it never lands when a user dismisses the app while the system
prompt is on screen.

**iOS narrows itself, and my attempt to narrow it was inert.** `permission_handler`'s
CocoaPods integration does compile in every handler unless told otherwise, so a Podfile
`post_install` setting `PERMISSION_NOTIFICATIONS=1` and the rest to `0` was added — the
documented fix, for the wrong integration. **Flutter integrates iOS plugins through Swift
Package Manager now**, and a `post_install` hook only reaches CocoaPods targets, so the block
did nothing at all.

The SPM package resolves it itself, and better: enabled by default only for permissions that
need no Info.plist key — notifications and critical alerts — disabled for everything else, and
enabled for any whose key the app actually declares. This app declares
`NSCameraUsageDescription` for KYC, so camera is compiled in, correctly and with the key
review will ask for. The block is removed rather than left as a comment claiming a protection
it does not provide.

**Pinned to 12.0.3, by a build rather than a preference.** 13.0.1 resolved first and
`flutter build apk` refused it: `permission_handler_android` requires `compileSdk 37`, this
project compiles against 36, and platform 37 is not installed. Bumping the whole project's
SDK for one plugin is a larger decision than this ticket; 12.0.3 builds today.

### What NOT-1 still does not have, and why

* **FR-NOT-01, device registration and token lifecycle.** Needs an FCM/APNs token.
  `PushTokenSource` still refuses, deliberately: a fabricated token has every caller believe
  the device is registered, and that surfaces months later as "I never got the notification"
  (`R-24`). The credentials are INT-08's and unset, and adding `firebase_messaging` without a
  Firebase project breaks the Android build outright.
* **The definition of done — the three-state delivery test.** Needs a push to actually arrive.
  The backend has **no sender**: no `firebase-admin`, no APNs dependency, no `FCM_*`/`APNS_*`
  configuration.

`POST /push/devices` **does** work — verified, `200 {"ok":true}`. BEN-2's ticket text saying
"nothing exists" is stale for the association half. What is missing is a token to associate
and a sender to send.

### An iOS "finding" that was my misreading

`pod install` would not add `permission_handler_apple`, and `ios/Podfile.lock` contains only
Flutter and HyperKYC while `ios/.symlinks/plugins/` holds eight plugins. That was written up
as a pre-existing integration defect. **It is not one.**

`flutter build ios` succeeds — `Runner.app`, 42.2 MB — and says why: Flutter integrates iOS
plugins through **Swift Package Manager**, which took all eight including
`permission_handler_apple`. The one plugin that does *not* support SPM is `hyperkyc_flutter`,
which falls back to CocoaPods — which is exactly, and only, what `Podfile.lock` contains. The
lockfile is right. The symlinks are a leftover mechanism, not evidence.

Recorded rather than deleted because the reasoning is the point: an empty-looking lockfile
read as a broken build, and the thing that settled it was **building**, not looking harder at
the file. `WN-127` learned the same lesson from the other direction, where a build file said
Maven Central and the artefact was not there.

## WN-142 — What still refuses, and what is actually stopping it

An audit of the refusing seams, prompted by `WN-141` landing one of them. Forty-two
`Unavailable*` classes exist; most are the test double for a seam whose real implementation
now ships. **Nine are still bound** in `lib`, and they are not blocked by the same thing —
which is the point of separating them.

### Genuinely blocked, and not on us

| seam | blocker |
| --- | --- |
| `GoogleIdentityProvider` | `BEN-7` — the OAuth clients, and an application id that is not `com.example.mobile`. The real implementation exists and is bound *when configured*; it refuses only because the build is not. |
| `PushTokenSource` | `INT-08` — FCM/APNs credentials, plus a backend with no sender (`WN-141`). |
| `InvitationClient` | A real backend gap (`WN-048`), re-checked and still real: `GET /doconchain-invite/{token}` answers "join this organisation" and `POST /appointments/booking-invite/resolve` answers "book this notary". **Neither answers "you have been invited to sign this document"**, which is what FR-INV-01..06 need. |

### Blocked on a stale claim, which is the finding worth having

`IntentSync` refuses "until the contract exists", and gives two reasons. **One is
definitively obsolete:** "every `/api/v1` route authenticates by cookie, so a native client
could not call it yet" — `BEN-1` landed bearer authentication, and every call this session has
used it. The other has moved too: `POST /onboarding/step` is live (400, not 404), its schema
is `{ step, data }` with `data` a free-form bounded record, and `OnboardingStepEnum` has
gained `client_profile`. What remains is a small question — does the Annex A screen 3 intent
belong in `client_profile`'s `data`? — rather than a missing capability.

That is `R-04` again (`WN-127`): a blocker recorded once, correct when written, and never
re-read while the world moved. **The seams state their blockers in prose, and prose does not
expire.** Nothing re-checks these, and nothing can — which is why this note exists rather than
a test.

### Not blocked at all — a plugin nobody has chosen

`WakeLock`, `BatteryProbe`, `MediaDeviceProbe` and `RecordingDisclosureRecorder`, and
`BiometricAuthenticator` whose own comment says "until a platform plugin is chosen". No
external dependency, no credential, no contract: a package decision and the wiring, exactly
what `WN-141` was for notifications.

**And one of those is now unblocked by `WN-141` itself.** `UnavailableMediaDeviceProbe` says
"no permission plugin is wired" — `permission_handler` is wired, as of this session, and camera
and microphone are precisely what it would ask for. That claim was true when written and is
not any more.

## WN-143 — Four plugin seams, wired

`WN-142` found five seams blocked on nothing but a package decision. **It is four.**
`RecordingDisclosureRecorder` is not a plugin seam: it returns a `DisclosureReceipt`, which
is a server record in SEC-08's shape — purpose, timestamp, notice version. No session route
carries it, and while `/privacy/consents` exists in the right shape, ONB-7's own
`ConsentRecorder` is **bound nowhere either**, so there is no precedent to mirror. That
miscount was mine, and the two consent recorders are one coherent piece of work rather than
part of this one.

The four that were: `BiometricAuthenticator` (`local_auth`), `MediaDeviceProbe`
(`permission_handler`, already present from `WN-141`), `BatteryProbe` (`battery_plus`) and
`WakeLock` (`wakelock_plus`).

**Every one fails in the safe direction, and the direction differs per seam** — which is why
they were separate interfaces rather than one:

* **Biometrics resolve to `unsupported`, never `available`.** FR-AU-06 makes the unlock
  optional, so an app without it conforms; one offering a switch that does nothing does not.
* **The media and battery probes resolve to `unknown`, never `passed`.** `unknown` does not
  block joining — a user whose equipment is fine must not be stranded by a probe that could
  not run — but a `passed` invented here sends someone into a notarial session on a device
  the app has never been allowed to open the camera on.
* **The wake lock stays silent.** A session whose screen dims is a nuisance; a session that
  will not start because a wake lock could not be taken is a notarisation that did not
  happen. `release` swallows hardest: a throw there pins the screen awake for the rest of the
  app's life.

**The platform work is where this ticket actually lived.**

* **`MainActivity` is now a `FlutterFragmentActivity`.** The biometric prompt is a fragment,
  and against a plain `FlutterActivity` `local_auth` throws `no_fragment_activity` the first
  time a user taps unlock — at runtime, on a device, never at build time.
* **Android gains `RECORD_AUDIO`, `WAKE_LOCK` and `USE_BIOMETRIC`.** A probe for a permission
  the manifest never declares reports "denied" forever, which would have read as a broken
  microphone rather than a missing line of XML.
* **iOS gains `NSMicrophoneUsageDescription` and `NSFaceIDUsageDescription`**, both written as
  the sentence the prompt shows rather than as a reason for the reviewer.

Two decisions worth their reasons. `biometricOnly: true`, because the default lets a device
PIN satisfy the prompt and FR-AU-06's unlock sits over a session the user already holds — a
PIN fallback makes the app's lock weaker than the phone's rather than equal to it. And the
low-battery line is **20%**, the conventional figure both platforms already warn at, so the
app agrees with the device in the user's hand instead of introducing a second opinion.

Android and iOS both build. Five seams still refuse, and none of them for want of a package:
`GoogleIdentityProvider` (`BEN-7`), `PushTokenSource` (`INT-08`), `InvitationClient` (a real
backend gap), `IntentSync` (a stale blocker and a small contract question, `WN-142`) and
`RecordingDisclosureRecorder` (above).

## WN-144 — The consent recorders cannot be wired, and now they say so

Asked to proceed with the two consent recorders. **Neither can be**, and the reason is one
missing route rather than two missing implementations.

`ConsentRecorder` (ONB-7's identity consent) and `RecordingDisclosureRecorder` (VID-2's
recording disclosure) both need SEC-08's shape — purpose, timestamp, notice version.
`/privacy/consents` offers `GET` (list) and `POST /privacy/consents/withdraw`. **There is no
route that records one.** Verified against the running backend rather than inferred from the
contract, because the contract has been stale twice this session:

```
POST /privacy/consents   404
PUT  /privacy/consents   404
GET  /privacy/consents   200  []
```

BEN-3 says it plainly in its own problem statement: consent is "a single
`users.termsAcceptedAt` timestamp, not a set of records, so *view your consents* has nothing
granular to show and *withdraw one* has nothing to withdraw. SEC-08 and ONB-7 are written as
though per-purpose records exist." Its first acceptance criterion is the missing half. So the
list and withdraw routes shipped ahead of the thing they list and withdraw.

**Nothing was faked.** Recording a consent locally and reporting success would be the
convenient lie these seams exist to refuse — and the one place it would surface is a
regulator asking to see a consent record that was never sent.

### What was built instead: a blocker that fails when it clears

`WN-142`'s finding was that every seam states its blocker in a doc comment, and **a doc
comment cannot notice when the world changes**. `IntentSync` still says "every `/api/v1` route
authenticates by cookie" a whole epic after BEN-1 landed bearer tokens. `R-04` read as a
missing licence for months after the credentials were configured (`WN-127`). Prose does not
expire, nothing re-reads it, and the cost is real work sitting available and unnoticed.

So this blocker is written as a **test that goes red when it lifts**: it reads the privacy
contract and asserts the only `/privacy/consents*` routes are the list and the withdrawal. A
create route appearing fails it, and the failure message names both seams to wire. Skipped
rather than failed when the contracts package is not checked out, since a partial checkout is
not evidence about the backend.

That is the shape the other prose blockers want, and none of them has it yet.

## WN-145 — IntentSync's blocker was half false, and is now a tripwire

`WN-142` found that `IntentSync` gives two reasons for refusing and one of them is obsolete.
Both are now dealt with, differently.

**The false half is deleted.** It read: "every `/api/v1` route authenticates by cookie, so a
native client could not call it yet regardless (INT-02, `R-01`)". BEN-1 landed the bearer
plugin an epic ago; every call this app makes carries a bearer token, and this session has
made dozens of them. It was true when written. Nothing re-read it.

**The true half is now a test.** `OnboardingStepEnum` still has no step for what Annex A
screen 3 captures — `notarize`, `sign`, `invited`, `explore` — and `BEN3-T02` asserts exactly
that, failing when one appears with a message naming the seam to wire.

**Both tripwires were proved to trip**, which is the part that matters and the part `WN-125`
would otherwise have repeated here. A test asserting an absence passes just as happily when
it is looking in the wrong place, so each was run against a deliberately altered contract:

* adding `"explore"` to `OnboardingStepEnum` → `BEN3-T02` fails with *"OnboardingStepEnum
  gained \"explore\" — the step ONB-3 AC 2 needs now exists. Wire IntentSync…"*
* renaming the withdrawal route to `/privacy/consents/record` → `BEN3-T01` fails with *"a
  consent route appeared that is neither the list nor the withdrawal — BEN-3 has landed…"*

Both contract files were restored byte-identically afterwards, verified with `diff`.
`BEN3-T02` also carries a positive control — it asserts the slice really did capture the enum
by finding `"client_profile"` in it — because without one, a renamed enum would make every
absence assertion pass vacuously and report a blocker that had lifted.

**The open question, recorded because it is not a blocker.** `SubmitOnboardingStepSchema` is
`{ step, data }` with `data` a free-form bounded record, so the intent could ride there under
some existing step. Whether it should, and under which, is a contract decision for the backend
owner — this client must not pick a representation unilaterally and file the user's intent
under a name the server does not know it by.

Two seams now report their own unblocking. Three do not: `GoogleIdentityProvider` (`BEN-7`),
`PushTokenSource` (`INT-08`) and `InvitationClient`. The first two are configuration this
repository cannot see, so a tripwire would have nothing to read; the third could have one
against the contract, the same way these do.

## WN-146 — The invitation gap, pinned

The third tripwire, and the last one this repository can hold.

`InvitationClient` refuses because **no route resolves an invitation to sign a document**.
Fourteen invitation-shaped routes exist across the contracts — organisation membership, admin
access, a booking with a notary, a guest seat in a session, a firm-client relationship — and
not one carries what `ResolvedInvitation` is shaped for: a `documentTitle` and a `senderName`.
`WN-048` recorded the gap; `INV1-T09` re-checks it on every run.

**Deliberately noisier than the other two, and the message says so.** It compares the whole
set of invitation routes against the fourteen known today, so it trips on *any* new one rather
than only the one INV-1 needs. A narrower rule — matching a path containing both "invite" and
"document", say — would be quieter and could miss the real route entirely if it were named
`/signing-invitation/{token}` or `/invitations/{id}`. **A tripwire that can stay silent is the
failure it exists to prevent**, so this one asks a human to look and tells them exactly what to
decide: wire the seam, or add the route to the list.

Proved to trip, like the others: inserting `/signing-invitation/{token}` fails it, and the
contract was restored byte-identically afterwards (`diff`). It carries the same positive
control — that contract files were actually read — because a moved directory would otherwise
yield an empty set, still compare cleanly against nothing, and report a lifted blocker as
intact (`WN-125`).

### Where the refusing seams now stand

| seam | blocker | self-reporting |
| --- | --- | --- |
| `ConsentRecorder`, `RecordingDisclosureRecorder` | no consent-recording route (BEN-3) | `BEN3-T01` |
| `IntentSync` | no intent step in `OnboardingStepEnum` | `BEN3-T02` |
| `InvitationClient` | no document-signing invitation route | `INV1-T09` |
| `GoogleIdentityProvider` | `BEN-7` — OAuth clients, application id | **no** |
| `PushTokenSource` | `INT-08` — FCM/APNs credentials | **no** |

The last two cannot have one. Their blockers are configuration this repository never sees —
a Google Cloud console and a set of credentials — so there is nothing here for a test to read.
They are answered by someone doing the configuration and saying so, which is the ordinary way,
and the reason the other three needed tripwires is that nobody was going to say.

## WN-147 — The disclosure gap has two doors, and only one was watched

Asked for a tripwire on `RecordingDisclosureRecorder`. The first answer looked like "already
covered": `BEN3-T01` names it in its failure message, since a consent-recording route would
unblock it along with ONB-7's recorder.

**It is not covered, and the reason is worth the note.** That seam can be unblocked **two
ways**, by two different teams, and `BEN3-T01` sees only one of them:

* BEN-3's generic consent-create route under `/privacy/consents` — watched.
* A **session-scoped** route: `/sessions/{id}/recording/disclosure`, or anything like it.
  VID-2 owns the session module and could land that without BEN-3 touching the consent
  table. `BEN3-T01` would stay green straight through it.

Thirty-six `/sessions/*` routes exist, `recording/start` and `recording/stop` among them, and
**not one records the acknowledgement that must precede them** (FR-VID-09, SEC-08). `VID2-T13`
now asserts that no route anywhere mentions a disclosure or an acknowledgement, and it trips —
proved by inserting `/sessions/{id}/recording/disclosure`, which fails it with the seam named,
after which the contract was restored byte-identically.

**The general lesson, which applies past this seam.** A tripwire watches a *path*, not a
*need*. When one need can be met by more than one route, one assertion is not enough — and the
gap is invisible precisely because the test that exists looks like it covers the case. This is
the third time in this session that a check has been narrower than the thing it appeared to
check: `WN-125`'s `find.text` that could not see the screen, `WN-135`'s token pairings that
could not see a caller's own colour, and now this.

Four tripwires now stand, over three needs. Two seams still cannot have one —
`GoogleIdentityProvider` and `PushTokenSource` are blocked on configuration this repository
never sees (`WN-146`).

## WN-148 — What is actually notifying anybody: nothing, and four leftovers

Asked whether `awesome_notifications` or in-app notifications are in use. Four surfaces exist
and the answer differs for each.

**`awesome_notifications` — gone, and its scar tissue with it.** Not in `pubspec.yaml`, not in
the lockfile; removed at ONB-1 for the reason `WN-026` records. But `ios/Podfile` still
carried a `post_install` block stripping `BUILD_LIBRARY_FOR_DISTRIBUTION` from the app target,
whose comment opens "IosAwnCore (pulled in by awesome_notifications)". The package it works
around has not existed for epics.

Removed, and **not on the reasoning — on two builds.** iOS release and debug both compile
without it, and nothing writes `BUILD_LIBRARY_FOR_DISTRIBUTION` into
`Pods-Runner`'s xcconfigs any more, because HyperKYC is now the only CocoaPods dependency and
it does not set the flag. This is the second inert iOS block found this session, after
`WN-141`'s `PERMISSION_*` macros that a Swift Package Manager integration never read.

**`toastification` — mounted, never used.** `ToastificationWrapper` wraps the whole app in
`app.dart` and **not one toast is raised anywhere**. A dependency, an overlay in every frame's
widget tree, and no caller. Left in place rather than removed here: it is a decision about
which in-app surface the product wants, and NOT-1's own delivery rules may want it. Recorded
so the decision is made rather than inherited.

**`awesome_snackbar_content` — one use, and it is the survivor of `WN-125`.** It appears in a
single file, `login_screen.dart`, on the sign-in *success* path. The failure path used it too
until `WN-125` moved that report onto the form, having found the overlay was never seen.

**The notification centre — reachable, and permanently empty.** It has a tab in Annex A-2's
nav bar, it renders, and it can mark items read. Nothing ever puts an item in it: the only
writer is `PushGateway.saveInbox`, and **`PushGateway` has no caller**, because there is no
message source. There cannot be one until `PushTokenSource` has a token (`INT-08`) and the
backend has a sender (`WN-141`).

So: **no notification, in-app or otherwise, is delivered to anyone today.** The permission
seam is real since `WN-141`, the preferences are real, the centre is real and the routes are
real. The message is the missing piece, and it is missing at both ends.

## WN-149 — Local notifications, and a blocker that misquoted its own source

Asked for notifications that appear on the phone — the tray, not an in-app widget. Two
findings, and the first is why this was possible at all.

**`pubspec.yaml` blocked `awesome_notifications` on a reason `WN-026` explicitly disclaims.**
The comment read: "merely registering it prompts for iOS notification authorization, because
its constructor syncs the app badge... **No Dart-side configuration avoids it — see WN-026**."
`WN-026` says the opposite, under its own heading *One thing not proven, stated as such*:
that conclusion "is **not supported**", the observation was confounded by a stuck simulator
alert nobody had dismissed, and "whether registration alone would have prompted was never
isolated".

So a package was excluded for an epic on a claim its citation refuses to make. `WN-142`
found blockers that had gone stale; this one was never true. The comment is corrected.

**What was actually established** is that *our own code* called
`requestPermissionToSendNotifications` before `runApp`. That is a usage defect, and
`NotificationPermissionPolicy` has since made it structurally impossible — the permitted
moments are an enum and first launch is not a member.

### The package choice, decided on one verifiable property

`flutter_local_notifications`, not because the other is disqualified — it is not — but
because **its prompting behaviour can be proved rather than trusted**.
`DarwinInitializationSettings` defaults `requestAlertPermission`, `requestSoundPermission`
and `requestBadgePermission` to **`true`**, so a bare `initialize()` shows the iOS dialog
then and there. All three are set false, exposed as a constant, and `NOT1-T13` asserts them —
with a control asserting the defaults really are `true`, so the assertion is doing work
rather than passing vacuously. On a product where SEC-10 is a hard criterion, that is the
difference that matters, and it is exactly what `WN-026` could not isolate.

### What was built

* `NotificationPresenter` — the seam that raises an OS notification, with the refusing
  implementation kept for a build without a plugin. **Silent rather than throwing**: a
  missing banner must not fail whatever produced the event.
* `DeviceNotificationPresenter` — the plugin, initialised **lazily on first use**, never at
  startup. One Android channel per category, so silencing "your notary is ready" in the OS
  settings cannot also silence a document update.
* `PushDelivery` — **the join `PushGateway` never had.** The gateway has been able to rule on
  a message since it was written and nothing acted on the ruling: it had no caller. Decision
  and display are now paired in one place, so a suppression cannot drift from its reason.
  The inbox is written either way — FR-NOT-05 suppresses the *interruption*, FR-NOT-04 lists
  what *happened*, and a quiet-hours message that vanished entirely would leave nothing to
  find in the morning.

Android needed core library desugaring, which fails the build outright rather than
misbehaving at runtime — the good kind of requirement. Android and iOS both build.

**What still cannot produce one.** A notification needs a producer, and the app has none
app-wide. `dm:message` exists on the Socket.IO gateway but `SocketSessionEvents` is scoped to
a notarial session, so it only arrives while the user is in one. Delivery when the app is
closed needs push — `INT-08`'s credentials and a backend sender, neither of which exists
(`WN-141`). **The machinery is now complete and unfed**, which is a better place than before,
and the honest description of it.

## WN-150 — The notification finally has a producer

`WN-149` left NOT-1's machinery complete and unfed: a presenter that could raise a
notification, a gateway that could rule on one, and nothing that ever produced a message.
This is the producer, and it needs **no push credentials at all**.

**The mechanism, read from the backend rather than assumed.** `messages.service.ts` emits
twice for one message: `emitToDm(conv.id, "dm:message", …)` to the conversation's room, and
`emitToUser(participantId, "dm:conversation-updated", …)` to each participant. And
`events.gateway.ts` calls `client.join(userRoom(userId))` in its connection handler. So a
client that merely **connects** — joining no room — already receives every message addressed
to its user. `INT-08` is needed to reach a *closed* app; a running one needs a socket it
already knows how to open.

That is why `SocketSessionEvents` could not be reused: it joins a notarial session's room and
hears only what happens inside it, so a message arriving while the user is anywhere else was
never delivered.

**What the notification does not say.** The event carries `lastMessagePreview`, and it is
dropped. `PushPayload.lockScreen` redacts to the app's name and a neutral sentence because a
preview "tells everyone in the jeepney what the user is doing" (FR-NOT-06) — and `locked:
true` is passed unconditionally, because once a notification is handed to the OS the app no
longer decides who reads it. The unlocked variant exists for a screen this class never has.

**Three boundaries kept.**

* The channel decides *when*, never *what*: the words come from a `buildPayload` supplied by
  the wiring layer, resolved through `lookupAppL10n` — the generated **synchronous** lookup —
  because this fires while the user is on another tab, in the background, or nowhere, and
  there is no `BuildContext` to read the catalogue from. A socket listener with hardcoded
  English would put it on a lock screen in the one place NFR-LOC-01 cannot reach.
* The token travels as a header, never a query parameter (SEC-03), the rule
  `SocketSessionEvents` already follows.
* It follows the **session**, not the app: opened when `hasValidSession` turns true and closed
  when it turns false, listened to rather than started once, because a session begins and ends
  many times over an install.

**`NotificationCategory.message` is new**, and its own category rather than folded into
`account`: a message is a person writing and expecting a reply; an account notice is the
system telling you something, and someone who silences security notices has not asked to stop
hearing from their notary. Safe to add because preferences store the categories switched
**off** — it arrives on for everyone who saved theirs before it existed. The exhaustive switch
in the notification centre refused to compile until it was given an icon, which is the enum
doing its job.

Android and iOS both build. **A message sent to a signed-in user now raises a notification on
the phone**, with the app open or backgrounded — and there is finally something for
`PushGateway`'s quiet hours and category switches to act on.

## WN-151 — The realtime channel has never connected

Reported: no notification appeared on the simulator. The cause is one line, it is older than
the feature that surfaced it, and it silenced WIR-18 as well.

**Socket.IO reads a URI's path as the *namespace*.** Both channels built theirs as
`'${ApiConstants.baseUrl}/events'`, and `baseUrl` ends in `/api` — so the client asked for
namespace `/api/events` while `EventsGateway` declares `namespace: "/events"` at the root.
An unknown namespace is refused, quietly, as a connection that never completes.

Verified against the running server rather than reasoned about:

```
GET http://localhost:3080/socket.io/?EIO=4&transport=polling      200  0{"sid":"B_tko6…"}
GET http://localhost:3080/api/socket.io/?EIO=4&transport=polling  404
```

**`SocketSessionEvents` carried the same line**, so VID-2's live session channel — join
state, reconnection, the notary ending a session — has never connected on any build. It was
written before anything could exercise it end to end, and nothing since has.

Both now derive from the **origin**, which is the derivation
`ApiConstants.passwordResetRedirect` already used, seven lines above where this went wrong:
"Derived from the API origin rather than configured separately, so it cannot drift from the
environment the app is pointed at." The same sentence would have prevented this.

A test pins the namespace to `/events` and asserts it shares the API's origin but not its
path.

**Two things this does not fix, stated so the next report is not a surprise.**

* **The permission.** Android 13+ and iOS both drop notifications from an app that has not
  been granted one, and the only route to the OS dialog is the pre-prompt on the notification
  centre screen (FR-NOT-02 requires exactly that — contextual, never at launch). A user who
  has not opened that tab and tapped *allow* will see nothing, correctly.
* **The simulator.** A booted iOS Simulator was the device here, and it does support local
  notifications — but the app must be running, signed in, and a message must actually be sent
  to that account for anything to arrive.

## WN-152 — Every route change threw, and nothing watched

Reported from a device while signing out, in the log `WN-151`'s diagnostics were added for:

```
Tried to modify a provider while the widget tree was building.
#10  BottomObstruction.report      (bottom_obstruction.dart:30:5)
#11  _QBottomObstructionReporterState.dispose (bottom_obstruction.dart:81:16)
#12  StatefulElement.unmount
```

`dispose` wrote to a provider synchronously, and `dispose` runs inside `finalizeTree` —
Riverpod forbids modifying a provider while the tree is building or unmounting. So **every
navigation away from a shell route threw**, non-fatally, and OBS-1 dutifully recorded a
`[crash]` for each one.

**The old comment reasoned well and concluded wrongly**, which is worth preserving because
the reasoning is still half right:

> **Synchronously, not on the next frame.** A post-frame callback outlives the container
> that owns the provider — in a test the container is torn down first and the callback
> throws `UnmountedRefException`… Here the container is still alive by construction.

Both options have a failure mode and it traded one for the other. A microtask lands after the
unmount and long before an app tears its container down, which covers the first; a `catch`
covers the second, because a provider nobody can read no longer needs resetting. The reset
itself still happens, or FND-4's affordance floats in mid-air on every screen outside the
shell.

**No test covered this widget at all** — the thing that caught it was a person signing out.
Three now do, and they were checked against the old implementation rather than assumed:
reverting the fix turns `FND4-T10` red with the exact device message, and restoring it turns
it green. One asserts the crash is gone, one that the obstruction still returns to zero, and
one that a container disposed before the microtask is not an error — the case the previous
implementation was protecting against, kept rather than discarded.

**And the report confirmed `WN-151`.** The same log opens with `[messages] channel open`: the
realtime channel connects on a device now, which it had never done.

## WN-154 — The diagnostic could not report the thing it was for

`WN-153` made sign-out legible, and the next device log read:

```
[session] signed out
```

…with **no `[messages] channel closed` after it.** By the rubric written the previous turn,
that meant the session ended and the listener never fired — a defect in the wiring.

**It meant nothing of the sort.** `stop()` calls `clearListeners()` and then `dispose()`, and
the closure was reported from the socket's `onDisconnect` — a handler `clearListeners` had
just removed. A channel closing correctly printed nothing. The diagnostic added to make a
failure legible had a failure mode of exactly the same shape, and it pointed the next
investigation at the wrong half of the app.

Whether *we* closed the channel is `stop`'s own fact. It says so directly now, and
`onDisconnect` says **"dropped"** — a different event with a different meaning: the transport
going away on its own, which `reconnection: true` will retry. Conflating a deliberate close
with an unexpected drop is why one line was made to serve both.

`NOT1-T15` pins it, and was checked against the original rather than assumed: restoring the
`onDisconnect` version turns it red, with the reason it exists — *"a closure nobody can
observe is how WN-151 hid for two epics"*.

**Fourth instance this session of a check that could not fail**, and worth listing together
because the shape repeats and the surface changes each time: `WN-125`'s `find.text` that saw
widgets the user could not; `WN-135`'s token pairings that could not see a caller's own
colour; `WN-147`'s tripwire watching one of two doors; and now a log line deleted before it
could print. **The question is never "does the check pass" but "what would make it fail" —**
and the only reliable way to answer it is to break the thing on purpose and watch, which is
now done for every tripwire and regression test added since `WN-144`.

**What the log does establish.** `[session] signed out` with no purge failure means sign-out
completed: the server revoke, the local purge, and the status change. The one open question
is whether the channel closed with it, and the next run answers that in one line.

## WN-155 — "Alert raised" was not a banner

Reported: the message appeared in the notification centre, but no banner on the phone. The
device log read:

```
[messages] update for conversation …
[messages] alert raised for …
```

Which, by the rubric written two turns earlier, meant the gateway had allowed it and the OS
had been given it — leaving the permission as the only suspect. **That line could not have
told us either way**, and the wording invited the wrong reading.

`alert raised` was logged after `PushDelivery.deliver` returned, and `deliver` awaits
`presenter.show`, which caught and swallowed every error. So it meant *"we called show"*. And
the failure that actually matters here does not throw at all: **a denied permission is
accepted by the platform and silently dropped.** No exception, no signal, nothing to catch.

Three changes, and only one is a fix:

* The presenter now reads the authorization and, when it is not `granted`, says the OS will
  drop this and names the one route to the dialog. **Reading is not asking** — asking remains
  `NotificationPermissionPolicy`'s at a permitted moment, which is the whole of `WN-026`.
* `show` logs `handed to the OS` on success and `could not present: …` on error, rather than
  swallowing silently. The caller still never fails: a missing banner must not break whatever
  produced the event.
* The over-claiming line now reads `passed to the presenter`, which is what it knows.

**This is the fifth check this session that could not fail**, and the first where the flaw was
in wording rather than logic — the assertion was true and its English was not, which is worse,
because a true-but-misleading line is trusted. `WN-154` was the same instrument one turn
earlier. The instruments now need the same scepticism as the code: **a log line is a claim,
and it should say exactly what it knows and nothing further.**

**What the log did establish**, and it is most of the chain: the socket delivered the event,
`PushGateway` allowed it against the user's categories and quiet hours, the presenter was
called, and the inbox entry the user saw is `FR-NOT-04` working. What remains unproven is the
last hop, and the next run names it in one line.

## WN-156 — Handed to an OS with nobody listening

`WN-155`'s diagnostics did their job on the first run. The device log:

```
[messages] update for conversation …
[messages] handed to the OS
[messages] passed to the presenter for …
```

No "the OS will drop this" warning, so authorization was granted; no "could not present", so
`show` completed. **The app had done everything correctly and no banner appeared**, which
narrowed it to the one place left: iOS itself.

**`AppDelegate` never set a `UNUserNotificationCenter` delegate.** iOS asks a delegate whether
to present a notification while the app is in the foreground, and with none assigned the
answer is no. It is `flutter_local_notifications`' documented iOS setup step and this app has
never had it — there was no notification plugin until `WN-149`, so nothing had ever needed it.

It also has to be assigned during launch rather than lazily: a notification tapped on a cold
start has nobody to route to otherwise, which is FR-NOT-03's terminated case.

**And it is not a permission request**, which is the distinction that matters here. Assigning
a delegate is wiring; `requestAuthorization` is the prompt. The prompt stays exactly where
`WN-026` put it — behind `NotificationPermissionPolicy`, at a moment the user has been
prepared for, never at launch (SEC-10, ONB-1 AC 3). The lazy initialisation in
`DeviceNotificationPresenter` is unchanged and still never runs at startup.

**The delegate is assigned, not cast, and that correction is the point.** The plugin's README
writes it `self as? UNUserNotificationCenterDelegate`. Checking whether that cast actually
resolves turned up `FlutterAppDelegate`'s declaration —
`UIResponder <UIApplicationDelegate, FlutterPluginRegistry, FlutterAppLifeCycleProvider>` —
with no mention of the notification delegate, which read as *the cast yields nil and my fix
does nothing*. **That reading was wrong**: `FlutterAppLifeCycleProvider` itself inherits from
`UNUserNotificationCenterDelegate`, so the conformance is real, transitively.

Wrong conclusion, right instinct. An `as?` that fails sets nothing and says nothing, which is
the exact failure mode of everything else in this sequence. A direct assignment compiles only
while the conformance holds and **stops compiling on the day it does not** — the same reason
`QFailure`'s recovery is a required field rather than a convention. The build is the proof:
it compiles.

**Six device round trips to reach one line of Swift**, and the diagnostics are what made each
one narrow the search rather than restate it: `WN-151` found the namespace, `WN-152` a crash
on every route change, `WN-154` a log that deleted itself, `WN-155` a log that claimed more
than it knew, and this. The pattern worth keeping is that each round trip ended with the app
saying something more precise than the last — the alternative was guessing at a closed-source
platform across a simulator boundary, which is how the first three turns went.

## WN-157 — The notification was branded Flutter

**It works** — `WN-156`'s delegate was the last obstacle, and the banner appears. The next
request was that it carry Q-Legal's branding, and the answer turned out to be bigger than
notifications.

**The app icon was still Flutter's default blue logo.** On iOS a notification shows the app
icon and nothing else — there is no per-notification icon — so the banner was branded Flutter,
as were the home screen, the app switcher, Settings and the App Store listing. Nobody had
looked, because until `WN-149` no notification existed to draw attention to it.

Fifteen iOS sizes and five Android densities are now generated from
`assets/brand/quanby-legal-mark.png`, composited onto white — the surface the mark was drawn
against — with 14% padding, since iOS crops to its own shape and a mark against the edge looks
wrong in every rounded rect.

**Two platform rules that bite quietly, both handled:**

* **iOS rejects an icon with an alpha channel** at submission, and `sips` keeps one however
  the file is padded or re-encoded. The icons are decoded, composited over white and
  re-encoded as RGB — `hasAlpha: no`, verified.
* **Android draws a notification's small icon from its alpha channel alone**: every visible
  pixel is forced white and only the silhouette survives. The presenter pointed at
  `@mipmap/ic_launcher`, so the full-colour mark would have rendered as a **solid white
  blob**. `ic_stat_notify` is the mark reduced to its silhouette, which is what the platform
  was going to draw regardless. The accent colour is `AppPalette.royalPurple`, the one colour
  Android lets a notification carry.

**A real asset gap, recorded rather than papered over.** The largest brand mark in the
repository is **288×288**. Every on-device size is ≤180px and is therefore crisp, but the App
Store icon is 1024×1024 and is upscaled 3.5×. It will look soft in the one place Apple
displays it largest. **A high-resolution mark is needed before submission** — the same class
of gap as `WN-138`'s missing dark-appearance lockup, and the same answer: the Client supplies
brand artwork, this repository does not invent it.

**What is not brandable, so nobody expects it.** iOS allows no colour, no custom small icon
and no layout on a local notification — the app icon, the title and the body are the whole
surface. The body stays the redacted line (FR-NOT-06): once a notification is handed to the
OS the app no longer decides who reads it.

## WN-158 — The tabs animated as though something got deeper

Reported: changing pages does not feel smooth. Two causes, and the first is a mismatch rather
than a missing animation.

**Every one of the 35 routes used `builder:`, so every one got the same default push
transition** — including the four tab destinations, which slid in from the right as though the
user had drilled into them. Lateral movement animated as hierarchy. The motion said *deeper*
when nothing got deeper, and that contradiction is most of what reads as jank: the eye is told
to expect a back gesture that is not there.

Routes now declare which they are:

* **`QPage.lateral`** — the four tabs. A **cross-fade, never a slide**: there is no direction
  between siblings and choosing one invents a hierarchy the user does not have. `AppMotion.fast`,
  the token for a state change inside a control, which is what switching tabs is.
* **`QPage.hierarchical`** — everything else. A short travel and a fade rather than a
  full-width sweep: these screens are single-column and mostly text, and sweeping a page of
  body copy is exactly the vestibular cost DES-29 caps at 300ms.

**Durations and curves come from `AppMotion` through `MotionPolicy`**, both of which already
existed. The fade on a tab is `MotionKind.essential` on purpose — under Reduce Motion it
shortens rather than disappearing, because a tab switch with no feedback at all reads as a tap
that missed. SF-31 asks for transitions to be "disabled or replaced with fades", and the
policy is the one place that decides which.

**The second cause is left alone deliberately, and it is the larger one.** The app calls
`context.go` 86 times and `context.push` once. `go` **replaces** the stack, so nothing is ever
pushed — which means no paired enter/exit and, on iOS, **no back-swipe gesture anywhere**.
Converting them is the real fix for "swiping left", but it changes back behaviour on every
screen it touches, including the three this session has already repaired (`WN-126`, `WN-132`,
`WN-140`). It wants its own change with its own testing, and a rule — `go` for lateral and
authentication moves, `push` for anything the user returns from — rather than 86 individual
judgements made in one pass.

Four tests pin the shape: no route may fall back to `builder:`, exactly four are lateral,
durations come from FND-1 rather than from the transition file, and Reduce Motion is read
through `MotionPolicy` rather than a second `MediaQuery` call.

## WN-159 — The back-swipe needed two things, and the app had neither

`WN-158` made the motion match the movement and said the larger cause was untouched. This is
that cause.

**A back-swipe is a property of the route type, not of the animation.** A
`CustomTransitionPage` has no gesture however it is animated. Hierarchical routes are now
`CupertinoPage`, which carries the platform's own transition *and* its edge-drag — and the
platform's timing, parallax and interruptibility are what the gesture tracks, so a
hand-written slide would have to reimplement all three to feel like the phone in the user's
hand.

**And there must be something to go back to.** `go` replaces the stack, so a screen reached
that way has nothing beneath it and nothing to swipe to. Settings and its four sub-pages are
now `push`ed. Their Back controls call `_leave`, which pops when there is something to pop —
so the control and the gesture do the same thing rather than holding two ideas of "back" — and
falls back to a stated route when the screen was reached cold, by a deep link or a
notification tap. A Back control that is dead in that case is `WN-132` again, on the screen
`WN-132` was about.

**Sign-out no longer calls the Back handler.** With Settings pushed, "back" means *pop*, and
popping after signing out returns the user to the signed-in screen they came from — briefly,
until the redirect notices. `WN-107` records what that flash costs. Signing out is not a way
back; it replaces the stack, so it says so.

**Scoped deliberately, and the rest is a rule rather than a sweep.** The app has 86 `go`
calls; five became pushes. The others are lateral or replacing by nature — tab switches,
onboarding steps, authentication moves — and `go` is correct for every one of them. The rule
worth applying to anything added later: **`push` what the user comes back from, `go` what
replaces where they are.** Converting the rest would mean re-deciding each of eighty
navigations in one pass, which is how the three defects this session already repaired got
made.

**Reduce Motion keeps a fade** rather than a `CupertinoPage`: its animation is not the
policy's to shorten, SF-31 asks for exactly that substitution, and the gesture is lost only in
the configuration where sliding was refused anyway.

## WN-160 — The tabs were the screens being changed, and they cross-faded

Reported twice: changing pages is not smooth, and it should slide. `WN-159` gave the slide to
Settings and its four sub-pages — six routes. The screens actually being changed are the four
tabs, and `WN-158` had deliberately made those cross-fade.

**Measured before changing anything.** A pumped transition puts the arriving page at
x = 662 → 218 → 12 → 0 of 800, and the departing page at −83 → −227 → −266, identically for
`go` and for `push`. So the hierarchical transition was already a correct iOS push in both
directions, and no amount of work there would have answered the report. The fault was in the
routes nobody had measured.

**`WN-158`'s reasoning was sound and its conclusion was wrong.** It refused a direction for
lateral moves on the grounds that siblings have none and inventing one implies a hierarchy the
user does not have. But the tabs *are* ordered — `RouteRegistry.navigationOrder` is that
order, drawn left to right in the bar the user is looking at. Direction is not invented here;
it is read from the thing already on screen. Moving right along the bar now moves the screen
left, so the bar and the screen agree, and moving back slides back.

**The direction is read per frame, not captured per build.** The outgoing tab is not rebuilt
when a new one arrives, so a direction stored at build time would leave it sliding the way it
travelled last time while the incoming tab slid the other way — one movement, two disagreeing
halves. Both `transitionsBuilder`s run every frame, after `lateral` has updated the field, so
both read the same answer.

**Both pages move.** Animating only the arrival leaves the old screen sitting still
underneath, which is the half-movement that reads as a jump.

`AppMotion.slow` rather than `fast`: at 150 ms a full-width slide is a flicker. This is a whole
surface entering and leaving, which is what that token is for, and it is the DES-29 ceiling
rather than a number chosen to feel nice.

**What smoothness could not be established.** Flutter refuses both release and profile mode on
the iOS simulator — `flutter build ios --simulator --release` prints *"Release mode is not
supported for simulators"* and returns 0 having built debug anyway, which is worth knowing
before trusting that exit code. Debug is the only mode that simulator runs and it is the mode
that janks, so frame rate cannot be judged there at all. The app itself is clear of the usual
causes: no `BackdropFilter`, no `ImageFiltered`, no `ShaderMask`, three `Opacity` and two
`BoxShadow` in the whole of `lib/`. Judging real smoothness needs the Pixel 8 Pro emulator in
profile mode or a physical device.

**Proved by breaking it.** Forcing a single fixed direction fails the backward test alone;
restoring the cross-fade fails both. Restored byte-identically, green.

## WN-161 — The transition was never the problem; the screen was being rebuilt underneath it

Third report of the same symptom, and the first one precise enough to find it: the page
changes but the content arrives late, "left out". `WN-159` and `WN-160` had both animated
harder. Neither could have worked.

**The shell was throwing the screens away.** A plain `ShellRoute` puts all four tabs in one
navigator, so `go` replaces the current route and disposes it. Measured on a Home → Documents
→ Home round trip:

| | builds | disposes |
| --- | --- | --- |
| `ShellRoute` | 3 | 2 |
| `StatefulShellRoute` | 2 | 0 |

Returning to Home built it a *third* time. So every visit re-loaded the dashboard's two
`QMascotSlot` Lottie compositions — which fill in only when `onLoaded` fires — re-ran the
notification inbox's `CircularProgressIndicator`, and lost every scroll position. The content
genuinely was not there when the page arrived. No transition can look smooth while its
destination is still being constructed.

`documentListControllerProvider` is `keepAlive`, and 76 of the app's providers are, so the
*data* survived a tab switch. That is what made this hard to see: the state was retained and
the widgets were not.

**Branches are built once and kept.** `StatefulShellRoute` gives each tab its own navigator,
so a drill-down inside Documents will return to Documents rather than to whatever tab the
single stack happened to hold — a per-tab back stack the old shell could not express.

**Direction now falls out of arithmetic instead of being tracked.** Each branch sits at
`index - currentIndex` screen-widths from centre, clamped to one width so Home → Help crosses
one screen rather than three. `WN-160` needed a static field read per frame to stop the two
halves of one movement disagreeing; here they cannot disagree, because they are the same
subtraction. `QPage.lateral` is gone and `QPage.branch` is a `NoTransitionPage`: the route
must contribute nothing, or the branch would slide while the page inside it also animated.

**Keeping four screens alive has three costs, and each is paid explicitly.** `TickerMode`
stops the mascots animating for ever on tabs nobody is looking at; `ExcludeSemantics` stops a
screen reader finding four screens at once (SF-06); `IgnorePointer` stops an off-screen
control being tappable. All three are asserted, not assumed.

`QAppShell` keeps its `location`/`child` shape, so `context.go` still selects a branch and the
existing shell tests still describe the thing they were written about.

**Proved by breaking it.** Ungating the freeze fails the freeze test alone; a fixed offset
fails the backward test alone; swapping the `Stack` for an `IndexedStack` — the version that
does *not* keep branches alive — fails four. Restored, green, and the app launches with no
Flutter exception in the device log.

## WN-162 — A gate that was right for Android and assumed for iOS

`WN-089` removed a Google sign-in button that could not work. This is the same defect,
reintroduced by the condition written to prevent it.

`isGoogleSignInConfigured` tested the **web** client id alone, which is correct on Android:
the app passes it as `serverClientId`, and Android's own OAuth client authorises the
package-and-certificate pair without ever being read by the app. On iOS it is not correct.
iOS mints its id token with the **iOS** client and cannot fall back to the web one, so a
build carrying only the server id drew the button, opened the sheet and failed.

`config/dev.json` carries a server id and an empty iOS id, and `Info.plist` has no
`CFBundleURLTypes` block at all — so this was live on every iOS development build, not
hypothetical. It was found while answering a question about the OAuth registration forms,
which is worth recording: nobody was looking for it.

**The decision is now a function with its inputs passed in.** The getter reads
`String.fromEnvironment`, which is fixed at compile time and therefore cannot be varied by a
test — so the original rule was unexercisable, which is the reason a wrong one survived. All
four combinations are asserted now, plus that the live getter still agrees with the rule.

Proved by breaking it: deleting the Apple-platform clause fails the iOS test alone.

`docs/governance/ben-7-oauth-client-request.md` is the handover for whoever creates the
clients. Its first section is the blocker — the identifier is still `com.example.mobile`, a
reserved namespace both stores reject, and both OAuth clients bind to it permanently.

## WN-163 — The application identifier, settled

`WN-006` raised the identifier at M0 as a Client decision, tracked it as risk **R-15** and
access item **A-13**, and kept the Flutter placeholder `com.example.mobile` in the build files
"precisely so it cannot be mistaken for a settled value". It stayed unset for the whole
engagement, and it was blocking BEN-7: both Google OAuth clients bind permanently to an
identifier, so neither could be created.

**The Client has now asked for it to be decided. It is `ph.qlegal.app`.**

**Why this value.** Reverse-DNS of `qlegal.ph`, which `config/production.json` already names
as the production API host. That domain is also where the Universal Links and App Links
association files have to be served when `WN-029` is answered, so the app identifier and the
deep-link domain agree rather than diverging — an id under a different domain would leave two
identities for one product. `ph.qlegal.app` was also the value already floated in
`docs/integrations/ben-7-google-oauth-request.md`, so it is not a new invention.

**Why this was safe to settle now, which is the part `WN-006` did not separate.** That note
called the identifier "permanent once published" and then treated it as permanent *always*.
It is not. Nothing has been submitted to App Store Connect or Play Console, so today this is
an ordinary edit. It becomes irreversible at the **first store submission**, after which a
change means a new listing and every existing install stranded. If the Client wants a
different string, the window is open until the first upload and it costs one commit. That
distinction is now recorded in `build.gradle.kts` next to the value.

**Applied in four places**, not the one `WN-006` mentioned: the Android `namespace` and the
`applicationId` default, the iOS `PRODUCT_BUNDLE_IDENTIFIER`, and the macOS project and
xcconfig — the last for consistency only, since macOS is not a shipped target. The Kotlin
`MainActivity` moved from `kotlin/com/example/mobile/` to `kotlin/ph/qlegal/app/` with its
package declaration, because the manifest resolves `.MainActivity` against the namespace and
the two must agree. `Info.plist` needed nothing: `CFBundleIdentifier` reads
`$(PRODUCT_BUNDLE_IDENTIFIER)`.

The Gradle property override survives, so CI can still vary the id per environment without a
code change.

**Verified rather than assumed.** The built `Runner.app` reports `CFBundleIdentifier =
ph.qlegal.app`; the previous install was uninstalled by its old id and the new one launches
under the new one, which is the only way to know the change reached the binary rather than
just the source.

**A duplicate document was removed.** `docs/governance/ben-7-oauth-client-request.md` was
written this session without first finding `docs/integrations/ben-7-google-oauth-request.md`,
which already covered the same ground and more — it records that
`sessions.service.ts` refuses a **guest joining a notarial session** without a linked Google
account, which is why BEN-7 is not a convenience feature. The existing document is the one
kept and updated; the duplicate is deleted.

## WN-164 — The identifier was right about the rule and wrong about the domain

`WN-163` settled the application identifier as `ph.qlegal.app`, reasoning from
`config/production.json`, which named `https://qlegal.ph/api` as the production API host.

**`qlegal.ph` is not a domain the Client owns. It is invented test data.** It exists in
`apps/backend/src/modules/v1/mock-data/*.fixtures.ts` — `meet.qlegal.ph`,
`storage.qlegal.ph`, `admin@qlegal.ph` — and in the mobile environment configs, which
**REL-1 created in this engagement**. So a fixture value was copied into a config file, and
the config file was then read back as evidence of what the Client's production host is. The
placeholder had become its own citation.

The Client asked where the domain came from. That question is what found this; nothing in the
build would ever have failed on it, because no store verifies domain ownership.

**The real hosts**, confirmed by DevOps and corroborated by the URLs registered with third
parties in `apps/backend/.env` — AltPayNet's notify URL, HyperVerge's webhook:

| | Host |
| --- | --- |
| Staging | `https://stg-qlegal.quanbyit.com/api` |
| Production | `https://qlegal.quanbyit.com/api` |

The identifier is therefore **`com.quanbyit.qlegal`**, reverse-DNS of `quanbyit.com`, which is
where the Universal Links and App Links association files will have to be served when
`WN-029` is answered. `WN-163`'s *rule* — that the app id and the deep-link domain must agree
— was right; only the domain it was applied to was wrong.

**A second defect, larger than the identifier.** `config/staging.json` and
`config/production.json` pointed at `staging.qlegal.ph` and `qlegal.ph`. Neither host exists,
so **every staging and production mobile build would have failed every request** — the whole
app, not one feature, and the failure would have looked like FND-6's "That took longer than
expected" rather than a misconfiguration. This is `WN-095` again: a base URL that resolves to
nothing, reported honestly by a timeout, about a request that was never going to arrive. Both
are corrected.

`quanbyai.com` also appears in the backend env, including `stg-qlegal-be.quanbyai.com`.
DevOps named `quanbyit.com`, and `.env.example` agrees — *"Leave unset on a single host such
as stg-qlegal.quanbyit.com"*. The `quanbyai.com` references are treated as stale, and the
production host is inferred from the same file's "Production notify URL" line rather than
separately confirmed; it is worth one sentence to DevOps before a production build is cut.

**The method channel still reads `ph.qlegal.mobile/screen_capture`** (`docs/security/hrd-1-masvs-m2.md`
records it). It is an internal IPC namespace rather than an identity, nothing resolves it
against DNS, and renaming it touches a security-relevant path for cosmetic gain — left
deliberately, noted so it is not mistaken for an oversight.

Verified as before: `aapt2` reports the APK package as `com.quanbyit.qlegal`, the built
`Runner.app` reports the same `CFBundleIdentifier`, and the interim `ph.qlegal.app` install
was removed by its own id before the new one was installed and launched.

## WN-165 — BEN-7 wired, and the project moved with it

DevOps delivered the iOS client from project `530689628523`, then the web client and secret
from the same project. That settles `WN-164`'s open question: the Google project **is**
migrating, so the old `364893056857` web client is retired rather than the new clients being
recreated beside it.

**Four places, and each is necessary alone:**

| | Value | Where |
| --- | --- | --- |
| Backend audience | web client + secret | `apps/backend/.env` — untracked, never committed |
| Mobile `serverClientId` | web client | `config/dev.json` |
| Mobile iOS client | iOS client | `config/dev.json` |
| iOS return address | **reversed** iOS client | `ios/Runner/Info.plist` |

**The fourth is the one that gets forgotten, and it fails silently.** `Info.plist` is read by
the platform before any Dart runs, so `GOOGLE_IOS_CLIENT_ID` being set is necessary and not
sufficient — `AppConfig` has said so in a doc comment since WIR-26 and nothing enforced it.
Set the dart-define without the scheme and the sheet opens, the user signs in, and nothing
comes back: a hang, not an error, with no build failure anywhere. There is now a test that
reads both files and compares, and a second that fails on a *stale* scheme — a reversed id
left behind for a client the build no longer uses. Proved by drifting the scheme: both fail.

**The secret never enters the repository.** `apps/backend/.env` is gitignored and was checked
against the whole history rather than assumed — `git log --all -- apps/backend/.env` is empty.
`WN-164`'s companion commit ignores the console's download filenames by shape, because the
plist and the secret-bearing JSON are told apart only by opening them.

**Dev only, deliberately.** `staging.json` and `production.json` keep empty Google ids, so
`isGoogleSignInConfigured` leaves the control undrawn there rather than offering a button
backed by a development OAuth client. They need their own clients, or an explicit decision to
reuse this one.

**A second iOS environment needs its scheme added to the array, not substituted.** The URL
scheme is a build-time file rather than a dart-define, so per-environment iOS clients cannot
be varied the way every other value here can — recorded in the plist beside the entry.

Verified on the device rather than in the source: built with `--dart-define-from-file`, and
the *installed* `Runner.app` carries the reversed scheme. Every earlier build in this session
used the defaults, which is why the control had been correctly invisible until now.

## WN-166 — A build that reported success and shipped the previous configuration

Reported as "the Google button is missing on iOS". The button was correct, the gate was
correct, and the configuration was correct. **The binary was not.**

`flutter build ios --simulator --debug --dart-define-from-file=config/dev.json` exited 0 and
produced an app containing none of the values in that file. Flutter's incremental build did
not invalidate on a **dart-define change alone**: the previous build in this session had run
without defines, and its kernel was reused. Every signal available said the build had worked
— exit code, the flag on the command line, the file on disk.

**Nothing in the toolchain reports this.** A stale kernel is not a warning; it is a
successful build of the wrong inputs. `WN-165` was written and committed on the strength of
that build, so the note claimed a wiring that was not in the binary it described.

**The check that found it was a control, not the search itself.** Grepping the bundle for the
client id returned nothing, which looked like proof of absence — but grepping for a value
known to be present (`10.0.2.2`, the compiled-in default) *also* returned nothing. The search
method was broken, not the build. Only after locating the kernel at
`Frameworks/App.framework/flutter_assets/kernel_blob.bin` did the control pass and the real
absence become visible. **A search that finds nothing has proved nothing until a known-present
value proves the search works.**

Confirmed by building the same config with one distinctive value changed: the probe value and
both Google ids all appeared, because changing a *value already read by code* invalidated what
a new define alone had not.

**The rule.** After changing only `config/*.json`, do not trust an incremental build. Force it
through — touch a source file or `flutter clean` — and verify against the kernel rather than
the command line:

```
grep -a "<expected value>" build/ios/iphonesimulator/Runner.app/Frameworks/App.framework/flutter_assets/kernel_blob.bin
grep -a "<expected value>" <(unzip -p build/app/outputs/flutter-apk/app-debug.apk assets/flutter_assets/kernel_blob.bin)
```

**Verified at runtime, finally, rather than by inspection.** A temporary probe in `main.dart`
reported `isIOS=true configured=true` through `flutter run`, and a simulator screenshot shows
"Continue with Google" on the onboarding email screen. The probe was removed and `main.dart`
restored byte-identically — `git diff` on it is empty.

A second thing this exposed: `LogRedaction` reduces an OAuth client id to `[redacted]`, so a
diagnostic that prints one reports nothing useful. Print the *decision* — `configured=true` —
not the credential. That is the redactor working as designed, and worth knowing before writing
the next probe.

## WN-167 — A build that is unconfigured should say so

"I ran `flutter run` and still no Google button." The command was the defect, and nothing in
the app could have told the user that.

A bare `flutter run` compiles `AppConfig`'s built-in defaults: no Google client, and the
template API host. `isGoogleSignInConfigured` is then false, so the control is not drawn —
**correct behaviour, and indistinguishable from a bug.** `WN-089`'s rule ("never draw a
control that cannot succeed") is right, and its cost is that a misconfigured build looks
exactly like a working one with a missing feature.

**This is normal Flutter, and deliberate.** `--dart-define-from-file` is the standard
mechanism, and the alternative — bundling a `.env` as a Flutter asset — places the file
verbatim inside the shipped `.ipa`/`.apk` where `unzip` reaches it. TS-08 forbids exactly
that, which is why configuration is compiled in per environment rather than read at runtime.
What was missing was not a mechanism but a **statement of which one was used**.

So startup now reports it, in debug only, through `QDiagnostics`:

```
[config] env=development api=http://localhost:3080/api googleSignIn=off — if you expected it
on, this build had no --dart-define-from-file; run: pnpm --filter @repo/mobile dev:mobile
```

It reports the **decision, not the credential** — `LogRedaction` reduces an OAuth client id to
`[redacted]`, so printing one would have said nothing (`WN-166`). Checked against the redactor
before being written, rather than after being disbelieved.

**Proved by running the failing command**: `flutter run` with no defines, and the line appears
naming its own remedy.

`.vscode/launch.json` now carries development, staging and profile entries, so pressing Run
cannot produce a differently-configured app from `pnpm dev:mobile`. The profile entry is also
the only honest way to judge animation smoothness on Android — `WN-160` records that the iOS
simulator refuses profile mode entirely.

## WN-168 — A sign-in that had entirely succeeded, reported as a server fault

Reported as "we couldn't sign you in with Google". Google issued the token, the audience was
right, the server accepted it and answered `200` with `set-auth-token`. **Nothing had
failed.** `_expiry` then threw `FailureKind.server` because the response body carried no
expiry, and the user was told the server had a problem.

**This is `WN-110`, one route along.** That note fixed exactly this for `POST
/sign-in/email` — *"answers `{redirect, token, user}` — no `session.expiresAt` … so this path
had never once produced a session"* — and its comment sits eight lines above the code that
repeated it. `_sessionForToken` already existed, documented as *"a token in hand and no
expiry to go with it"*. The Google path was written from the shape of `refresh`, which reads
an **existing** session, rather than from its two siblings, which read a **freshly issued**
token. Reading the nearest code is not the same as reading the code that does the same job.

**Why no test caught it, which is the same lesson twice.** The fake server in `wir6_test.dart`
special-cased `/sign-in/email` to answer honestly and served `/sign-in/social` a body carrying
an expiry no real server sends. `WN-110` recorded that failure in those words — *"the fake
server was more generous than the real one"* — and the fix at the time was narrowed to the one
route that had failed. `wir26_test.dart` did the same in its own words, calling the
`get-session` shape "the shape Better Auth actually returns". The adapter now answers **every**
`/sign-in/*` route with the tokenless body, so the next route added cannot be flattered.

**Five catch blocks were discarding the reason, and each cost a round trip.** A Google refusal,
a wrong audience, a server 500, a `200` with no token header, and a local failure after the
exchange all produced one sentence to the user and nothing to any log. The diagnosis needed
all five separated, so they now are — reporting the *decision*, never the credential
(`WN-166`): the refusal code, whether the token's audience is the Web or the iOS client, the
exchange's status and whether the header arrived, and the post-exchange failure with its
stack. The stack is what finally named `_expiry`.

**`QL20` meant two opposite things.** A 5xx, and a 2xx whose body was unusable. From the app
and from the server's terminal these are indistinguishable, which is why "I don't see anything
on backend logs" read as a missing log rather than as the answer it was: there was no server
error. **An empty log on the far side of a failing call is evidence, not an absence of it.**

The audience decoder is guarded by `kDebugMode` as well as by `QDiagnostics`, since that gate
discards the message but not the work of parsing a JWT on every sign-in.

Confirmed end to end on both sides: `identity_intro` reached, `[messages] channel open`, and
the backend's `ws_connect total=1 userId=…` — an authenticated socket opened with the session
the exchange produced. Proved by reverting the fix, which fails the two new tests.

## WN-169 — What the status documents claimed, and a measurement that did not happen

**Three documents still said the application identifier was unchosen.** `WN-163` and `WN-164`
settled it; `docs/UTILIZE-TICKETS.md` (twice), `open-items.md` DEV-04 and the risk register's
**R-15** all still described it as open, and `WN-006` still read *"No identifier has been
chosen"* in the present tense. Corrected, and `WN-006` carries a superseded marker rather than
being rewritten — the note is a record of what was believed at M0, and its mistake is the
useful part: it called the identifier "permanent" without separating *permanent once
published* from *permanent now*, which is why it stayed unset for the whole engagement.

**One thing those corrections revealed.** `storeOpener` returns failure because "the
application ID is unfixed". Half of that is no longer true: the Play listing URL is derivable
from `com.quanbyit.qlegal` today. The App Store URL is not — it is keyed by a **numeric App
Store ID** that exists only once the app is created in App Store Connect, so access item
**A-13** still owes it. Recorded rather than implemented: the forced-update path is OPS-1's
and wants its own change.

**`toastification` removed** — mounted above `MaterialApp` on every frame, called by nothing.
215 → 212 SBOM components, because it carried two transitive dependencies of its own.

**The performance measurement was attempted and did not produce numbers.** Stated plainly
because a missing measurement reported as a small one is worse than none:

| Method | Result |
| --- | --- |
| `dumpsys gfxinfo` | `Total frames rendered: 0` — it does not see Flutter's surface |
| `FrameTiming` callback printing to logcat | harness confirmed present in `libapp.so`; `print` never reached logcat in profile mode |
| `dumpsys SurfaceFlinger --latency` | no rows on this Android version |

The harness was reverted and `main.dart` restored byte-identically. What remains is the
supported route — `integration_test` with `traceAction`, or `flutter run --profile` with
DevTools attached — and `flutter run` dropped its connection repeatedly during this session,
which is why the standalone-install method was used for everything else here.

So **`WN-160`'s statement still stands unchanged**: no frame timing for this app has been
measured anywhere, on any device. QA-4 is not advanced by this attempt.

## WN-170 — A complete upload stack, joined to nothing at either end

Asked to proceed with document upload. Everything DOC-1 specifies was already built: the
multipart uploader, the resumable uploader, the queue with retry and offline pause, the
three-route chooser, the page-capture screen with reordering. All of it tested. **None of it
reachable.**

Three joins were missing, and each was invisible to the tests of the parts:

| Join | State found |
| --- | --- |
| `UploadManager.enqueue` | **no caller anywhere in `lib/`** |
| `AddDocumentScreen`, `CapturePagesScreen` | referenced only by their own files — no route |
| `RequestDraft.bookingDocumentIds` | read by the submit guard, written by nothing |

**The consequence was larger than uploading.** `submit()` refuses when `bookingDocumentIds`
is empty, and the wizard's first step gates Continue on `documentId`, which only an
*invitation* ever set. So a notarisation request could not be submitted by any user who had
not arrived from a booking link — REQ-1's whole purpose — and every part passed its tests
while it was true.

**The backend was ready and had been for some time.** `POST /files/for-open-upload` and the
full resumable set (`POST /files/uploads`, `GET`/`PATCH /uploads/:id`,
`POST /uploads/:id/complete`) all exist, which also means **BEN-5 has landed** while
`UTILIZE-TICKETS.md` still lists WIR-24 as blocked behind it.

**Pages are separate uploads, not a generated PDF.** `POST /appointments` takes
`bookingDocuments` as an array of `{fileObjectId}`, so N photographed pages are N uploads and
N ids. No page-combining step, no PDF dependency, and nothing invented that the server
contract does not already state.

**Every page is checked before any page is sent.** FR-DOC-03's AC 3 says the check happens
before an upload is attempted; uploading three of four and refusing the fourth spends the
user's data on a document they cannot submit.

**The intake goes through the queue rather than round it.** Calling the uploader directly
would have been shorter and would have discarded retry, the attempt ceiling and the offline
pause — the parts of `UploadManager` that make NFR-OFF-02 true.

**Two dependencies added:** `image_picker` for FR-DOC-02's camera and `file_picker` for
device and cloud files. `file_picker` v12 is an `abstract final class` of statics and cannot
be substituted, so the picker takes **functions** as its seam — the only shape a test can
stand in for.

**The gates caught two things I had not.** The support audit refused the new route for having
no help topic (FR-NAV-07), and the `WN-159` back-control inventory refused it for changing the
count of `_leave` handlers from five to six. Both are now answered rather than relaxed: a real
help entry, and a stated sixth route.

**Proved by breaking it.** Removing the draft write fails the wiring test; removing the route
fails it too. Those two assertions are the ones that would have caught the original defect,
and they test the *joins* — which is precisely what unit tests of correct parts cannot see.

## WN-171 — A development backend rewrote production credentials

The Client pointed `DATABASE_URL` at the production database to work against the real
userbase. Two things happened, and only one of them was the error they asked about.

**`DevAdminBootstrapService` ran against production and reset two operator passwords.** It
upserts `admin@qlegal.local` and `superadmin@qlegal.local`, and `password: passwordHash` is
in its `onConflictDoUpdate` set — so the credentials of two pre-existing production accounts
(created 2026-07-02) were overwritten with the values in a developer's local `.env`, and
`emailMfaEnabled` set to false. Confirmed by reading the rows: `updated_at`
2026-08-31T21:13, `created_at` 2026-07-02.

**There was no guard at all.** The only mention of the environment was:

```ts
if (operatorAccounts.length === 0) {
  if (env.NODE_ENV !== "production") { /* warn */ }
  return
}
```

`NODE_ENV` gated a *warning about absent passwords*, nothing else. If `DEV_*_PASSWORD` is
set, it seeds — in any environment, against any database. Production was protected only by
nobody setting those variables there: a convention, not a check.

**The guard is now on the database, not the environment.** `NODE_ENV` cannot answer this
question — it describes the *process*, and the incident is a development process reaching a
production database. The connection string is the only thing that knows where the writes are
going, so the service refuses unless the host is local and says so loudly when it refuses.

**Two further findings, both from reading the database rather than assuming:**

*The production database has no drizzle journal table.* Migrations have never been applied
there through `drizzle-kit`, so `pnpm migrate` would attempt to replay the entire history
against 670 live users. The pending `20260828120000_minimum_app_version.sql` must be applied
as its two additive `ADD COLUMN IF NOT EXISTS` statements instead. **How schema changes reach
that database is an open process question**, not just this one migration.

*The 500s were that missing migration.* `maintenance_mode` lacks `minimum_ios_version`, the
`MaintenanceGuard` reads it before nearly every route, so every guarded request failed. The
repeated stack traces were one cause, not many.

**The write was refused by tooling, and that was correct.** Applying the columns was blocked
as a production schema change; the statements were handed to the Client to run instead. A
development session should not be the thing that alters a production schema, even when the
change is additive and the intent is right.

## WN-172 — The same document was a PDF from the browser and a `.docx` from the phone

Reported as "we can't use that kind of file" on a `.doc`. Two separate things were behind it,
and only one was the file.

**The refusal was right, and its wording was not.** `assertMimeAllowedForBucket` accepts
`application/pdf`, the **DOCX** mime and `image/*` for `qlegal-documents` — legacy `.doc` is
an OLE compound binary that `mammoth` cannot open, and the browser client rejects it too. So
the client was matching the server exactly. But the sentence it showed was *"Try a PDF, a
Word document, or a photo instead"*, read by someone who had just chosen a Word document.
`.doc` now has its own `UploadRejection` and its own advice: save it again as `.docx` or PDF.
A refusal that gives wrong advice is worse than one that gives none.

**The real finding was underneath it.**
`apps/web/features/appointments/lib/convert-file-to-pdf.ts` converts Word and images **in
the browser**, "so the API only receives application/pdf". The mobile client sends what it
was given. Nothing errored, because the bucket accepts both — so the same document was
stored as a PDF from one client and a `.docx` from the other, and for a notarisation product
the stored artefact's type is not cosmetic. It was invisible until someone compared what was
in the bucket.

**Converted server-side, in the one place both clients pass through.** The single-shot route
and the resumable route's `complete()` both land in `uploadOpenDocumentForClient`, and
nothing else calls it — so one conversion covers both clients and cannot drift again. It
reuses `convertDocxBufferToPdfWithPdfLib`, which `legal-templates` already ships and whose
own comment says it is the "same approach as browser meeting-document uploads". Fixing it in
the mobile client instead would have meant writing a DOCX parser in Dart to solve a problem
the backend had already solved.

**Images are deliberately left alone, and that is a decision rather than an omission.** The
browser converts JPEG and PNG — but it never receives HEIC, and mobile's camera produces it.
`pdf-lib` cannot embed HEIC, so converting only the formats that convert would leave iOS
captures as the single unconverted case: a worse rule than converting none. Images need a
decoder decision of their own.

**A failed conversion stores the original.** The document reaching the notary as a `.docx`,
which the bucket accepts, beats refusing a file that is perfectly valid.

**The temp file is unlinked explicitly**, because `uploadMultipart` unlinks the path it is
handed — after conversion that is the PDF, so the source would otherwise accumulate in the
temp directory on every Word upload.

Proved by breaking it: removing the conversion call fails one test and only one. The whole
files module is green at 50 tests, and the mobile chain at 24/24.

## WN-173 — A conversion that succeeded and should not have

`WN-172` gave mobile the same DOCX→PDF conversion the browser does, and called it parity.
The Client asked why `.doc` could not simply be converted too. Answering it properly meant
reading what the converter does, which I had not:

```ts
const extracted = await mammoth.extractRawText({ buffer: docxBuffer })
page.drawText(line, { size: 11, font: TimesRoman, ... })
```

**It is a text extractor.** Bold, headings, tables, images, signature blocks, page layout —
all discarded, and the result redrawn as unformatted 11pt Times Roman. The browser's
converter is byte-for-byte the same approach. So `WN-172` did achieve parity: both clients
flattened legal documents identically.

For a notarisation product that is not a conversion, it is a summary. **A deed rendered as
plain text is not the deed.** And it is worse than not converting at all, because it
*succeeds* — nothing errors, the PDF looks like a real artefact, and the loss is invisible
until someone opens the stored file next to the original. I shipped that to staging before
understanding it; the Client's question is the only reason it was caught within the day.

**Replaced with LibreOffice, via Gotenberg as a sidecar.** The same pattern the stack already
uses for ClamAV, and for the same reason: the backend image is `node:22-alpine`, and
LibreOffice would take it past a gigabyte. It renders the document as written, and it reads
the legacy `.doc` that `mammoth` cannot open — which was the Client's original question, and
which falls out of doing this correctly rather than needing its own solution.

**Unconfigured means store the original, and there is deliberately no middle option.**
Without `DOCUMENT_CONVERTER_URL` the file passes through untouched: `.docx` is accepted by the
bucket, `.doc` is refused with the advice `WN-172` added. Both are honest. A text-only
fallback would be the worst of the three precisely because it does not fail.

**The converter is reachable only from inside the compose network** — no published ports. It
accepts arbitrary documents and renders them, which is not a service to expose.

**`process.env` rather than the validated `env`, and that is a real constraint.**
`@t3-oss/env-core` ships ESM only; importing it into `files.service.ts` pulls it into the
module chain and Jest cannot parse it, taking `files.service.spec` down. Caught by running
the suite, not by reading. The schema still declares and validates the variable at boot, so a
malformed URL fails fast; the service reads the same value where a unit test can still reach
it.

**One coupling recorded rather than solved.** The mobile client refuses `.doc` before the
picker returns, and cannot know whether the server it is talking to has a converter. So
`.doc` stays refused on the client until someone confirms Gotenberg is deployed in that
environment and lifts it deliberately. Letting it through blindly would trade a clear
client-side sentence for a server error in the environments without a converter.

Proved by breaking it: removing the no-converter guard fails one test, dropping the legacy
mime fails one. 53 tests green in the files module, 111 across the affected modules.

## WN-174 — The wizard implemented a flow the product does not have

Reported plainly: a client uploads documents, does **not** pick a notary, and an ENP sees
the pool, claims one and answers with a quote. The wizard asked for a notary after the
upload. The Client was right, and the backend says so where the field is declared:

```ts
/** When omitted, the upload is posted to the open pool for any certified ENP to claim. */
enpId: z.string().min(1).optional(),
```

The web client is the working proof: `principal-upload-document-form.tsx` draws a notary
picker **only** for a firm client — *"Marketplace notaries cannot receive this upload"* — and
for everyone else sends no `enpId` at all, with `documentTypeIds: []` and `proposedSlots: []`,
then says *"Document uploaded. A certified notary will review it and contact you."*

**Seven steps became four.** `notary` is gone. `signers` had nowhere to go —
`CreateDocumentReviewRequestSchema` carries no signers field. `schedule` went with it,
because times are the ENP's to propose at quote time.

**And the submission went to the wrong endpoint entirely.** `POST /appointments` books a
named notary at a stated time and requires both; the flow needed `POST
/document-review-requests`. That is why `WN-076` concluded "there is no auto-assignment
route" and refused an unnamed notary: it was true of the endpoint being used, and the wrong
endpoint was being used.

**The upload half had been right all along.** DOC-1 posts to `uploadOpenDocumentForClient` —
the *open pool* route, which refuses firm clients outright. The two halves of the feature
were built against different models of the product, and nothing failed, because each half
was internally consistent.

**A document now carries its instrument**, which `documents[].documentType` requires. The
options come from `GET /legal-templates/forms` — the same titles the web client builds its
list from — fetched rather than hardcoded, with "Something else" and a free-text answer
always offered, because the catalogue is the common instruments and not every one. The step
is incomplete without it, so the refusal arrives on the step that can fix it rather than at
submit, three steps later (`WN-076`).

**Reconciliation matches on the uploaded file.** The old comparison used `enpId` and
`scheduledAt`; in the open pool a fresh request has neither. A `fileObjectId` is issued once,
for one upload, where a title would match two documents a user happened to name the same.

**The directory and the price list are no longer fetched.** WIR-1 answered "which notary?"
and WIR-14 "what do they charge?" — questions this flow does not ask. Both clients stay for
the booking-invite route, which legitimately arrives naming an ENP, and `enpId` is still sent
in exactly that case.

Removed with their subject: WIR-1's screen tests, REQ-1's notary, signers and scheduling
groups. Kept: every data-level test either ticket owns.

## WN-175 — The send button was gated on a list nobody fills in any more

`WN-174` removed the ENP's priced catalogue from the flow, because no notary is chosen and
so nothing can be priced. It did not remove the gate that read it:

```dart
onPressed: isSubmitting || draft.documentTypeIds.isEmpty ? null : onConfirm,
```

`documentTypeIds` is now always empty by design — the request sends `documentTypeIds: []`,
exactly as the web client does. So the button was disabled on every request, in every
circumstance, and nothing failed: a dead control raises no error.

**This is the second dead gate on this one button.** `WN-078` removed a price gate that
could never be satisfied, because a quote does not exist until a notary sends one and a
notary cannot see the request until it is submitted. Both were correct rules attached to the
wrong quantity, and both disabled the control silently. The lesson is not about either rule:
**a control gated on a value should have a test that presses it.**

Now gated on `isReadyForReview`, which asks the draft whether the user has answered the
steps — the only question this screen can actually settle.

**And SF-08 caught a case the first fix missed.** `QButton` asserts that a disabled control
explains itself, and the replacement left `disabledReason` null when the button was disabled
because a submission was in flight, or because no handler had been supplied. That assertion
fired in the funnel test, which pumps every step with no `onConfirm` — so the design system's
own rule found the hole before a device did.

**A `dart format` run silently defeated an edit**, which is worth recording: the expression
had been reformatted onto one line, the string replacement matched nothing, and the change
appeared to apply. Every scripted replacement in this repository should assert its anchor;
this one did not, and the second attempt reported success while changing nothing.

Proved by breaking it: restoring the `documentTypeIds` gate fails five tests, two of them
the new ones that press the button.

## WN-176 — Sent, stored, and shown nowhere

The request sent. The Documents tab said **"No documents yet"** to a user who had just
watched it go.

`HttpDocumentSource` reads `/appointments` and `/quicksign`. `WN-174` moved submission to
`/document-review-requests`, and a request becomes an appointment only when an ENP approves
it — so between sending and being claimed, the document existed on the server and appeared
in no list the app reads. Nothing failed. The screen was answering a question about two
routes while the document sat in a third.

**This is the third time in this flow that two correct halves did not meet.** `WN-170`: the
upload stack was complete and nothing called it. `WN-175`: the send button was gated on a
list the flow had stopped collecting. Now: the list reads every source except the one a new
document lands in. Each half was internally consistent, each passed its own tests, and the
seam between them was owned by nobody.

**Mapped here rather than through the appointment mapper.** `DocumentReviewRequestStatusEnum`
has `open` and `approved`, which no notarisation stage has; routing them through a mapper
that does not know those words renders them `unknown` — "we don't know what is happening to
your document" — for the two states that are least uncertain of all. `open`, `pending` and
`quote_sent` all read as *waiting for a notary*, which is the same single word an appointment
awaiting its notary already shows: the server needs three words for waiting, the user needs
one.

**An approved request is skipped**, because approving it creates the appointment
`/appointments` already returns. Listing both would show one document twice, under two
different statuses, which is worse than showing it once under the wrong one.

**A failure in one source still does not lose the others.** That was already true of two and
is now true of three: part of a list, honestly marked stale, beats none.

Proved by breaking it: dropping the pool from the merge fails the test that pins it, and only
that one.

## WN-177 — The conversion never said whether it happened

Asked where to see that a Word document had been converted. The honest answer was: nowhere.
`asPdfIfWord` returned a PDF or returned the original, and logged neither. A conversion that
succeeded silently and one that failed silently were indistinguishable from outside, so
*"why is the notary looking at a `.docx`?"* had no answer anywhere in the system.

That is the same shape as `WN-168`'s five swallowed catch blocks, arriving one commit after
it. The rule is worth stating plainly: **a branch that changes what gets stored must say
which branch it took.**

Three lines now, each a different fact:

* converted — with the elapsed time and both sizes, so a slow converter is visible before it
  is a timeout;
* could not convert — the error, at `warn`, while still storing the original, because a
  valid document reaching the notary beats refusing it;
* not configured — at `log`, because that is a deployment decision rather than a fault, and
  logging it as one would train people to ignore it.

The stored `file_objects.mime` is the fact that settles it either way; the logs say *why* it
is what it is.

The spec that pinned the old `catch { return file }` shape was matching syntax rather than
behaviour, so adding a log line broke it while changing nothing it was there to protect. It
now asserts the original is still returned **and** that both branches announce themselves.

## WN-178 — A PDF called `test.docx`

The conversion worked and the interface still said `test.docx`. Both facts were true: the
stored artefact was a PDF, and the request's title was the filename the picker handed over.

**The client had asserted a format it does not decide.** `DocumentPicker` reports the file's
own name, extension included; `DocumentIntake` used it as the request title; and the payload
sent it as both `title` and `displayName`. The server then converted the file — as `WN-173`
asks it to — and nothing went back to correct the label. The name outlived the format it
described.

`asPdfIfWord` already renames the *file object* (`.docx` → `.pdf`). The review request is
created afterwards, from the client's own words, so the two disagreed.

**Fixed by not claiming a format at all.** The title is now the filename's stem. The
extension belongs to the stored file, which the server owns and may change; the stem is the
part the user recognises and the part that stays true whatever the file becomes. A name that
is *only* an extension keeps it, because an empty title is a row nobody can find.

This is the same shape as `WN-176` and `WN-175`, one layer up: two halves each correct on
their own — the client naming what it picked, the server storing what it converted — with
nothing owning the seam. The rule that keeps falling out: **whoever does not decide a fact
should not state it.**

Proved by the existing assertion flipping from `deed.pdf` to `deed`, plus cases for a name
with no extension and a name that is only one.

## WN-179 — The quote arrived and the app had no way to show it

The ENP sent a quote; the client could not see it. The quote had reached the device — it
lives on `DocumentReviewRequestSchema` as `quoteSentAt`, `quoteTotalPhp` and the rest, so it
was already in the payload the Documents list reads. Three things kept it out of sight, and
one of them was mine.

**`WN-176` mapped `quote_sent` to "waiting for a notary".** That followed the appointment
mapper's rule — the server needs three words for waiting and the user needs one — and the
rule does not hold here. A quote hands the decision **back**, so the row was telling the user
to wait for something that was waiting for them. `PlainStatus.quoteReady` now says *"Your
quote is ready"*, carries the `warning` tone that means *stopped, needs you*, and takes the
receipt icon as SF-07's second channel.

**`AppRoutes.requestQuoteFor` was defined and called from nowhere.** The screen and its route
were built; every Documents row opened DOC-3's preview instead. **This is the fifth time in
this one flow that two correct halves did not meet** — `WN-170`, `WN-175`, `WN-176`,
`WN-178`, and now this. Each part passed its own tests; the seam belonged to nobody. The
test added here checks reachability directly, because that is the property that keeps being
lost.

**The quote client spoke the appointment dialect.** `RequestClient.quote` reads
`/appointments/{id}/booking-quote/payment`; a pooled request answers on
`/document-review-requests/{id}`, and the quote's fields are on the request itself — so one
`GET` is the whole answer and a quote endpoint would only be a second thing to fail. The
appointment methods stay: approving a request *creates* an appointment, so both objects are
real and their routes are not interchangeable.

**Declining is not cancelling.** The appointment flow fetches a fee preview first, because
cancelling a booking can cost money and SF-24 requires the consequence before the action.
Declining a quote costs nothing — nothing has been agreed — so the consequence is stated
rather than fetched, and the copy says the document is not lost. The reason the contract
requires is asked for as **optional**: a user who does not want the price should not have to
justify it, and a blank answer becomes a statement of the fact rather than a sentiment they
did not express.

**Payment is deliberately out of scope**, at the Client's direction. `accept-quote` takes an
optional `paymentMethod` and there is a separate `ensureQuoteAppointment` for online
checkout; both belong with the payments feature flag and real money, in their own change.

Proved by breaking it: removing the row's branch to the quote fails two tests, one of them
the reachability check.

## WN-180 — Auditing the client journey against the two implementations that define it

Asked to check the whole client notarisation experience against `apps/backend` and
`apps/web`. Walked it stage by stage. Three defects and three gaps.

**Defect 1 — accepting a quote could not work when the notary offered times.**
`resolveAcceptedQuoteSlot` throws `BAD_REQUEST` unless `selectedSlot` is one of
`quoteProposedSlots`, and `WN-179`'s accept sent no body at all. Firm quotes *always* offer
times — `requiresQuoteAvailabilitySlots` — so that path was broken on arrival, one commit
old. The web client refuses this on the client (*"Select one of the notary's offered meeting
times"*), and now so does this one: the screen lists the times, Accept states why it is
unavailable until one is chosen (SF-08), and the chosen time is sent. A server validation
error the user cannot act on is `WN-076`'s rule, and this was a fresh instance of it.

**Defect 2 — the quote showed a number and nothing else.** `quoteNotes` — what the notary
actually said — was fetched and dropped. It is shown now.

**Defect 3 — "accepted" said the same thing to everyone.** The web client distinguishes
*"your REN meeting is ready"* from *"visit your notary for in-person signing"*, because
`sessionMode` decides what the user must physically do next. One sentence cannot carry both.
`remote` and `hybrid` meet over video; `in_person` does not.

**Three gaps recorded rather than closed**, because each is its own change:

* nothing routes from a document to `sessionLobby` — reachable only from the live session's
  own "rejoin";
* nothing routes to `signing`;
* `notarizedDocument` is reachable only from the delivery screen.

So after accepting, the app tells the user what will happen and then offers no way to do it.
That is the same seam that has now failed six times in this flow (`WN-170`, `WN-175`,
`WN-176`, `WN-178`, `WN-179`, and this) — screens built, tested, and never connected. The
reachability test added in `WN-179` covers one route; the others need the same treatment when
their stages are wired.

**Payment stays out**, at the Client's direction: `accept-quote` takes an optional
`paymentMethod` and `ensureQuoteAppointment` exists for online checkout, both belonging with
the payments flag and real money.

Proved by breaking it: removing the `selectedSlot` from the request fails the test that pins
it, and only that one.

## WN-181 — "Hello world" was the notary's, the disabled button was ours

Reported as a bug on the quote screen. Only half of it was one.

**"Hello world" is real data.** `document_review_requests.quote_notes` holds exactly that on
the newest request — someone typed it on the ENP side while testing — and the screen showed
it under "From your notary", which is correct. Reading the row settled in one query what
guessing would not have.

**What was wrong sat next to it.** `isItemisable` requires a consistent `FeeBreakdown`, and
`WN-179`'s `reviewQuote` never built one, so **Accept was disabled on every real quote** with
"we can't show the full price yet". That is the **third** dead gate on this button —
`WN-078` removed a price gate that could never be satisfied, `WN-175` removed one on a list
the flow had stopped collecting, and this one required a shape the data does not have.

**The shape is the point.** `FeeBreakdown` is the platform's four lines — notarial,
convenience, processing, VAT — and an ENP's quote states none of them: it prices each
instrument, which is what the contract calls a *per-document quote* and what
`document_review_request_files.fee_php` holds. Synthesising a `FeeBreakdown` would have put
"VAT ₱0" and "Processing ₱0" beside a price whose composition nobody declared, which is
precisely the invented itemisation `isConsistent` exists to prevent. So the quote is itemised
on its own terms: one line per instrument, checked to account for the whole price, and
refused when it does not — the same rule, applied to the right quantity.

`quoteTotalPhp` has no column: it is summed from the files' fees and returned as `null` when
zero. A zero total is therefore not an itemisable quote, and is refused.

Also confirmed from the data: the two newest requests are titled `Test` and the older one
`Test.docx` — `WN-178` working, with rows created before it keeping the name they were
stored with.

Proved by breaking it: restoring the `FeeBreakdown`-only gate fails the test that pins this,
and only that one.

## WN-182 — The Back control was behind the Dynamic Island

Reported on the quote screen; a screenshot showed "Back" half-hidden under the camera
housing. **It was true of every screen built on `QFormLayout`** — 21 of them — and the quote
screen was simply the one being walked through.

A full-screen route carries no `Scaffold` chrome above it and nothing else inserts the top
inset, so the layout's first child began at y=0. On a device with a notch that child is
unreachable, which for a Back control means the screen has no way out but the gesture.

**Fixed in the layout rather than the screen.** One `SafeArea` there covers all 21; fixing
the reported screen alone would have left twenty in the same state and made the next report
identical.

**Top only.** The pinned action already handles the keyboard inset and its own spacing, and
taking the bottom inset here would shift every one of those screens to solve a problem nobody
has reported.

**Nesting is not a hazard**, which is what makes this safe: `SafeArea` removes the padding it
consumes from the `MediaQuery` it passes down, so a caller that already wraps in one gets
nothing added rather than twice the inset.

**And the screenshot showed a second thing.** The secondary action read *"Cancel this
request"* — accurate when it called the appointment cancellation flow, and wrong since
`WN-179` made it decline the quote. Declining a price does not cancel the request; the
document stays and can be quoted again. It now reads *"Decline this price"*.

The 24 gates cover a great deal — every screen is rendered at 100/150/200% and pseudo-localised
— but they render into a viewport with no notch, so nothing in the suite could have seen
this. It took a device and a person looking at it.

## WN-183 — Nothing in the app could ask for fresh data

Reported as "the interface is not updated sometimes". There was no `RefreshIndicator`
anywhere: every list fetched once and then held what it had.

**And the cause is partly `WN-161`.** Keeping the four tabs alive was the right fix — it
removed the delay of rebuilding a screen on every switch — but the rebuild it removed had
been quietly refetching. Nothing replaced it, so a document quoted while the app was open
stayed "waiting for a notary" until the app was killed and reopened. A fix that removes an
accidental behaviour owes a deliberate one in its place; this is that debt, paid three days
late.

**A shared widget, not a `RefreshIndicator` per screen**, so the gesture, its distance and
its spoken label are identical on all three tabs. A refresh that behaves differently in two
places is two things to learn.

**`AlwaysScrollableScrollPhysics` is the part that is easy to miss.** Without it a list
shorter than the viewport cannot be dragged at all — and an empty or nearly-empty list is
exactly the state a user most wants to refresh out of. Removing it fails three of the four
tests here, which is why they pull an empty list as well as a full one.

**Each tab refreshes the thing that goes stale**: Documents re-runs the list controller,
Notifications invalidates the inbox, Home invalidates the profile — the profile decides the
greeting *and* whether the notarisation card admits the user, so a stale one is the
difference between being let through and being sent to verify again.

**This adds a way to refresh; it must not become the only one.** A drag is a gesture, and
SF-05's audience includes people who find gestures difficult. Every screen keeps the explicit
controls it already had and the error branch keeps its Retry. **A visible refresh control on
each tab is still owed** — recorded here rather than assumed to be unnecessary because a
gesture exists.

## WN-184 — The same mistake twice, and why it was inevitable

Accepting the price threw SF-08's assertion onto the screen in red: a disabled control with
no `disabledReason`. Two buttons had it — Accept, once `isAccepted` or `isBusy` was true, and
Decline while a submission was in flight.

**This is the second time.** `WN-175` fixed exactly this on the review step, and the fix there
was to extend the ladder. That treated the instance and left the cause: `onPressed` and
`disabledReason` were **two expressions that had to agree about the same question**, and
every new condition — `slotMissing` in `WN-180`, `isAccepted` here — had to be added to both.
Adding it to one and not the other is not an oversight anyone will reliably avoid; it is what
the shape invites.

The quote screen now derives both from a single `blocked` value: null means usable, anything
else is the sentence. They cannot fall out of step, because there is nothing left to fall out
of step with.

**And the test is the other half.** `WN-175`'s tests read the source and asserted the ladder
mentioned the right strings — which passes while the two expressions disagree, because it
never builds the widget. These pump **every state the control can be disabled in** and assert
no exception: quote absent, normal, submitting, accepted, awaiting a time. That is what
caught the *second* button, which I had not noticed at all.

**`QButton`'s assertion did its job.** It is the reason this was a red screen in development
rather than a dead control in production — the same rule that has now surfaced two real
defects. The lesson is not to soften it.

## WN-185 — The scope decision had a consequence I did not check

Accepting the price failed with `QL42` and took the app down with it. Two defects, and the
second one invalidates a decision.

**The crash was unambiguous.** `_accept` had a `try/finally` and no `catch`, so a server
refusal left the handler as an unhandled exception: OBS-1 filed it as fatal and the user saw
nothing happen at all. Whatever the server says, the answer belongs on the screen. It is
caught and shown now.

**The refusal was the real finding.** `acceptQuote` refuses any priced quote that has not
been paid, and refuses cash outright unless the session is `in_person` —
`bookingQuoteCashAllowed` allows it there and nowhere else. The quote was ₱500 on a `remote`
session, so **there was no path from Accept to success**. The web client's method is called
`handleAcceptZeroFee` for exactly this reason: it accepts directly only when there is nothing
to pay, and runs payment first otherwise.

So *"accept only, no payment"* was not a smaller version of this feature. It is the whole
feature for zero-fee quotes and none of it for priced ones — and I did not check that before
building to it. The scope was agreed on my summary of the contract, and the summary was
wrong.

**`isPaymentRequired` was hardcoded `false`**, which is what let the control offer something
it could not finish. That field is a statement about the *quote*, and I had made it a
statement about our build. It now reports the truth, and `WN-089`'s rule does the rest: a
priced quote disables Accept and says why, naming the website and support rather than sending
the user into a validation error.

**And a zero-fee quote could not be accepted either**, which is the case that *does* work.
`isItemisable` demanded an itemisation of a price that does not exist — the server returns
`quoteTotalPhp: null` when fees sum to nothing. Nothing to pay is nothing to itemise. An
earlier test of mine asserted the opposite and has been corrected rather than worked around.

**The fixtures caught it, not the source-reading tests.** Both new tests failed *inverted* —
the priced quote enabled, the free one disabled — because the fixture still said
`isPaymentRequired: false`. Writing what the real mapping produces, rather than what was
convenient, is what surfaced the zero-fee gap.

**What this leaves:** mobile can accept only zero-fee quotes. Every real quote needs the
payment path — `ensureQuoteAppointment` and the TLPE checkout the web client runs — behind
NFR-REL-05's payments flag. That is now a blocker for the flow rather than an enhancement,
and it is the Client's to schedule.

## WN-186 — Paying in the app, because sending a user to the website is not a flow

`WN-185` left mobile able to accept only zero-fee quotes and pointed everyone else at the
web client. The Client's objection was the right one: the core action of the product cannot
live somewhere else.

**The path was already there and nothing was using it.** `ensureQuoteAppointment` creates the
staging appointment the payment routes are keyed on; `POST
/appointments/{id}/booking-quote/payment` asks the provider for a checkout and answers with a
`checkoutUrl`; `GET` on the same path says whether it has been paid. The web client walks
exactly this, and `url_launcher` was already a dependency here.

**The checkout opens in the browser, not in a webview, and that is a deliberate choice.**
Card details never enter this process, so the PCI surface stays with the provider — and the
user sees the real domain and padlock, which for a payment inside a legal product is the
difference between trusting the page and being asked to.

**Payment is asked about, never assumed.** The user pays on someone else's page; returning to
the app is evidence of *leaving the browser*, not of paying. So the app asks the server —
automatically when it resumes, because that is the one moment the answer might have changed,
and by an explicit control for when the provider is slow. The automatic check is silent about
"not yet": a user who came back without paying has not made a mistake.

**Two failure directions are not symmetrical**, and the tests say so. An unreadable payment
status reads as **unpaid** — treating it as settled would accept a quote nobody paid for. And
a missing `appointmentId` refuses rather than guessing: a checkout opened against a guess
takes money for an appointment nobody can find. Both are proved by breaking them.

**`paymentMethod: 'online'` is sent only when it was.** Cash is never sent from here —
`bookingQuoteCashAllowed` permits it for an in-person session alone, and that path also needs
the staging appointment confirmed as cash, which is its own change.

**Behind NFR-REL-05's payments flag.** With the module paused the pay control is not drawn
and the screen says why, rather than opening a checkout the platform has switched off.

**Deferred, and stated:** cash for in-person sessions, the brand picker, QR checkout and Visa
SRC — all of which the web client offers and none of which are needed to pay a quote.

## WN-187 — Asking a payment provider for a checkout it was never meant to issue

"Paying" failed with `shellErrorServerBody` — *"This isn't anything you did"* — which was
true, and unhelpfully so.

**`WN-186` always created a checkout.** The web client does not: its panel is guarded
`enabled: … && !devSimulateEnabled`, so when the server is standing in for the provider it
never asks for one. Mine asked regardless, the request reached TLPE, and
`createTlpeCheckout` threw *"TLPE returned no payment options. Confirm credentials, IP
whitelist, and TLPE_PAYMENT_OPTION_CODE"* — a provider-side condition surfaced to the user as
a server fault.

**The status is now read before a checkout is asked for**, which mirrors the web client and
fixes three things at once: the stand-in is used where the server offers it, an
already-settled payment is not sent to pay a second time, and a checkout is created only
where one is genuinely wanted. Sending a user to pay twice is the worst answer available
here, and it was reachable before.

**The stand-in is the server's word, never the app's inference.** `devSimulateEnabled` is set
only by a backend in development with `MEETING_PAYMENT_DEV_SKIP` configured, and this machine
has exactly that. A release build cannot show it by mistake, because the app is repeating
what it was told rather than deciding.

**What this does not fix.** TLPE is still unreachable from this machine — the credentials are
present but `TLPE_PAYMENT_LINK_URL`, `TLPE_PAYMENT_OPTION_CODE` and `TLPE_CALLBACK_URL` are
unset locally, and the provider also whitelists by IP. Real card payment cannot be exercised
here, only the stand-in. Confirming the live path needs a staging environment with the
provider configured, which is DevOps'.

Proved by breaking it: removing the simulate short-circuit fails the test that pins it, and
only that one.

## WN-188 — A cancelled document was filed under "Completed"

The screenshot showed `Test.docx` sitting under **Completed**, and its own status line read
**Cancelled**. The row was right. The heading above it was not.

Annex A-2 screen 10 names two sections, "In Progress" and "Completed", and the list divides
documents on one question: is this still moving? That question has three answers the annex
never separates — notarised, expired, cancelled — and all three fall into the second section.
The annex's word is correct for the case the annex drew; the application put two further cases
underneath it.

**Why this is not a wording preference.** "Completed" is what a user checks to confirm their
document went through. A deed that was cancelled did not, and a heading claiming otherwise is
wrong in the direction that costs the user something. The section is now **"Finished"**, which
is true of all three end states and claims success for none of them.

**It is a deviation from approved copy, so it is recorded as one.** `DES-34` sets it out with
the two alternatives — leave the annex's word, or add a third section — and says plainly that
the Client has to confirm it. If Annex A-2's wording is contractual rather than descriptive,
the answer is a third section, and that is a larger change to an approved screen than one word.
I have not made that call on the Client's behalf; I have made the list stop lying in the
meantime.

**What I did not change.** The two-section structure, the ordering, and the per-row status line
that carries the actual outcome. Meaning still rides on more than the heading (SF-07).

Proved by breaking it: putting "Completed" back fails `DOC2-T09` and the section-order
assertion in `DOC2-T02`, and nothing else.

## WN-189 — The Documents list has never shown a booked notarisation

The client had accepted a quote and paid for it. The document was not in their list.

`GET /appointments` answers `{items, meta, statusCounts}` —
`AppointmentListResponseSchema` in `packages/contracts` is the contract the server is
validated against. `HttpDocumentSource._list` read `body['data']`, found null, and returned
an empty list. Nothing threw, so `_safely` had nothing to catch and the merge added zero rows
to the union. **Every booked notarisation this app has ever had was dropped in silence.**

It surfaced now because of how the two halves interlock. `_fromReviewRequest` deliberately
skips an approved request on the grounds that approving it creates the appointment
`/appointments` already returns (`WN-176`). That reasoning is right, and it depended on a
reader that could not see. Before a user ever accepted a quote, nothing had reached the
appointment half, so the gap had no symptom.

**The comment above the bug said "Both routes return an array."** It was written when there
were two routes, it was never checked against the contract, and it was wrong about the one
route that is paginated. A comment asserting a server's behaviour is a claim, and this one
had never been asked of the server.

**The test could not fail.** Every appointment fixture in `wir13_test.dart` sent a bare
array, so nine passing tests were asserting against a shape that does not exist. There was
even a test named *"a paginated envelope is read too"* that invented `{"data": [...]}` — a
shape no route in this API sends — and passed. Making the fixtures truthful turned nine tests
red before a line of the fix was written; that is the whole proof.

**A second defect on the same line.** `appointment.list` falls back to `{page: 1, limit: 10}`
when no input arrives, so even a corrected reader would have truncated the user's own document
list at ten rows with nothing saying so. It now asks for 100 — the contract's maximum — and
follows `meta.totalPages`, stopping early if a page comes back empty so a server disagreeing
with its own `meta` ends the loop rather than spinning.

**I audited the other six.** Every remaining `body['data']` reader in `lib/` — privacy
consents, maintenance notices, support peers, conversations, ENP document types, session chat
— hits a route the contract declares as `z.array(...)`. `/messages/conversations/{id}` already
read `items`, because someone checked. `/appointments` was the only one wrong.

Proved against staging: appointment `dbf864a8` is `title: "Test"`, `status: confirmed`, owned
by the client — it maps to "Waiting for notary" under In Progress.

Proved by breaking it: stopping after page one fails two tests, and dropping the page size
back to ten fails one. Reverting `items` to `data` fails nine.

## WN-190 — The notary was in the room and the app told the client to wait

The attorney had started the meeting. Appointment `86c0e837` on staging is
`status: in_session`, `can_rejoin: true`. On the client's side the row said **"Waiting for
notary"**, and tapping it opened DOC-3's document viewer.

So the user read their own file while the notary sat in an empty room.

**Two defects, one cause.** `in_session` was folded into `waitingForNotary` on the reasoning
recorded in the ARB: *"the server needs four words for waiting and the user needs one."* That
rule is right for `pending` and `confirmed` and wrong for `in_session`, which is the exact
inversion `WN-179` already found in `quote_sent`: a status that hands the decision back to
the user, described as though the user were the one being waited on. I fixed that reasoning
once for the open pool and left the identical bug in the appointment mapper one line away.

`quote_sent` had it too. `/document-review-requests` mapped it to `quoteReady`;
`/appointments` mapped it to `waitingForNotary`. **The same document read differently
depending on which list it arrived in** — and appointment `0910c5cd` is sitting in that state
right now. Both are fixed here.

**Nothing routed to the session.** `SessionLobbyRoute` has always taken an `appointmentId`,
and the router built it as `const SessionLobbyRoute()` — so its location check and its
readiness gate were skipped for everyone who ever arrived. `AppRoutes.sessionLobbyFor` now
carries the appointment as a query parameter, which leaves the route, its registry entry and
its full-screen gate untouched.

**This is the seventh time this session that parts were built, tested and never joined**
(`WN-170` counts six). The pattern is identical every time: each piece passes its own tests,
and the seam between them has no test because no unit owns it. The pumped test added here
taps the row and asserts where it goes, rather than reading the source for a symbol.

Proved by breaking it: reverting `in_session` to `waitingForNotary` fails two tests, sending
the tap anywhere but the lobby fails one, and passing `null` where the router reads the query
parameter fails one.

**Not fixed here, and worth saying.** The client has no push notification when a session
starts, so this row is only seen by someone who already has the app open and pulls to
refresh. That is the next thing this flow needs.

## WN-191 — The lobby ran four checks and the server demanded a fifth

The client tapped Join and was told *"We can't let you into this session."* No reason, no
way forward.

`sessions.service.ts` admits nobody without a row in `liveness_validations` matching this
user **and this appointment** with `status: 'pass'`. Verified against staging: the client's
`identity_status` is `verified`, their government ID runs to 2029, the session room exists
and has not ended — every other gate open. Liveness rows for appointment `86c0e837`: **zero**.
They hold passes for five *other* appointments, because the check is deliberately per
appointment: it proves the person in front of the camera now is the account holder.

**The app had no liveness step anywhere in the session feature.** Control-grepped before
believing it: `liveness` appears in 23 files under `lib/` and none under
`lib/features/session/`. The gate was therefore unsatisfiable from the app — not "hard to
pass", *impossible*, for every client and every session since the lobby was written.

**The lobby now runs it as a fifth check**, beside camera, microphone, connection, battery
and location. Not passed → the row says what the check is and offers **Verify my identity**,
which starts HyperVerge's hosted flow in the browser. Returning to the app completes the
attempt and re-reads both the check and the gate — both, because turning the row green while
`lobbyCheck` still refuses would put the user in front of the same wall with a screen telling
them they were ready.

**It blocks Join, and that is the honest choice.** WN-089 says never draw a control that
cannot succeed; the server refuses the join regardless, so a Join button that looks live is a
lie with a longer walk to the disappointment. The block ships with the action that clears it.

**A refusal is not the same sentence as "not done yet".** Two failure reasons, because
telling someone who has already tried to try is how a screen loses them. A refusal still
offers the check again — bad lighting is not a permanent verdict on a person.

**The server's own reason was being thrown away.** `identity_required` arrives with a
`detail` naming exactly what is missing, and `LobbyDecision.fromJson` never read the field.
The screen showed *"Something about this session means we can't let you in right now"* — a
wall built out of a door. The detail is now read and preferred over the general copy, which
still covers the gates that send none.

**The lobby had no route-level test at all**, which is how a screen shipped asking four
questions of a server that asks five. That is the seventh instance this session of parts
built, unit-tested and joined to nothing (`WN-170`, `WN-190`). The new test pumps the real
route over a fake network and asserts which endpoints it calls; deleting the liveness call
turns three of its four assertions red.

Proved by breaking it: removing the join block fails one test, un-reading `detail` fails one,
ignoring `detail` on the screen fails one, and cutting the route's liveness call fails three.

**What I could not prove.** The HyperVerge capture needs a real face on a real camera, so I
have exercised every branch either side of it — status, start, the browser hand-off, complete,
the re-read — and not the selfie itself. HyperVerge *is* configured locally
(`HYPERVERGE_APP_ID`, key, `workflow_onboarding`), unlike TLPE, so the round trip is
reachable on this machine; confirming it end to end needs a person.

**Owed, and recorded rather than hidden.** The hosted flow redirects to the *web* callback
page, not back into the app: the user finishes in the browser and switches back by hand,
which is why resuming is the signal this screen waits on. A real deep link needs a URL scheme
registered on both platforms and a redirect target DevOps controls.

## WN-192 — Join minted a token and went nowhere

The user tapped Join session and nothing happened. Not an error, not a wrong screen —
nothing.

`_join` awaited `issueJoinToken`, got a complete ticket back — `token`, `livekitUrl`,
`livekitRoomName`, `meetingEndsAt` — and dropped it. The next line was a comment: *"VID-2
owns the session itself."* Nothing anywhere in `lib/` pushed `AppRoutes.sessionLive`.
`livekit_client` was not a dependency (control-grepped: `url_launcher` 1 match, `livekit` 0).
VID-2's screen existed in full, and its mic, camera and speaker buttons flipped booleans
against no media at all.

**This is the eighth time this session.** Lobby, gate, token minting, session screen: four
parts, each built, each unit-tested, each passing, joined to nothing. `WN-170` counted six
and `WN-190` and `WN-191` are seven. The shape never varies — every piece is correct in
isolation and no test owns the seam between them.

**What was built.** `livekit_client` 2.11, behind a `SessionVideo` interface narrow enough
that VID-2 never imports the vendor's object model to draw two rectangles. Join now pushes
the session with the ticket as `extra` — never in the path, because a join token is a
capability and URLs get logged, restored and shared (SEC-03). The room's phase maps onto the
one the screen already draws, and `connected with nobody else` is `waitingForNotary` rather
than a blank tile: a client alone in the room has not started their notarisation.
`UIBackgroundModes: [audio]` was added, without which iOS tears the call down the moment the
user glances at another app — the notary sees them drop out mid-act. `voip` is deliberately
absent: this is not a PushKit app and claiming it fails review.

**Three defects the new tests found on the way in.**

*`dispose` used `ref`.* Riverpod asserts on it, so the wake lock stayed held, the socket
stayed open, and — once the screen had a real call — **the camera kept publishing after the
user left a notarial session.** A privacy failure, not a tidiness one. The three providers
are now captured while the widget is mounted. This bug pre-dated the video work and surfaced
only when the route first got a test that unmounts it.

*The wake lock gated the join.* `_start` awaited it first; on a platform where that call does
not return, the room was never joined at all. A screen that dims is a nuisance; an
appointment that cannot be entered is a lost appointment. FR-VID-08 is not a precondition of
FR-VID-04.

*The unavailable copy had become a lie.* "We can't run the session in the app yet" was true
this morning. It now reads "We couldn't start this session" and names the retry, because the
old wording told a user with a dropped connection not to bother trying again.

**A test of mine could not fail, and I caught it by breaking the code.** `expect(router,
contains('ticket:'))` is satisfied by `ticket: null` — I replaced the extraction with null,
the app broke, and nothing went red. The router now reads the ticket once into a variable
(two expressions that must agree is `WN-184` again) and the test asserts `ticket: ticket`.

**Two gates were scanning build output.** `flutter build ios` vendors each Swift Package's
full checkout under `build/*/SourcePackages`, and livekit_client ships a complete Dart example
app — so `fmt:check` and the NFR-REL-03 analyzer gate started failing on 16 errors in code
this repository does not own, write or ship. `analysis_options.yaml` now excludes `build/**`
and the format check runs on `lib test integration_test`. Both narrowed gates were re-proved
against a deliberately broken file before being trusted.

**What I could not prove.** A two-party call needs two parties. Every branch either side is
tested — the ticket reaching the screen, the phase mapping, the toggles reaching the room,
the teardown — and `WebRTC.framework` is in the installed bundle with `UIBackgroundModes`
present. Whether audio and video actually flow between a client on the phone and an ENP on
web is a thing only a real session answers.

## WN-193 — Two screens told the user a working feature did not exist

The backend was not running. Nothing was listening on 3080. The lobby said **"We can't
start video sessions yet — joining a session from the app isn't finished yet."**

Every word of that was false. The app *can* join a session; the server was down. The
sentence was written while INT-04 was unwired, it was true then, and it stopped being true
the moment `WN-192` landed — a few hours earlier the same day. Copy that describes a gap
outlives the gap unless something goes looking for it.

**The catch that produced it discarded the error.** `_join` caught `Object` and set one
boolean, so a connection refusal, a 500 and an expired session were one indistinguishable
outcome with the least useful of three possible explanations. That is `WN-110` exactly —
five catch blocks swallowing the reason a Google sign-in failed — one route along, four
weeks later. The shell has had copy for all nine failure kinds the whole time. The mapped
reason is now shown, and the general line is the fallback rather than the answer.

**Then the simulator raised a second one, and it is the more serious.** With the backend
back, VID-2 reported that the video would not open. The iOS Simulator has no camera, and
`setCameraEnabled` sat inside the same `try` as `connect` — so a camera that will not start
took the whole call down with it. **The same thing happens on a real phone when the user has
denied the camera permission.** A client who cannot show video can still be heard, and
NFR-OFF-05 already says audio alone is a session that counts. Publishing is now attempted
after connecting, each track guarded on its own, and the controls report what actually went
out rather than showing a camera as on over a black rectangle.

**Two of my own tests could not fail, and breaking the code is the only reason I know.**
The first asserted the stale copy was absent — deleting the entire reason-mapping still
passed it, because the general fallback also lacks that phrase. The second asserted
`contains('_publish(')`, which the microphone's call satisfies on its own; I moved the
camera back inside the `try`, the bug returned, and nothing went red. Both now assert the
specific value. That makes four such tests in this session — `WN-192` had the third — and
every one was caught by breaking the code rather than by reading it. **Reading a test does
not tell you whether it can fail.**

Proved by breaking it: removing the reason-mapping fails one test, ignoring the reason on
screen fails one, and moving the camera publish back inside the connect `try` fails one.

**Two existing tests changed meaning rather than breaking.** `WN090-T03` asserted that no
gate means the provider is unwired; it now asserts that no gate means the join failed. The
distinction WN-090 drew — a closed gate and a failed join must not share a sentence — still
holds; only one side of it was renamed.

**Still unproven, and the reason is the simulator.** Video capture cannot be exercised on
the iOS Simulator at all. Whether media flows between a client and an ENP needs a physical
device on one end, and two people.

## WN-194 — Testing a video session without a phone

Video capture does not work on the iOS Simulator. It never will: there is no camera, and
LiveKit says so precisely — `TrackCreateException: Failed to create stream, at least 1 video
or audio track should exist`. `WN-193` stopped that killing the call, so the simulator now
joins audio-only, which proves the connection and proves nothing about media.

**The Mac is the device.** `macos` is already a configured Flutter platform here,
`livekit_client` supports it, and a MacBook Air has a real camera and microphone. Three
things were missing, and the third would have blocked far more than video:

* `com.apple.security.device.camera` and `.audio-input` — a sandboxed macOS app gets neither
  without them.
* `NSCameraUsageDescription` / `NSMicrophoneUsageDescription` — macOS refuses the device
  without a stated purpose, exactly as iOS does.
* **`com.apple.security.network.client`.** Absent. A sandboxed macOS build could not make an
  outbound connection at all — not to LiveKit, not to the backend, not to anything. The
  macOS target has presumably never reached the network in its life.

An ATS policy was added to match the iOS one: `NSAllowsLocalNetworking` for the dev backend
over cleartext localhost, arbitrary loads off.

**And the fabrication left a trace in shipped config.** `ios/Runner/Info.plist` carried an
ATS exception domain for **`qlegal.ph`** — the host I invented and the user caught (their
question, *"where did you get that?"*, is the only reason it was ever found). The real hosts
are `qlegal.quanbyit.com` and `stg-qlegal.quanbyit.com`. So the shipped app declared a TLS
policy for a domain it never contacts, and none for the two it does. Now
`quanbyit.com` with `NSIncludesSubdomains`, which covers both.

Not a vulnerability — ATS's defaults are stricter than the exception was — but dead config
naming a fabricated domain is exactly what made it look real to me the second time.

**Still there, and worth deciding on:** `qlegal.ph` appears in four test files as an example
host (`hardening_test`, `wir5_test`, `inv1_test`). Harmless as fixtures, and it is fixtures
that made a fabricated domain look established. Left alone rather than churned without asking.

**What the Mac build proves and does not.** Camera and microphone are real, so the media path
is genuinely exercisable. It is still one end: a two-party notarial session needs the ENP on
web at the same time.

## WN-195 — The macOS sign-in had nowhere to come back to

Google sign-in failed on the macOS build. It is not a missing OAuth client, and it needed
nothing from DevOps.

`google_sign_in_ios` declares `sharedDarwinSource` and serves macOS from the same code, and
both Apple targets ship the same bundle identifier — `com.quanbyit.qlegal` — which is exactly
what a Google iOS OAuth client is scoped to. So the client already covered macOS. What was
missing was `CFBundleURLTypes`: the browser completed the sign-in and had **nowhere to return
the result to**. `WN-165` describes this failure precisely — "a hang, not an error, and
nothing in a build would say so" — and it was written about iOS.

**A check existed and covered one of two identical cases.** `ios_url_scheme_test.dart` has
asserted since `WN-165` that the configured client's reversed id is registered. It read
`ios/Runner/Info.plist` and only that, so macOS shipped with no scheme and the test stayed
green. The gap was not that nobody thought about the redirect; it was that the guard knew
about one target. It now iterates both, and asserts they agree with each other — two plists
that must match being the shape that drifted in the first place.

**I gave advice that could not work.** I told the user to "sign in with email and password"
on macOS. Their account has one credential row, `provider_id: google`, `password: null` —
created by Google sign-in and never given a password. There was no email-and-password to fall
back to, so the workaround I offered was closed before I offered it. I did not check, and
checking was one query.

Proved by breaking it: removing the scheme from `macos/Runner/Info.plist` fails two tests —
the target's own, and the agreement between targets.

**Unverified.** The redirect is registered, the scheme matches iOS exactly, and the built
bundle presents the identifier the client is scoped to. Whether Google accepts it is a thing
only a real sign-in answers.

## WN-196 — The macOS build died before it drew anything, and the keychain was written eight times

Two unrelated failures in one log. This note is the app half; the backend half is the four
migrations staging has never had (`WN-197`).

`PlatformException(-34018, "A required entitlement isn't present")` — `errSecMissingEntitlement`
from the keychain, raised while `go_router` was running a redirect, which turned it into an
**unhandled fatal exception before the first screen painted**. The app was not failing to
sign in. It was failing to start.

**Three attempts, and the first two were wrong in instructive ways.** Adding
`keychain-access-groups` failed the build outright: that entitlement requires signing with a
development certificate, and this project has no Apple Team ID — a blocker recorded weeks ago,
which I had to walk into again to remember. Turning the sandbox off in the debug profile did
not help either, because the data-protection keychain needs the entitlement whether sandboxed
or not. The answer was `usesDataProtectionKeychain: false`, which selects the file-based
keychain that needs no entitlement at all. iOS and Android are untouched — `mOptions` is
macOS-only.

**And setting it fixed nothing, which is the finding worth keeping.** Eight files each
constructed their own `FlutterSecureStorage()`. I changed the one in `SecureStorageService`,
rebuilt, and got the identical crash — because the seven callers that actually run at
startup were still on the default. One policy, written eight times, changeable in one.

That is the same failure as `WN-184`'s two expressions that had to agree, at eight times the
size. Every store now takes `qSecureStorage`, and a test walks `lib/` asserting nothing else
names the constructor. It carries a control assertion: the owning file *must* contain the
constructor, so a broken search fails rather than reporting a clean sweep it never made.

Proved by breaking it: giving one file its own keychain again fails the test.

**What is deliberately not fixed here.** A secure-storage read failing anywhere still travels
out of the router's redirect as a fatal error. That is the crash-at-startup shape regardless
of platform, and it deserves its own fix rather than being buried in a macOS note.

Verified by running the built binary: `-34018` occurrences 0, `GoException` occurrences 0,
process alive, `[config]` and `[analytics]` lines present.

## WN-197 — Four migrations staging never had, and a guard that survived half a schema gap

Every request to the API returned 500. `column "minimum_ios_version" does not exist`.

Staging was missing four migrations — `push_device_tokens`, `privacy_consent_and_requests`,
`minimum_app_version` and `resumable_uploads`. This was recorded as DevOps' weeks ago and had
not been done; it stopped being a latent gap and became a total outage the moment
`MaintenanceGuard` began selecting the new columns, because that guard runs on **every
route**. Sign-in, the document list, the lobby, the session — all of it, for one absent column
on a table nobody was reading deliberately.

**Applied to staging with the user's explicit instruction and their condition: no data lost.**
Proving that rather than asserting it was the work. All four files were read in full and
scanned for destructive statements; the only hits were `ON DELETE cascade` inside foreign keys
of tables being created, which is a forward rule for future rows. The four are three
`CREATE TABLE` and two `ADD COLUMN` — nothing that touches an existing row. Row counts were
recorded before and after: users 42, appointments 82, session_rooms 49,
document_review_requests 91, file_objects 349 — identical on both sides. Each migration ran
in its own transaction so a failure would roll that file back whole rather than leave the
schema half-changed.

**My own check could not have failed.** I first probed for tables named `privacy_consents`
and `privacy_requests`. The migration creates `consent_records` and `data_subject_requests`.
Both probes returned MISSING and both were meaningless — I would have got the same answer
from a database where the migration *had* been applied. The right names were taken from the
migration file, not from memory.

**The guard covered one of the two shapes a schema gap has.** `readMode` already caught
`42P01` — undefined_table — with the comment *"Schema ahead of DB … treat as off"*. The
reported failure was `42703`, undefined_column. So a guard written specifically to survive a
pending migration was defeated by a pending migration, because `ADD COLUMN` and
`CREATE TABLE` report differently. It now accepts both, and degrades to "maintenance off"
for either: the kill switch defaults to off, and refusing all traffic because we cannot read
whether to refuse traffic is the worst possible reading of an unreadable flag. A real
database failure — a refused connection, a constraint violation — still reaches the caller.

That is the fourth "a check that covered one of two identical cases" this session
(`WN-195`'s URL scheme, `WN-193`'s camera publish, `WN-192`'s router ticket).

Proved by breaking it: narrowing the predicate back to `42P01` fails two of the four specs.
Proved live: `/api/v1/appointments` now answers 401 rather than 500.

**Reported honestly:** the backend typecheck has 18 pre-existing errors in `doconchain`
files. I measured with and without my change — 18 both ways. None are mine, and none are
fixed here.

## WN-198 — Audio-only on purpose, instead of by accident

The user asked to "disable the video and just utilise audio so I can join the meeting". The
join already worked — `WN-193` stopped a camera that would not start from taking the call
down with it, and the simulator's own log shows it: `[session] no camera:
TrackCreateException` at 09:25:26, `[session] connected` four seconds later.

**But it was audio-only by accident.** The session offered a camera button labelled "Camera
off", which is a choice the user made and can undo. On a device with no camera it is not a
choice, and every tap re-attempted a publish that had already failed and logged an identical
failure. A control that cannot succeed, which WN-089 exists to forbid.

`hasCamera` is now recorded once, from whether the first publish actually went out, and
carried to the screen. The camera control reads **"No camera"**, is untappable, is dimmed
*as well as* relabelled — never colour alone (SF-07) — and reports itself disabled to
assistive technology. Above the controls sits the reason and, deliberately, its consequence:
*"Audio only — this device has no camera we can use. Your notary can still hear you, and the
session still counts."* The last clause is the one that matters. A client part-way through a
notarisation needs to know an audio-only session is still valid, and NFR-OFF-05 already says
it is.

**Recorded once rather than re-probed.** A camera answer that changes under the user
mid-call would leave the control disagreeing with the tracks, which is the two-expressions
problem again (`WN-184`).

**This is not a switch to turn video off.** It is the app telling the truth about a device
that has none — the iOS Simulator, and a real phone whose camera permission was refused. A
phone with a working camera behaves exactly as before, which the third test pins.

Proved by breaking it: making the camera tappable again fails the test.

**An unrelated failure on the way.** The iOS build broke with `Missing package product` for
nine Swift packages, including `FlutterFramework` itself. Nothing to do with this change —
Swift Package Manager resolution had gone stale, most likely from building the macOS target
and opening Xcode against the same checkout. `flutter clean` and `pub get` fixed it. Worth
knowing before someone reads it as a code error.

Verified in the shipped blob against a known-present control: "No camera" 5, "Audio only" 3,
`WebRTC.framework` present.

## WN-200 — The status socket declared a working meeting dead

The user joined the meeting — the attorney could see them — and the app showed **"We
couldn't start this session · The video wouldn't open"** over the top of it. The device log
settles what happened:

```
[session] no camera: TrackCreateException — at least 1 video or audio track should exist
[session] no microphone: AudioProcessingException(applyFailed): error -4010
[session] connected to qlegal-apt-6f6508c…
```

**The room connected.** The error came from the next line of `_start`: INT-05's live-status
socket failed, and its catch set `_available = false` unconditionally. So a call that was
running was hidden behind a screen saying it had not started, and the user left it.

That is `WN-193` again, one subsystem along. There it was the camera taking down the
connection; here it is the socket taking down the screen. Each time, a part failing is
allowed to speak for the whole. The socket carries live status changes — losing it means the
screen learns late that the notary ended the session, which is a degradation, not a failure,
and not worth throwing away a live call for. It now closes the screen only when the room is
**not** connected.

**The microphone fails on the simulator too**, and I had not looked. `WN-198` gave the camera
an honest "No camera" and left the mute button claiming a microphone that never published —
so the one control a client actually needs mid-notarisation did nothing, silently, for ever.
The microphone now gets the same treatment, and losing **both** gets its own sentence: the
user can hear their notary and cannot answer, which is not a session to leave someone alone
in (SF-26).

**Two process failures of mine, both worth recording.**

*Scripted edits without assertions.* Eight replacements, seven written as bare `.replace()`.
One anchor was wrong; the exception aborted the script before it wrote, and I read the
"applied" lines as success while nothing had been saved. `WN-172` recorded this exact lesson
— assert every anchor — and I did it again. The fix now asserts **all** anchors before
changing anything, so a miss cannot leave a half-edit either.

*The fifth check that could not fail.* `contains("what: 'microphone'")` is satisfied by
`setMicrophone`'s own call, so removing the connect-time guard broke the app and failed
nothing. Found by breaking the code, as all five were. Reading a test still does not tell you
whether it can fail.

Proved by breaking it: making the socket catch unconditional fails one test, un-guarding the
microphone publish fails one, and making the mute control tappable without a microphone fails
one.

Verified in the shipped blob against a known-present control: "No microphone" 3, "send audio
or video" 3.

## WN-201 — Asking for help ended the notarial session

The user tapped **Help** during a live session and was disconnected and taken elsewhere.

`onHelp` was `context.go(AppRoutes.help)`. `go` replaces the route stack, so the session
screen was disposed — and `dispose` leaves the LiveKit room (`WN-192`, and correctly: a
camera still publishing after someone walks out of a notarial act is a privacy failure). The
two behaviours are each right and their combination is not: **the control that exists to
reassure a worried client dropped them out of a legal proceeding.**

It is `push` now. The session stays mounted underneath, the call continues, and Back returns
to it.

**The other three exits are `go` on purpose** and stay that way. Leaving (after SF-24's
confirmation), rejoining and finishing are all meant to end the screen. The bug was one line
that did not belong with them — help is not an exit, and it had been written as though it
were.

**The lobby had the same flaw in a milder form.** `go` there discarded the four readiness
checks and both FR-VID-02 confirmations, so asking a question cost the user everything they
had just done to be ready. Also pushed now.

**Left alone deliberately:** the six `onGetHelp` handlers in `app_router.dart` are
`FeatureGate` fallbacks, shown when a feature is switched off entirely. There is no session
and no state to preserve, so replacing the stack is the right move there. Changing them for
symmetry would be churn.

Proved by breaking it: restoring `go` makes the pumped test record one disconnect where it
expects none. The test drives the real route over a fake room and taps the real control,
rather than reading the source for `push` — the distinction that has mattered five times this
session.

## WN-202 — "Your notary's connection dropped", about a notary who was never there

The app told the user their notary's connection had dropped. The notary was in the meeting.

`_onRoomChanged` mapped **connected-with-nobody-else** onto `ConnectionPhase.waitingForNotary`,
and my comment beside it read *"which is exactly what `waitingForNotary` says"*. The string it
actually shows is **"Your notary's connection dropped — This happens sometimes. They're
rejoining."** I never opened the ARB. The phase name sounded right, so I used it.

Those are different claims. One says nobody has arrived; the other says someone was here and
their connection failed. Telling a client the second when the first is true reports an
incident that never happened — and invites them to leave a session that is fine, which is the
one outcome this screen exists to prevent.

**Two states now, told apart by a latch.** `VideoRoomState.hasSeenAnyone` goes true the first
time a remote participant appears and is never cleared, because a notary who joins and drops
has still dropped. Empty and never occupied is the new `notaryNotJoinedYet`: *"Waiting for
your notary to join — You're connected and in the right place. They'll appear here as soon as
they join."* It confirms the user's own side first, because the thing someone alone in a
meeting doubts is whether they joined correctly.

**`isInterrupted` was not widened to cover it.** Waiting for someone to arrive is not an
interruption — nothing has broken — so a separate `showsStatusOverlay` carries the "cover the
video" decision. FR-VID-07's reason holds for both (a frozen frame behind a banner reads as a
running session) but the two ideas are not the same one, and merging them would make
`isInterrupted` lie the way `waitingForNotary` did.

This is the third time this session that a status was reused whose words meant something else
— `WN-179` (a quote is not waiting), `WN-190` (a live session is not waiting), and now this.
The pattern: the enum value reads plausibly, the string says something stronger, and nobody
opens the ARB.

**A second finding, and it may be the actual cause of what the user saw.** This client has
**five appointments simultaneously `in_session`**, each with its own LiveKit room. The app
connected to `qlegal-apt-6f6508c9…`; if the notary started a different one, both are correct
and they are in different rooms. Nothing in the client app is wrong there, and nothing tells
the user either. Recorded rather than fixed — the ENP side creating five concurrent sessions
for one client is not a mobile defect, and which of them is "the" session is a question the
product has not answered.

Proved by breaking it: removing the new mapping fails one test, and stopping the latch from
latching fails one.

## WN-203 — Help was fixed into a dead button, and nothing tapped the controls

The user reported Help doing nothing during a session, and asked whether the other controls
worked at all. Help did nothing. The rest do.

**I broke it yesterday while fixing it.** `WN-201` found Help using `context.go`, which ended
the notarial session, and replaced it with `context.push`. `/help` is a **branch of the
bottom-nav `StatefulShellRoute`**, and the session is a full-screen route outside that shell —
a route outside a shell cannot push one of its branches. So the call survived and the button
stopped doing anything. One bug traded for a quieter one.

**The design already had the answer and I did not read it.** `SupportScope` is mounted in
`MaterialApp.builder`, above the Navigator, and its own documentation names this exact case:
*"so it paints above every route … including modal and full-screen states such as camera
capture and the video session"*. FND-4's note goes further — *"per-screen help buttons are how
coverage gaps get hidden"*. Help now opens that sheet through a new `SupportScope.openFrom`,
and navigates nowhere. The lobby's help does the same.

**The controls: I checked all five rather than answering from the code.** Mute, Camera and
Speaker each reach `onToggle` with their own control; Help now reaches `onHelp`; End opens
SF-24's confirmation and leaves only when the user picks the destructive option. On the
simulator Camera and Mute are correctly disabled, because that device has neither
(`WN-198`, `WN-200`) — which is what "seems not working" looks like from the outside, and is
the honest state.

**Nothing had ever tapped them.** VID-2's tests pumped the screen and read labels; none
pressed a control and asserted a consequence. That is how `go` and then `push` both shipped.
The new test taps all five.

**And two of my own assertions could not fail.**

The SF-24 test asserted that leaving had not happened *while the dialog was open* — true
whether the confirmation is honoured or ignored, since `onLeave` sits after the `await`
either way. It now taps **"Stay in the session"** and asserts the user is still in it, which
is the property SF-24 actually states. Breaking the confirmation now fails it; before, it
passed.

The other was `find.widgetWithText(TextButton, 'End session')` — a label that does not exist.
`QButton.destructive` refuses bare verbs, and the dialog says "Leave the session". A finder
for a string nothing renders fails loudly, which is the one merciful kind of wrong test.

Proved by breaking it: wiring Help to an empty callback fails one test, ignoring the
confirmation fails one, and making the confirm button inert fails one.

## WN-204 — A shared screen and a camera were the same thing

The user asked what happens when the notary shares their screen, and how to choose which
view they see. The answer was worse than "not built": it was built wrong.

`_describe` walked `videoTrackPublications`, took the **first** subscribed unmuted video
track and stopped. It never read `pub.source`. LiveKit distinguishes `camera` from
`screenShareVideo`; mobile treated them as interchangeable, and that list has no defined
ordering between the two.

**So which one the client saw was a coin toss** — and the web client's gate is titled *"LiveKit
screen-share requirement for remote notarization meetings"*, meaning the notary sharing their
screen is how a client is shown the document they are about to sign. A client could have been
looking at their notary's face while signing a document they never saw. That is not a missing
feature; it is the wrong thing on screen at the one moment that matters.

**The shared screen takes the stage**, the moment it appears and every time it appears. The
notary's camera moves to a tile beside the self-view, tapping the tile swaps them, and the
tile carries a label saying what the tap will show — SF-28 forbids hiding an action behind an
unannounced gesture. A caption states that the main view *is* a shared screen, because a
document and a camera pointed at a desk look alike on a phone (SF-07).

**Two details worth keeping.** A shared screen renders `contain`, never `cover`: cropping a
document to fill a phone can cut off the clause being signed. And the swap preference resets
when sharing stops, so a choice made minutes ago cannot silently suppress the next document.

**A defect the test found in the tile itself.** `GestureDetector` defaults to
`deferToChild`, so the parts of the tile the video does not paint — letterboxing around a
shared screen, or the moment before the first frame — were dead to touch. On a target that
small, that is most of the mis-taps. It is `HitTestBehavior.opaque` now.

**The seventh check that could not fail, and the fix for the class.** My first test asserted
that `TrackSource.screenShareVideo` was *mentioned* in the file. Routing a shared screen into
the camera slot leaves it mentioned, so the app broke and nothing went red. The routing is now
a generic `sortBySource` that a test drives with real values in both orders — grepping a
source file for a symbol was never going to check a decision. That is the durable answer to
six previous instances of the same thing.

Proved by breaking it: routing a screen share to the camera slot fails two tests, never
resetting the swap preference fails one, and dropping the caption fails one.

## WN-205 — The ENP could type and the client was never told

The user asked whether mobile had the in-session chat their ENP uses on the web. Every piece
existed except the one that shows it to anyone.

* `GET`/`POST /sessions/{id}/messages` — implemented on the server.
* `SessionRuntime.messages` and `sendMessage` — written in mobile's data layer, **no caller**.
  Control-grepped: the only `.messages(` call in `lib/` belongs to the separate support
  feature.
* `LiveEvents.sessionChat` — the event name declared in the socket client, and **never
  subscribed**. Four other events were; this one sat in the list.

So a notary typed, the message reached the device, and the socket dropped it. The client was
neither shown it nor told one had arrived — a silent, one-way failure during a legal
proceeding, which is worse than the feature being visibly absent. **The ninth "built, tested,
joined to nothing" of this session.**

**A panel over the session, not a route**, because navigating away ends the call (`WN-201`).
It sits above the interruption overlay too: a client who cannot see their notary is exactly
the one who needs to read what they typed.

**The control is in the header, not the control row.** Annex A-2 screen 7 approves five
controls along the bottom; a sixth would be a deviation from a drawn screen and this needs
none. The unread count is spoken through the semantics label as well as shown as a badge —
a number in a dot is meaning carried by one channel (SF-07).

**Decisions the record forced.** Each message names its sender in words, because who said
what in a notarial proceeding cannot rest on which side of the screen a bubble sits.
Messages are de-duplicated by id, since the socket echo and the send's own response are the
same message and a record must not show it twice. Send is disabled while one is in flight,
so a second tap cannot post the same sentence twice. A failed send **keeps the user's text**
and says so — losing a sentence someone typed mid-notarisation is worse than the failure.

**`SessionMessage` moved from `http_session_runtime.dart` to `session_runtime.dart`.** The
events interface needed it and the two files already imported one way; importing back would
have made a cycle. The model belongs with the interfaces rather than with one implementation.

**A bug my own tooling introduced, caught by a test.** Writing the file through a shell
heredoc escaped the dollar signs, so Dart received `'\${l10n.vidChatOpen}'` — a *literal*
`${...}` string. That is valid Dart, so the analyzer said nothing, and a screen-reader user
would have been read the source code of the label. The badge had the same fault. Only the
semantics assertion found it.

**And an uncovered path, found by breaking the code.** Removing the socket's chat
subscription — the original defect, exactly — failed no test. `wir18_test` now delivers a
`session:chat` payload through the fake socket and asserts it reaches the stream, and that an
unreadable payload emits nothing rather than a blank bubble.

Proved by breaking it: unsubscribing the socket fails one test, clearing the field on a
failed send fails one, and dropping the spoken unread count fails one.

**Not built here:** in-session signing. On web that is a screen-share gate plus
`resolveIenSignUrl` handing the signer a DocOnChain URL; mobile calls neither, so when a
session turns to signing the client currently sees nothing change. `/sign` and
`SigningHoldingScreen` are QuickSign — a different product, and its own copy says it is not
ready. Scoped next.

## WN-206 — One wrong identifier, four broken features

"That message didn't send." The send was refused because the app asked the wrong route.

`POST /sessions/{id}/messages` wants the session room's **uuid**. The app passed
`qlegal-apt-<uuid>` — LiveKit's room name. The join-token response has carried both since
the contract was written; `JoinTicket.fromJson` read `livekitRoomName` and **not**
`sessionRoomId`, so the field the server routes need was dropped on arrival and the LiveKit
name stood in for it everywhere.

**Four features, not one.**

* `POST .../messages` — the send. The only one that told anyone, because I had written it to.
* `GET .../messages` — the history, swallowed by its own `catch`.
* `GET /sessions/{id}` — WIR-17's state read, swallowed by its own `catch`.
* `join-session` on the events gateway — **the realtime socket**, whose validator says
  *"join-session expects { roomId: uuid }"* in as many words. So INT-05 has never joined a
  room, and `WN-205`'s chat subscription would have received nothing even once subscribed.

Three of the four failed in silence. The chat send is the only reason any of it surfaced —
the feature added yesterday is what made three older failures visible.

**The duplicate is gone.** `NotarialSessionRoute` took a separate `roomName` alongside the
ticket and passed it to all four; the ticket already carried it. Two names for two different
ids, one of them redundant, is what let a single wrong string reach four places. The route
now takes the ticket alone and reads each id from the field that means it.

**A test asserted the wrong half.** `JoinTicket.fromJson` had a test — it checked `roomName`
and `displayName`. It could not have caught this, because the field it needed to notice was
the one nobody had thought about. It now asserts both ids, asserts they *differ*, and
asserts a ticket without a session id is refused rather than half-built.

**And the fix itself failed nothing at first.** Pointing the server calls back at the LiveKit
name — the exact reported bug — broke no test. `wn206_session_id_test` now pumps the real
route over a recording runtime and asserts every id it hands the server; breaking all three
call sites fails it.

Proved by breaking it: dropping `sessionRoomId` from the ticket fails one test, and sending
the LiveKit name to the server fails one.

## WN-207 — The socket read a credential nothing writes

Messages sent but never arrived live, in either direction. The device log settled it by
saying **nothing at all**: `[session] connected to qlegal-apt-…` and not one `[socket]` line,
from a build whose very first socket statement is a log.

So the channel threw before reaching it. There is exactly one exit above that point:

```dart
final String? token = await _readToken();
if (token == null || token.isEmpty) throw FailureMapper.of(FailureKind.unauthorized);
```

**The app has two credential stores, and the socket read the empty one.** `TokenStore` is
what `createDio` attaches as the bearer and what every real sign-in writes, Google included.
`SecureStorageService`'s session-token pair is written only by `AuthRepository` — which
nothing in `lib/` constructs. The socket read that one, got null, threw, and `_start`'s catch
swallowed the exception. HTTP worked the whole time because it reads the store that is
actually populated, which is why this looked like a chat problem rather than an auth one.

**Third instance of the same shape today.** `WN-196`: eight objects each holding their own
keychain policy. `WN-206`: two room ids where the server wanted one of them. Now two token
stores where only one is filled. Each time the duplicate was invisible until something read
the wrong copy.

**And the instrumentation is what found it.** `WN-207`'s diagnostics were committed as
"no behaviour change" an hour earlier, purely to make the failure legible. The absence of a
line I had just added is what located the throw — the silence was the evidence.

**A test whose own comment defeated it.** The first version searched `lib/` for readers of
the dead store; it failed on the comment beside the fix, which named the symbol. The comment
is reworded and the test now records why it is a plain substring search: a check a comment
can satisfy is a check a comment can defeat.

Proved by breaking it: pointing the socket back at the empty store fails two tests.

**Left alone:** `AuthRepository` still writes the dead store from two call sites. Deleting an
unused class mid-session is churn I have not taken on, and nothing reads it now — the test
holds that line.

## WN-208 — The join beat its own handshake

`[socket] connected, joining …` then `[socket] gateway refused: unauthenticated`, on a token
that authenticates every HTTP call in the app.

**A race, and the log I added in `WN-207` is what made it findable.** `handleConnection`
awaits a session lookup against the database; Nest does **not** queue incoming messages
behind it. The client emits `join-session` on `connect` — the only sensible moment — arrives
while the lookup is still running, finds `client.data.userId` unset, and is told
`unauthenticated`. Every join, every time.

Proved against the running server rather than argued. Three probes, one variable:

| what was sent | result |
|---|---|
| no credential at all | `io server disconnect` — the handshake rejects it |
| Bearer token, join immediately | `connect`, then `ws:error unauthenticated` |
| Bearer token, join after 1500ms | `connect`, then authenticated |

The third line is the whole diagnosis: the same token, the same socket, a different moment.
And the second never disconnects, which is what says the handshake *did* eventually accept
it — the message simply asked too early.

`handleConnection` now publishes its lookup as a promise on the socket **before its first
await**, and the four message guards await that promise instead of reading a field that may
not be set yet. A racing handler waits on the same lookup rather than starting a second.

Re-proved end to end: emitting `join-session` with no delay at all now answers
`ws:joined {kind: session, roomId: …}`.

**What this cost.** Chat has been debugged through four notes — `WN-205` wired the panel,
`WN-206` fixed the room id, `WN-207` fixed the token store, and only then did the real
failure become visible. Each fix was necessary and none was sufficient, and the thing that
finally located this was instrumentation committed as "no behaviour change".

Proved by breaking it: reading the field directly again fails the first of the four specs
and none of the others — which is exactly the shape of a race.

## WN-209 — Signing, and why there is no "just sign it" button

The user asked for a single button that signs, or our own signing screen that DocOnChain
consumes. I read every endpoint the backend adapter calls before answering: create a project,
add a signer, get a sign link, fetch the signed PDF, fetch the signature image, verify.

**There is no endpoint that accepts a signature.** Signing happens on DocOnChain's own page,
reached through a one-time plot link. So the first idea is not available, and the second
needs the provider to add an API that does not exist — a question for them, not something to
engineer around.

It is also the right constraint. The provider's capture and its certificate of completion
*are* the evidence that the act happened, and a signature the signer did not apply is not a
signature. That is what the client is paying for.

**What the app can remove is everything around it.** One action — **Sign now** — then the
acknowledgement, then the signing page in a sheet over the live session. No browser, no app
switch, and the call keeps running underneath, which matters because navigating away used to
end it (`WN-201`).

**The acknowledgement is not decoration.** `resolveIenSignUrl`'s own summary says the URL is
resolved *after the signer has acknowledged*, and the response returns `signDocumentUrl:
null` until it is. So the order is the server's, not a flourish: acknowledge, then sign.

**The wording is fetched, never written here.** `GET /ien-attestations/templates` holds it per
notarisation type, session mode, signing mode and role. Composing that sentence in the client
would put words in a signer's mouth that nobody approved, so when the server holds none for
an act the sheet **refuses and offers a person** rather than inventing one. An unreadable
answer is likewise read as *not* acknowledged: the failure worth avoiding is letting someone
sign a notarial instrument without the statement they are required to answer for.

**The link is single-use.** The adapter's own note says resolving the short link server-side
"burns the one-time redirect", so the web view loads one URL once, guarded on the URL rather
than a flag — a *different* document still loads.

**The appointment now travels with the ticket.** The join token says nothing about which
appointment it belongs to, and both the signing status and the document's file id live on the
appointment. `WN-206` was the same shape in reverse: an id the app needed and did not carry.

**The design system caught me.** `QButton` asserts that a disabled control states why
(SF-08); I disabled the acknowledge button while recording and gave no reason. The assertion
failed the test rather than shipping a dead control — the guard doing exactly its job.

Proved by breaking it: treating an unreadable answer as acknowledged fails one test, and
inventing wording when the server holds none fails one.

**Unproven, and it needs a real act.** The DocOnChain page has never been opened from this
app. Whether it renders in an embedded web view at all is a provider question — some signing
vendors refuse embedded views on security grounds — and if it does refuse, the fallback is
the external browser and a manual return. Worth asking them, along with whether a
signature-submission API exists, which would make the user's second idea real.

## WN-210 — I built signing against the wrong endpoint

The **Sign now** button never appeared. My gate was `enb_signing_status == 'active'`, and all
four of this client's in-session appointments read `not_started`. The gate behaved correctly;
the signal was wrong.

**The meeting signing flow is not the one I wired.** It lives in
`meeting-signers.service.ts` and runs on `meeting_signature_requests` — one row per signer per
document, each with a `signingOrder` and a status. The invite email states the order plainly:
*"You sign first. Witnesses (if any) and the notary receive their links only after earlier
signers finish."* So the ENP's "wait for earlier signers to finish" is correct, and it is
waiting for the **client** — who had no button.

The signer's link comes from `POST /sessions/meetings/{meetingId}/documents/{documentId}/initiate-signing`,
which returns `{ projectUuid, link, kind: "sign" }` and enforces, in order: participation in
the meeting, the document belonging to the appointment, **the ENP having plotted the signature
fields**, the signing email matching the account, and the turn.

`WN-209` wired `resolveIenSignUrl` instead — a real endpoint, on the IEN attestation path,
which is a different flow. What shipped is therefore **inert**: the sheet, the web view, the
single-use link handling and the acknowledgement are sound and reusable, and nothing reaches
them. I have left them rather than deleted them, and this note is what says so.

**How I got it wrong.** I found `resolveIenSignUrl` by searching the contracts for signing
routes, read its schema carefully, and never asked the one question that would have caught it:
*what does the ENP's own screen call?* The answer was two greps away — the phrase the user
quoted from their screen led straight to it. Reading the contract told me what an endpoint
does; only the other client tells you which endpoint is **the** one.

**A blocker that is not mine to decide.** `initiate-signing` requires the signer's email, and
this app deliberately does not store it: `Session` carries the tokens and the expiry, with a
comment saying the account is reachable "without the user reciting an email address, and OBS-1
must never see it". Sending it means fetching the profile in-session and crossing a boundary
somebody drew on purpose. That is a decision for the Client, not a detail to route around.

**Not fixed here, deliberately.** This is the second endpoint I have targeted for one feature
at the end of a long session, and a third guess is worth less than a correct plan. The
diagnosis is complete; the build is not.

## WN-211 — Signing, pointed at the endpoint the ENP's own screen uses

`WN-210` established that `WN-209` had wired the wrong route. This is the corrected build.

**`POST /sessions/meetings/{id}/documents/{doc}/initiate-signing`** — the one
`meeting-signers.service.ts` enforces the signing order on, and the one the web client
calls. It returns `{ projectUuid, link, kind: "sign" }` and refuses when it is not this
signer's turn.

**The `enb_signing_status` gate is gone.** It stays `not_started` through the entire meeting
flow, so gating on it hid the button at exactly the moment the notary was waiting. Whether it
is this signer's turn is the server's question; the app asks it and shows the answer, rather
than re-deriving an ordering that would drift from the one the server enforces.

**The email is read at the moment of signing and never kept.** `initiate-signing` validates
it against the account — *"Signing email must match your account"* — so it is a check, not a
choice. `ProfileClient` already fetches it for Settings, so no new boundary is crossed and
`Session` keeps holding tokens and an expiry and no address, which its own comment says is
deliberate.

**A rule I tried to break, and the gate stopped me.** My first version caught `DioException`
to show the server's refusal verbatim — *"Wait for earlier signers to finish"* is a far better
sentence than anything generic. FND-6's shell gate refused the build: protocol errors belong
inside `ShellInterceptor`, which maps them to copy somebody approved, because a feature
printing a server's raw sentence is how internals reach a user however useful the sentence
looks. The client now catches nothing and the screen shows the shell's copy.

**What that costs, recorded rather than hidden.** The user sees an approved but general
message where the server had a precise one. Closing that properly needs a **stable code** for
the turn refusal — the shell already carries `serverCode` — which would let approved copy say
"your notary hasn't reached your turn yet". That is a backend change and it is owed.

Proved by breaking it: pointing the endpoint back at `ien-sign-url` fails one test, and
catching a protocol exception in the client fails the FND-6 gate — which is how the rule was
found in the first place.

**Still unproven.** No signing link has been opened from this app. Whether DocOnChain renders
in an embedded web view is a provider question, and `initiate-signing` also requires the ENP
to have **plotted the signature fields** first — a precondition on their side, not the
client's.

## WN-212 — The button was hidden by a field that is not in that response

**Sign now** still did not appear. The gate was `_documentFileId != null`, and it was null.

`GET /appointments/{id}` answers **`documentsCount: 1`** and no list of files. I read
`bookingDocuments` — a field the *list* schema names — found nothing, and a silent catch
turned that into "this session has nothing to sign". Verified against the running server with
the client's own token: the appointment has one document row, the endpoint returns no array,
and `/appointments/{id}/attachments` is where the `fileObjectId` lives. That is the endpoint
the ENP's own panel reads.

**The same mistake as `WN-210`, one field along.** There I picked a real endpoint on the
wrong flow; here a real field from the wrong response. Both times the contract told me what
exists *somewhere* and I did not ask what *this route returns*.

**The catch was silent, which is why it cost two rounds.** A button that never appears, for a
reason nothing records, is indistinguishable from a session with no document. It now logs
`[signing] could not read the document: …` and still offers nothing (WN-089), but no longer
quietly.

**The ninth check that could not fail.** The first test for this grepped the source for
`fileObjectId`. I changed the field the loop actually read, and the string was still present
elsewhere in the file, so the test passed with the app broken. The lookup is now
`firstFileObjectId`, a pure function a test drives with real rows — an appointment body, an
attachment list, an empty id. Breaking the field it reads fails it. That is the same cure as
`WN-204`'s `sortBySource`, and the second time this session that grepping a source file for a
symbol has been shown to guard nothing.

Proved by breaking it: pointing the lookup at `bookingDocuments` fails one test, where the
grep version passed.

**Still unproven**, and unchanged from `WN-211`: no signing link has been opened from this
app, `initiate-signing` requires the ENP to have plotted the signature fields first, and
whether DocOnChain renders inside an embedded web view is a question for the provider.

---

## WN-213 — DocuSign is authenticated and provably usable; the switch is still not safe to flip

**Recorded:** 2026-09-03 · **Ticket:** DS-CFG-1, DS-CFG-2 (`docs/docusign-tickets.md`)

**JWT consent granted** for integration key `48d9d357-…c477` on the DocuSign **developer/demo**
account, impersonating user `ecd4fc12-…a346`, scopes `signature impersonation`. Resolved account
`…a1a9d3af`, base URI `https://demo.docusign.net`. Consent is per key **per environment** — this
grant does **not** carry to production, which needs its own grant against `account.docusign.com`
at DS-CUT-5.

**Proved, not assumed.** `apps/backend/scripts/docusign-preflight.mjs` mints a real JWT, resolves
the account, creates a scratch envelope and voids it. It passed. The envelope is draft-only and
never sent, so no email leaves DocuSign and no residue remains on the account.

**The key was present but unusable, in two ways at once.** `DOCUSIGN_PRIVATE_KEY` held all 1,592
base64 characters of a valid RSA-2048 PKCS#1 key, but carried no `-----BEGIN RSA PRIVATE KEY-----`
armor and was pasted across 25 unquoted lines — so dotenv read only the first 64 characters.
Either fault alone fails. Reformatted to one quoted line with `\n` escapes;
`DOCUSIGN_PRIVATE_KEY_PATH` stays commented out because `loadPrivateKey()` checks it **first** and
a stale path silently overrides the PEM.

**`docusignConfigured()` still cannot tell a working key from a broken one.** It tests only that
the variables are non-empty (`env.config.ts:618-625`). Before this fix the configured path was
`C:/docusign-quickstart/…`, absent on every non-Windows machine — so the guard returned true, every
signing call routed to DocuSign, and the first token mint died on `ENOENT` mid-session with no
fallback (`doconchain-project-provision.service.ts:139` returns the DocuSign branch
unconditionally). That is DS-CFG-1's remaining work and it is not done.

**`DOCUMENT_SIGNING_PROVIDER` remains `doconchain`, deliberately.** Authentication working is not
the same as the switch being safe. Two conditions still block it, both recorded in
`docs/docusign-tickets.md` §2.1:

1. **Switching back would strand documents (F-15).** `quicksign_projects` has no provider column
   (`packages/db/src/schema.ts:2391-2392`); read paths infer the vendor from the *current* env. Flip
   back and a DocuSign envelope ID is handed to the DocOnChain adapter as a project UUID. DS-PRV-3
   fixes this and must land before DocuSign creates its first real document.
2. **Documents would carry no notarial seal (F-06).** The DocuSign path uploads the raw PDF and
   skips the stamp the DocOnChain path burns in; `requireReadableSeal` is disabled wherever DocuSign
   is active, so nothing detects it. DS-SEAL-1 and DS-SEAL-2.

**Still unproven:** no document has been signed through DocuSign inside QLegal. The preflight proves
the vendor and the credentials, not the signing flow.

---

## WN-214 — The DocuSign ticket IDs collided with the security series, and would have poisoned git history

**Recorded:** 2026-09-03 · **Ticket:** DS-CFG-1 (`docs/docusign-tickets.md`)

**Caught at the first commit, not after twenty-two.** `docusign-tickets.md` was authored with
epic keys `CFG`, `PRV`, `SEAL`, `TAB`, `HOOK`, `CUT`. Three of those are already taken in this
repository, meaning entirely different work:

- `CFG-1`…`CFG-7` — the security/config series. **`CFG-7` is the commit at `HEAD`**
  ("silence tsx loader deprecation in fixture"), and branches `308-cfg-1-…` through
  `314-cfg-7-…` exist.
- `PRV-1`…`PRV-4` — sensitive-logging and DocOnChain secret encryption. Branch
  `315-prv-1-production-guards-on-sensitive-value-logging`, branch
  `317-prv-3-encrypt-and-mask-doconchain-sub-org-secrets`, and a committed spec file
  `services/doconchain/doconchain-adapter.prv-1.spec.ts` that means the *other* PRV-1.
- `HOOK-01`…`HOOK-04` — `docs/security/`. Only zero-padding separated them from `HOOK-1`.

A commit reading `PRV-3: persist the provider per document` would sit in the same log as
`PRV-3: encrypt and mask doconchain sub-org secrets`. Anyone grepping the history for a ticket
would get two unrelated answers, and the ambiguity would be permanent.

**Resolution: the whole DocuSign series is namespaced `DS-`.** `DS-CFG-1`, `DS-PRV-3`,
`DS-SEAL-1`, `DS-HOOK-1`, and so on, including the appendix tickets (`DS-GOV-D1`). `DS-` was
verified unused. The epic structure is unchanged; only the prefix moved. Applied to
`docusign-tickets.md`, `docusign-goal-prompt.md`, and the `WN-213` entry above — the other
9,400 lines of this register were deliberately left untouched, since their `CFG-*`/`PRV-*`
references mean the security series and are correct as they stand.

**`SEAL`, `TAB` and `CUT` were free**, but are prefixed anyway. A series that is half-prefixed
is worse than either alternative: it invites exactly the "is this ours?" question the prefix
exists to answer.

---

## WN-215 — Provider boundary: which vendor owns what, and how many vendors we support

**Recorded:** 2026-09-03 · **Ticket:** DS-CUT-1 · **Status: DRAFT — awaiting written acknowledgement by the project owner**

DS-CUT-1 blocks DS-PRV-1 and everything downstream. Most of it is not a judgement call: the code
already draws the boundary, and this record states it. What genuinely needs deciding is the four
questions in §3, and only those.

### 1. Capability ownership — established from the code, not proposed

| Capability | Owner after this migration | Evidence |
|---|---|---|
| Live IEN signing | **Selected provider** (`DOCUMENT_SIGNING_PROVIDER`) | `usesDocusignForLiveSigning()` already routes it |
| Live REN signing | **Selected provider** | same helper, same call sites |
| Pre-signed notarization | **DocOnChain, always** | `env.config.ts:650` returns `false` for `signingMode === "pre_signed"` before consulting the switch |
| Organization / sub-organization member provisioning | **DocOnChain** | `doconchain-adapter.service.ts` — `autoJoinMemberInOrganization`, `fetchSubOrganizationMembers`, `moveOrganizationMember` et al. Consumed only by `admin`, `auth-profile` and `doconchain-invite`; **no signing path touches them**, so they are cleanly separable |
| Document vault | **DocOnChain** | `GET /vault/items` throughout the adapter |
| Public verification | **DocOnChain today → must become provider-neutral** | `verify.service.ts:69` injects only `DoconchainAdapterService` and calls `resolveDoconchainVerifyUserUuid`. A DocuSign document has no DocOnChain project to resolve. **DS-SEAL-4 owns closing this**; it is a defect the migration creates, not a boundary choice |
| Notarial seal rendering | **QLegal, in-house, provider-neutral** | Today DocOnChain renders it and the DocuSign path drops it (F-06). DS-SEAL-1 moves rendering in-house so it is identical under every vendor |
| Remote online notarization via DocuSign Notary | **Excluded — permanently** | RON for supported US jurisdictions only; does not satisfy Philippine e-notarization (A.M. No. 20-07-04-SC). The SDK ships `NotaryApi`/`NotarySeal`; they must not be adopted. Recorded so this is not revisited informally (F-14) |

### 2. Standing constraints this record fixes

- **Both providers remain in the codebase.** `DOCUMENT_SIGNING_PROVIDER` is the only supported
  mechanism for choosing between them. No ticket may delete a provider's path; rollback and the
  Adobe option both depend on every path staying live (rule 4).
- **This is a live-signing swap, not a vendor removal.** DocOnChain remains a hard dependency for
  four capabilities above regardless of how much signing moves.
- **Switch semantics** (DS-PRV-3): new documents follow the setting; existing documents follow
  their history.

### 3. OPEN — these four need the project owner, and nothing else does

| # | Question | Why it matters | Owner | Needed by |
|---|---|---|---|---|
| Q1 | Does **pre-signed notarization** eventually move to a non-DocOnChain provider? in-scope-later / out-of-scope / undecided | Left implicit, every later ticket guesses. Does **not** block DS-PRV-1 | Project owner | Before DS-SEAL-1 (Wave 3) |
| Q2 | Is **Adobe Sign** scheduled, or deferred? | Changes the priority of DS-PRV-4 only. DS-PRV-1's interface is reviewed against the Adobe branch either way, because that review is what stops the interface being DocuSign-shaped | Project owner | Before Wave 5 |
| ~~Q3~~ | ~~Is **per-firm provider selection** a real future requirement?~~ | **ANSWERED 2026-09-03: YES, a real requirement.** Firms will choose their own signing vendor. `resolveSigningProvider()` therefore keeps taking `configuredProvider` as an argument rather than reading `env`, so a per-firm source can supply it later without touching a call site. DS-PRV-3's stored-provider column is the same shape per-firm selection needs — no rework | Project owner | ✅ Closed |
| Q4 | **Commercial:** expected envelope/transaction volume per vendor, and any DocOnChain contract consequence of moving live signing off it | Surfaced, not decided here. Also feeds the §1.1 rate-limit budget at DS-CUT-5 | Project owner + commercial | Before DS-CUT-5 |

**Q3 is the only one that gates DS-PRV-1**, and it gates it weakly: the ticket's own acceptance
criteria already require designing for per-firm selection. A "dropped" answer would not change the
interface, only remove a stated justification for it.

### 4. What acknowledgement means

DS-CUT-1 is complete when the owner acknowledges §1 and §2 in writing and answers Q1–Q4, or defers
a question with a named date. Until then DS-PRV-1 through DS-PRV-4, DS-SEAL-*, DS-TAB-*, DS-HOOK-*
and DS-CUT-2..5 remain unstarted (rule 3).


---

## WN-216 — DS-PRV-1 approved after the fact; per-firm provider selection confirmed

**Recorded:** 2026-09-03 · **Tickets:** DS-PRV-1, DS-PRV-2, DS-CUT-1 Q3

**The §0.6 gate was missed and then honoured late.** DS-PRV-1 and the first DS-PRV-2 call site were
committed (`6baed2a3`, `920ac546`, `9df030e8`) before the review pause the execution contract requires.
The deviation was disclosed with exact undo commands rather than left implicit. The owner has now
reviewed and **elected to keep the commits and continue**, which closes the gate retroactively for
DS-PRV-1 and DS-PRV-2. DS-PRV-3 and DS-SEAL-1 remain pause-listed and are unaffected by this approval.

**Q3 answered: per-firm provider selection is a real future requirement.** This changes no code —
`resolveSigningProvider()` already takes `configuredProvider` as an argument and reads no environment,
precisely so a per-firm source can be substituted later. It does change the *justification*: that design
is now load-bearing rather than defensive, and any future change that reintroduces an `env` read inside
resolution is a regression against a stated requirement, not merely a style preference.

**Consequence for DS-PRV-3:** the provider column it adds must record the vendor **actually used** for
each project. That is exactly what per-firm selection will read, so the two requirements converge on one
column rather than competing.

---

## WN-217 — DS-PRV-2 is not 29 mechanical edits; only a minority reduce to interface calls

**Recorded:** 2026-09-03 · **Ticket:** DS-PRV-2 · **Status: scope finding, needs owner acknowledgement**

DS-PRV-2 is written as a behaviour-preserving refactor of ~29 call sites. Two are now migrated
(`9df030e8` ENB signature, `d7e431c2` registry provenance). Attempting the third established that
**the remaining sites are not mechanical**, and the ticket's own "must not change what any provider
does" clause is what stops them.

**Three distinct categories, only one of which is a refactor:**

| Category | Sites | Why it is not mechanical |
|---|---|---|
| **Per-vendor domain logic** | quicksign `:2998`, `:2947`, `:1399`; meeting-signers `:473`, `:606` | The branches are not plumbing. DocOnChain's uses `isDoconchainEnvelopeDeclined`, `isDoconchainProjectCompleted`, `isDoconchainSignerFinished` and a pre-signed rule where only the ENP's signature counts; DocuSign's compares recipient statuses to loaded signers. Unifying them **changes one provider's behaviour** — either DocOnChain loses declined-detection and the pre-signed rule, or DocuSign gains them |
| **Blocked on DS-SEAL-1** | provision `:140`; meeting-signers `:1845`, `:2060`; quicksign `:1651`, `:1979`, `:1539` | These create or plot documents. Routing them through the interface needs `createDraft`/`openAuthoringView` wired, which needs provider-neutral stamping — otherwise the adapter uploads an unstamped PDF, which is F-06 |
| **Owned by another ticket** | notarized-pdf-archive `:151`, `:347`, `:408`, `:679`, `:852` | These are *validation relaxations* (F-07), not routing decisions. DS-PRV-2's technical notes say to preserve them exactly and let **DS-SEAL-2** remove them deliberately. Migrating them here would conflate two tickets |

**Consequence for the plan.** DS-PRV-2 cannot complete before DS-SEAL-1, and DS-SEAL-1 currently
depends on DS-PRV-2 (via DS-CFG-3). That is a **dependency cycle in the ticket file**, not a scheduling
accident. It resolves by splitting DS-PRV-2:

- **DS-PRV-2a** — sites that reduce to interface calls. Two done; the rest of this category is small.
- **DS-PRV-2b** — creation/plot sites, sequenced **after** DS-SEAL-1.
- The archive sites move to **DS-SEAL-2**, where the ticket already says they belong.

**Recommendation:** re-scope DS-PRV-2 along those lines and re-sequence DS-SEAL-1 to depend only on
DS-PRV-2a. The alternative — unifying the domain logic — is a behaviour change that needs its own
acceptance criteria and its own decision, not a refactor ticket.

**Owner action:** approve the split, or state that behaviour changes are acceptable inside DS-PRV-2 and
which provider's semantics should win where they differ.

---

## WN-218 — Mobile completed half a notarial act and reported the other half as done

**Recorded:** 2026-09-04 · **Ticket:** VID-2 (signing) · **Status: built, one behaviour needs the Client's confirmation**

The mobile signer's journey stopped at "open a signing link". Three separate defects followed from
that, and each of them is visible only from the notary's side of the session.

**1. The app could not tell a signature from a refusal.** `SessionSigningSheet` loaded the provider's
URL into a `WebViewController` with **no navigation delegate at all**. DocuSign returns to one
address for every ending — `signing_complete`, `decline`, `ttl_expired`, `cancel` — distinguished
only by an `event` query parameter, exactly as `apps/web`'s `docusign-embedded-return-client.tsx`
records. With nothing reading it, arriving at the return URL was indistinguishable from finishing.

**2. Nothing ever called `mark-signed`.** The sheet closed and the server was never told. The signer's
row stayed `pending`, the next signer's `initiate-signing` stayed refused, and the notary watched a
session stall on a signature that already existed with the provider. `apps/web` has made this call
since its signing tab first opened; the mobile client never did.

**3. The notarial book entry did not exist on mobile.** Under Rule §4 the parties sign the ENB entry
as well as the document, and `meeting-enb-signing.service.ts` enforces it: `canEndSession` stays
false while any assigned principal owes a book signature. A signer on a phone could finish everything
the app showed them and still leave an appointment the notary could not close, with nothing on
screen explaining why. `/sessions/meetings/{id}/enb-signing` and `.../enb-signing/sign` were never
called from Flutter.

**What was built.** The return URL is parsed (`docusign_return.dart`) and only `signing_complete` is
read as a signature; `decline` and `id_check_failed` are recorded as refusals and deliberately do
**not** call `mark-signed`; everything else is an abandoned attempt the signer may retry. Where the
provider has no return URL to intercept — DocOnChain — dismissing the sheet reconciles against
`/signers` with `awaitDoconchainSync`, which is how `apps/web` resolves the same ambiguity. The book
entry is a sheet of its own, and `session:meeting-signing-updated` / `session:enb-signing` are now
subscribed so a turn arriving is visible without the user thinking to try.

**The judgement that needs confirming.** `SignMeetingEnbEntryInputSchema` takes the
acknowledgement text **from the client**, and `apps/web` supplies a hard-coded `ENB_ACK_TEXT`. Both
clients must file the same sentence or the notarial book holds two different acknowledgements for
one act, so the mobile constant is transcribed from the web modal verbatim and a test asserts they
still match. It is deliberately **not** in the LOC-1 catalogue: `pnpm l10n:pseudo` rewrites the
catalogue on every locale sweep, and an acknowledgement drawn from it would be *submitted* as
`«Î áçķñôŵļéðğé…»` and stored as the signer's own words.

The consequence is that a Filipino-language signer currently reads and files an English legal
sentence. That is the honest state — the sentence they file is the sentence they read — but it is
not the right end state.

**Owner action:** supply approved Filipino wording for the ENB acknowledgement, and confirm whether
the *filed* record should stay English while the *displayed* text is translated, or whether both
should follow the signer's locale. The second reading means the notarial book holds entries in two
languages, which is a decision for whoever is accountable for the act rather than for the Developer.

**Also raised:** `vidSignTitle` was defined twice in `app_en.arb` with different values — "Sign this
document" at one site and "Review & Sign" at another — so the second silently won and the signing
sheet was headed with screen 8's title. The sheet's heading is now `vidSignSheetTitle`. The other
duplicate keys in that file (`navHome`, `onbIntentSign` and six more) hold identical values on both
sites and are harmless, but they are the same latent shape.

---

## WN-219 — The signer could not clear the gate the server puts in front of signing

**Recorded:** 2026-09-04 · **Ticket:** VID-2 (signing) · **Status: built; one additive server change made**

`WN-218` completed the mobile signer's journey up to the point where the server would let
them start. It would not. `initiateMeetingSigning` calls
`assertUserAttestationBeforeMeetingSign`, which refuses with *"Acknowledge the notarial
certification before signing this document"* until the signer has recorded their own
pre-sign attestation — and `requiresNotarialAttestation()` makes that mandatory for every
`kind: "standard"` appointment. That is every ordinary notarial session, not an edge case.
Only commission hearings and remote/hybrid QuickSign are exempt.

**The step had been designed and dropped.** `SigningStep` and `AttestationText` sat in
`ien_signing_client.dart` referenced by nothing, and four approved catalogue strings —
`vidSignAcknowledgeConfirm`, `vidSignAcknowledgeMissing`, `vidSignAcknowledging`,
`vidSignNotReady` — were read by no screen. The copy existed; the screen did not.

**Why this needed a server change, and why it is additive.** The wording is resolved
server-side at the moment of recording: `resolveAttestationText` prefers an ENP's own
template and falls back to the system default, then files whatever it picked. No route
returned that sentence to a client beforehand, and none returned the *role* the caller
would acknowledge in — which `recordAppointmentAttestation` validates and answers FORBIDDEN
on, so a client guessing `principal` sends every witness into a refusal it cannot clear.

`ListIenAttestationsResponseSchema` gains three optional fields — `viewerRole`,
`viewerAcknowledgmentText`, `viewerAcknowledged` — resolved through the *same call the
recorder makes*. Existing consumers are unaffected: the fields are optional and `apps/web`
ignores them.

**The defect this closes is not only mobile's.** `apps/web` renders the prompt from
`resolveRenAttestationText`, a **client-side** table in `@repo/contracts`. Where an ENP has
configured a custom template, the sentence the signer reads on web is not the sentence the
server files under their name. Nothing in this change alters web's behaviour, but the field
it can switch to now exists.

**Owner action:** none required for mobile. Recommended for web — point
`IenAttestationPrompt`'s `attestationText` at `viewerAcknowledgmentText` and retire the
client-side default table, so that on both clients the statement displayed is provably the
statement recorded. Raised here rather than fixed unilaterally because it changes what a
signer sees on a screen that is already in production use.

## WN-220 — The signature the notary had not made room for yet

**Reported from a device:** the **Sign now** button was on screen while the ENP had neither
plotted the signature fields nor initiated signing. It was not a rendering accident. The
button was doing exactly what `WN-218` told it to.

`SigningJourney.canSignDocument` answers true for `SigningStage.unknown` as well as
`signDocument`, and an empty roster resolved to `unknown` — "the notary not having assigned
signers yet", treated as an absence of information so the control stayed available. Before
plotting there are no `meeting_signature_requests` rows, so that is the state every session
passes through. The status line has nothing to say for `unknown` either, so what the signer
got was a bare primary button and no sentence.

**That bias was deliberate and I am keeping it.** `WN-210` was the opposite failure: a gate
guessing from `enb_signing_status` hid the button at the exact moment the notary was waiting
for the client, and the session stalled on a control that was never drawn. Failing open was
the right correction. It was applied one step too widely.

**The signal was already here, and nothing read it.**
`listMeetingDocumentSigners` returns `plotCompletedAt`; `MeetingDocumentSigners` parses it
and exposes `fieldsPlaced`, with a comment saying "until then there is nowhere on the page
for a signature to go". `SigningJourney` never took it. Someone plumbed the answer to the
client and left the last three inches unconnected — the whole of this defect.

This is not a second guess at the server's rule, it is the server's own column:
`initiateMeetingSigning` calls `assertMeetingDocumentPlotCompleted` on the same
`plotCompletedAt`, before it checks the signer at all, and answers "Signature fields have not
been plotted yet." A button whose only outcome is that refusal is the mistake
`SigningStage.acknowledge` already exists to prevent, one precondition earlier.

**Narrow on purpose.** The new `awaitingPlot` stage is reached from the two places that
would otherwise offer the control — the empty roster, and this signer's own turn — and from
nowhere else. A signer waiting on somebody ahead of them still reads "waiting for Atty.
Reyes", which is the more useful sentence and is not made false by the fields being absent;
a refusal still ends the act and outranks everything. Ordered plot-before-acknowledgement
because the server asserts them in that order, and collecting an acknowledgement that is
then refused for a different reason is worse than not asking.

**`WN-210` cannot come back through this door.** The gate fires only where `roster` is
non-null — a definite answer from the server. An unread roster still returns `unknown` and
still offers the button, which is the case `WN-210` was about, and there is a test named for
it.

**Not covered here:** the refusal copy. `FailureMapper` still maps the server's plot refusal
to generic failure text, so a signer who reaches it another way is told less than the server
said. The stable-code work `WN-211` records as owed would fix that too.

---

## WN-220 — The upload worked; the screen just never said so

**Recorded:** 2026-09-04 · **Ticket:** DOC-1 (upload feedback) · **Status: built**

Reported as "I uploaded a document on mobile and nothing happens". Nothing was wrong
with the upload. `AddDocumentScreen` took `onChoose`, `onBack`, `constraints` and
`rejection` — **no busy state, no progress, nothing** — and its route held a `_busy`
flag it used only to silence the tap handlers:

```dart
onChoose: _busy ? (DocumentSource _) {} : _choose,
```

So choosing a file closed the picker and returned the user to a screen identical to the
one they left, while `ResumableDocumentUploader` ran a `POST /files/uploads`, a `PATCH`
per megabyte and a `/complete` behind it. The taps they would make to check were the ones
`_busy` swallowed, so it did not merely look dead — it behaved dead.

**The data and the copy both already existed.** `UploadManager` has emitted the whole
queue on every chunk since DOC-1, and `DocumentIntake` subscribed to that stream purely
to resolve a completer; nothing drew it. Six approved strings —
`docUploadQueuedLabel`, `docUploadSendingLabel`, `docUploadWaitingLabel`,
`docUploadCompletedLabel`, `docUploadRetry`, `docUploadPagesKept` — were read by no
screen in the app. This is the third instance of that shape in two days (`WN-218`'s
`vidSign*`, `WN-219`'s `vidSignAcknowledge*`), and the pattern is worth naming: copy is
approved with the design, the screen ships without the state, and the strings sit as the
only evidence that a state was ever intended.

**A second, worse defect found while reading it.** `UploadTask.isTerminal` is `completed`
alone and `offersRetry` is `failed` alone, so `waitingForConnection` is **neither** —
`DocumentIntake._upload`'s completer never resolves for a task parked offline. Resumption
depends on `_onConnectivityChanged`, which fires on a connectivity *change*, and the
monitor only rechecks while a recheck timer is running — started by `reportPossibleLoss`
or `check`, neither of which the manager called. A task parked on a monitor that is not
watching waits for an event that never arrives, and the wizard waits with it: `_busy`
stays true for ever, with no timeout and no message. `_send` now asks the monitor to
check when it parks, which guarantees the recheck loop exists.

**What was ruled out**, recorded so it is not re-investigated: all four BEN-5 routes are
live on staging (401, not 404); the client payloads match `beginUpload` / `append` /
`complete` exactly; `express.raw` is correctly scoped to `PATCH /api/v1/files/uploads/{id}`
so chunks are not rejected as non-Buffer; and the wizard's `push` / `pop` round trip is
sound. `/request/new/document` is the only entry point — the Documents tab has no upload
action at all, which is worth knowing before someone reports the same symptom from there.

**Owner action:** none. Noted for DSG-1: a screen whose approved copy includes states the
screen does not render is the recurring failure here, and the string-lint gate cannot see
it — it only catches literals, never a catalogue key nothing reads.

## WN-223 — A firm's client could not attach a document at all, and the pool leaked the ones who could

**Recorded:** 2026-09-05 · **Ticket:** BEN-5 (resumable upload) · **Status: built**

Reported as a mobile upload failing with `QL42`. The bytes were arriving: all three
attempts reached `15621/15621` and the `upload_sessions` row was complete. What failed was
`complete()`, on the first line of `FilesService.uploadOpenDocumentForClient`:

```ts
if (await firmSubOrgIdForClientUser(args.userId)) {
	throw new BadRequestException(FIRM_OPEN_POOL_MESSAGE)   // 400
}
```

The test account had joined a firm on 2026-09-04 at 19:27, and from that minute the mobile
document step was a dead end for it. The wizard is document → act → mode → review with **no
notary picker**, so the open-pool route is the only one it can take, and that route refused
every firm client. The web client is unaffected because it asks for a notary and posts to
`POST /files/for-notary`, which nothing in `apps/mobile` has ever called.

**The refusal was also in the wrong place.** Storing a file exposes it to nobody. What
decides who may see a document is the review request built from it, and that is where the
firm rule already lived — in `claim`, in `assertAccessOrOpenPool`, and in the notification
fan-out. Upload now stores a firm client's file in the **firm's** sub-org, which is what
makes the scoping true of the bytes as well as of the row, and `create` no longer demands a
named notary. The request becomes `open` in a pool that is the firm's rather than the
marketplace's: one rule, `enpMayTakeOpenUpload`, replacing two blanket refusals.

**Two leaks found while reading it, both in the direction of too much exposure.**
`list()` was never filtered — a firm client's open request was returned to every
independent ENP, title, note and file list included, even though opening it 403'd. And
`FilesService.getActiveRecordForUser` granted the **bytes** of any open request to any
certified ENP with no firm check at all, a wider door than the request row it belonged to.
Both now ask the same pairing. Neither was introduced by this change; both were reachable
before it, and would have become reachable far more often after.

**Owner action:** none, but the policy moved. A firm client's request is now claimed by
whichever of the firm's notaries takes it, rather than by one the client named. That is
still "one of the firm's notaries", which is what `FIRM_OPEN_POOL_MESSAGE` asked for, but
it is a product decision recorded here rather than assumed.

## WN-224 — The signing page got the top half of the phone, and the button underneath stayed live

**Recorded:** 2026-09-07 · **Ticket:** VID-2 (session signing) · **Status: built**

Reported as "I still see the Sign now button while signing". `NotarialSessionScreen` builds
a Column — header, video, status line, *Sign now*, controls — and the signing sheet was a
`Positioned.fill` **inside the video Stack**, so it covered the video pane and nothing else.
Measured on the 800×600 test surface: `Rect.fromLTRB(0, 65, 800, 422)`, or 357 of 600
points. A notarial instrument was being read in 60% of a phone screen.

**The button underneath was not cosmetic.** Tapping it calls `_openSigning`, which asks the
server for another signing link — and the adapter's own note says resolving one "burns the
one-time redirect". A stray thumb on a control the user had no reason to think was live
would reload the page over a signature already part-way through. The regression test proves
it: against the old layout the tap-through fired and the handler ran twice.

**Covering it was not enough on its own.** `ColoredBox` paints without hit testing, so a
touch landing in a gap in the sheet passed through to whatever the Stack drew beneath. The
overlay is wrapped in an opaque `GestureDetector`; the sheet's own controls are hit-tested
first, and this catches the rest.

**Owner action:** the `signing` slot is shared. `SigningAttestationSheet` and
`EnbBookSigningSheet` render through it and are now full-screen too — consistent, since each
is the one thing the user is being asked to do and each had the same button beneath it, but
it is a visible change to two screens nobody reported.

## WN-225 — `drizzle-kit push` dropped four tables from the shared database, twice in three days

**Recorded:** 2026-09-07 · **Ticket:** none (developer environment) · **Status: built**

Mobile upload failed with `QL20` at `0/15621` bytes: `relation "upload_sessions" does not
exist`. It had existed two days earlier. `push_device_tokens`, `consent_records`,
`data_subject_requests` and both `maintenance_mode.minimum_*_version` columns were gone with
it, and the public table count was back to exactly its value before they were applied.

**Push deletes.** It diffs `packages/db/src/schema.ts` against the target and drops whatever
the schema does not declare. All five tables are declared **only on the `mobile` branch** —
`dev`'s `schema.ts` has zero references to any of them — so anyone working from `dev` who
runs `pnpm --filter @repo/db push` against the shared Supabase database removes them. No
mistake is required beyond being on the wrong branch.

**`seed` made it worse by ordering.** It is `pnpm push && tsx src/seed.ts`, and only the
seed step called the non-local-host guard in `scripts/assert-disposable-database.ts` — so
pointing `pnpm seed` at the shared database dropped the tables and *then* refused to seed.
The safety check fired after the damage.

`push` now runs `assertPushTargetAllowed` first, which refuses a non-local host unless
`ALLOW_REMOTE_PUSH=1` is set. **An opt-in and not a refusal**, deliberately: push is how
schema reaches that database at all — `drizzle.__drizzle_migrations` is empty and there is
no `meta/_journal.json`, so `drizzle-kit migrate` has never applied anything there, and
blocking push outright would leave no mechanism.

**Owner action: required.** The guard buys time; it does not fix the cause. While these
tables live only on `mobile`, the shared database and the shared schema disagree by design,
and every teammate's push is an invitation to resolve that disagreement by deletion. Landing
the schema on `dev` is the fix. Until then,
`node packages/db/scripts/apply-pending-mobile-migrations.mjs` restores them and reports
SKIP for whatever is already there.

## WN-226 — "The book button shows already", and nothing on the device could say why

**Recorded:** 2026-09-07 · **Ticket:** VID-2 (session signing) · **Status: investigating**

Reported from a device: the session action reads *Sign the notarial book* earlier than
expected. No fix yet, because the report cannot be placed against a stage — and that is
itself the finding.

**The client does not decide this.** `SigningJourney.from` reaches `signBookEntry` on one
input, `enb.hasWork`, which is `myPending.isNotEmpty` from
`GET /sessions/meetings/{id}/enb-signing`. The server empties that list unless
`hasUserCompletedAllDocumentSignatures` is true for the caller, and mobile calls the same
gated `getStatus` the web client does. So the button appearing is the server reporting that
this signer's document signatures are all `signed`. Either that is true — in which case the
button is right and the expectation is what is off — or the server's gate is wrong. Nothing
in between.

**One way the gate can fire early, recorded so it is not re-derived.**
`hasUserCompletedAllDocumentSignatures` reads the signer's `meeting_signature_requests` rows
and returns `rows.every(status === "signed")`. Rows exist only for documents whose envelope
has been sent, so in a session where the notary plots documents one at a time, a signer who
has finished the first is "complete" while a later document is still coming. Whether that is
a defect depends on whether an unsent document is owed yet, which is a product question, not
a code one.

**What was ruled out:** the label and the action agree (`signActionLabel` and `onSign` both
switch on `canSignBookEntry`); the book stage outranking the roster is deliberate and
documented; a failed ENB read leaves `EnbSigningStatus.notStarted`, which has no work; and
`_enb` is per-route state that cannot survive from another appointment.

**What changed:** `_logJourney` now prints the chosen stage with the inputs behind it —
pending book entries, this signer's turn, whether fields are plotted, the signed count, and
whether the statement is outstanding — on each change of stage. `_refreshSigning` logged
every read *failure* and never the result, so the one question worth answering had no
evidence anywhere.

**Owner action:** reproduce once with the log on, and the next line of this note writes
itself.

## WN-227 — "My Documents" was one scroll, and the answer was always further down

**Recorded:** 2026-09-07 · **Ticket:** DOC-2 (document list) · **Status: built**

Reported from a device: the list is "like scrollable" — every document in two long
sections, so "which of mine needs a quote?" was answered by reading to the bottom. The
screen had a search field, which only helps a user who already knows the document's name;
the question people actually arrive with is about a *state*.

**Filter chips, one per pile the user actually has.** Built from `DocumentList
.countsByStatus`, labelled with `PlainStatus.labelOf` — the very string the rows below
carry, so the filter and the thing it filters cannot drift into two vocabularies for one
state — and each carrying its count, which makes the row a summary before anything is
tapped. `unknown` folds into `beingChecked` because they already share a label, and two
chips reading "Being checked" is a bug the user can see and cannot explain.

**Counted before the filter, never after**, or every chip but the selected one reads zero.
**Only when there is more than one pile**, or the row is two controls doing one job. And a
filter whose pile empties under a search falls back to all, rather than leaving an empty
screen beneath a chip insisting something is selected.

**Three defects the evidence renders caught, in order.** The first render showed the
selected chip losing its outline to the page background, reading as a heading rather than
a control — and selection carried by fill alone is what SF-07 forbids, so the tick is now
shown. The second showed "Waiting for notary  1" clipped at 200%: `Wrap` hands its children
unbounded width, so a chip wider than the line overflows instead of wrapping. Capping the
chip was not enough — the label inside still laid out unbounded — and capping the label was
not enough either, because `Chip` puts `softWrap: false, maxLines: 1` over it by default.
All three are overridden now, and the chip grows to two lines instead of cutting.

**A horizontal scrolling strip was tried first and rejected.** It put "Notarized" and
"Cancelled" off the right edge — the same "it is all hidden past the fold" the filter
exists to fix, behind a swipe SF-14 discourages. Wrapping costs a line and shows every pile
at once.

**Owner action:** none. Two catalogue entries added (`docListFilterAll`,
`docListFilterCount`) plus `docListFilterSelected` for the live region; the status labels
themselves are the ones the Copy Deck already approved.

## WN-228 — The book button was right, and said nothing about why

**Recorded:** 2026-09-07 · **Ticket:** VID-2 (session signing) · **Status: built**

Reported twice from a device: after finishing *Sign now*, the action already reads *Sign the
notarial book*. The database settles it. From appointment `a882b2be` on 6 Sep:

| Time | Event |
|---|---|
| 16:49:12 | the principal's document signature recorded |
| 16:49:14 | ENB phase auto-started |
| 16:49:23 | the principal's book entry created |
| 16:51:34 | the **notary** signs the document, two minutes later |

So the entry opens on the signer's own signature and does not wait for the notary, and the
button was reporting that correctly — `enb.hasWork` is its only input, and the server's
`hasUserCompletedAllDocumentSignatures` gate is what held it back until the signature landed.

**The order is kept, deliberately.** Waiting for the notary would mean a client whose notary
seals late is left holding an unsigned book entry after they have closed the app, and the act
never completes. Finishing your own part in one sitting is the better failure mode.

**What was actually wrong was the silence.** `_signingStatusLine` returned null for this
stage, so the action changed from "Sign now" to "Sign the notarial book" with nothing on
screen explaining that notarisation takes two signatures — and it read as the app asking for
the same signature twice. It now says so, and says when one signature covers several entries.

**And one real early-fire, narrower than the report.**
`hasUserCompletedAllDocumentSignatures` answered from the signature rows that exist, and rows
exist only once a document's envelope has been sent. In a session whose documents are plotted
one at a time, finishing the first opened the book entry while the second had not been sent —
a book entry against half an act. It now also requires every notarizable document to have
been requested at all.

**Owner action:** the sequencing is a product decision and is recorded here rather than
assumed. If a principal should not sign the book until the notary has signed the document,
the change is one line in `buildStatus` — `isAllDocumentSigningComplete` in place of
`hasUserCompletedAllDocumentSignatures` — and both helpers already exist.

## WN-229 — Mobile could watch a screen share but never send one

**Recorded:** 2026-09-07 · **Ticket:** VID-2 (session signing) · **Status: built (Android), blocked (iOS)**

Asked for from a device: a button to share the phone's screen. The app already received one —
it renders the notary's, labels it, and swaps it with the camera — but `SessionVideo` had no
way to publish, so a client asked to *show* something could only describe it.

**The button was the small part.** Screen capture is a platform capability, and the two
platforms are not in the same state:

* **Android** works, and needed three things beyond Dart: `FOREGROUND_SERVICE` and
  `FOREGROUND_SERVICE_MEDIA_PROJECTION` in the manifest, a declared media-projection
  foreground service, and `Helper.requestCapturePermission()` before enabling the share —
  the order LiveKit's README specifies. Neither `livekit_client` nor `flutter_webrtc` ships
  a service class; the first attempt here declared
  `com.cloudwebrtc.webrtc.MediaProjectionService`, which **does not exist**. Reading the
  plugin found the real answer: LiveKit's own example uses `flutter_background`, and that is
  now the dependency.
* **iOS cannot**, and says so rather than pretending. LiveKit captures the iOS screen through
  a Broadcast Upload Extension — a second Xcode target with its own bundle id, an App Group
  and its own provisioning profile — and `ios/` has only `Runner`.
  `ScreenShareSupport.hasIosBroadcastExtension` is false, so the control is absent there, and
  the simulator cannot share even once it exists.

**The state is read back, never assumed.** The Android consent dialog is the user's to refuse,
and refusing is ordinary rather than a fault: the share stays off and the notice stays down. A
banner claiming the screen is being shared when it is not is the one failure here that costs
privacy rather than a tap. The foreground service is released whether the publish succeeded or
not, or it outlives the share as a notification nobody can dismiss.

**It is a sixth control, and the test said that needed an argument in writing.**
`VID2-T01`'s "the set is closed at five" carried its own reason — *"a sixth control cannot
appear without editing a list that says why it is closed"* — which is precisely the check
working. The argument is DES-35: the row a user sees is still five where sharing is
impossible, and screen share belongs beside the camera or nowhere.

**An open gap this uncovered.** `meeting_signing_screen_share_acknowledgments` is described in
the schema as *"Mandatory screen-share acknowledgments captured per active signing turn"*, and
the backend records one with `required: true`. The web gate that collects it renders `null` —
**nothing anywhere actually starts a share**. Signers have been attesting to a screen share
that never happened, on web as well as mobile. This control is the first half of closing that;
the second half is a web-side share and a decision on whether signing should be blocked until
one is live.

**Owner action:** DES-35 needs the Client's yes on a sixth control, and the iOS extension needs
an Apple developer account decision before it can be built.

## WN-230 — Thrown out of the room, and told the session was finished

**Recorded:** 2026-09-18 · **Ticket:** VID-2 (session screen) · **Status: built**

Reported from a device as "can't join the meeting — it says session finished". The database
contradicted the screen: the appointments being joined (`3d0b51ab`, `6b6cb72f`) were still
`in_session` and their rooms not ended. The sessions were running; only the phone said
otherwise.

**The disconnect reason was being discarded.** The room listener read
`..on<RoomDisconnectedEvent>((_) => …disconnected)`, and `disconnected` renders as "Your
session is finished" — so every way of losing the room drew the same verdict. LiveKit names
nine ways, and most are not endings.

**The way that surfaced it is the tester's own setup.** The join token's identity is the
user id. The same account signed into the web meeting tab and the phone fights over one
slot: each join kicks the other with `duplicateIdentity`, the web tab rejoins itself
automatically, and the phone loses every round — reporting a finished session over an act
that was mid-flight. Wrong in the costliest direction: a user who believes the session ended
walks away from a booked appointment while the notary waits.

**Only an ending the server meant is an ending.** `phaseForDisconnect` maps `roomDeleted`
(the notary closed it), `clientInitiated` (we hung up) and `participantRemoved` (the notary
removed us) to the ended screen. Everything else — displaced, join failure, server shutdown,
a reason this build does not know — is a **drop**, which draws the reconnect-failed screen:
"your appointment hasn't been lost", with Rejoin. On a drop the route also asks
`_readState()`, so a session that genuinely ended still says so on the server's authority
rather than the socket's. The reason is now logged before it is interpreted.

**Found while looking, unrelated:** the local backend had been down since 17 Sep 16:17 UTC —
the every-minute `AppointmentsCanStartCron` bulk-stamps `updated_at`, and the newest stamp
dates the outage precisely. Worth knowing that trick.

**Owner action:** none for this note. Testing with two devices on one account will still
ping-pong the room — that is LiveKit's identity model working as designed — but the phone
now says what happened and offers the way back in, instead of a verdict.

## WN-231 — The signing sheet reported its own interceptions as a dead page

**Recorded:** 2026-09-18 · **Ticket:** VID-2 (session signing, DocOnChain path) · **Status: built**

Reported from an iPhone as "102 frame load interrupted — link.doconchain.com"; the quoted
text is the sheet's own diagnostic line, which at least means `WN-211`'s logging is earning
its keep.

**The sheet cancels navigations on purpose, and iOS reports each cancellation as an error.**
Two interceptions are deliberate: the provider's return URL is prevented (the page belongs
to the web app and has nothing to show a phone), and every cleartext hop DocOnChain's short
link redirects through is prevented and re-issued as https (`WN-226`'s upgrade chain). On
iOS, cancelling a main-frame navigation already underway makes WKWebView report the frame as
broken — WebKit error 102, "frame load interrupted", or NSURLError -999, "cancelled". The
error handler treated every main-frame error as "the signing page did not load", so the
failure screen was drawn **over a signing page that was loading correctly behind it** — the
very https reload the sheet had just issued.

`isOwnInterception` now names the two codes and the handler ignores them, still logging.
Android is unaffected either way: it reports nothing for a prevented navigation, and its own
error codes are small negatives that collide with neither value. A real failure — no
internet (-1009), host not found (-1003), a refused https hop — still fails, because
`_upgraded` already ensures an upgraded URL is rewritten only once and its secure form is
allowed to fail honestly.

**Owner action:** none.

## WN-232 — "Your account doesn't have access" over a refusal with a remedy

**Recorded:** 2026-09-18 · **Ticket:** VID-2 / DOC-3 (notarized document viewing) · **Status: built**

Reported from a device: viewing the notarized document after signing says "your account
doesn't have access to this". The account has access to everything it should — the refusal
is the server's **certified-true-copy gate** working as designed.
`assertMeetingNotarizedPdfViewAllowed` admits the ENP freely; a client is checked twice:
the session fee must have a succeeded payment intent (this one did), and once the
appointment is `ended`, viewing requires a **granted CTC request** — which is a notarial
service with its own fee, and this appointment had none. The server's sentence names the
remedy: *"View and download are available after your notary approves your certified true
copy request."*

**The sentence never reached the phone, for two stacked reasons.** FR-GEN-05 keeps server
prose out of the UI — only code-shaped values cross the mapper — and the gate sent no code,
so the 403 rendered as the generic forbidden copy, which is false in the direction that
frightens: it reads as an account fault. And even with a code, the notarized-PDF fetch uses
`ResponseType.bytes`, so the JSON error body arrived as `List<int>` and `readServerCode`
read it as "no code".

Three changes, one per layer. The gate's three refusals now carry stable codes
(`certified_true_copy_required`, `certified_true_copy_payment_required`,
`session_fee_payment_required`) via `ORPCError.data`, forwarded by both notarized-pdf
controllers. `readServerCode` decodes a bytes-or-string body (bounded at 4 KB, swallowed on
non-JSON) at the one place bodies are inspected. And the session screen branches on the
code to approved catalogue copy — the CTC line also reassures that the signature itself is
recorded, because "can't view" arriving seconds after signing reads as "didn't work".

**Owner action:** the policy itself — clients pay for a CTC to view their own notarized
document post-session — is the Client's, and mobile has no flow yet to *request* one (web
does, via the registry). Until that flow exists on mobile, the new copy names the remedy but
the user must ask their notary out-of-band. Worth a ticket.

## WN-243 — A row reading "Notarized" opened the document as uploaded

**Recorded:** 2026-09-18 · **Ticket:** DOC-3 (document preview) · **Status: built**

Reported from a device: previewing a notarized document shows "the old document that is not
notarized". Correct report. The list's open path always fetched `/files/{fileObjectId}` —
the file that went *in* — and the sealed PDF lives behind
`GET /sessions/meetings/{id}/documents/{doc}/notarized-pdf`, which only the session screen
ever called. So a row whose status said the act was done opened an instrument with no seal,
no stamp and no signatures on it. For a notarisation product that is not a stale view; it is
the wrong document.

**The roster decides which copy is fetched.** `notarizedPdfReady` is the server's own answer
for whether the sealed copy exists — the same field the session screen already trusts
(`WN-240`). Ready → the sealed endpoint; not ready → the original, which is the honest thing
to show mid-act. The two land under different cached filenames, so a sealed copy arriving
after an unsealed view is not hidden behind the file it replaces.

**Deliberately no fallback from sealed to unsealed.** The sealed fetch is CTC-gated for a
client after the session ends (`WN-232`), and swapping the original in under that refusal
would caption an unsealed document as notarized. The refusal surfaces instead, and it now
carries its remedy: the `certified_true_copy_required` branch moved from the session route
into `FailureCopy.of`, so the preview, the session screen and any future surface render the
same refusal with the same words — approved copy, chosen by the server's stable code, prose
still kept out (FR-GEN-05).

**Numbering note:** authored as WN-233 and renumbered before recording — parallel work
already cites WN-233 through WN-242 for its own notes, and WN-220's duplicate is what that
mistake costs.

**Owner action:** none beyond WN-232's open item — a mobile flow for requesting the
certified true copy the refusal names.

## WN-257 — The Android application id is `ph.qlegal.app`

**Recorded:** 2026-09-23 · **Ticket:** REL-1 (release lane) · **Status: built**

`WN-163` settled the id as `ph.qlegal.app`; `WN-164` moved it to `com.quanbyit.qlegal` on the
rule that the app id and the deep-link domain should agree. The Play listing was then created
under `ph.qlegal.app`, and the first internal-test upload (1.0.1+3) was accepted there on
2026-09-22, built with the existing `qlegalApplicationId` override so the code default did not
move ahead of a ruling. **The tech lead has ruled for `ph.qlegal.app`**, so the default now
matches the listing and no build needs the override.

**What changed:** the Android `applicationId` default only. `namespace` and the Kotlin package
stay `com.quanbyit.qlegal` (the manifest resolves `.MainActivity` against the namespace, not
the application id), iOS `PRODUCT_BUNDLE_IDENTIFIER` stays `com.quanbyit.qlegal` because the
ruling was about the Play listing and the iOS OAuth client is bound to that bundle id.

**What this costs, and who owns it:** Google sign-in on Android needs an Android OAuth client
registered for `ph.qlegal.app` plus each signing certificate's SHA-1 (the upload key and every
developer's debug key). Until that exists, Google sign-in fails on every Android build, store
or local. `WN-164`'s deep-link argument is not answered by this note: App Links for
`ph.qlegal.app` will need `assetlinks.json` served on whichever domain `WN-029` settles.

**This id is now permanent.** Play has accepted an upload under it.

## WN-258 — The Android application id returns to `com.quanbyit.qlegal`

**Recorded:** 2026-09-23 · **Ticket:** REL-1 (release lane), WIR-26 (Google sign-in) · **Status: built**

`WN-257`, recorded earlier the same day, set the Android `applicationId` to `ph.qlegal.app` on
the ground that the Play listing had been created under it and Play had accepted 1.0.1+3. **The
Client has instructed that it go back to `com.quanbyit.qlegal`**, and it has.

**Why the ruling moved.** WN-257 closed by naming its own unpaid cost: Google sign-in on Android
needs an Android OAuth client registered for the installed package name, and none existed for
`ph.qlegal.app`. The Client's Google Cloud console has since registered one — for
`com.quanbyit.qlegal`, with SHA-1 `05:51:4B:90:AB:6D:CA:0D:E5:62:CF:13:7A:13:1D:BD:43:3B:31:C0`.
Google matches that client against the package name the app is *installed* under, so there is no
code change, no dart-define and no manifest entry that lets a build installed as `ph.qlegal.app`
authenticate against it. Either the client is re-registered or the id moves. The Client chose the
id, so the id follows the credential.

That also re-aligns Android with iOS, whose OAuth client is bound to bundle id
`com.quanbyit.qlegal` (`ios/Runner/Info.plist`, `config/*.json` → `GOOGLE_IOS_CLIENT_ID`) and was
never in question.

**What this costs, stated before the decision and accepted.** An application id cannot be changed
on an existing Play listing. The listing under `ph.qlegal.app` is abandoned: a new listing is
created under `com.quanbyit.qlegal`, a fresh upload is required, and the internal testers holding
1.0.1+3 are stranded on a build that will never receive another update — they must uninstall and
install the new one. `WN-257`'s closing line, "this id is now permanent", was true about Play and
is superseded here only in the sense that the *listing* is being replaced rather than renamed.

**What changed:** the `applicationId` default in `apps/mobile/android/app/build.gradle.kts` only.
`namespace` was already `com.quanbyit.qlegal` and is untouched; the two now agree again, which is
a coincidence and not a constraint. iOS `PRODUCT_BUNDLE_IDENTIFIER` is unaffected.

**The SHA-1 on that client is a debug keystore, so this does not yet fix a store build.** It is
one developer's `~/.android/debug.keystore` fingerprint (`ben-7-google-oauth-request.md` §0b), and
a Play-installed app is signed with Google's app signing key, not that one. Sign-in will work on
that developer's local builds and fail on every Play install until a second Android client is
registered for `com.quanbyit.qlegal` with the SHA-1 from **Play Console → Test and release → Setup
→ App integrity → App signing key certificate**. A Google Cloud Android client is one package name
plus one fingerprint, so each additional signing certificate needs its own client, not another row.

**Owner actions:**

1. Create the Play listing under `com.quanbyit.qlegal` and update the `ANDROID_APPLICATION_ID`
   repository secret to match. The release lane passes it as `-PqlegalApplicationId`
   (`mobile-release.yml:166`), where it **overrides** the default this note changed — so CI keeps
   building `ph.qlegal.app` until the secret moves.
2. Register the Play App Signing SHA-1 as a second Android OAuth client, per the paragraph above.
3. `ben-7-google-oauth-request.md` §0b/§1b already state `com.quanbyit.qlegal` and are correct
   again as written; they remain silent on the Play App Signing fingerprint, which is item 2.
4. Deep links: `WN-164`'s argument that the id and the deep-link domain should agree is once more
   the live position, and `WN-029`'s domain question still gates `assetlinks.json`.

## WN-259 — The production API host is `quanbylegal.com`, and the internal test builds staging

**Recorded:** 2026-09-23 · **Ticket:** REL-1 (release lane), TS-08 · **Status: built**

`config/production.json` carried `https://qlegal.quanbyit.com/api`, the value `WN-166` recorded
as DevOps-confirmed. **That host no longer serves the API.** Every path under it answers `301` to
`https://quanbylegal.com/`, the marketing root:

```
https://qlegal.quanbyit.com/api/v1/health        -> 301 -> https://quanbylegal.com/
https://quanbylegal.com/api/v1/health            -> 200  {"status":"ok"}
https://quanbylegal.com/api/v1/auth/get-session  -> 200
```

So a production build had no backend at all. Dio follows the redirect and receives the web app's
HTML, which surfaces as a decode failure or a timeout — never as "the host moved". This is the
better explanation for the reported Google sign-in failure than the OAuth registration alone:
the id token is only an identity once the backend exchanges it for a session, and there was no
backend to ask. `WN-258`'s OAuth work remains necessary; it was not sufficient, and neither is
this on its own.

**What changed:** `API_BASE_URL` in `config/production.json` only. The `/api/v1` prefix the app
composes is unchanged and is exactly what the new host serves, confirmed against the Better Auth
session endpoint rather than the health check alone — a health route can outlive the app behind it.

**The internal test track builds staging, deliberately.** `stg-qlegal-docusign.quanbyit.com` is
live and is the environment the tester cohort is exercising, so a new script
`build:android:release:staging` produces the `.aab` from `config/staging.json`.
`build:android:release` stays pointed at production: redefining "release" to mean "staging" is how
a staging build reaches a store listing, and the two lanes are worth keeping visibly distinct.

This is safe because `APP_ENV` is narrow. It feeds the startup log line (`main.dart`) and the
`environment` field of an analytics record (`analytics_record.dart`); `AppConfig.isProduction` is
referenced nowhere in `lib/`. A staging-configured store build is therefore tagged `staging` in
analytics, which is what it is.

**Unverified and owner-owned:** whether `qlegal.quanbyit.com` is *meant* to redirect. If that
301 is a proxy misconfiguration rather than a migration, the fix belongs at DNS and this note
should be revisited — but an app pointed at a host that redirects its whole API is broken either
way, so the config moves now and does not wait on the answer.

**Owner actions:**

1. Confirm with DevOps whether `qlegal.quanbyit.com` was retired deliberately. `WN-166`'s table
   and `docs/ops/hyperverge-results-webhook.md` still name it for the HyperVerge production
   webhook — if that host stopped serving, the webhook has been failing too, silently.
2. `docker-compose.production.yml` still defaults `TLPE_CALLBACK_URL` to
   `https://qlegal.quanbyit.com/appointments`, which lands on the marketing root.
3. `android/.../network_security_config.xml` names `qlegal.ph` in its `domain-config` — a third
   domain, matching nothing shipped. Harmless today (the pin-set is commented out and the base
   config already denies cleartext everywhere) but it should name the real host when open item
   #21 delivers pins.
