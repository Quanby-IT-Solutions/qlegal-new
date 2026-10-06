import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// CON-1 (PAL-52) — a phone consultation goes to the open pool, and says so.
///
/// Decision (2026-10-06, `docs/integrations/con-1-consultation-booking-shape.md`): the
/// phone keeps the pool shape for now; directed booking (pick a lawyer, pick a slot) is a
/// follow-up. So the review step tells the client a lawyer will take the request, and the
/// create body names no lawyer and no time unless a booking invitation supplied one.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const RequestDraft consultation = RequestDraft(
    purpose: AppointmentPurpose.consultation,
    consultationDurationMinutes: 30,
    mode: SessionMode.remote,
  );

  testWidgets('CON1-T01: the review step says the request goes to available '
      'lawyers', (WidgetTester tester) async {
    await pumpComponent(
      tester,
      RequestWizardScreen(
        step: RequestStep.review,
        draft: consultation,
        onBack: () {},
        onDraftChanged: (RequestDraft _) {},
        onAdvance: () {},
      ),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
    );
    expect(
      find.text(
        "Confirm the details below. We'll send your request to available "
        'lawyers, and one of them will send you a quote.',
      ),
      findsOneWidget,
    );
  });

  test('CON1-T02: a pool consultation names no lawyer and no time', () async {
    final _Captured captured = _Captured();
    await HttpRequestClient(shellLike(captured)).submit(consultation);
    final Map<String, Object?> body =
        jsonDecode(jsonEncode(captured.options.single.data))
            as Map<String, Object?>;
    expect(body.containsKey('enpId'), isFalse);
    expect(body['proposedSlots'], isEmpty);
  });
}

/// Records what the client posted, and answers like the server would.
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
