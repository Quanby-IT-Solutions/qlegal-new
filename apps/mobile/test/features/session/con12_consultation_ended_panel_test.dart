import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_processing_panel.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// CON-12 (PAL-63) — an ended consultation promises nothing that will not arrive.
///
/// A consultation has no signing project, so the notarised PDF never exists and the
/// notarisation panel's "the notary is completing your document" was a promise nobody
/// would keep, beside a spinner that never stopped (FR-VID-10).
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<void> pumpEnded(
    WidgetTester tester, {
    required bool isConsultation,
  }) => pumpComponent(
    tester,
    NotarialSessionScreen(
      state: const NotarialSessionState().ended(),
      notaryName: 'Atty. Maria Reyes',
      onToggle: (_) {},
      onHelp: () {},
      onLeave: () {},
      onRejoin: () {},
      onDone: () {},
      isConsultation: isConsultation,
      // Everything the notarisation block would draw, supplied anyway: the consultation
      // branch must ignore it rather than merely not receive it.
      notarizedPdfReady: true,
      documentPassword: 'secret',
      documentReadyWindow: 'within 24 hours',
      onViewDocument: () {},
      onDownloadDocument: () {},
    ),
    chrome: PumpChrome.page,
    theme: AppTheme.light(),
  );

  testWidgets('CON12-T01: a consultation shows its own copy and no document '
      'block', (WidgetTester tester) async {
    await pumpEnded(tester, isConsultation: true);
    expect(find.text('This consultation session is complete.'), findsOneWidget);
    expect(
      find.text(
        "Your receipt and the session details stay available. You'll find "
        'this consultation in My documents.',
      ),
      findsOneWidget,
    );
    expect(find.byType(SessionProcessingPanel), findsNothing);
    expect(find.byKey(const Key('session-read-document')), findsNothing);
    expect(find.byKey(const Key('session-processing-action')), findsNothing);
    expect(
      find.byKey(const Key('session-consultation-ended-action')),
      findsOneWidget,
    );
    expect(find.textContaining('notary is completing'), findsNothing);
    expect(find.textContaining('within 24 hours'), findsNothing);
  });

  testWidgets('CON12-T02: a notarisation ended panel is unchanged', (
    WidgetTester tester,
  ) async {
    await pumpEnded(tester, isConsultation: false);
    expect(find.byType(SessionProcessingPanel), findsOneWidget);
    expect(find.byKey(const Key('session-processing-action')), findsOneWidget);
    expect(find.text('This consultation session is complete.'), findsNothing);
  });

  testWidgets('CON12-T03: a consultation shows no document password panel', (
    WidgetTester tester,
  ) async {
    await pumpEnded(tester, isConsultation: true);
    expect(find.byType(QDocumentPasswordPanel), findsNothing);
  });
}
