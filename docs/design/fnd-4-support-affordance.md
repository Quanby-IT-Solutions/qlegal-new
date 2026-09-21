# FND-4 — Persistent support affordance

**Owner:** FND-4 · **Milestone:** M2
**TOR:** SF-27..29, FR-SUP-01..03, FR-SUP-06, FR-GEN-03, AC-F-06, OBJ-08, INT-09
**Screen:** `11-help-support.png` — **Annex A, approved (binding)**

The ticket's framing is the design: *"Bolting it on per-screen guarantees gaps."* SF-27 makes
one-tap human help a **100%-of-screens** acceptance criterion audited by inventory, and the only
way to pass an inventory audit reliably is to make coverage a property of where one thing is
mounted rather than of what thirty screens remembered.

---

## 1. One wrapper, above the Navigator

`SupportScope` is mounted in `MaterialApp.builder`, wrapping the router's output.

That position is load-bearing, and it took a defect to find the right one. The first attempt
pushed the sheet with `showGeneralDialog` — but `MaterialApp.builder`'s context sits *above* the
Navigator and has none to push onto, so the sheet silently never opened. The sheet is now
rendered inside the scope's own `Stack`, which is also the stronger reading of FR-SUP-01: a
route can be covered by the next route, and a stack entry above the Navigator cannot.

| Requirement | How the placement satisfies it |
|---|---|
| SF-27 — every screen | Every route is `builder`'s child |
| FR-SUP-01 — "including modal and full-screen states" | The scope paints above every route; proven with a dialog open |
| SF-28 — not behind a menu, gesture or scroll | Outside the scrollable; its position is asserted unchanged after scrolling a 40-row list |
| FR-SUP-06 — in the accessibility focus order | `labeledTapTargetGuideline` green |

**Per-screen help buttons are prohibited**, and the audit enforces it: a screen referencing the
affordance fails the build. A screen with its own button looks covered in a screenshot and
disappears the moment that screen changes.

---

## 2. The audit (AC-F-06)

`scripts/mobile/support-coverage.mjs` → `build/evidence/fnd-4/support-coverage.md`.

FND-4's technical note: *"the audit then verifies, not enforces"*. So it checks the two things
that would make coverage silently false while every screen still compiles:

1. **The wrapper is still mounted** in `MaterialApp.builder`. If it stops being, coverage is zero
   and nothing else notices.
2. **No screen has grown its own affordance.**

Then it enumerates every route with its evidence. `EXEMPT_ROUTES` is empty **on purpose** — SF-27
names camera capture, liveness and the video session *as* screens that must carry it, so an entry
there needs a written DES-04 exemption rather than a code change.

**On the registry.** FR-NAV-07's published route registry belongs to **NAV-1**, a Wave-2 ticket
that has not been built. The audit reads `AppRoutes` today, which is the honest interim source: it
enumerates what exists rather than implying a registry that does not. When NAV-1 publishes, the
script re-points and the table grows with no change to the affordance — which is the point of
mounting it above the Navigator.

---

## 3. Chat, and the vendor that has not been chosen

`SupportChatOpener` is a typedef. INT-09's vendor is open item **#5** and the ticket puts selection
out of scope, so selecting one is a single injection point and no screen changes — the pattern
`open-items.md` already records for OBS-1.

**FR-SUP-03's requirement is the last clause:** context is attached "**so the user is not asked to
explain where they are**". A senior user who is stuck and then asked "which screen are you on?" is
a user who gives up. The route is reported by a `NavigatorObserver`, not by each screen — a screen
that forgets is a support conversation that starts with that question.

The payload carries route, step, an opaque account reference and the failure count. **No personal
data**: SEC-09's reasoning applies to a payload leaving for a third-party vendor, and there is no
field for a name or an email to be put in.

---

## 4. Call, with open item #9 unanswered

The number and hours are Client-owned and `[TO BE CONFIRMED]`. They are **build-time
configuration** (`SUPPORT_HOTLINE`, `SUPPORT_HOURS`, injected per TS-08) and are **empty**. A test
asserts the shipped configuration contains no number, so inventing one fails the build.

Held as configuration rather than as a catalogue string because NFR-OFF-04 requires the number to
be **dialable offline** — it has to be compiled into the binary, not fetched at the point of need.
That is also exactly why `open-items.md` #9 warns a late change costs a release: the build-time
injection removes the *code* cost, not the *release* cost.

While it is empty, the Call card **stays and explains**. It does not disappear — a channel that
vanishes leaves the user wondering whether they missed it — and it does not dial nothing, which
fails at the moment the user most needed it. Chat is still one tap away (SF-26).

Everything behind #9 is built and tested against a fixture: `(02) 8888 1234` dials
`tel:0288881234`, hours render beside the number, and the number stays dialable offline because
`tel:` needs no network.

---

## 5. Proactive help (SF-29)

Counted **per step, not per session**. SF-29 says "the **same** step twice": failing ID capture
once and liveness once is two different problems, and offering help then is noise that trains the
user to dismiss the offer that matters. Success clears the count; so does navigating away, or a
user who failed twice would be chased for the rest of the session.

The banner is a live region, so it is announced rather than only appearing, and it is dismissible —
proactive help that cannot be waved away is an obstacle, not an offer.

---

## 6. The conflict this ticket could not resolve

**Annex A screens 1–10 show no support affordance at all**, while SF-27 requires one on every
screen and SF-28 forbids hiding it behind a menu, gesture or scroll. Screen 11 defines the approved
*treatment*, which is reproduced verbatim; what the annex does not define is the persistent *entry
point* on the screens that must carry it.

Something had to be drawn, so a labelled pill was — and the placement is submitted for DSG-1
decision as **WN-017**, with three options and a recommendation. The treatment behind it is
approved and is not in question.

---

## 7. Test-case index (RTM column 9)

| ID | Test | Requirements |
|---|---|---|
| FND4-T01 | `support_scope_test.dart` — renders on an ordinary screen | SF-27, FR-GEN-03 |
| FND4-T02 | `support_scope_test.dart` — SF-10 targets, labelled, in the focus order | SF-28, FR-SUP-06 |
| FND4-T03 | `support_scope_test.dart` — position unchanged after scrolling a long list | SF-28 |
| FND4-T04 | `support_scope_test.dart` — still present with a modal open | FR-SUP-01 |
| FND4-T05 | `support_contact_test.dart` — the shipped configuration has no number | open item #9 |
| FND4-T06 | `support_contact_test.dart` — an unconfigured hotline produces no dial intent | FR-SUP-02 |
| FND4-T07 | `support_contact_test.dart` — the display form dials correctly | FR-SUP-02 |
| FND4-T08 | `support_scope_test.dart` — unconfigured: it explains, chat remains | FR-SUP-02, SF-26 |
| FND4-T09 | `support_scope_test.dart` — configured: tel: intent, hours shown, dialable offline | FR-SUP-02, NFR-OFF-04 |
| FND4-T10..T15 | `support_context_test.dart` — SF-29 counting, both branches | SF-29 |
| FND4-T16..T19 | `support_context_test.dart` / `support_scope_test.dart` — context attached, no personal data | FR-SUP-03, INT-09 |
| FND4-T20 | `string-lint.test.mjs` — the AC-F-06 audit and its negative cases | AC-F-06, SF-27 |
