import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// The Online Consultation Disclaimer on the phone (Sean's server change of 10/13).
///
/// `CreateDocumentReviewRequestSchema` refuses a consultation unless `disclaimerAccepted`
/// is true, and merged-notarioph enforces it since the 10/14 10:54 merge. The phone sent
/// no such field, so every consultation booked from it was refused after Send. Now the
/// review step draws the disclaimer above Send, Send waits for the tick and says why, and
/// the tick is what leaves the phone.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  RequestDraft ready({bool accepted = false}) => RequestDraft(
    purpose: AppointmentPurpose.consultation,
    consultationDurationMinutes: 60,
    mode: SessionMode.remote,
    clientRecordingRequested: false,
    notaryId: 'enp-1',
    notaryName: 'Ana Cruz',
    scheduledAt: DateTime.now().add(const Duration(days: 2)),
    consultationDisclaimerAccepted: accepted,
  );

  group('the review step', () {
    Widget wizard(RequestDraft draft, void Function(RequestDraft) onChanged) =>
        RequestWizardScreen(
          step: RequestStep.review,
          draft: draft,
          onBack: () {},
          onDraftChanged: onChanged,
          onAdvance: () {},
          onConfirm: () {},
        );

    testWidgets('Send waits for the tick and says why; the tick is recorded', (
      WidgetTester tester,
    ) async {
      expect(ready().isReadyForReview, isTrue, reason: 'precondition');
      RequestDraft? recorded;
      await pumpComponent(
        tester,
        wizard(ready(), (RequestDraft next) => recorded = next),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );

      expect(find.text(l10n.consultDisclaimerTitle), findsOneWidget);
      QButton send = tester.widget<QButton>(
        find.byKey(const Key('request-review-action')),
      );
      expect(send.onPressed, isNull);
      expect(send.disabledReason, l10n.consultDisclaimerRequired);

      final Finder box = find.byKey(
        const Key('consultation-acknowledgment-accept'),
      );
      await tester.ensureVisible(box);
      await tester.tap(box);
      await tester.pump();
      expect(recorded?.consultationDisclaimerAccepted, isTrue);

      await pumpComponent(
        tester,
        wizard(recorded!, (RequestDraft _) {}),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      send = tester.widget<QButton>(
        find.byKey(const Key('request-review-action')),
      );
      expect(send.onPressed, isNotNull);
      expect(send.disabledReason, isNull);
    });

    testWidgets('a notarisation shows no disclaimer', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        wizard(
          const RequestDraft(
            purpose: AppointmentPurpose.notarization,
            documents: <RequestDocument>[
              RequestDocument(fileObjectIds: <String>['f-1'], title: 'Deed'),
            ],
            mode: SessionMode.remote,
            clientRecordingRequested: false,
          ),
          (RequestDraft _) {},
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      expect(find.byKey(const Key('request-review-disclaimer')), findsNothing);
    });
  });

  group('the tick belongs to this booking', () {
    test('changing the time or the purpose asks again', () {
      final RequestDraft ticked = ready(accepted: true);
      expect(
        ticked
            .scheduledFor(DateTime.now().add(const Duration(days: 3)))
            .consultationDisclaimerAccepted,
        isFalse,
      );
      expect(
        ticked
            .withPurpose(AppointmentPurpose.notarization)
            .consultationDisclaimerAccepted,
        isFalse,
      );
    });

    test('a draft put down and picked up again asks again', () {
      final RequestDraft back = RequestDraft.fromDraftValues(
        ready(accepted: true).toDraftValues(),
      );
      expect(back.consultationDisclaimerAccepted, isFalse);
    });
  });

  group('what leaves the phone', () {
    Future<Map<String, Object?>> sent(RequestDraft draft) async {
      final _Captured captured = _Captured();
      await HttpRequestClient(shellLike(captured)).submit(draft);
      return jsonDecode(jsonEncode(captured.options.single.data))
          as Map<String, Object?>;
    }

    test('a consultation sends the tick', () async {
      expect((await sent(ready(accepted: true)))['disclaimerAccepted'], isTrue);
    });

    test('a notarisation does not mention it', () async {
      final Map<String, Object?> body = await sent(
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
          documents: <RequestDocument>[
            RequestDocument(fileObjectIds: <String>['f-1'], title: 'Deed'),
          ],
          mode: SessionMode.remote,
          clientRecordingRequested: false,
        ),
      );
      expect(body.containsKey('disclaimerAccepted'), isFalse);
    });
  });
}

class _Captured implements HttpClientAdapter {
  final List<RequestOptions> options = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    this.options.add(options);
    return ResponseBody.fromString(
      '{"id":"a9","referenceNumber":"APT-9"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
