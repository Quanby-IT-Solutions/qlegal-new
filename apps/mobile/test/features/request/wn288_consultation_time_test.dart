import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';

import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_review_step.dart';

/// `WN-288` — a consultation booked from the phone carries the time the client asked for.
///
/// **The create contract stopped accepting one without it.** `dev` gave
/// `CreateDocumentReviewRequestSchema` a rule — exactly one `proposedSlots` entry, in the
/// future, "Choose a date and time for your consultation." — and this wizard sent
/// `proposedSlots: []` on every request, consultation or not. Every consultation booked
/// from the app would have come back a 400, with the wizard offering Send the whole way.
void main() {
  late _Capture adapter;
  late HttpRequestClient client;

  setUp(() {
    adapter = _Capture();
    final Dio dio = Dio()..httpClientAdapter = adapter;
    client = HttpRequestClient(dio);
  });

  RequestDraft consultation({DateTime? at}) => RequestDraft(
    purpose: AppointmentPurpose.consultation,
    mode: SessionMode.remote,
    consultationDurationMinutes: 30,
    idempotencyKey: 'key-1',
    scheduledAt: at,
  );

  test('the requested time is sent as the single proposed slot', () async {
    final DateTime at = DateTime.now().add(const Duration(days: 3));
    await client.submit(consultation(at: at));

    final List<dynamic> slots = adapter.body!['proposedSlots'] as List<dynamic>;
    expect(slots, hasLength(1));
    expect(
      DateTime.parse(slots.single as String).isAtSameMomentAs(at.toUtc()),
      isTrue,
      reason: 'sent as UTC, as every other instant on this wire is',
    );
  });

  test('a notarisation still leaves the scheduling to the ENP', () async {
    await client.submit(
      const RequestDraft(
        purpose: AppointmentPurpose.notarization,
        mode: SessionMode.remote,
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['doc-1'], title: ''),
        ],
        clientRecordingRequested: false,
        idempotencyKey: 'key-2',
      ),
    );

    expect(adapter.body!['proposedSlots'], isEmpty);
  });

  testWidgets('the review step shows the time, and can go back to it', (
    WidgetTester tester,
  ) async {
    RequestStep? edited;
    final DateTime at = DateTime(2026, 11, 4, 14);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        // `QFormLayout` fills its host and pins the action over it, so the step needs a
        // bounded box rather than a scroll view that hands it infinity.
        home: Scaffold(
          body: SizedBox(
            height: 2000,
            child: RequestReviewStep(
              draft: RequestDraft(
                purpose: AppointmentPurpose.consultation,
                mode: SessionMode.remote,
                consultationDurationMinutes: 30,
                scheduledAt: at,
              ),
              fee: null,
              onConfirm: () {},
              onEdit: (RequestStep step) => edited = step,
            ),
          ),
        ),
      ),
    );
    await tester.pump();

    expect(find.textContaining('Nov 4, 2026'), findsOneWidget);

    // The client chose this time on the time step (CON-22), so the row they are asked to
    // check it on has to be able to take them back there.
    await tester.ensureVisible(
      find.byKey(const Key('request-review-edit-time')).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('request-review-edit-time')).first);
    await tester.pumpAndSettle();
    expect(edited, RequestStep.time);
  });
}

class _Capture implements HttpClientAdapter {
  Map<String, Object?>? body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final Object? data = options.data;
    if (data is Map<String, Object?>) body = data;
    return ResponseBody.fromString(
      '{"id":"rev_1","status":"pending"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
