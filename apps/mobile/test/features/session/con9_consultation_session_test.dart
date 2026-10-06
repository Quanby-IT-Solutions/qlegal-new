import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';

import '../../support/harness.dart';

/// CON-9 (PAL-61) — a consultation session is not a notarisation session.
///
/// The server refuses signing, the book entry and the attestation for a consultation
/// ("Documents are view-only"). So the journey resolves to [SigningStage.viewOnly] before
/// anything is read, never passing through [SigningStage.unknown] (which deliberately still
/// offers "Sign now" for a notarisation, `WN-210`), and the live view words the session as a
/// consultation and lists its documents view-only.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  SigningJourney journey({
    required bool isConsultation,
    String? documentFileId = 'file-1',
  }) => SigningJourney.from(
    documentFileId: documentFileId,
    roster: null,
    enb: const EnbSigningStatus.notStarted(),
    email: 'client@example.com',
    isConsultation: isConsultation,
  );

  group('CON9-T01: a consultation journey never offers signing', () {
    test('before the roster is read', () {
      final SigningJourney j = journey(isConsultation: true);
      expect(j.stage, SigningStage.viewOnly);
      expect(j.canSignDocument, isFalse);
      expect(j.canSignBookEntry, isFalse);
      expect(j.needsAcknowledgement, isFalse);
    });

    test('with no document either', () {
      expect(
        journey(isConsultation: true, documentFileId: null).stage,
        SigningStage.viewOnly,
      );
    });

    test('while a notarisation with the same unread roster still does '
        '(WN-210)', () {
      final SigningJourney j = journey(isConsultation: false);
      expect(j.stage, SigningStage.unknown);
      expect(j.canSignDocument, isTrue);
    });
  });

  Future<void> pumpLive(
    WidgetTester tester, {
    required bool isConsultation,
    List<ConsultationDocumentEntry> documents =
        const <ConsultationDocumentEntry>[],
    VoidCallback? onSign,
    NotarialSessionState state = const NotarialSessionState(),
  }) => pumpComponent(
    tester,
    NotarialSessionScreen(
      state: state,
      notaryName: 'Atty. Maria Reyes',
      onToggle: (_) {},
      onHelp: () {},
      onLeave: () {},
      onRejoin: () {},
      onDone: () {},
      isConsultation: isConsultation,
      consultationDocuments: documents,
      onSign: onSign,
      signingStatus: isConsultation
          ? "This is a consultation. Your lawyer goes through your documents "
                "with you, and there's nothing to sign."
          : null,
    ),
    chrome: PumpChrome.page,
    theme: AppTheme.light(),
  );

  testWidgets('CON9-T02: the consultation live view has no sign action and '
      'is worded as a consultation', (WidgetTester tester) async {
    await pumpLive(
      tester,
      isConsultation: true,
      state: const NotarialSessionState(
        phase: ConnectionPhase.notaryNotJoinedYet,
      ),
    );
    expect(find.text('Sign now'), findsNothing);
    expect(find.text('Consultation'), findsOneWidget);
    expect(find.text('Notary Session'), findsNothing);
    expect(find.text('Waiting for your lawyer to join'), findsOneWidget);
    expect(find.textContaining('notary', findRichText: true), findsNothing);
  });

  testWidgets('CON9-T03: two attached documents are listed view-only, and '
      'one opens', (WidgetTester tester) async {
    final List<String> opened = <String>[];
    await pumpLive(
      tester,
      isConsultation: true,
      documents: <ConsultationDocumentEntry>[
        ConsultationDocumentEntry(
          name: 'Lease contract',
          onOpen: () => opened.add('Lease contract'),
        ),
        const ConsultationDocumentEntry(name: 'Photo of title'),
      ],
    );
    // One control in the live view; the list is in its sheet.
    expect(find.text('Open Lease contract'), findsNothing);
    final Finder button = find.byKey(
      const Key('session-consultation-documents'),
    );
    await tester.ensureVisible(button);
    await tester.pumpAndSettle();
    await tester.tap(button);
    await tester.pumpAndSettle();
    expect(find.text('Documents (view only)'), findsWidgets);
    final Finder open = find.text('Open Lease contract');
    await tester.ensureVisible(open);
    await tester.pumpAndSettle();
    expect(
      find.text(
        "Photo of title can't be opened here. You'll find it in My documents.",
      ),
      findsOneWidget,
    );
    await tester.tap(open);
    await tester.pumpAndSettle();
    expect(opened, <String>['Lease contract']);
  });

  test('a session document is a PDF only by its MIME type', () {
    expect(
      const SessionDocument(
        fileObjectId: 'f',
        name: 'x',
        mimeType: 'application/pdf',
      ).isPdf,
      isTrue,
    );
    expect(
      const SessionDocument(
        fileObjectId: 'f',
        name: 'x',
        mimeType: 'image/jpeg',
      ).isPdf,
      isFalse,
    );
  });

  testWidgets('CON10-T03: a consultation offers the client no upload control, '
      'and says where documents come from', (WidgetTester tester) async {
    await pumpLive(tester, isConsultation: true);
    await tester.tap(find.byKey(const Key('session-consultation-documents')));
    await tester.pumpAndSettle();
    expect(
      find.text(
        'Documents are shared by attaching them when the consultation is '
        'booked.',
      ),
      findsOneWidget,
    );
    expect(find.textContaining('Upload'), findsNothing);
    expect(find.textContaining('upload'), findsNothing);
  });
}
