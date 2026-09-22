import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

import '../../support/harness.dart';

/// The session screen still has to fit once the act is finished.
///
/// **Found on a live run, 2026-09-22.** After both signatures and the notarial book entry,
/// the screen renders — all at once — the signing status line, **View document**,
/// **Download**, the document-password panel, the audio-only notice and the control row.
/// Those are all inflexible children of one [Column] whose only flexible child is the video
/// [Expanded], so once they stop fitting the video collapses to zero and the Column still
/// overflows. On an iPhone 17 in release it read `BOTTOM OVERFLOWED BY 16 PIXELS`, over the
/// panel carrying the password the user needs to open their own document.
///
/// The screen is exercised at [kSmallestSupportedScreen], where the squeeze is worst.
void main() {
  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  /// The screen exactly as the end of a completed act builds it.
  Widget completedAct({required bool hasCamera}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        body: NotarialSessionScreen(
          state: const NotarialSessionState(),
          notaryName: 'Atty. Reyes',
          isAvailable: true,
          hasCamera: hasCamera,
          hasMicrophone: true,
          // Every control the finished act turns on, together.
          signingStatus:
              "Your notarial book entry is signed. That's everything you "
              'needed to do.',
          onViewDocument: () {},
          onDownloadDocument: () {},
          documentPassword: '4q5zJ8YFXgB8',
          onCopyDocumentPassword: (String _) async {},
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
        ),
      ),
    ),
  );

  testWidgets('the finished act fits the smallest supported screen', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(completedAct(hasCamera: true));
    await tester.pump();

    expect(
      tester.takeException(),
      isNull,
      reason:
          'the completed-act panel overflowed the session Column; the block '
          'below the video grows with state and must not push past the screen',
    );
  });

  testWidgets('and fits with the audio-only notice on top of it', (
    WidgetTester tester,
  ) async {
    // The worst case, and the one that was actually hit: a device with no camera adds
    // three more lines of notice directly above the control row.
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(completedAct(hasCamera: false));
    await tester.pump();

    expect(tester.takeException(), isNull);
  });

  testWidgets('the controls and the password stay reachable', (
    WidgetTester tester,
  ) async {
    // Fitting by clipping would satisfy the assertions above and still lose the two things
    // the screen exists to offer at this point: the way out, and the password.
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await tester.pumpWidget(completedAct(hasCamera: false));
    await tester.pump();

    expect(find.text('4q5zJ8YFXgB8'), findsOneWidget);
    expect(find.byIcon(Icons.call_end), findsOneWidget);
  });
}
