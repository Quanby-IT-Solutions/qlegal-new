# NotarioPH Mobile Reference-Board Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the complete NotarioPH Flutter presentation layer to reference-board quality and export one accurate 390 × 844 screen image for every current workflow screen/state.

**Architecture:** Keep routes, providers, domain models, and backend behavior unchanged. First strengthen centralized tokens and shared Q* primitives, then migrate screen families in independent slices, and finally regenerate a fresh uniform evidence pack from the working app.

**Tech Stack:** Flutter, Dart, Riverpod, GoRouter, Material 3, Flutter widget tests, the existing SnapshotHarness.

**Spec:** `docs/superpowers/specs/2026-09-14-notarioph-mobile-redesign-design.md`

## Global Constraints

- Reference viewport is exactly `390 × 844` logical pixels; delivery PNGs are exactly `780 × 1688` pixels.
- Preserve all registered routes, navigation decisions, providers, API contracts, storage behavior, security behavior, and localized copy.
- Use only centralized theme/tokens and shared Q* primitives for reusable presentation values.
- Preserve 100%, 150%, 200%, bold-text, high-contrast, reduced-motion, and semantic-label behavior.
- Never cover scroll content with a pinned footer; the last content block must scroll fully above it.
- Do not add a notary-selection flow or any backend capability that does not exist.
- Do not commit unrelated existing worktree changes.

---

### Task 1: Reference-board design tokens and layout primitives

**Files:**
- Modify: `apps/mobile/lib/core/theme/app_tokens.dart`
- Modify: `apps/mobile/lib/core/theme/app_theme.dart`
- Modify: `apps/mobile/lib/shared/widgets/q_button.dart`
- Modify: `apps/mobile/lib/shared/widgets/q_card.dart`
- Modify: `apps/mobile/lib/shared/widgets/q_form_layout.dart`
- Modify: `apps/mobile/lib/shared/widgets/q_otp_field.dart`
- Modify: `apps/mobile/test/core/theme/app_tokens_test.dart`
- Modify: `apps/mobile/test/core/theme/app_theme_test.dart`
- Modify: `apps/mobile/test/shared/widgets/q_button_test.dart`
- Modify: `apps/mobile/test/shared/widgets/q_card_test.dart`
- Modify: `apps/mobile/test/core/text_scale/q_form_layout_test.dart`

**Interfaces:**
- Consumes: current `AppSpacing`, `AppRadius`, `AppSizing`, `AppTypography`, and `QSemanticColors` APIs.
- Produces: reference-board token values and footer-safe `QFormLayout` behavior consumed by every later task.

- [ ] **Step 1: Add failing token and component tests**

```dart
test('reference-board mobile tokens stay authoritative', () {
  expect(AppLayout.pageGutter, 24);
  expect(AppSizing.actionHeight, 56);
  expect(AppRadius.control, 12);
  expect(AppRadius.card, 16);
});

testWidgets('OTP decoration never covers its six visual boxes', (tester) async {
  await tester.pumpWidget(otpHarness());
  expect(find.byKey(const Key('otp-box-0')), findsOneWidget);
  expect(tester.getSize(find.byKey(const Key('otp-box-0'))).height, 64);
});
```

- [ ] **Step 2: Run focused tests and confirm failure**

Run: `cd apps/mobile && flutter test test/core/theme/app_tokens_test.dart test/shared/widgets/q_button_test.dart test/core/text_scale/q_form_layout_test.dart`

Expected: FAIL on the new reference token assertions or footer/OTP behavior.

- [ ] **Step 3: Implement centralized tokens and shared primitives**

```dart
abstract final class AppLayout {
  static const double pageGutter = 24;
  static const double compactPageGutter = 16;
  static const double maxContentWidth = 560;
}

abstract final class AppSizing {
  static const double minTouchTarget = 48;
  static const double actionHeight = 56;
}
```

Ensure `QFormLayout` measures the action region and applies matching bottom scroll padding. Set the hidden OTP `TextField` decoration to `filled: false` and `fillColor: Colors.transparent` while retaining accessibility and autofill.

- [ ] **Step 4: Run the complete shared-component and theme tests**

Run: `cd apps/mobile && flutter test test/core/theme test/shared/widgets test/core/text_scale`

Expected: PASS.

### Task 2: Campaign, onboarding, and authentication screens

**Files:**
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/welcome_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/how_it_works_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/choose_option_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/your_name_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/your_email_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/verify_email_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/identity_intro_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/id_capture_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/id_review_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/liveness_screen.dart`
- Modify: `apps/mobile/lib/features/onboarding/presentation/screens/success_screen.dart`
- Modify: `apps/mobile/lib/features/auth/presentation/screens/login_screen.dart`
- Modify: `apps/mobile/lib/features/auth/presentation/screens/otp_screen.dart`
- Modify: `apps/mobile/lib/features/auth/presentation/screens/recovery_screen.dart`
- Modify: `apps/mobile/lib/features/auth/presentation/screens/recovery_email_screen.dart`
- Test: corresponding files in `apps/mobile/test/features/onboarding/` and `apps/mobile/test/features/auth/`

**Interfaces:**
- Consumes: reference tokens and Q* primitives from Task 1; existing callbacks and route wrappers.
- Produces: complete entry, onboarding, identity, and authentication flow with unchanged callback contracts.

- [ ] **Step 1: Add 390 × 844 layout regressions for every screen**

```dart
await SnapshotHarness.verify(
  tester,
  name: 'reference/onboarding-your-name',
  surfaceSize: const Size(390, 844),
  chrome: PumpChrome.page,
  builder: (_) => YourNameScreen(onContinue: (_, __, ___, ____) {}, onBack: () {}),
);
expect(tester.takeException(), isNull);
```

Add explicit assertions that the heading and primary action rectangles lie inside the surface and do not intersect the final guidance/card rectangle.

- [ ] **Step 2: Run onboarding/auth tests and confirm new regressions fail**

Run: `cd apps/mobile && flutter test test/features/onboarding test/features/auth`

Expected: FAIL on screens with clipped titles, overlapping footers, or opaque OTP fill.

- [ ] **Step 3: Implement the compact reference-board compositions**

Use the supplied campaign assets only on entry surfaces. Make operational screens single-column, 24 dp gutter, compact progress header, readable content, and footer-safe actions. Preserve every public constructor and callback.

```dart
return QFormLayout(
  primaryAction: QButton.primary(label: l10n.commonContinue, onPressed: onContinue),
  children: <Widget>[
    Text(title, style: theme.textTheme.headlineLarge),
    const SizedBox(height: AppSpacing.sm),
    Text(body, style: theme.textTheme.bodyMedium),
    const SizedBox(height: AppSpacing.lg),
    content,
  ],
);
```

- [ ] **Step 4: Run onboarding/auth tests**

Run: `cd apps/mobile && flutter test test/features/onboarding test/features/auth`

Expected: PASS.

### Task 3: Home, shell, documents, notifications, and help

**Files:**
- Modify: `apps/mobile/lib/core/navigation/app_shell.dart`
- Modify: `apps/mobile/lib/features/home/presentation/screens/home_dashboard.dart`
- Modify: `apps/mobile/lib/features/documents/presentation/screens/add_document_screen.dart`
- Modify: `apps/mobile/lib/features/documents/presentation/screens/capture_pages_screen.dart`
- Modify: `apps/mobile/lib/features/documents/presentation/screens/document_list_screen.dart`
- Modify: `apps/mobile/lib/features/documents/presentation/screens/document_preview_screen.dart`
- Modify: `apps/mobile/lib/features/notifications/presentation/screens/notification_centre_screen.dart`
- Modify: `apps/mobile/lib/features/help/presentation/screens/help_screen.dart`
- Modify: `apps/mobile/lib/features/help/presentation/screens/help_topic_screen.dart`
- Modify: `apps/mobile/lib/features/help/presentation/screens/support_chat_screen.dart`
- Modify: `apps/mobile/lib/features/help/presentation/screens/support_ticket_screen.dart`
- Test: corresponding files in `apps/mobile/test/features/home/`, `documents/`, `notifications/`, and `help/`

**Interfaces:**
- Consumes: unchanged tab destinations, document/help domain models, Task 1 primitives.
- Produces: reference-board dashboard, document, notification, and support surfaces.

- [ ] **Step 1: Add visual-structure tests**

```dart
expect(find.text('Start notarization'), findsOneWidget);
expect(find.byKey(const Key('home-campaign-strip')), findsOneWidget);
expect(
  tester.getRect(find.byKey(const Key('home-primary-action'))).top,
  lessThan(tester.getRect(find.byKey(const Key('home-recent-list'))).top),
);
```

Add matching tests for upload choices, compact document rows, notification filters, and complete support form scrolling.

- [ ] **Step 2: Run the core-surface tests and confirm failure**

Run: `cd apps/mobile && flutter test test/features/home test/features/documents test/features/notifications test/features/help`

Expected: FAIL on new structure keys and density/visibility assertions.

- [ ] **Step 3: Implement screen-family redesigns**

Compose dashboard sections in board order. Give upload a large central picker plus photo/file actions. Use compact list rows rather than nested oversized cards. Keep document preview behavior honest when no page raster exists.

- [ ] **Step 4: Run the core-surface tests**

Run: `cd apps/mobile && flutter test test/features/home test/features/documents test/features/notifications test/features/help`

Expected: PASS.

### Task 4: Request, quote, booking, invitation, signing, and payment

**Files:**
- Modify: `apps/mobile/lib/features/request/presentation/screens/request_wizard_screen.dart`
- Modify: `apps/mobile/lib/features/request/presentation/screens/booking_quote_screen.dart`
- Modify: `apps/mobile/lib/features/request/presentation/screens/booking_invite_screen.dart`
- Modify: `apps/mobile/lib/features/invitation/presentation/screens/invitation_screen.dart`
- Modify: `apps/mobile/lib/features/signing/presentation/screens/signing_holding_screen.dart`
- Modify: `apps/mobile/lib/features/payment/presentation/screens/payment_screen.dart`
- Test: corresponding files in `apps/mobile/test/features/request/`, `invitation/`, `signing/`, and `payment/`

**Interfaces:**
- Consumes: current request draft, quote, invitation, booking, and payment states.
- Produces: compact task-focused decision screens without altering request/payment behavior.

- [ ] **Step 1: Add reference-density and visibility tests**

```dart
expect(find.byType(QStepProgressBar), findsOneWidget);
expect(find.widgetWithText(QButton, 'Upload your document'), findsOneWidget);
expect(find.text('Total to pay'), findsOneWidget);
expect(tester.takeException(), isNull);
```

Add footer/content non-intersection assertions for request review, quote, invitation mismatch, and payment result states.

- [ ] **Step 2: Run request/payment tests and confirm failure**

Run: `cd apps/mobile && flutter test test/features/request test/features/invitation test/features/signing test/features/payment`

Expected: FAIL on new layout assertions.

- [ ] **Step 3: Implement the reference-board task layouts**

Use concise headers, light-blue guidance, compact fee rows, visible totals, and one dominant decision. Keep automatic notary assignment and capability limitations exactly as implemented.

- [ ] **Step 4: Run request/payment tests**

Run: `cd apps/mobile && flutter test test/features/request test/features/invitation test/features/signing test/features/payment`

Expected: PASS.

### Task 5: Session lobby, live session, signing, processing, and delivery

**Files:**
- Modify: `apps/mobile/lib/features/session/presentation/screens/session_lobby_screen.dart`
- Modify: `apps/mobile/lib/features/session/presentation/screens/notarial_session_screen.dart`
- Modify: `apps/mobile/lib/features/session/presentation/screens/review_and_sign_screen.dart`
- Modify: `apps/mobile/lib/features/delivery/presentation/screens/completion_screen.dart`
- Modify: `apps/mobile/lib/features/delivery/presentation/screens/notarized_document_screen.dart`
- Test: corresponding files in `apps/mobile/test/features/session/` and `apps/mobile/test/features/delivery/`

**Interfaces:**
- Consumes: current readiness, session runtime, signing, and delivery models.
- Produces: board-aligned lobby/video/processing/completion layouts with unchanged controls.

- [ ] **Step 1: Add non-overlap and hierarchy tests**

```dart
final Rect microphone = tester.getRect(find.byKey(const Key('lobby-microphone-check')));
final Rect actions = tester.getRect(find.byKey(const Key('lobby-actions')));
expect(microphone.bottom, lessThanOrEqualTo(actions.top));
```

Add assertions that video occupies the dominant area, all five controls are visible, signing action is reachable, and delivery actions do not collide.

- [ ] **Step 2: Run session/delivery tests and confirm failure**

Run: `cd apps/mobile && flutter test test/features/session test/features/delivery`

Expected: FAIL on footer overlap and control hierarchy assertions.

- [ ] **Step 3: Implement the board-aligned session and delivery layouts**

Use the board’s session-summary/readiness hierarchy, dominant video region, compact labelled control row, processing checklist, and clear completion card. Retain protected-surface behavior and provider widgets.

- [ ] **Step 4: Run session/delivery tests**

Run: `cd apps/mobile && flutter test test/features/session test/features/delivery`

Expected: PASS.

### Task 6: Settings, privacy, appearance, language, and operational states

**Files:**
- Modify: `apps/mobile/lib/features/settings/presentation/screens/settings_screen.dart`
- Modify: `apps/mobile/lib/features/settings/presentation/screens/appearance_screen.dart`
- Modify: `apps/mobile/lib/features/settings/presentation/screens/language_screen.dart`
- Modify: `apps/mobile/lib/features/settings/presentation/screens/notification_preferences_screen.dart`
- Modify: `apps/mobile/lib/features/settings/presentation/screens/privacy_screen.dart`
- Modify: `apps/mobile/lib/features/ops/presentation/screens/feature_gate.dart`
- Modify: `apps/mobile/lib/features/ops/presentation/screens/forced_update_screen.dart`
- Modify: `apps/mobile/lib/features/ops/presentation/screens/maintenance_screen.dart`
- Test: corresponding files in `apps/mobile/test/features/settings/`, `ops/`, and `core/shell/`

**Interfaces:**
- Consumes: current preference controllers, privacy actions, and operational state.
- Produces: compact profile/settings groups and full-screen operational states.

- [ ] **Step 1: Add screen-bound and row-anatomy tests**

```dart
expect(find.text('Choose your language'), findsOneWidget);
expect(find.byType(QOptionTile), findsNWidgets(selectableLocales.length));
expect(tester.getRect(find.text('Choose your language')).left, greaterThanOrEqualTo(24));
```

Add tests that settings is a viewport-sized scroll screen, not a stitched layout, and every operational state has a clear title/body/action composition.

- [ ] **Step 2: Run settings/ops tests and confirm failure**

Run: `cd apps/mobile && flutter test test/features/settings test/features/ops test/core/shell`

Expected: FAIL on new geometry or component-anatomy assertions.

- [ ] **Step 3: Implement compact board-style settings and state screens**

Use grouped rows with light dividers/cards, a compact profile/verification header, and consistent detail-page headers. Center operational state content within the viewport without exporting component-only crops.

- [ ] **Step 4: Run settings/ops tests**

Run: `cd apps/mobile && flutter test test/features/settings test/features/ops test/core/shell`

Expected: PASS.

### Task 7: Full regression, screen export, and visual QA

**Files:**
- Modify: `apps/mobile/test/support/snapshot_harness.dart`
- Create: `apps/mobile/test/design/notario_reference_screen_pack_test.dart`
- Replace: `notario screen/*.png`
- Modify: `apps/mobile/design-qa.md`

**Interfaces:**
- Consumes: every redesigned screen family and existing route registry.
- Produces: fresh uniform PNG screen pack and an auditable QA report.

- [ ] **Step 1: Add the screen-pack manifest test**

```dart
test('screen pack covers every published route', () {
  expect(
    NotarioScreenManifest.routeNames.toSet(),
    RouteRegistry.routes.map((route) => route.name).toSet(),
  );
});
```

The capture test must render each route/state at `const Size(390, 844)`, English locale, 100% text scale, and output `780 × 1688` PNGs with descriptive names.

- [ ] **Step 2: Run static and full automated verification**

Run: `cd apps/mobile && dart format --output=none --set-exit-if-changed lib test`

Run: `cd apps/mobile && flutter analyze`

Run: `cd apps/mobile && flutter test`

Expected: all commands PASS.

- [ ] **Step 3: Generate the fresh screen pack**

Run: `cd apps/mobile && flutter test test/design/notario_reference_screen_pack_test.dart`

Expected: one English PNG per manifest entry, each exactly `780 × 1688`, with no pseudo-localized or component-only output.

- [ ] **Step 4: Replace the delivery folder atomically**

Copy the verified render outputs to `notario screen/` only after validating file signatures, dimensions, manifest count, and continuous numbering. Preserve no stale previous-version screenshots.

- [ ] **Step 5: Run independent visual QA against every screen**

Review every PNG at original resolution against the reference board and `apps/mobile/DESIGN.md`. Any clipping, overlap, malformed control, blank compositor region, or skipped screen fails the pack and returns to the owning task.

- [ ] **Step 6: Record the final evidence**

Update `apps/mobile/design-qa.md` with test commands, counts, viewport/density, final screen manifest, and visual-review verdicts.

