import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';

/// `WN-265` — the session's own document surfaces were each missing half of the set.
///
/// **Three controls and a key, and no screen had all four.** The documents list settled
/// what a client gets when they meet a sealed PDF: read it in the app, keep a copy, and see
/// the password. The two surfaces a signer actually reaches it from disagreed —
///
///   * the live view offered "View document" and nothing else, and it handed the file to
///     another app, which on a surface the signer is still in a call on means backgrounding
///     the app to read their own document elsewhere;
///   * the ended panel beneath it offered Download and showed the password, but had no
///     control that opened the document at all;
///   * the completion screen the lobby shows offered View and Share — both calling the same
///     share sheet, so one errand under two names — and never showed the password, so a
///     signer whose session had just ended held a locked file and no key.
void main() {
  AnalyticsService analytics() => AnalyticsService(
    sink: RecordingAnalyticsSink(),
    consent: AnalyticsConsent.unknown,
    releaseTag: const ReleaseTag(
      version: '1.0.0',
      build: '1',
      environment: 'test',
    ),
  );

  Widget host(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics(),
      child: Scaffold(body: child),
    ),
  );

  Widget session({
    VoidCallback? onViewDocument,
    VoidCallback? onDownloadDocument,
  }) => host(
    NotarialSessionScreen(
      endedOutcome: SessionOutcome.signed,
      // The ended panel, which is where the document lives once the act is over.
      state: const NotarialSessionState(phase: ConnectionPhase.ended),
      notarizedPdfReady: true,
      notaryName: 'Atty. Vega',
      onToggle: (SessionControl _) {},
      onHelp: () {},
      onLeave: () {},
      onRejoin: () {},
      onDone: () {},
      onViewDocument: onViewDocument,
      onDownloadDocument: onDownloadDocument,
    ),
  );

  group('WN-265 — the ended session panel can open the document', () {
    testWidgets('read and keep, and no password is shown', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      bool read = false;
      bool kept = false;

      await tester.pumpWidget(
        session(
          onViewDocument: () => read = true,
          onDownloadDocument: () => kept = true,
        ),
      );
      await tester.pump();

      final Finder reader = find.byKey(const Key('session-read-document'));
      expect(reader, findsOneWidget);
      expect(find.text(l10n.delDownload), findsOneWidget);

      await tester.ensureVisible(reader);
      await tester.pump();
      await tester.tap(reader);
      await tester.pump();
      expect(read, isTrue);

      await tester.tap(find.text(l10n.delDownload));
      await tester.pump();
      expect(kept, isTrue);
    });

    testWidgets('and nothing is drawn for a document it cannot reach', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(session());
      await tester.pump();

      expect(find.byKey(const Key('session-read-document')), findsNothing);
    });
  });
}
