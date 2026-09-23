import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// `PAL-20` (QA-DEL-1) AC1 — a completed act shows the completion screen, which leads to
/// the notarized document. AC3/AC4 — download and share are each available or unavailable
/// on their own, and each delivers or shares the document when it is available.
///
/// **Nothing used to navigate here.** The route was reachable before this ticket only
/// through `AppRoutes.documents`, which is empty for a session that has only just
/// finished (`deliveredDocumentsProvider` is local-only and nothing ever writes it) —
/// `WN-239`'s and `WN-240`'s notes cover that in full. This screen now renders the
/// existing `CompletionScreen` in place of the plain "it's over" state once the call has
/// ended and this signer's act is both complete and sealed, so the destination is reached
/// without a route change tearing the live call down.
void main() {
  Widget screen({
    NotarialSessionState state = const NotarialSessionState(),
    bool isSigningComplete = false,
    bool notarizedPdfReady = false,
    VoidCallback? onViewDocument,
    VoidCallback? onDownloadDocument,
    VoidCallback? onDone,
  }) => MaterialApp(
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
          state: state,
          notaryName: 'Atty. Reyes',
          isSigningComplete: isSigningComplete,
          notarizedPdfReady: notarizedPdfReady,
          onViewDocument: onViewDocument,
          onDownloadDocument: onDownloadDocument,
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: onDone ?? () {},
        ),
      ),
    ),
  );

  group(
    'the completion screen replaces "it\'s over" once the act is sealed',
    () {
      testWidgets(
        'Download and Share are stacked full width, and neither label breaks '
        'mid-word at 150% on an iPhone 16 Plus width',
        (WidgetTester tester) async {
          // Seen on a device: side by side, "Download" broke as "Downloa / d".
          tester.view.physicalSize = const Size(1290, 2796);
          tester.view.devicePixelRatio = 3;
          addTearDown(tester.view.reset);
          final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
          await tester.pumpWidget(
            MediaQuery(
              data: MediaQueryData.fromView(
                tester.view,
              ).copyWith(textScaler: const TextScaler.linear(1.5)),
              child: screen(
                state: const NotarialSessionState().ended(),
                isSigningComplete: true,
                notarizedPdfReady: true,
                onViewDocument: () {},
                onDownloadDocument: () {},
              ),
            ),
          );
          await tester.pump();

          final Rect download = tester.getRect(find.text(l10n.delDownload));
          final Rect share = tester.getRect(find.text(l10n.delShare));
          expect(
            share.top,
            greaterThanOrEqualTo(download.bottom),
            reason: 'Share sits below Download, not beside it',
          );
          expect(
            download.height,
            moreOrLessEquals(share.height, epsilon: 1),
            reason: 'both labels are one line; a wrapped "Download" is taller',
          );
        },
      );

      testWidgets('ended, complete and sealed shows it', (
        WidgetTester tester,
      ) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await tester.pumpWidget(
          screen(
            state: const NotarialSessionState().ended(),
            isSigningComplete: true,
            notarizedPdfReady: true,
            onViewDocument: () {},
            onDownloadDocument: () {},
          ),
        );
        await tester.pump();

        expect(find.text(l10n.delCompletedTitle), findsOneWidget);
        expect(
          find.text(l10n.vidEndedTitle),
          findsNothing,
          reason: 'the plain ended state must not still be drawn underneath it',
        );
      });

      testWidgets('Download and Share both call the session\'s own handler', (
        WidgetTester tester,
      ) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        bool downloaded = false;
        bool shared = false;
        await tester.pumpWidget(
          screen(
            state: const NotarialSessionState().ended(),
            isSigningComplete: true,
            notarizedPdfReady: true,
            onViewDocument: () => shared = true,
            onDownloadDocument: () => downloaded = true,
          ),
        );
        await tester.pump();

        await tester.tap(find.text(l10n.delDownload));
        await tester.pump();
        expect(downloaded, isTrue);
        expect(shared, isFalse);

        await tester.tap(find.text(l10n.delShare));
        await tester.pump();
        expect(
          shared,
          isTrue,
          reason:
              'the session offers one handler for the sealed PDF, not two — '
              '"share" reuses exactly what "view" already calls (`WN-240`)',
        );
      });

      testWidgets(
        '"View document" opens it the same way the session control does',
        (WidgetTester tester) async {
          final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
          bool viewed = false;
          await tester.pumpWidget(
            screen(
              state: const NotarialSessionState().ended(),
              isSigningComplete: true,
              notarizedPdfReady: true,
              onViewDocument: () => viewed = true,
              onDownloadDocument: () {},
            ),
          );
          await tester.pump();

          await tester.tap(find.text(l10n.delViewDocument));
          await tester.pump();
          expect(viewed, isTrue);
        },
      );

      testWidgets(
        '"Back to Home" calls onDone, same as the plain ended state',
        (WidgetTester tester) async {
          final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
          bool done = false;
          await tester.pumpWidget(
            screen(
              state: const NotarialSessionState().ended(),
              isSigningComplete: true,
              notarizedPdfReady: true,
              onViewDocument: () {},
              onDownloadDocument: () {},
              onDone: () => done = true,
            ),
          );
          await tester.pump();

          await tester.tap(find.text(l10n.delBackToHome));
          await tester.pump();
          expect(done, isTrue);
        },
      );
    },
  );

  group('anything short of complete-and-sealed keeps today\'s ended state', () {
    testWidgets('ended, and the act was never completed', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(state: const NotarialSessionState().ended()),
      );
      await tester.pump();

      expect(find.text(l10n.vidEndedTitle), findsOneWidget);
      expect(find.text(l10n.delCompletedTitle), findsNothing);
    });

    testWidgets('ended and complete, but the seal has not arrived', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(
          state: const NotarialSessionState().ended(),
          isSigningComplete: true,
          notarizedPdfReady: false,
        ),
      );
      await tester.pump();

      expect(
        find.text(l10n.vidEndedTitle),
        findsOneWidget,
        reason:
            'the notary seals and the file follows; offered before then this '
            'would open a screen with nothing on it',
      );
      expect(find.text(l10n.delCompletedTitle), findsNothing);
    });

    testWidgets('complete and sealed, but the call has not ended', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(
          isSigningComplete: true,
          notarizedPdfReady: true,
          onViewDocument: () {},
          onDownloadDocument: () {},
        ),
      );
      await tester.pump();

      expect(
        find.text(l10n.delCompletedTitle),
        findsNothing,
        reason:
            'this replaces the ended state, not the live one — the existing '
            'inline View document / Download controls carry this moment '
            'while the call is still up',
      );
      expect(find.text(l10n.delViewDocument), findsOneWidget);
    });
  });

  group('layout', () {
    testWidgets('the completion state survives 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'pal-20/session-completion',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotarialSessionScreen(
          state: const NotarialSessionState().ended(),
          notaryName: 'Atty. Reyes',
          isSigningComplete: true,
          notarizedPdfReady: true,
          onViewDocument: () {},
          onDownloadDocument: () {},
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
        ),
      );
    });
  });
}
