import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';
import 'package:mobile/features/request/presentation/widgets/request_document_step.dart';

/// `CON-DEV-16` — notarial and wrong-platform words a consultation client met on the device
/// pass (CON-21, 2026-10-09, Android emulator, release build on staging), one test per
/// sentence that was wrong on screen.
void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  Widget app(Widget child, {bool scroll = true}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: scroll ? SingleChildScrollView(child: child) : child),
  );

  testWidgets('CONDEV16-T01 — the meeting step of a consultation does not '
      'ask how "the notarization" should happen', (WidgetTester tester) async {
    await tester.pumpWidget(
      app(
        RequestModeStep(
          purpose: AppointmentPurpose.consultation,
          onChosen: (_) {},
          onContinue: () {},
          onRecordingChanged: (_) {},
        ),
        // Pinned Continue (MQA-13 Z): the step needs a bounded page.
        scroll: false,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(l10n.reqModeNeededConsultation), findsOneWidget);
    expect(find.text(l10n.reqModeIntro), findsNothing);
  });

  testWidgets('CONDEV16-T02 — after a consultation request, the notification '
      'card names the consultation and the lawyer', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      app(
        NotificationPrePrompt(
          moment: PermissionMoment.requestSubmitted,
          isConsultation: true,
          onAllow: () {},
          onDecline: () {},
        ),
      ),
    );
    expect(find.text(l10n.notCategoryConsultation), findsOneWidget);
    expect(find.text(l10n.notPrePromptBodyConsultation), findsOneWidget);
    expect(find.text(l10n.notCategorySession), findsNothing);
    expect(find.text(l10n.notPrePromptBody), findsNothing);
  });

  test('CONDEV16-T03 — "My requests" is where a consultation is, because '
      'that is what the screen is called', () {
    expect(l10n.vidEndedConsultationBody, contains(l10n.docListTitle));
    expect(
      l10n.vidConsultationDocumentNotViewable('Deed'),
      contains(l10n.docListTitle),
    );
    expect(l10n.vidEndedConsultationBody, isNot(contains('My documents')));
  });

  group('CONDEV16-T04 — "Choose from files" names the sources of the '
      'platform it runs on', () {
    for (final TargetPlatform platform in <TargetPlatform>[
      TargetPlatform.android,
      TargetPlatform.iOS,
    ]) {
      testWidgets(platform.name, (WidgetTester tester) async {
        debugDefaultTargetPlatformOverride = platform;
        try {
          await tester.pumpWidget(
            app(
              AddDocumentScreen(onChoose: (_) {}, onBack: () {}),
              scroll: false,
            ),
          );
          await tester.pumpAndSettle();
          final String expected = platform == TargetPlatform.android
              ? l10n.docSourceFileSubtitleAndroid
              : l10n.docSourceFileSubtitle;
          expect(find.textContaining(expected), findsWidgets);
          if (platform == TargetPlatform.android) {
            expect(find.textContaining('iCloud'), findsNothing);
          }
        } finally {
          debugDefaultTargetPlatformOverride = null;
        }
      });
    }
  });

  testWidgets(
    'CONDEV16-T05 — with a document attached, the control adds another; it never says "Retake"',
    (WidgetTester tester) async {
      await tester.pumpWidget(
        app(
          RequestDocumentStep(
            draft: const RequestDraft(
              purpose: AppointmentPurpose.consultation,
              documents: <RequestDocument>[
                RequestDocument(
                  fileObjectIds: <String>['f1'],
                  title: 'Affidavit-of-Loss-SAMPLE',
                ),
              ],
            ),
            onAdvance: () {},
            onAddDocument: () {},
          ),
          scroll: false,
        ),
      );
      await tester.pumpAndSettle();
      // MUL-3: attaching more appends, so the control is Add another document.
      expect(find.text(l10n.reqDocumentAddAnother), findsOneWidget);
      expect(find.text(l10n.docCaptureRetake), findsNothing);
    },
  );

  testWidgets('CONDEV16-T06 — a list row never reads two full stops in a row', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: Scaffold(
            body: DocumentListScreen(
              list: DocumentList(
                documents: <DocumentSummary>[
                  DocumentSummary(
                    id: 'r-1',
                    title: 'Affidavit-of-Loss-SAMPLE',
                    status: PlainStatus.quoteReady,
                    purpose: AppointmentPurpose.consultation,
                    // The date after the detail sentence is where the doubling was.
                    updatedAt: DateTime.utc(2026, 10, 9, 1),
                  ),
                ],
                isStale: false,
              ),
              now: DateTime.utc(2026, 10, 9, 1),
              onOpen: (_) {},
              onGetHelp: (_) {},
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    try {
      // The row's own sentence ends in a full stop ("...until you agree."), which the
      // old `join('. ')` doubled.
      expect(find.bySemanticsLabel(RegExp(r'until you agree')), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp(r'\.\.')), findsNothing);
    } finally {
      handle.dispose();
    }
  });

  testWidgets('CONDEV16-T07 — the Consultations tab never speaks of a notary', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: AnalyticsScope(
          service: AnalyticsService(
            sink: RecordingAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
            ),
          ),
          child: Scaffold(
            body: DocumentListScreen(
              // Consultations only, so the Consultations tab is the one open.
              list: const DocumentList(
                documents: <DocumentSummary>[
                  DocumentSummary(
                    id: 'r-1',
                    title: 'Consultation',
                    status: PlainStatus.waitingForNotary,
                    purpose: AppointmentPurpose.consultation,
                  ),
                  DocumentSummary(
                    id: 'r-2',
                    title: 'Affidavit-of-Loss-SAMPLE',
                    status: PlainStatus.quoteReady,
                    purpose: AppointmentPurpose.consultation,
                  ),
                ],
                isStale: false,
              ),
              now: DateTime.utc(2026, 10, 9, 1),
              onOpen: (_) {},
              onGetHelp: (_) {},
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    try {
      expect(
        find.bySemanticsLabel(RegExp(l10n.docStatusWaitingForLawyer)),
        findsWidgets,
      );
      expect(
        find.bySemanticsLabel(RegExp(l10n.docStatusWaitingForNotary)),
        findsNothing,
      );
    } finally {
      handle.dispose();
    }
  });
}
