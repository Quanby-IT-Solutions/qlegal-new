import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/legal_field.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// The fields of law on a consultation (Sean `1d7d150fb`, 10/13).
///
/// The web asks which fields of law a consultation concern falls under and sends them as
/// `legalSpecializations`; the phone never asked. Now step 4 of a consultation ("Details")
/// asks, the review step shows the answer, and the create body carries it.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  RequestDraft consultation({
    List<LegalField> fields = const <LegalField>[],
    String? practice,
    String? expertise,
  }) => RequestDraft(
    purpose: AppointmentPurpose.consultation,
    consultationDurationMinutes: 60,
    mode: SessionMode.remote,
    clientRecordingRequested: false,
    notaryId: 'enp-1',
    notaryName: 'Ana Cruz',
    scheduledAt: DateTime.now().add(const Duration(days: 2)),
    legalFields: fields,
    legalOtherPractice: practice,
    legalOtherExpertise: expertise,
  );

  group('what is sent', () {
    test('picked fields in list order, then the trimmed free text', () {
      expect(
        consultation(
          fields: <LegalField>[LegalField.criminal, LegalField.civilFamily],
          practice: '  Maritime   law ',
          expertise: '   ',
        ).legalSpecializationsToSend,
        <String>['Civil & Family Law', 'Criminal Law', 'Maritime law'],
      );
    });

    test('a duplicate is dropped ignoring case, as the server does', () {
      expect(
        consultation(
          fields: <LegalField>[LegalField.criminal],
          practice: 'criminal law',
        ).legalSpecializationsToSend,
        <String>['Criminal Law'],
      );
    });

    test('the wire values are the contract spelling', () {
      expect(LegalField.values.map((LegalField f) => f.wireName), <String>[
        'Civil & Family Law',
        'Corporate & Commercial Law',
        'Criminal Law',
        'Labor & Employment Law',
        'Real Estate & Construction',
        'Taxation & Regulatory Compliance',
        'Government & Administrative Law',
        'Immigration & Nationality',
        'Intellectual Property & Creative Industries',
        'Special Legal Services',
      ]);
    });
  });

  group('the answer belongs to the concern', () {
    final RequestDraft picked = consultation(
      fields: <LegalField>[LegalField.laborEmployment],
      practice: 'Maritime law',
    );

    test('a new lawyer or a new time keeps it', () {
      expect(
        picked.withLawyer('enp-2', 'Ben').legalSpecializationsToSend,
        <String>['Labor & Employment Law', 'Maritime law'],
      );
      expect(
        picked
            .scheduledFor(DateTime.now().add(const Duration(days: 3)))
            .legalSpecializationsToSend,
        <String>['Labor & Employment Law', 'Maritime law'],
      );
    });

    test('switching to a notarisation clears it', () {
      expect(
        picked
            .withPurpose(AppointmentPurpose.notarization)
            .legalSpecializationsToSend,
        isEmpty,
      );
    });

    test('a draft put down and picked up again keeps it', () {
      expect(
        RequestDraft.fromDraftValues(
          picked.toDraftValues(),
        ).legalSpecializationsToSend,
        <String>['Labor & Employment Law', 'Maritime law'],
      );
    });
  });

  group('what leaves the phone', () {
    Future<Map<String, Object?>> sent(RequestDraft draft) async {
      final _Captured captured = _Captured();
      await HttpRequestClient(shellLike(captured)).submit(draft);
      return jsonDecode(jsonEncode(captured.options.single.data))
          as Map<String, Object?>;
    }

    test('a consultation sends its fields of law', () async {
      final Map<String, Object?> body = await sent(
        consultation(fields: <LegalField>[LegalField.criminal]),
      );
      expect(body['legalSpecializations'], <String>['Criminal Law']);
    });

    test('a notarisation does not mention them', () async {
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
      expect(body.containsKey('legalSpecializations'), isFalse);
    });
  });

  group('the screens', () {
    Widget wizard(
      RequestStep step,
      RequestDraft draft,
      void Function(RequestDraft) onChanged,
    ) => RequestWizardScreen(
      step: step,
      draft: draft,
      onBack: () {},
      onDraftChanged: onChanged,
      onAdvance: () {},
      onAddDocument: () {},
    );

    testWidgets('step 4 of a consultation is Details and asks', (
      WidgetTester tester,
    ) async {
      RequestDraft? recorded;
      await pumpComponent(
        tester,
        wizard(
          RequestStep.document,
          consultation(),
          (RequestDraft next) => recorded = next,
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(RequestWizardScreen)),
      );
      expect(find.text(l10n.reqStepDetails), findsOneWidget);
      expect(find.text(l10n.reqLegalFieldsTitle), findsOneWidget);

      final Finder criminal = find.byKey(
        const Key('request-legal-field-criminal'),
      );
      await tester.ensureVisible(criminal);
      await tester.tap(criminal);
      await tester.pump();
      expect(recorded?.legalFields, <LegalField>[LegalField.criminal]);
    });

    testWidgets('a notarisation document step does not ask', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        wizard(
          RequestStep.document,
          const RequestDraft(purpose: AppointmentPurpose.notarization),
          (RequestDraft _) {},
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      expect(find.byKey(const Key('request-legal-fields')), findsNothing);
    });

    testWidgets('the review step shows the picks', (WidgetTester tester) async {
      await pumpComponent(
        tester,
        wizard(
          RequestStep.review,
          consultation(fields: <LegalField>[LegalField.criminal]),
          (RequestDraft _) {},
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      expect(
        find.byKey(const Key('request-review-legal-fields')),
        findsOneWidget,
      );
      expect(find.textContaining('Criminal Law'), findsWidgets);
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
