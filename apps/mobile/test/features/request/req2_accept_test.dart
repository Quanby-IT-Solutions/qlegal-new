import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `WN-184` — accepting the price threw SF-08's assertion onto the screen, in red.
void main() {
  BookingQuote quote({List<DateTime> slots = const <DateTime>[]}) =>
      BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: false,
        totalFeePhp: 500,
        isPaid: false,
        offeredSlots: slots,
        documentLines: const <QuotedDocument>[
          QuotedDocument(label: 'Affidavit of Loss', feePhp: 500),
        ],
      );

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  Widget screen({
    BookingQuote? value,
    bool isBusy = false,
    bool isAccepted = false,
    List<DateTime> slots = const <DateTime>[],
  }) => wrap(
    BookingQuoteScreen(
      quote: value ?? quote(slots: slots),
      isBusy: isBusy,
      isAccepted: isAccepted,
      onAccept: (DateTime? _) {},
      onCancel: () {},
      onBack: () {},
    ),
  );

  /// **Every state the button can be disabled in must render.** The bug was not the missing
  /// sentence — it was that `onPressed` and `disabledReason` were two expressions that had
  /// to agree, and twice they did not. These pump each state rather than reading the source,
  /// because the failure was an assertion at build time.
  group('WN184-T01 — the accept control renders in every state', () {
    final Map<String, Widget Function()> states = <String, Widget Function()>{
      'quote not yet sent': () => screen(value: null),
      'a normal quote': () => screen(),
      'while submitting': () => screen(isBusy: true),
      'once accepted': () => screen(isAccepted: true),
      'when a time must be chosen': () =>
          screen(slots: <DateTime>[DateTime.utc(2026, 9, 2, 1)]),
    };

    states.forEach((String name, Widget Function() build) {
      testWidgets(name, (WidgetTester tester) async {
        await tester.pumpWidget(build());
        await tester.pump();
        expect(
          tester.takeException(),
          isNull,
          reason:
              '$name — a disabled control with no reason trips SF-08 and puts a red screen '
              'in front of the user',
        );
      });
    });
  });

  group('WN184-T02 — accepted is a reason, not a silence', () {
    testWidgets('the button says why it is unavailable after accepting', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(isAccepted: true));
      await tester.pump();

      final QButton button = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.reqQuoteAccept),
      );
      expect(button.onPressed, isNull);
      expect(button.disabledReason, l10n.reqQuoteAcceptedAlready);
    });
  });
}
