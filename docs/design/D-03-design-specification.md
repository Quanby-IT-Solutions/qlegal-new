# D-03 — Design Specification and Component Library

**Deliverable:** D-03 · **Owner:** FND-1 · **Milestone:** M1
**TOR:** DES-05, DES-10, DES-12..30; FR-GEN-04, FR-GEN-06, FR-GEN-11; SF-01, SF-04..06, SF-08, SF-10, SF-11, SF-14, SF-21, SF-24; TS-01
**Status:** Issued with the FND-1 build. Superseded only by Change Request (Sec. 10.4).

DES-05 requires "a Design Specification and Component Library documenting every token, component,
state and layout rule derived from Annex A and Annex A-2". This is that document. It describes what
was built, why each value is what it is, and where the automated check lives that keeps it true —
because a specification nothing verifies drifts from the code within one sprint.

> **What this document is not.** It does not approve anything. Every value marked *proposed* below
> is submitted for the Client's written decision (DES-13, DES-14) and is provisional until answered.
> Nothing here resolves an Annex E open item.

---

## 1. Where it lives

| Concern | File |
|---|---|
| Brand palette, semantic proposals, gradients, usage constraints | `apps/mobile/lib/core/theme/app_colors.dart` |
| Type scale | `apps/mobile/lib/core/theme/app_typography.dart` |
| Spacing, radii, sizing, elevation, motion, layout | `apps/mobile/lib/core/theme/app_tokens.dart` |
| `ThemeData` assembly and component themes | `apps/mobile/lib/core/theme/app_theme.dart` |
| Semantic colours Material has no slot for | `apps/mobile/lib/core/theme/app_theme_extensions.dart` |
| WCAG arithmetic and the pairing register | `apps/mobile/lib/core/theme/contrast.dart` |
| Component library | `apps/mobile/lib/shared/widgets/q_*.dart`, exported by `widgets.dart` |
| Component gallery (review surface **and** measurement fixture) | `apps/mobile/test/support/component_gallery.dart` |
| FR-GEN-11 measurement | `apps/mobile/test/support/target_measurement.dart` |
| DES-12 lint | `scripts/mobile/design-token-gate.mjs` (`pnpm --filter @repo/mobile gate:design`) |

**The rule that makes DES-12 enforceable:** `lib/core/theme/` is the only directory permitted to
contain a colour literal, and the gate fails the build on any `Color(0x…)` or `Colors.<named>`
outside it. `Colors.transparent` is exempt — it selects no ink, so it is neither a colour choice nor
a contrast pairing.

---

## 2. Colour tokens (DES-12)

The six brand values are fixed by the TOR and are **not** sampled from the Annex sheets: those are
lossy renders whose pixels differ from the specified values by several points, and DES-14 forbids
altering a brand colour to solve a downstream problem.

| Token | Value | Role |
|---|---|---|
| `royalPurple` | `#4A0173` | Primary actions, links, active states, brand mark (DES-28) |
| `deepPurple` | `#2C0D46` | Dark surfaces, hero card, data-security banner; also the ink colour for headings and body copy |
| `magenta` | `#B90173` | Accent |
| `pink` | `#E0219E` | Accent — **restricted to large text and non-text use**, see §5 |
| `lavender` | `#F4F0F8` | Page background |
| `lavenderTint` | `#F9F4FC` | Alternate/section background, icon wells |
| `white` | `#FFFFFF` | Card surfaces |

**Body ink is a brand token, not a new neutral.** Headings and body copy render in `deepPurple`
(16.76:1 on white) rather than an invented near-black, which keeps the palette at six values and
avoids a DES-13 extension for the most common colour in the app.

### Gradients (DES-15)

| Token | Direction | Stops |
|---|---|---|
| `AppGradients.brand` | left → right | `royalPurple` 0.0 · `magenta` 0.6 · `pink` 1.0 |
| `AppGradients.heroSurface` | top-left → bottom-right | `deepPurple` 0.0 · `royalPurple` 1.0 |

Direction, stops and colours are asserted in `app_colors_test.dart`, so a gradient cannot be
re-pointed by a later edit without failing the build.

---

## 3. Type scale (DES-17)

Typeface: **platform default.** DES-16's licensed family is Annex E open item **#12** and FND-1's
ticket puts that decision explicitly out of scope, so no family is named. `AppTypeScale.fontFamily`
is the single swap point; `AppTheme.light(fontFamily: …)` exists so the swap has a tested path and so
the evidence pack can be rendered in a real named font.

| Role | Size | Weight | Line height | Letter spacing | Use |
|---|---|---|---|---|---|
| `display` | 32 | 700 | 1.25 | −0.5 | A screen whose whole purpose is one statement |
| `headingLarge` | 28 | 700 | 1.30 | −0.25 | Screen title |
| `headingMedium` | 24 | 700 | 1.35 | −0.15 | Section heading |
| `headingSmall` | 20 | 600 | 1.40 | 0 | Card or group heading |
| `title` | 18 | 600 | 1.40 | 0 | List-row title |
| `bodyLarge` | 18 | 400 | 1.50 | 0 | **Primary reading line** |
| `bodyMedium` | 16 | 400 | 1.50 | 0 | Supporting copy — the SF-01 floor |
| `labelLarge` | 18 | 600 | 1.35 | 0.1 | Button label |
| `labelMedium` | 16 | 600 | 1.35 | 0.1 | Field label |
| `labelSmall` | 14 | 600 | 1.35 | 0.2 | Navigation label; smallest label permitted |
| `caption` | 14 | 400 | 1.45 | 0.1 | Helper text, timestamps, the below-field error slot |

Constraints, each asserted in `app_typography_test.dart` rather than trusted to review:

* **SF-01** — body is 16–18; nothing in the scale is below 14.
* **SF-05** — body line height ≥ 1.4 (both body roles use 1.5); nothing below 1.2.
* **DES-19** — no weight below 400.
* **DES-20** — `height` is a multiple of `fontSize`, never a pixel box, and no component gives a text
  container a fixed height. `TextScaler` multiplies the scale, which is what makes 200% work without
  a second set of styles.
* **DES-18** — body copy is left-aligned; justification is never set.

**Component themes read their text styles from the `TextTheme`,** not from `AppTypeScale` directly.
A component theme that reached past the `TextTheme` would keep the scale and lose the family — which
is exactly the defect that made half the first evidence pack render in the placeholder font.

---

## 4. Spacing, sizing and motion

**Grid (DES-23).** 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48. The base unit is 4; every step used for
rhythm *between* elements is a multiple of 8. **20 is the single half-step**, used only as a padding
inset inside a card and never as the gap between two controls, where SF-11 governs. The exception is
asserted in `app_tokens_test.dart` so it stays the only one.

**Radii (DES-21).** 8 chips · 12 inputs · 16 cards · 20 hero surfaces and sheets · 28 buttons.

**Sizing (FR-GEN-11).**

| Token | Value | Requirement |
|---|---|---|
| `minTouchTarget` | 48 | SF-10. One number for both platforms, set to the larger: 44 meets iOS and fails Android. |
| `minNeighbourSpacing` | 8 | SF-11 |
| `destructiveNeighbourSpacing` | 16 | SF-11's stricter clause |
| `controlHeight` | 56 | Above the floor, so a two-line label at 200% is not capped by the control |
| `signaturePadMinHeight` | 200 | FR-VID-06 / FR-SGN-04 — "large" |

**Motion (DES-29).** 150 / 200 / 300 ms, within the recommended range. FND-1 owns the durations;
**FND-3 owns the Reduce Motion policy** and components route the honour-Reduce-Motion decision
through it rather than each querying `MediaQuery.disableAnimations`.

**Layout (DES-22).** Single column throughout, 24 dp page gutter, content capped at 560 so the app
stays one readable column on a tablet.

---

## 5. Contrast (SF-06, DES-14)

The full report is generated on every test run: **`docs/design/evidence/fnd-1-contrast-report.md`**.
Every pairing the library renders is registered in `contrast.dart` and asserted, so a token change
that breaks a pairing fails the build instead of surfacing at the QA-2 accessibility gate.

**The conflict WN-005 predicted, measured.**

| Colour | Finding | Resolution |
|---|---|---|
| Pink `#E0219E` | 4.30:1 on white, 3.82:1 on lavender — below the 4.5:1 normal-text threshold, above the 3:1 large-text and non-text threshold | **Restricted, not altered** (DES-14). Pink carries large text, the terminal gradient stop and non-text accents only. `AppColorUse.pink` encodes the restriction and a test asserts no registered pairing puts normal text on pink. |
| Magenta `#B90173` | 5.63:1 on lavender at worst — clears normal text everywhere | No restriction needed. WN-005's "marginal" flag is closed. |

### Semantic tokens — proposed under DES-13, not approved

DES-13 forbids extending the palette without written Client approval. These are **proposals**,
submitted as `WN-007`, chosen to clear AA against all three light surfaces rather than for
appearance. They live in one class so that an answer changing any of them is a single-file edit.

| Token | Value | On white | Purpose |
|---|---|---|---|
| `success` | `#0F7A3D` | 5.42:1 | Completed and verified states |
| `successContainer` | `#E6F4EC` | — | Surface behind success content |
| `error` | `#B3261E` | 6.54:1 | Below-field error slot; destructive actions |
| `errorContainer` | `#FBEAE9` | — | Surface behind error content |
| `warning` | `#8A5A00` | 5.93:1 | Attention that is not failure |
| `warningContainer` | `#FBF1DF` | — | Surface behind warning content |
| `inkMuted` | `#5B4A69` | 7.99:1 | Secondary body copy |
| `disabledForeground` | `#6B6472` | 5.69:1 | Disabled control label (SF-08 needs ≥ 3:1) |
| `disabledSurface` | `#EDEAF1` | — | Disabled control surface |
| `borderStrong` | `#6B5A79` | 6.24:1 | Borders that carry meaning (SF-06 needs ≥ 3:1) |
| `borderSubtle` | `#E4DCEC` | 1.33:1 | **Decorative hairlines only.** Below 3:1 by design: SF-06 applies to *meaningful* elements, and nothing is conveyed by this line alone. |

### Dark appearance — checked, not shipped

Annex A and Annex A-2 are light-only and binding under DES-01; DES-30 requires delivery in light "and
**any approved** dark appearance", and none is approved. Annex E open item **#11** (dark-mode scope)
is unanswered. The app is therefore pinned to light (`darkAppearanceEnabled = false`, `WN-008`), and
the dark token set exists solely to satisfy the legibility check `open-items.md` records that FND-1
owes either way. All ten dark pairings pass; the report lists them separately so nobody mistakes them
for contractual scope.

---

## 6. Component library

Every user-visible string is a **required parameter**. No component defaults copy, so LOC-1 lands
into a surface with zero embedded strings to retrofit (NFR-LOC-01).

| Component | Requirements | Notes |
|---|---|---|
| `QButton` (primary / secondary / tertiary / destructive) | DES-28, SF-08, SF-10, SF-24, SF-30 | Full width by default. Disabled requires `disabledReason`, rendered as live text beneath the control — never a tooltip, which touch cannot reach. A busy button requires `loadingLabel`. A destructive label that is "OK", "Yes", "Confirm", "Continue", "Submit" or "Done" is refused by assertion. |
| `QCard` (surface / tinted / hero) | DES-21 | A tappable card requires `semanticLabel` and announces as one control instead of four fragments. |
| `QOptionTile` | SF-03, SF-10, SF-12 | **Reflows** past 1.3× text scale: the trailing badge moves below the text instead of competing for the same row. |
| `QStepProgressBar` | DES-15, DES-24, SF-20, SF-30 | Gradient fill on a real track colour, so filled and unfilled remain distinguishable in greyscale. Always announces "Step 3 of 10" as its accessible value; draws it by default (see `WN-009`). |
| `QCheckmarkList` | DES-25, SF-07 | Three states, three **different icon shapes**. |
| `QTextField` | FR-GEN-05, SF-07, SF-08, SF-30 | Persistent label, never a placeholder standing in for one. Below-field error slot pairs an icon with the message and is a live region, so the error is announced and not merely drawn. Helper text gives way to the error rather than competing with it. |
| `QGuidanceSlot` | DES-10, DES-11, DES-26 | **Bundles no Qee artwork** — the approved asset set is open item #13 and DES-10 forbids drawing a stand-in. The mascot is caller-supplied and the slot renders correctly without one. `isMascotDecorative` is FND-3's hook for the DES-11 decision. |
| `QStatusBadge` | SF-07 | Five tones, five distinct icons; greyscale evidence attached. |
| `QBackControl` | FR-GEN-04, SF-21 | Large, labelled, announced even when the label is not drawn. **No default `Navigator.pop`** — a control that popped by itself would discard whatever the screen had not yet persisted, and SF-21's no-data-loss clause is the screen's to honour. |
| `QConfirmationDialog` | FR-GEN-06, SF-24, SF-11 | Names the object, states the consequence, safe option **first**, destructive verb labelled, 16 dp between the two. Buttons are laid out vertically by the component rather than by Material's `actions`, which wraps unpredictably at 200% — exactly where a mis-tap between "keep" and "delete" would happen. Dismissing the dialog resolves `false`. |
| `QSignaturePad` | FR-VID-06, FR-SGN-04, SF-14 | **Built once here**; VID-2 and SGN-1 consume it and neither builds its own. Large, clearable, no attempt counter anywhere in the file, and `onConfirmed` fires only from the explicit confirm action. `tapAlternative` is required — see `WN-011`. |
| `QNavBar` | FR-NAV-02, DES-27, SF-03, SF-07, SF-11 | Destinations are **data**; see `WN-010` and `WN-012`. |
| `QTapTarget` / `QTapEquivalent` | SF-10, SF-14 | Internal primitives every interactive component routes through. |

---

## 7. How the rules are verified

| Rule | Check | Where |
|---|---|---|
| DES-12 — no literal colours or sizes | `pnpm --filter @repo/mobile gate:design` | `scripts/mobile/design-token-gate.mjs` |
| DES-14 / SF-06 — contrast | Every registered pairing asserted; report regenerated | `test/core/theme/contrast_report_test.dart` |
| DES-15 — gradient direction and stops | Asserted | `test/core/theme/app_colors_test.dart` |
| DES-17..20, SF-01, SF-05 — type scale | Asserted per role | `test/core/theme/app_typography_test.dart` |
| SF-10 — targets ≥ 44 pt / 48 dp | `androidTapTargetGuideline` **and** `iOSTapTargetGuideline`, every gallery section, all three scales | `test/core/design/fr_gen_11_measurement_test.dart` |
| SF-11 — neighbour spacing | `minimumNeighbourSpacingGuideline`, plus the 16 dp destructive variant | `test/support/target_measurement.dart` |
| SF-14 — gesture tap equivalent | Required constructor argument, plus a test that taps it and asserts it acts | `fr_gen_11_measurement_test.dart` |
| SF-30 — every control labelled | `labeledTapTargetGuideline` | `fr_gen_11_measurement_test.dart` |
| DES-28 — one primary per screen | `singlePrimaryActionGuideline` | `test/support/target_measurement.dart` |
| SF-03 / AC-A-01 — 100/150/200% | No layout exception, no `didExceedMaxLines`, no horizontal page scroll; PNGs captured | `test/core/design/three_scale_evidence_test.dart` |
| SF-07 / AC-A-03 — greyscale | Zero-saturation render of every section, captured | same file |

**Every guideline also has a negative proof.** A measurement that has never failed is not known to
measure anything, so each is run against a layout built to violate it and asserted to fail: an
undersized target, two flush buttons, a 12 dp gap against the 16 dp destructive rule, two primary
actions, an unlabelled control.

**A note on the test font.** `flutter test` renders text in a placeholder font whose every glyph is a
filled square of the font size — *wider* than any real glyph. That makes the measurement
conservative, which is the right direction, and makes screenshots useless. The evidence pack
therefore loads Roboto from the pinned Flutter SDK (`.flutter-version`, cloned identically in CI) so
the captured images are legible and reproducible.

### Test-case index (RTM column 9)

Annex C requires a test-case ID per row. These are those IDs; each resolves to a named group or test.

| ID | Test | Requirements |
|---|---|---|
| FND1-T01 | `app_colors_test.dart` — brand palette holds the approved values | DES-12 |
| FND1-T02 | `app_colors_test.dart` — gradient direction, stops and colours | DES-15 |
| FND1-T03 | `app_typography_test.dart` — every role defines all four properties | DES-17 |
| FND1-T04 | `app_typography_test.dart` — body 16–18, nothing below 14 | SF-01 |
| FND1-T05 | `app_typography_test.dart` — body line height ≥ 1.4 | SF-05 |
| FND1-T06 | `app_typography_test.dart` — no weight below 400 | DES-19 |
| FND1-T07 | `app_typography_test.dart` — multiplier line heights, scaling | DES-20 |
| FND1-T08 | `app_typography_test.dart` — no typeface assumed | DES-16, open item #12 |
| FND1-T09 | `contrast_report_test.dart` — every light pairing meets its threshold | SF-06, DES-13, DES-14 |
| FND1-T10 | `contrast_report_test.dart` — every dark pairing meets its threshold | DES-30, NFR-LOC-04, open item #11 |
| FND1-T11 | `contrast_report_test.dart` — pink restricted, not altered | DES-14 |
| FND1-T12 | `contrast_report_test.dart` — disabled controls stay legible | SF-08 |
| FND1-T13 | `app_theme_test.dart` — theme assembled from tokens | DES-28 |
| FND1-T14 | `app_tokens_test.dart` — grid, radii, shadow, motion, layout | DES-21, DES-22, DES-23, DES-29 |
| FND1-T15 | `fr_gen_11_measurement_test.dart` — SF-10, 9 sections × 3 scales, both platform floors | SF-10 |
| FND1-T16 | `fr_gen_11_measurement_test.dart` — SF-11 neighbour spacing | SF-11 |
| FND1-T17 | `fr_gen_11_measurement_test.dart` — 16 dp around a destructive action | SF-11 |
| FND1-T18 | `fr_gen_11_measurement_test.dart` — every control labelled | SF-30 |
| FND1-T19 | `fr_gen_11_measurement_test.dart` — one primary action per screen | DES-28 |
| FND1-T20 | `fr_gen_11_measurement_test.dart` — the tap equivalent exists and acts | SF-14, AC-A-12 |
| FND1-T21 | `fr_gen_11_measurement_test.dart` — negative proofs for each guideline | FR-GEN-11 |
| FND1-T22 | `three_scale_evidence_test.dart` — 100/150/200%, zero truncation | SF-03, DES-18, DES-20, AC-A-01 |
| FND1-T23 | `three_scale_evidence_test.dart` — greyscale render | SF-07, AC-A-03 |
| FND1-T24 | `q_confirmation_dialog_test.dart` | FR-GEN-06, SF-24 |
| FND1-T25 | `q_signature_pad_test.dart` | FR-VID-06, FR-SGN-04, SF-14 |
| FND1-T26 | `q_text_field_test.dart` — below-field error slot | FR-GEN-05, SF-07, SF-08, SF-30 |
| FND1-T27 | `q_nav_bar_test.dart` | FR-NAV-02, SF-03, SF-07, open item #25 |
| FND1-T28 | `q_progress_bar_test.dart` | DES-24, SF-20, SF-30 |
| FND1-T29 | `q_components_test.dart` — cards, checkmark list, Qee slot, status, Back | DES-10, DES-11, DES-21, DES-25, FR-GEN-04, SF-07, SF-21 |
| FND1-T30 | `q_button_test.dart` | DES-27, DES-28, SF-08, SF-30 |
| FND1-T31 | `scripts/mobile/design-gate.test.mjs` — the DES-12 lint's own tests | DES-12 |

---

## 8. Evidence

| Artefact | Path |
|---|---|
| Contrast report (light + dark, all pairings) | `docs/design/evidence/fnd-1-contrast-report.md` |
| Component gallery at 100 / 150 / 200% — 9 sections × 3 scales | `apps/mobile/build/evidence/fnd-1/<section>@<scale>.png` |
| Greyscale render — 9 sections | `apps/mobile/build/evidence/fnd-1/<section>@greyscale.png` |

The evidence directory is uploaded by `mobile-ci.yml` alongside coverage and the SBOM, so every
pipeline run carries the AC-A-01 screenshots rather than relying on someone remembering to attach
them.

**Owed, not produced here:** device screenshots on both platforms across the approved device matrix.
That matrix is Annex E open item **#4** (unconfirmed, overdue at M0, risk R-08), the shared capture
rig belongs to **FND-2**, and the conformance pack belongs to **QA-1**. FND-1 supplies the widget
level, which is what it owns.

---

## 9. Open questions carried out of FND-1

| # | Question | Where |
|---|---|---|
| #11 | Dark-mode scope — does a dark appearance ship at all? | `WN-008`; `darkAppearanceEnabled` |
| #12 | Licensed typeface family | `AppTypeScale.fontFamily`; out of FND-1's scope by its own ticket |
| #13 | Brand asset pack including the Qee set | `QGuidanceSlot` renders without artwork |
| #25 | Does a pending-invitation destination join the nav bar? | `WN-010`; absorbed as data |
| — | Semantic token additions (DES-13) | `WN-007` |
| — | Progress indicator: bar alone, or bar plus "Step 3 of 10"? | `WN-009` |
| — | The SF-14 alternative to drawing a signature | `WN-011` |
| — | Navigation bar behaviour at 200% font scale | `WN-012` |
