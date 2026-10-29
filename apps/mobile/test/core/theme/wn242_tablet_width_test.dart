import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/ops/presentation/screens/forced_update_screen.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';

import 'support/wn242_public_screen_cases.dart';

/// `WN-242` — DES-22's single column is capped on a tablet, in fact and not only in a token.
///
/// **The number existed and nothing read it.** `AppLayout.maxContentWidth` is 560 and the
/// DES-22 test asserted it was greater than zero — which it was, while every screen still
/// stretched the full width of an iPad. A form field 1366 points wide is not a readable
/// column, and a primary button that wide is a target the thumb cannot reach either end of.
///
/// These pump at real iPad sizes rather than asserting on the constant, because the
/// constant was never the part that was wrong.
void main() {
  /// iPad Pro 13" — the widest thing the app is offered on, in both orientations.
  const Size landscape = Size(1366, 1024);
  const Size portrait = Size(1024, 1366);

  Widget layout() => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: QFormLayout(
        primaryAction: QButton.primary(
          key: const ValueKey<String>('primary'),
          label: 'Continue',
          onPressed: () {},
        ),
        children: <Widget>[
          const Text('A heading', key: ValueKey<String>('heading')),
        ],
      ),
    ),
  );

  Future<void> pumpAt(WidgetTester tester, Size size) async {
    await tester.binding.setSurfaceSize(size);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(layout());
    await tester.pumpAndSettle();
  }

  for (final (String name, Size size) in <(String, Size)>[
    ('landscape', landscape),
    ('portrait', portrait),
  ]) {
    testWidgets('the primary action stays a readable width in $name', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, size);

      final double width = tester
          .getSize(find.byKey(const ValueKey<String>('primary')))
          .width;
      expect(
        width,
        lessThanOrEqualTo(AppLayout.maxContentWidth),
        reason:
            'a $width-point button spans the tablet; DES-22 caps content at '
            '${AppLayout.maxContentWidth}',
      );
    });

    testWidgets('and the column is centred rather than left-hugging in $name', (
      WidgetTester tester,
    ) async {
      // Capped but flush left is its own defect: the eye starts at one edge and the
      // action sits under the other hand.
      await pumpAt(tester, size);

      final Rect box = tester.getRect(
        find.byKey(const ValueKey<String>('primary')),
      );
      final double leftGap = box.left;
      final double rightGap = size.width - box.right;
      expect(
        (leftGap - rightGap).abs(),
        lessThan(2),
        reason: 'left $leftGap vs right $rightGap',
      );
    });
  }

  testWidgets('a phone is untouched — it was never the problem', (
    WidgetTester tester,
  ) async {
    // iPhone 15 Pro. The cap must not become padding on a screen narrower than it.
    await pumpAt(tester, const Size(393, 852));

    final double width = tester
        .getSize(find.byKey(const ValueKey<String>('primary')))
        .width;
    expect(
      width,
      greaterThan(300),
      reason: 'still full-bleed within the gutters',
    );
  });

  testWidgets('extracted content remains capped by its public tablet roots', (
    WidgetTester tester,
  ) async {
    final List<TabletPublicScreenCase> cases = <TabletPublicScreenCase>[
      (
        screen: ForcedUpdateScreen(
          contact: const SupportContact(
            hotline: '(02) 8888 1234',
            hours: 'Mon-Fri 8AM-5PM',
          ),
          onOpenStore: () {},
          onCall: () {},
        ),
        action: const Key('ops-primary-action'),
      ),
      (
        screen: NotarialSessionScreen(
          endedOutcome: SessionOutcome.signed,
          state: const NotarialSessionState().ended(),
          notaryName: 'Atty. Maria Reyes',
          onToggle: (_) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
        ),
        action: const Key('session-processing-action'),
      ),
      ...wn242ExtractedPublicScreenCases(),
    ];

    for (final ({Widget screen, Key action}) item in cases) {
      await tester.binding.setSurfaceSize(landscape);
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: item.screen,
        ),
      );
      await tester.pump();
      await tester.pump(AppMotion.slow);

      final Rect action = tester.getRect(find.byKey(item.action));
      expect(action.width, lessThanOrEqualTo(AppLayout.maxContentWidth));
      expect(
        (action.left - (landscape.width - action.right)).abs(),
        lessThan(2),
      );
    }
  });

  test('no screen escapes the column cap', () {
    // **The sweep, not another example.** The cap went into `QFormLayout` first and the
    // sign-in screen does not use it, so its email field still ran the width of the glass
    // — reported from an iPad as "the field is so long". A list of screens is the only
    // thing that catches the next one; a widget test of one screen would not have.
    //
    // A screen qualifies by holding a text field, and satisfies this by sitting inside
    // either `QFormLayout` (which caps its own content) or `QReadableWidth`.
    final Directory features = Directory('lib/features');
    final List<String> uncapped = <String>[];

    for (final FileSystemEntity entity in features.listSync(recursive: true)) {
      if (entity is! File || !entity.path.endsWith('.dart')) continue;
      final String source = entity.readAsStringSync();
      // **Not just fields.** The first pass capped forms and left buttons and cards
      // running the full width of the glass on every other screen. Anything a user reads
      // or reaches for belongs in the column.
      final bool hasContent =
          source.contains('QTextField') ||
          source.contains('TextField(') ||
          source.contains('QOtpField') ||
          source.contains('QButton.') ||
          source.contains('QCard(') ||
          source.contains('QOptionTile(') ||
          source.contains('SettingsGroup(');
      if (!hasContent) continue;
      final bool capped =
          source.contains('QFormLayout') || source.contains('QReadableWidth');
      if (!capped) uncapped.add(entity.path);
    }
    uncapped.sort();

    expect(
      uncapped,
      // Known exceptions, each deliberate. The session chat panel is the standing one: a
      // side panel inside a video surface, already narrow, which capping again would rob
      // of the room it has.
      //
      // `request_wizard_route.dart` left this list under NPR-1. It was exempt because its
      // only capped-width content was a dialog's field, which `AlertDialog` sizes; the KYC
      // gate that ticket added is a full page, and it uses `QFormLayout` like any other.
      <String>[
        // A camera preview is the content; a column would letterbox the thing being
        // photographed. Its extracted content remains under that full-bleed root.
        'lib/features/onboarding/presentation/widgets/id_capture_content.dart',
        // A route wrapper, not a surface — its child screens carry their own column.
        'lib/features/onboarding/presentation/screens/identity_route.dart',
        // A banner across the top of a screen that is capped itself.
        'lib/features/ops/presentation/screens/maintenance_notice_banner.dart',
        // OperationalStateViewport owns the real screen geometry and wraps both of these
        // route surfaces in QReadableWidth. Keeping the cap there avoids two nested caps.
        'lib/features/ops/presentation/screens/forced_update_screen.dart',
        'lib/features/ops/presentation/screens/maintenance_screen.dart',
        // Extracted children render inside public roots that own QFormLayout or
        // QReadableWidth; the tablet cases above measure representative parents.
        'lib/features/delivery/presentation/widgets/notarized_document_details.dart',
        'lib/features/delivery/presentation/widgets/notarized_document_verification.dart',
        'lib/features/documents/presentation/widgets/capture_page_row.dart',
        'lib/features/documents/presentation/widgets/upload_progress_card.dart',
        'lib/features/help/presentation/widgets/help_action_group.dart',
        'lib/features/help/presentation/widgets/help_escalation.dart',
        'lib/features/home/presentation/widgets/verification_required_sheet.dart',
        'lib/features/notifications/presentation/widgets/notification_pre_prompt.dart',
        'lib/features/notifications/presentation/widgets/notifications_blocked_notice.dart',
        'lib/features/request/presentation/widgets/booking_quote_content.dart',
        // A card only ever placed inside capped hosts: the review step's QFormLayout and
        // the lawyer's quote sheet, which holds its form at 640.
        'lib/features/request/presentation/widgets/consultation_acknowledgment.dart',
        // FLOW-7: placed only in the request preview's lifecycle slot, which wraps it
        // in QReadableWidth.
        'lib/features/request/presentation/widgets/pending_claim_section.dart',
        // FLOW-3: placed only in capped hosts, the quote screen and the pay-directly
        // screen, both laid out by QFormLayout.
        'lib/features/request/presentation/widgets/quote_expiry_card.dart',
        'lib/features/request/presentation/widgets/request_fee_card.dart',
        'lib/features/session/presentation/widgets/enb_book_signing_sheet.dart',
        'lib/features/session/presentation/widgets/session_chat_panel.dart',
        // FLOW-4: drawn only inside the live view's dock, which is full bleed (below).
        'lib/features/session/presentation/widgets/session_extension_card.dart',
        // Extracted live-session sections render inside the protected session surface.
        // The live view is intentionally full bleed so its video stage is not letterboxed;
        // ended/processing content is still behaviorally capped by QFormLayout at the
        // NotarialSessionScreen root.
        'lib/features/session/presentation/widgets/session_live_stage.dart',
        'lib/features/session/presentation/widgets/session_live_view.dart',
        'lib/features/session/presentation/widgets/session_lobby_sections.dart',
        'lib/features/session/presentation/widgets/session_processing_panel.dart',
        'lib/features/session/presentation/widgets/signing_attestation_sheet.dart',
        // SettingsScreen owns the scroll viewport and wraps these extracted children in
        // QReadableWidth; capping each child again would only duplicate that constraint.
        'lib/features/settings/presentation/widgets/settings_group.dart',
        'lib/features/settings/presentation/widgets/settings_profile_summary.dart',
        // `WN-279` — the email-code switch is another row in that same Settings column,
        // inside a SettingsGroup like every other row there.
        'lib/features/settings/presentation/widgets/mfa_preference_tile.dart',
        // `WN-278` — the daily liveness card sits in that same Settings column, beside
        // `settings_profile_summary.dart` and under the same QReadableWidth.
        'lib/features/liveness/presentation/widgets/daily_liveness_card.dart',
        // The prompt is an AlertDialog, which Material already constrains to a dialog
        // width — the same exemption `verification_required_sheet.dart` holds above.
        'lib/features/liveness/presentation/widgets/daily_liveness_prompt.dart',
        // SHIP-5 — the deletion confirmation is QConfirmationDialog and the receipt an
        // AlertDialog; both are dialog-width, same exemption as the liveness prompt.
        'lib/features/settings/presentation/account_deletion_flow.dart',
      ]..sort(),
      reason:
          'a field on one of these runs the full width of an iPad; wrap its content in '
          'QReadableWidth, or add it here with the reason it is exempt',
    );
  });
}
