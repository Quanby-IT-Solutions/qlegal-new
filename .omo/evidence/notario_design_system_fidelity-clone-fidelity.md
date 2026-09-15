# NotarioPH clone / design-system fidelity review

**Recommendation: REQUEST_CHANGES**

Reviewed 2026-09-15 against the directional board and the current working tree at
`d66338e6` plus its uncommitted NotarioPH presentation changes. The board is a
directional composition target, not a page-for-page pixel target.

## Scope and evidence inspected

- Reference board, opened at original detail:
  `docs/design/notarioph-reference-assets/NotarioPH_Final_Reference_Board.png`.
- All 65 current capture PNGs, each opened directly at original detail:
  `/tmp/notarioph-task7-fix3-approved.lpFWWY/current-run/01-onboarding-welcome-final.png`
  through `65-state-security-explainer-final.png`.
  They are all distinct, valid 780x1688 RGBA PNGs; their 2026-09-15 capture mtimes are
  newer than every `apps/mobile/lib/**/*.dart` file in the reviewed worktree.
- `apps/mobile/DESIGN.md`, token/theme files, the shared Q* widget layer, route wiring,
  active sign-in implementation, screen-pack manifest/capture/validation tests, and
  `git show d66338e6` / relevant preceding history.
- Automated token-gate result, run with Bun because Node is not installed:
  `✓ DES-12 — 0 literal colours, 0 new size literals (57 baselined literal(s) remain in
  template code)`.

Coverage: **65/65 supplied rendered states inspected**. The supplied pack has valid PNG
signatures and uniform 780x1688 RGBA dimensions. It is fresh relative to the reviewed
Flutter source. This review did not treat prior pass claims or test counts as proof.

## Findings

### CRITICAL

None. The UI is a live Flutter widget tree: the source uses Q* components, native Material
controls, SVG icons, and image assets only for brand/campaign/illustrative content. I found
no screen screenshot or raster background substituting for interactive UI.

### HIGH

1. **The live appearance route advertises dark mode even though the authoritative design
   contract and controller prohibit it.** `DESIGN.md:35` says the shipped appearance is
   light-only and dark must not be enabled/inferred. Yet
   `apps/mobile/lib/features/settings/presentation/screens/appearance_screen.dart:31-36`
   enumerates `ThemeMode.system`, `light`, and `dark`, and lines `85-96` render each as an
   active `QOptionTile`. The real router exposes that route from settings
   (`apps/mobile/lib/core/navigation/app_router.dart:548-582`) and its selection handler
   calls the theme controller (`apps/mobile/lib/features/settings/presentation/screens/settings_route.dart:231-244`).
   The controller explicitly fixes the mode to light and asserts/no-ops selection while
   `darkAppearanceEnabled` is false (`apps/mobile/lib/core/theme/theme_provider.dart:8-12`,
   `20-41`). Capture `51-settings-appearance-final.png` visibly presents the nonfunctional
   “Match my device”, “Light”, and “Dark” choices. This is not a real, supportable state;
   it is a visible control that cannot perform its stated action and contradicts the
   design contract.

2. **The active sign-in surface bypasses the Q text-field primitive and contains active
   one-off geometry.** `apps/mobile/lib/features/auth/presentation/screens/login_screen.dart:275-325`
   renders two `AppTextField` instances, rather than the centralized `QTextField` expected
   by the design contract. The live `AppTextField` has hardcoded visual values at
   `apps/mobile/lib/shared/widgets/app_text_field.dart:64`, `68`, `71`, `108`, and `153`
   (including `0.5`, `2.0`, `12`, and `8`) and per-control opacity treatments at lines
   `87`, `97`, and `115`. The token gate permits these only as legacy baseline exceptions;
   that does not make the sign-in route token-driven. Capture
   `13-auth-sign-in-final.png` shows this divergent flat/underline field anatomy, while
   the rest of the product uses the tokenized outlined-field system. This violates the
   required centralized reusable primitive and makes the system materially inconsistent.

### MEDIUM

None.

### LOW

None.

## What is sound and must not regress

- The central palette is defined once in `apps/mobile/lib/core/theme/app_colors.dart` and
  matches the required navy, royal blue, accent red, light blue, warm gray, and dark-gray
  values. `AppTheme` maps those through `ColorScheme` and semantic extensions.
- `AppSpacing`, `AppRadius`, `AppSizing`, `AppShadow`, and `AppMotion` centralize the
  shared spatial/anatomy rules; `QButton`, `QCard`, `QOptionTile`, `QFormLayout`,
  `QIllustration`, and `QIcon` are real reusable components.
- Plus Jakarta Sans is bundled at all required 400/500/600/700 weights in
  `apps/mobile/pubspec.yaml:146-156` and used as the type-scale family.
- The captures consistently use the intended light operational palette, 24dp-oriented
  gutters, rounded compact card/button anatomy, visible text, live-looking control
  hierarchy, and restrained image use. Campaign photography is confined to entry/campaign
  composition; illustrations and SVGs support content rather than replace controls.
- Across the pack, the implementation retains the board’s hierarchy (campaign entry,
  guided onboarding, compact dashboard story/action, document/request/session/delivery
  states) while appropriately avoiding a fabricated general notary-selection catalog.
  The booking-invite UI is backed by a distinct resolver/data model rather than a visual
  mock (`apps/mobile/lib/features/request/data/booking_invite.dart` and its route).

## Blocking conditions

1. Reconcile the shipped settings appearance route with the light-only contract so users
   are not offered controls that assert/no-op; recapture state 51 from the actual supported
   route/state.
2. Move the live sign-in fields onto the centralized token-driven Q field primitive (or
   first extend that primitive for the required anatomy), eliminating the active legacy
   literal geometry; recapture state 13.

No approval is possible while these HIGH findings remain.
