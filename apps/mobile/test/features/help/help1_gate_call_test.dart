import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/ops/presentation/screens/forced_update_screen.dart';
import 'package:mobile/features/ops/presentation/screens/maintenance_screen.dart';

/// QA-HELP-1 AC4 — the Call control on a gate, while no hotline is configured.
///
/// **`opsMaintenanceCall` is `"Call us: {hotline} · {hours}"`,** and both values are empty
/// in every environment, production included: the number is Annex E open item #9 and is
/// still Client-owned. Rendered with nothing to substitute, it reads
///
///     Call us:  ·
///
/// a bare separator, on the two screens that replace the entire app. The behaviour was
/// tested — `OPS1` asserts the control is not tappable and that the forced-update screen
/// explains why — but nothing asserted the *words*, so the label went unseen. The same
/// shape as `invMismatchBody` on QA-INV-1: a formatted string meeting an empty value.
///
/// The app already answers this correctly elsewhere. `HelpScreen` renders "Call us" with
/// no subtitle at all when there is no number, rather than a subtitle with nothing in it.
void main() {
  const SupportContact unconfigured = SupportContact(hotline: '', hours: '');
  const SupportContact configured = SupportContact(
    hotline: '(02) 8888 1234',
    hours: 'Mon-Fri 8AM-5PM',
  );

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: child,
  );

  /// Nothing on screen may end in a dangling separator or leave the format's punctuation
  /// stranded. Asserted over every rendered string rather than over one widget, because
  /// the defect is a *rendering* of a template and can surface anywhere it is used.
  void expectNoStrandedSeparator(WidgetTester tester) {
    for (final Text text in tester.widgetList<Text>(find.byType(Text))) {
      final String value = text.data ?? '';
      expect(
        value.contains('·'),
        isFalse,
        reason:
            '"$value" renders the separator from "Call us: {hotline} · {hours}" with '
            'nothing on either side of it',
      );
    }
  }

  group('NOTIF-free: the forced-update screen', () {
    testWidgets('names no number it does not have', (WidgetTester tester) async {
      await tester.pumpWidget(
        wrap(
          ForcedUpdateScreen(
            contact: unconfigured,
            storeUnavailable: false,
            onOpenStore: () {},
            onCall: () {},
          ),
        ),
      );
      await tester.pump();

      expectNoStrandedSeparator(tester);
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(
        find.text(l10n.opsUpdateCallUnavailable),
        findsOneWidget,
        reason: 'the reason under the control is unchanged and still explains',
      );
    });

    testWidgets('and still shows the number when there is one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          ForcedUpdateScreen(
            contact: configured,
            storeUnavailable: false,
            onOpenStore: () {},
            onCall: () {},
          ),
        ),
      );
      await tester.pump();

      expect(find.textContaining('(02) 8888 1234'), findsWidgets);
    });
  });

  group('the maintenance screen', () {
    /// **The worse of the two, and the one for the urgent case.** `isConfigured` was read
    /// only to disable the tap; the text rendered unconditionally, so the card read "Need
    /// something urgently? Call us:  ·" with nothing to say why or what to do instead.
    /// The forced-update screen at least carried a reason underneath.
    testWidgets('says why, instead of a separator with nothing around it', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          MaintenanceScreen(
            contact: unconfigured,
            operatorMessage: 'We are upgrading the notarial registry.',
            onRetry: () {},
            onCall: () {},
          ),
        ),
      );
      await tester.pump();

      expectNoStrandedSeparator(tester);
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(
        find.text(l10n.opsCallNotSetUp),
        findsOneWidget,
        reason:
            'the urgent card must not simply go quiet — it has no disabledReason slot, so '
            'the explanation belongs in the card',
      );
    });

    testWidgets('and still shows the number when there is one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          MaintenanceScreen(
            contact: configured,
            operatorMessage: 'We are upgrading the notarial registry.',
            onRetry: () {},
            onCall: () {},
          ),
        ),
      );
      await tester.pump();

      expect(find.textContaining('(02) 8888 1234'), findsWidgets);
    });
  });
}
