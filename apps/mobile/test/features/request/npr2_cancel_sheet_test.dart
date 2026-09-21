import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/appointment_cancel_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// NPR-2 — cancelling a booked appointment, consequence first (SF-24).
///
/// The preview and the mutation both existed on `RequestClient` and neither was reachable
/// from any client surface. These prove the wiring does what SF-24 asks: the real financial
/// consequence before the action, a reason the contract will accept, and a refusal to
/// proceed at all when the consequence cannot be read.
void main() {
  const CancelPreview free = CancelPreview(
    appointmentId: 'a-1',
    isFirstFreeCancellation: true,
    cancellationFeePhp: 0,
    deferFeeToNextQuotePhp: 0,
    creditToTokenPhp: 0,
  );

  const CancelPreview costly = CancelPreview(
    appointmentId: 'a-1',
    isFirstFreeCancellation: false,
    cancellationFeePhp: 75,
    deferFeeToNextQuotePhp: 75,
    creditToTokenPhp: 500,
  );

  Widget sheet(Future<CancelPreview> Function(String) load) =>
      AppointmentCancelSheet(appointmentId: 'a-1', loadPreview: load);

  group('NPR2 — the consequence is shown before the action', () {
    testWidgets('a deferred fee and the credit are both named', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        sheet((String _) async => costly),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      // Says WHEN, because that is the part a client plans around.
      expect(find.textContaining('next paid quote'), findsOneWidget);
      // And says what already-paid money becomes — credit, not a refund.
      expect(find.textContaining('wallet credit'), findsOneWidget);
      expect(find.text(l10n.apptCancelTitle), findsOneWidget);
    });

    testWidgets('a free cancellation says so plainly', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        sheet((String _) async => free),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.apptCancelFree), findsOneWidget);
      expect(find.textContaining('next paid quote'), findsNothing);
    });
  });

  group('NPR2 — confirming requires a reason the contract will accept', () {
    testWidgets('Confirm is blocked, and says why, until one is chosen', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        sheet((String _) async => free),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      final QButton confirm = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.apptCancelConfirm),
      );
      expect(confirm.onPressed, isNull);
      // SF-08 — a disabled destructive control still says what is missing.
      expect(confirm.disabledReason, l10n.apptCancelReasonPrompt);
    });

    testWidgets('choosing one unlocks it and carries the contract\'s code', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      AppointmentCancellation? chosen;

      await pumpComponentRaw(
        tester,
        Builder(
          builder: (BuildContext context) => QButton.primary(
            label: 'open',
            onPressed: () {
              AppointmentCancelSheet.show(
                context,
                appointmentId: 'a-1',
                loadPreview: (String _) async => free,
              ).then((AppointmentCancellation? value) => chosen = value);
            },
            analyticsAction: 'test_open',
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();

      // **Scrolled into view before tapping.** The sheet scrolls its own content, and on
      // the smallest supported surface the reason list and the confirmation sit below the
      // fold — a tap at an off-screen position lands on the barrier and does nothing.
      await tester.ensureVisible(find.text(l10n.apptCancelReasonSchedule));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.apptCancelReasonSchedule));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text(l10n.apptCancelConfirm));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.apptCancelConfirm));
      await tester.pumpAndSettle();
      // `showModalBottomSheet`'s future completes once the route is disposed, and the
      // continuation behind it is a microtask after that. `idle` flushes it — a settle
      // alone leaves the result unread and the assertion looking at `null`.
      await tester.idle();

      expect(find.text(l10n.apptCancelTitle), findsNothing);
      expect(chosen, isNotNull);
      expect(chosen!.code, 'schedule_conflict');
      // `reason` is mandatory while `reasonCode` is not, so the label stands in rather
      // than an empty string the server would refuse.
      expect(chosen!.reason, l10n.apptCancelReasonSchedule);
    });

    testWidgets('keeping it answers with nothing', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      AppointmentCancellation? chosen;
      bool returned = false;

      await pumpComponentRaw(
        tester,
        Builder(
          builder: (BuildContext context) => QButton.primary(
            label: 'open',
            onPressed: () {
              AppointmentCancelSheet.show(
                context,
                appointmentId: 'a-1',
                loadPreview: (String _) async => free,
              ).then((AppointmentCancellation? value) {
                chosen = value;
                returned = true;
              });
            },
            analyticsAction: 'test_open',
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text(l10n.apptCancelKeep));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.apptCancelKeep));
      await tester.pumpAndSettle();
      await tester.idle();

      expect(returned, isTrue);
      expect(chosen, isNull);
    });
  });

  group('NPR2 — an unreadable preview blocks the action', () {
    testWidgets('it offers a retry and a way out, never a blind cancel', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        sheet((String _) async => throw Exception('offline')),
        chrome: PumpChrome.bare,
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.apptCancelPreviewFailed), findsOneWidget);
      expect(
        find.widgetWithText(QButton, l10n.apptCancelConfirm),
        findsNothing,
        reason:
            'cancelling without seeing the cost is the failure the preview exists to '
            'prevent',
      );
      expect(find.widgetWithText(QButton, l10n.commonRefresh), findsOneWidget);
      expect(find.widgetWithText(QButton, l10n.apptCancelKeep), findsOneWidget);
    });
  });
}
