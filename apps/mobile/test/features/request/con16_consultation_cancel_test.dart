import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/cancel_reason.dart';
import 'package:mobile/features/request/presentation/widgets/appointment_cancel_sheet.dart';

import '../../support/harness.dart';

/// CON-16 (PAL-67) — cancelling a consultation.
///
/// Read from the server, not assumed: the reasons are one client list chosen by who
/// cancels (`appointment-cancel-reasons.ts`), and the fee is the client's cancellation
/// count alone (`WalletService.getClientCancelPreview`). So a consultation is offered the
/// same codes and shown the server's own preview; only the words name a lawyer.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  /// A recorded `GET /appointments/{id}/cancel-preview` body, shaped by
  /// `ClientCancelPreviewSchema` (`wallet.schema.ts`): a second cancellation, so the
  /// ₱50 fee is deferred to the next quote and the ₱150 already paid becomes credit.
  const Map<String, Object?> recordedPreview = <String, Object?>{
    'appointmentId': 'appt-1',
    'isFirstFreeCancellation': false,
    'cancellationFeePhp': 50,
    'reusableTokenCreditTokens': 0,
    'reusableTokenCreditPhp': 0,
    'creditToTokenPhp': 150,
    'creditToTokenTokens': 3,
    'requiresCancellationFeePayment': false,
    'deferFeeToNextQuotePhp': 50,
    'netTokenCreditAfterCancelPhp': 150,
    'netTokenCreditAfterCancelTokens': 3,
  };

  Future<void> pumpSheet(
    WidgetTester tester, {
    required bool isConsultation,
  }) async {
    await pumpComponent(
      tester,
      AppointmentCancelSheet(
        appointmentId: 'appt-1',
        loadPreview: (_) async => CancelPreview.fromJson(recordedPreview)!,
        isConsultation: isConsultation,
      ),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('CON16-T01: a consultation is offered the server\'s reasons, '
      'worded for a lawyer', (tester) async {
    await pumpSheet(tester, isConsultation: true);
    expect(find.text('I found another lawyer'), findsOneWidget);
    expect(find.textContaining('notary'), findsNothing);
    expect(find.textContaining('Notary'), findsNothing);
    // Same six codes as a notarisation: the server has one client list.
    expect(ClientCancelReason.values.map((r) => r.code), <String>[
      'schedule_conflict',
      'change_of_plans',
      'found_another_notary',
      'documents_not_ready',
      'personal_emergency',
      'other',
    ]);
  });

  testWidgets('CON16-T01: the code sent is unchanged; only the words differ', (
    tester,
  ) async {
    await pumpSheet(tester, isConsultation: true);
    final BuildContext context = tester.element(
      find.byType(AppointmentCancelSheet),
    );
    final AppL10n l10n = AppL10n.of(context);
    expect(
      ClientCancelReason.foundAnotherNotary.reasonTextOf(
        l10n,
        isConsultation: true,
      ),
      'I found another lawyer',
    );
    expect(ClientCancelReason.foundAnotherNotary.code, 'found_another_notary');
  });

  testWidgets('CON16-T02: the previewed fee is the recorded server preview', (
    tester,
  ) async {
    await pumpSheet(tester, isConsultation: true);
    expect(
      find.textContaining('cancellation fee will be added to your next paid'),
      findsOneWidget,
    );
    expect(find.textContaining('₱50'), findsWidgets);
    expect(find.textContaining('₱150'), findsWidgets);
  });

  testWidgets('CON16-T03: a notarisation cancellation is unchanged', (
    tester,
  ) async {
    await pumpSheet(tester, isConsultation: false);
    expect(find.text('I found another notary'), findsOneWidget);
    expect(find.text('I found another lawyer'), findsNothing);
  });
}
