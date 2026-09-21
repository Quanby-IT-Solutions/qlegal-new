# FND-2 — Text scaling and the snapshot harness

**Owner:** FND-2 · **Milestone:** M2
**TOR:** SF-02, SF-03; FR-SET-01 (consumer), SF-13 (consumer), AC-A-01 (consumer), DES-20 (consumer)

Two things, and the second is why FND-2 sits at build-order #3: a text-scaling engine, and
**the acceptance tool every screen ticket runs before merge**. FND-2's technical note is
explicit — *"Build the snapshot harness first — it becomes the acceptance tool every screen
ticket runs before merge, and QA-1 reuses it to generate the conformance pack."*

---

## 1. Using the harness — what a screen ticket writes

```dart
testWidgets('ONB-1 survives every scale', (WidgetTester tester) async {
  await SnapshotHarness.verify(
    tester,
    name: 'onb-1/welcome',
    builder: (BuildContext context) => const WelcomeScreen(),
  );
});
```

That one call gives four font scales, four independent layout assertions, and a PNG per
contractual scale in the evidence pack. Add the AC-A-13 ride-along with a second call:

```dart
await SnapshotHarness.verifyPseudoLocalised(
  tester,
  name: 'onb-1/welcome',
  builder: (BuildContext context) => const WelcomeScreen(),
);
```

There is no second rig. DOMAIN-MODEL: *"One capture path, no second harness."* FND-1's and
LOC-1's three-scale tests were migrated onto this one when it landed, so the rule is a
property of the code rather than a note in a comment.

---

## 2. What it checks, and why each earns its place

| Check | Catches | Negative proof |
|---|---|---|
| No layout exception | `RenderFlex` overflow — clipping, the SF-03 headline | A row of unflexible text |
| No `didExceedMaxLines` | Ellipsised text, which raises nothing at all | A `maxLines: 1` line with `TextOverflow.ellipsis` |
| No control disappears | SF-03's "no **unreachable** control" | A button clipped out of the tree by an ancestor as the text grows |
| Content grows with scale | **A fixed-height text container** (DES-20) | A `SizedBox(height: 40)` around a `ClipRect` |

**Every one has a negative proof.** A harness that has never failed is not known to
measure anything, and this one is the gate fifteen screen tickets will rely on.

Two of the four are worth expanding on.

**"No control disappears" distinguishes scrolled from vanished.** A control pushed below
the fold is marked hidden in the semantics tree but is still *in* it — that is exactly the
"reflow and scroll rather than shrink text" SF-03 asks for. A control clipped out by an
ancestor leaves the tree entirely. Counting nodes including off-screen ones is what tells
the two apart; counting only visible ones would fail every screen that scrolls.

**"Content grows with scale" is DES-20 made measurable.** DES-20 prohibits fixed-height
text containers. The DES-12 lint can flag a literal `SizedBox(height: 48)` in source, but
not a height arriving from a constant, a theme or a parent's constraint. Content whose
height is identical at 100% and 200% is content whose height does not come from its text —
a fixed container, or clipped text. Both are defects, and neither raises anything.

**One check was removed rather than kept for appearances.** An earlier draft compared the
rendered width against the viewport. The capture boundary is always constrained to the
viewport, so it could not fail; content that genuinely cannot fit across the page raises an
overflow and is caught by the first check anyway. A check that cannot fail reads as
coverage, which is worse than no check.

---

## 3. Scales

| Scale | Why |
|---|---|
| 100% | AC-A-01 |
| 150% | AC-A-01 |
| 200% | AC-A-01, SF-03's contractual level |
| **310%** | Guard rail. Checked, not captured. |

SF-03 fixes 200% as the level every screen must **survive**, not a ceiling the app imposes.
iOS "Larger Accessibility Sizes" reach roughly 310%, and clamping there would take
accessibility away from exactly the users who need it most. So `AppTextScale.applyTo` does
not clamp, and the harness checks 310% on every screen — the decision to pass through is
evidenced rather than optimistic. The FND-1 component library was measured at 310% before
the decision was taken: zero overflow, zero truncation.

---

## 4. The engine (SF-02)

`lib/core/text_scale/`

| File | Purpose |
|---|---|
| `app_text_scale.dart` | Five steps — 100 / 125 / 150 / 175 / 200% — and the composition rule |
| `text_scale_provider.dart` | The controller; persists before it updates state |
| `text_scale_scope.dart` | Applies the scaler by overriding `MediaQuery` at the app root |
| `text_scale_control.dart` | `QTextSizeControl` — the widget **SET-1 mounts** |

**Five steps, not four.** SF-02's minimum is four. The jump from 100% straight to 133% is
the one a senior user is most likely to want and least likely to find comfortable in a
single move, and an extra step costs nothing when the type scale is a multiplier.

**The in-app step is a floor, never a reduction.** A user who has raised iOS Dynamic Type
has already told the system they need larger text; an app that renders smaller because its
own control says "Normal" has overridden an accessibility decision it did not make. The
effective scale is `max(os, step)` — and the two never multiply, so OS 200% with in-app
200% is 200%, not 400%.

**Applied by overriding `MediaQuery`, not by scaling the type scale.** Multiplying the font
sizes in `AppTypeScale` would produce the same glyphs and nothing else. `MediaQuery`'s
scaler is what Flutter's own widgets, the semantics layer and every `Text` created by a
package read, so overriding it means a third-party widget scales too.

**Why a list of five rows rather than a slider.** A slider is a drag-only interaction,
which SF-14 prohibits for an essential function, and it gives no way to announce "Larger,
150 percent, 3 of 5". A slider's tick labels are also the first thing to truncate at 200% —
inside the very control that sets 200%.

The control's nine strings are Settings copy and are pending DSG-1 confirmation — see
`written-notes.md` **WN-015**. Every one is a required parameter, so SET-1 re-points them
without touching the control.

---

## 5. SF-13 — the primary action and the keyboard

`lib/shared/widgets/q_form_layout.dart`. **ONB-4 owns the SF-13 RTM row**; FND-2 supplies
the layout that makes the rule satisfiable at 200%, so no screen solves it twice.

Content scrolls; the action does not. Placing the action at the end of a scroll view is the
common shape and the one that fails at 200% — the user must know to scroll for a control
they cannot see. Here it is pinned below the scroll view with `viewInsets.bottom` added as
padding, so it rides up with the keyboard instead of behind it. The negative test
demonstrates the failure the layout prevents.

---

## 6. Evidence

`apps/mobile/build/evidence/<ticket>/<screen>@<scale>.png`, uploaded by `mobile-ci.yml`.

`pnpm --filter @repo/mobile gate:evidence` asserts the pack exists, that **every screen has
all three contractual scales**, and that no image predates the last change under `lib/`.
`SnapshotHarness.verify(capture: false)` is a legitimate option — the LOC-1 catalogue
gallery uses it, because a PNG tens of thousands of pixels tall is evidence nobody opens —
and it is one keystroke from becoming the default everywhere. This gate is what stops the
pack quietly emptying while every test still passes.

---

## 7. Test-case index (RTM column 9)

| ID | Test | Requirements |
|---|---|---|
| FND2-T01 | `text_scale_engine_test.dart` — at least four steps, reaching 200% | SF-02 |
| FND2-T02 | `text_scale_engine_test.dart` — steps ascend, no duplicates | SF-02 |
| FND2-T03 | `text_scale_engine_test.dart` — no step renders below the device default | SF-01, SF-02 |
| FND2-T04 | `text_scale_engine_test.dart` — keys round-trip; unknown keys rejected | SF-02 |
| FND2-T05 | `text_scale_engine_test.dart` — the step raises the OS scale | SF-02, SF-03 |
| FND2-T06 | `text_scale_engine_test.dart` — the step never lowers the OS scale | SF-03 |
| FND2-T07 | `text_scale_engine_test.dart` — beyond 200% passes through unclamped | SF-03 |
| FND2-T08 | `text_scale_engine_test.dart` — the two never multiply | SF-03 |
| FND2-T09 | `text_scale_engine_test.dart` — a choice applies and persists | SF-02 |
| FND2-T10 | `text_scale_engine_test.dart` — a stored step survives relaunch; an unknown one does not break it | SF-02 |
| FND2-T11 | `text_scale_engine_test.dart` — a change rebuilds every text in the next frame | SF-02 |
| FND2-T12 | `text_scale_control_test.dart` — five labelled steps, preview grows, selection announced with position and percentage, marks not colour alone, SF-10/SF-11 at every scale | SF-02, SF-07, SF-10, SF-11, SF-30 |
| FND2-T13 | `snapshot_harness_test.dart` — a well-behaved screen passes every scale and the pseudo-locale | SF-03, AC-A-13 |
| FND2-T14 | `snapshot_harness_test.dart` — a fixed-height text container fails | DES-20 |
| FND2-T15 | `snapshot_harness_test.dart` — truncated text fails | SF-03 |
| FND2-T16 | `snapshot_harness_test.dart` — an overflowing row fails | SF-03 |
| FND2-T17 | `snapshot_harness_test.dart` — a control that vanishes as the text grows fails | SF-03 |
| FND2-T18 | `q_form_layout_test.dart` — the primary action stays on screen at every scale with the keyboard open | SF-13 (consumer) |
| FND2-T19 | `q_form_layout_test.dart` — the negative branch: an ordinary column puts it behind the keyboard | SF-13 (consumer) |
| FND2-T20 | `string-lint.test.mjs` — the AC-A-01 evidence gate, incl. missing-scale, stale and empty packs | AC-A-01 (consumer) |
