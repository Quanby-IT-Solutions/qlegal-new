# NotarioPH final clone / design-system fidelity review

**Recommendation: REQUEST_CHANGES**

## Scope and coverage

Reviewed the directional NotarioPH board, the visual/design contracts, the current
Flutter token and shared-primitive layers, the Task 7 fix-5 audit material, and the
candidate pack at `/tmp/notarioph-task7-fix5-final.Zo8Ypm/current-run`.

Coverage is **65/65**: every numbered PNG (`01` through `65`) was opened individually
at its native `780 x 1688` RGBA resolution. I re-opened frames 20, 34, 40, and 45
individually after the batch inspection; the four-tab shell in frame 20 and the action
geometry in frames 34 and 40 are intact. They are not batch-rendering clipping defects.

The board is treated as directional rather than a pixel-identical screen set. The
specific reference obligations used here are the board's visual session composition and
the explicit live-session requirement in
`docs/superpowers/specs/2026-09-14-notarioph-mobile-redesign-design.md:79-85`.

## Evidence inspected

- `docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png` (opened at original detail).
- All candidate files in `/tmp/notarioph-task7-fix5-final.Zo8Ypm/current-run/`:
  `01-onboarding-welcome-final.png` through
  `65-state-security-explainer-final.png`, each opened at original detail.
- `apps/mobile/DESIGN.md`, especially its light-only palette, Plus Jakarta type scale,
  token and Q* primitive contracts.
- `docs/superpowers/specs/2026-09-14-notarioph-mobile-redesign-design.md`.
- `apps/mobile/lib/core/theme/app_colors.dart`, `app_tokens.dart`,
  `app_typography.dart`, `app_theme.dart`, and `theme_provider.dart`.
- `apps/mobile/lib/shared/widgets/q_button.dart`, `q_button_rendering.dart`,
  `q_card.dart`, `q_form_layout.dart`, `q_icon.dart`, `q_illustration.dart`,
  `q_nav_bar.dart`, `q_option_tile.dart`, and `q_text_field.dart`.
- `apps/mobile/lib/core/navigation/app_shell.dart`,
  `apps/mobile/lib/features/session/presentation/screens/notarial_session_screen.dart`,
  and its live-session widgets.
- `apps/mobile/test/design/notario_reference_screen_pack_test.dart`,
  `apps/mobile/test/design/notario_screen_fixture_contract_test.dart`,
  `apps/mobile/test/design/support/notario_session_delivery_screens.dart`, and
  `apps/mobile/test/design/support/notario_session_visual_fixtures.dart`.
- `.omo/evidence/notarioph-task-7-code-review.md` and the complete
  `.omo/evidence/notarioph-task-7-fix-5/` audit set, including `visual-inspection.md`,
  `final-audit-summary.txt`, `final-vs-inspected-sha-comparison.txt`,
  `final-flutter-analyze.log`, and `final-full-flutter-test.log`.

The candidate audit's 65 files are consistent: decoded RGBA dimensions, continuous
numbering, unique hashes, and no post-inspection hash differences are documented in
`final-audit-summary.txt`. That validates the pack identity, not its visual claims.

## Findings

### CRITICAL

None. The reviewed surface is a live Flutter composition, not a screen image pasted into
the app. Candidate screens are built through Flutter widgets; the pack harness pumps
`NotarioScreenEntry.builder` for every frame
(`apps/mobile/test/design/notario_reference_screen_pack_test.dart:161-190`). The assets
used by the product are campaign/brand/illustrative content, while buttons, fields,
navigation, cards, and statuses remain live components.

### HIGH

1. **[product + evidence] Frame 45 does not meet the live-session visual contract, and
   the audit overstates what it shows.**

   The board's session screen uses a remote notary video as the dominant subject and a
   self-view. The implemented specification repeats both requirements at
   `docs/superpowers/specs/2026-09-14-notarioph-mobile-redesign-design.md:82`. In
   `45-session-live-final.png`, the dominant navy stage is a generic document/check
   glyph with the text “Atty. Maria Reyes” and “Camera on”; there is no visible remote
   camera image and no self-view. This is a material visual and trust-composition
   divergence, not an acceptable difference in board detail.

   The source confirms this is not a raster shortcut but a misleading typed fixture:
   `apps/mobile/test/design/support/notario_session_visual_fixtures.dart:17-65` draws a
   `DecoratedBox` with `QIcons.notary`, while claiming the semantics “Atty. Maria Reyes
   is on camera” at lines 12-16. The frame builder supplies only that fixture as `video`
   at `apps/mobile/test/design/support/notario_session_delivery_screens.dart:45-51` and
   never supplies `selfView` (the helper at lines 108-118 accepts only `video`). The
   production tree itself renders a self-view only if one is supplied
   (`apps/mobile/lib/features/session/presentation/widgets/session_live_view.dart:190-199`).
   The fixture contract then calls this a “meaningful notary video state” based only on
   the fixture key, text, and semantic label
   (`apps/mobile/test/design/notario_screen_fixture_contract_test.dart:99-111`).

   The prior statement that frames 45–46 retain “meaningful notary video”
   (`.omo/evidence/notarioph-task-7-fix-5/visual-inspection.md:7`) is therefore not
   supported by the rendered pixels. This blocks approval under the requested
   medium-or-higher divergence gate. The capture must show the supported live-session
   visual state honestly, including its required self-view, or explicitly show and label
   an unavailable-video state rather than asserting “Camera on.”

### MEDIUM

None.

### LOW

None.

## Strengths to preserve

- The palette is centralized and agrees with the board/contract: navy, royal blue,
  restrained red, light blue, warm gray, and semantic states live in
  `apps/mobile/lib/core/theme/app_colors.dart:3-43`; screen code consumes the theme and
  semantic extension rather than scattering raw hex values.
- Spacing, radii, sizing, shadow, and motion are tokenized in
  `apps/mobile/lib/core/theme/app_tokens.dart`; the visible 24-dp gutters, 12/16-dp
  control/card grammar, 56-dp primary actions, and compact operational density are
  consistent across the pack.
- Plus Jakarta Sans is the centralized type family and type-role source
  (`apps/mobile/lib/core/theme/app_typography.dart:5-135`).
- The reusable Q* layer is real and used: `QButton`, `QFormLayout`, `QNavBar`,
  `QOptionTile`, `QTextField`, `QCard`, `QIcon`, and `QIllustration` are live Flutter
  primitives. `QFormLayout` correctly gives content and the action region separate
  scroll/pinning responsibilities (`q_form_layout.dart:97-209`).
- Re-opened routes 18–24 and 57–61 show the genuine four-tab route shell with a selected
  destination; its destinations originate in `QAppShell.destinationsOf`
  (`apps/mobile/lib/core/navigation/app_shell.dart:29-55`), not a painted navigation
  facsimile. Frames 51, 54, 58, and 64 correctly remain light-only and retain the
  requested honest/legal workflow language.
- The candidate is visually coherent outside the session defect: campaign imagery is
  restricted to entry/dashboard contexts; operational frames have restrained blue/red
  use, clear one-primary-action hierarchy, readable cards/rows, and no inspected
  blank-compositor, footer-overlap, clipped-control, or pseudo-localization failure.

## Blockers

1. **[product + evidence] Resolve frame 45's remote-video/self-view mismatch and replace
   its contradictory “Camera on” fixture evidence.** Regenerate and re-inspect the
   affected current-run frame from the corrected supported state. Until then the
   reference-fidelity requirement for the live session is unmet.
