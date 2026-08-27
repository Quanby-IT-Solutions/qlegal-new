# FND-3 — Assistive baseline

**Owner:** FND-3 · **Milestone:** M2
**TOR:** SF-09, SF-30..34, FR-GEN-08, DES-11 · **Consumer:** AC-A-05, AC-A-06, AC-A-12 (QA-2), DES-29 (FND-1)

The ticket's framing is the design: *"defaults and lint rules **before** any screen can ship
unlabelled controls."* Everything below is arranged so a screen ticket gets the behaviour by
default and would have to work to lose it.

---

## 1. The two-layer rule

A rule a screen ticket has to remember to invoke is the rule that is missing from the screen
that needed it. So there are two layers, neither of which anyone opts into.

**Layer 1 — the rendered check, folded into the harness.** `SnapshotHarness.verify` now runs
Flutter's labelling, focus-order and target guidelines on every screen it renders, at every
scale, unconditionally. This is the stronger layer: it sees what the user's screen reader
sees. A ticket would have to pass `checkAccessibility: false` to lose it, which shows up in
review. Proven by a negative test — a layout that is otherwise perfect fails on one missing
label.

**Layer 2 — `scripts/mobile/a11y-lint.mjs`.** Catches what a rendered check cannot: a widget
on a code path no test renders. A screen ticket writes an error state, an empty state and a
loading state; it usually snapshots one of them.

| Rule | Why it is a defect, not a preference |
|---|---|
| `Image` with neither `semanticLabel` nor `excludeFromSemantics` | DES-11 requires imagery to be *classified*; unclassified, it is announced as "image" with no way to know whether that is noise or lost information |
| `IconButton` without `tooltip` | The tooltip **is** the accessible label. Without it a screen reader says "button" and stops — SF-30's "no 'button, button' elements", literally |
| `GestureDetector`/`InkWell` with `onTap` and no `Semantics` in the file | A tappable region with no role and no label. File-level scope is deliberate: a wrapper two files away is a real pattern, and flagging it would make the rule noise |
| `SemanticsService.announce` | Deprecated and view-unaware; `QSemantics.announce` is the one place FND-3 can reason about |

The shared spine holds **zero** allowances, asserted by a test. The two violations the lint
found there on its first run — an unlabelled tappable `AppCard` and a dead `CustomSwitch` —
were fixed and deleted rather than baselined.

---

## 2. Motion (SF-31, DES-29)

`lib/core/a11y/motion_policy.dart`. **FND-1 owns the durations; FND-3 owns whether they run.**
`AppMotion` is tokens with no opinion about the user's OS settings; this is the opinion, and
components ask it rather than reading the tokens directly.

SF-31 says non-essential transitions must be "disabled **or replaced with fades**", and the
two halves of that sentence are different behaviours:

| `MotionKind` | Under Reduce Motion |
|---|---|
| `decorative` — entrances, parallax, autoplay | Removed outright, `Duration.zero` |
| `essential` — a step advancing, a destructive confirmation arriving | Kept as a brief cross-fade |

A destructive confirmation that appears with no transition at all reads as a glitch, which
is why essential motion keeps a duration. `QConfirmationDialog` moved from `showDialog` to
`showGeneralDialog` for exactly this: `showDialog`'s transition is fixed and cannot ask.

---

## 3. Feedback (SF-32)

`lib/core/a11y/feedback_service.dart`. SF-32 names three moments — capture taken, step
completed, error. A fourth, `selection`, covers the frequent light case (a step chosen, a
destination tapped) which would be intrusive at the weight the other three use.

**Both channels are checked against the user's toggles inside the service**, not at the call
site. There will be a lot of call sites, and one that forgets is a user who turned feedback
off and still feels the app.

Asserted at the platform channel rather than by inspection: four moments produce four
**distinct** haptic weights (a success and a failure that feel identical are worse than no
feedback), an error sounds the alert rather than the click, and with both toggles off **zero
platform calls** are made.

The toggles are `HapticEnabled` and `SoundEnabled`, persisted, defaulting to on. **SET-1
surfaces them** (FR-SET-03 is SET-1's row). ONB-9's liveness instructions must fire through
this service — SF-32 requires multi-modal delivery there to honour these settings, so
reaching for `HapticFeedback` directly would break the requirement quietly.

**A platform limit, recorded rather than papered over:** `SystemSoundType` offers only
`click` and `alert`. Mapping four moments onto two sounds is the most the OS gives without
bundling audio assets, and bundling them is a brand decision (DES-07) that has not been made.

---

## 4. Imagery (DES-11)

`QImageSemantics` is a **sealed type**, not an optional parameter:

```dart
const QImageSemantics.decorative()                       // hidden from the a11y layer
const QImageSemantics.informative('Turn your head slowly to the right')
```

An image with no classification does not compile, and "I forgot the `semanticLabel`" stops
looking like "this image is decorative" in a diff. The description must convey *what the
image tells the user* — "Turn your head slowly to the right", not "an owl turning its head".

---

## 5. Modals (SF-34)

`QModalScope`. Flutter's own barrier handles a tap outside and the system back gesture, but
neither is reachable by switch control or an external keyboard, and neither is announced.
The scope adds the two that are: a **labelled** barrier the screen reader can find and
activate, and Escape.

With the modal's own visible cancel action — which `QConfirmationDialog` requires and puts
first — that is **three independent exits**, of which at least one works for every input
method. Dismissal by any of them resolves `false`: the destructive path is never the default
outcome of leaving a dialog. A modal constructed without a dismissal label is refused.

---

## 6. Keyboard and switch control (SF-33)

Switch control and an external keyboard traverse the same order a screen reader reads in, so
the focus-order guideline is the check for all three. Activation is proven separately:
controls fire on **Tab + Enter** and on **Tab + Space**, which is what switch control sends.
A control reachable only by tap fails SF-33 for everyone who cannot tap.

SF-33's stated verification method is a manual test, and hardware sweeps remain QA-2's. What
is automated here is the part that regresses silently between audits.

---

## 7. Bold text and increased contrast (SF-09)

Two OS settings that change text metrics and were otherwise never exercised. The harness
renders every screen at 200% with each enabled, asserting no overflow and no truncation.

Bold text is the one that bites: it widens every glyph without changing the font size, so a
line that fitted at 200% can stop fitting with no scale change at all.

---

## 8. Test-case index (RTM column 9)

| ID | Test | Requirements |
|---|---|---|
| FND3-T01 | `snapshot_harness_test.dart` — an unlabelled control fails the folded-in check | SF-30, FR-GEN-08 |
| FND3-T02 | `snapshot_harness.dart` — labelling, focus order and targets on every screen, every scale | SF-30, SF-10, SF-11 |
| FND3-T03 | `semantics_defaults_test.dart` — focus order under keyboard traversal | SF-30, SF-33 |
| FND3-T04 | `semantics_defaults_test.dart` — a decorative image is hidden | DES-11 |
| FND3-T05 | `semantics_defaults_test.dart` — an informative image carries its description | DES-11 |
| FND3-T06 | `semantics_defaults_test.dart` — informative with an empty description is refused | DES-11 |
| FND3-T07 | `semantics_defaults_test.dart` — an announcement reaches the platform; empty is a no-op | FR-GEN-08 |
| FND3-T08 | `snapshot_harness.dart` — bold text and high contrast at 200% on every screen | SF-09 |
| FND3-T09 | `motion_policy_test.dart` — tokens unchanged with Reduce Motion off | DES-29 |
| FND3-T10 | `motion_policy_test.dart` — decorative motion removed outright | SF-31 |
| FND3-T11 | `motion_policy_test.dart` — essential motion becomes a brief fade, not nothing | SF-31 |
| FND3-T12 | `motion_policy_test.dart` — translation disallowed; curves collapse to linear | SF-31 |
| FND3-T13 | `motion_policy_test.dart` — `QMotion` always cross-fades and honours the setting | SF-31 |
| FND3-T14 | `feedback_service_test.dart` — four moments, four distinct haptic weights | SF-32 |
| FND3-T15 | `feedback_service_test.dart` — an error sounds the alert, not the click | SF-32 |
| FND3-T16 | `feedback_service_test.dart` — both toggles off, zero platform calls | SF-32 |
| FND3-T17 | `feedback_service_test.dart` — toggles persist independently; clearing restores defaults | SF-32, FR-SET-03 (consumer) |
| FND3-T18 | `semantics_defaults_test.dart` — activation by Tab+Enter and Tab+Space | SF-33 |
| FND3-T19 | `semantics_defaults_test.dart` — three exits; dismissal never confirms; unlabelled modal refused | SF-34 |
| FND3-T20 | `string-lint.test.mjs` — the SF-30 source lint and its negative cases | SF-30, DES-11 |
