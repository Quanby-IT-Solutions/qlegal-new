import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

/// `WN-239`, `WN-240` — the notarised document is reachable from the session that produced
/// it, and reaching it does not cost the signer the session.
///
/// Everything the signer came to do ends with the notarial book entry, and the thing they
/// came *for* was reachable only by leaving the session and finding it in the document
/// list. The delivery screen it opens has existed the whole time with nothing linking to
/// it — `notarizedPdfReady` was carried into `SigningJourney` and read by nobody.
void main() {
  // The first version of this navigated to the delivery screen. That screen reads the
  // delivered-documents list, which is empty for a session that has only just finished, so
  // it said "no documents yet" — and the route change tore the live session down, dropping
  // the socket and returning the signer to the lobby. The second handed the file to the
  // system sheet, which kept the socket but backgrounded the app mid-call to read the
  // document in somebody else's reader; since `WN-265` it opens `NotarizedPdfViewerScreen`
  // on a local `Navigator`, so the session's route stays mounted beneath it. These check
  // the control itself, which is the part that decides whether anything is offered at all.
  Widget screen({VoidCallback? onViewDocument, VoidCallback? onSign}) =>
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
            body: NotarialSessionScreen(
              state: const NotarialSessionState(),
              notaryName: 'Atty. Vega',
              onToggle: (SessionControl _) {},
              onHelp: () {},
              onLeave: () {},
              onRejoin: () {},
              onDone: () {},
              onSign: onSign,
              onViewDocument: onViewDocument,
            ),
          ),
        ),
      );

  testWidgets('the control opens the document when there is one', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    bool opened = false;

    await tester.pumpWidget(screen(onViewDocument: () => opened = true));
    await tester.pump();

    await tester.tap(find.text(l10n.delViewDocument));
    await tester.pump();
    expect(opened, isTrue);
  });

  testWidgets('and is absent until the sealed PDF exists', (
    WidgetTester tester,
  ) async {
    // The notary seals and the file follows. A control offered in between opens a screen
    // with nothing on it, which reads as the document having been lost.
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(screen());
    await tester.pump();

    expect(find.text(l10n.delViewDocument), findsNothing);
  });

  testWidgets('it never competes with the signing action', (
    WidgetTester tester,
  ) async {
    // They belong to different moments — one before the act is finished and one after —
    // and two primary buttons at once would make the signer choose between them.
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(screen(onSign: () {}));
    await tester.pump();

    expect(find.text(l10n.vidSignNow), findsOneWidget);
    expect(find.text(l10n.delViewDocument), findsNothing);
  });
}
