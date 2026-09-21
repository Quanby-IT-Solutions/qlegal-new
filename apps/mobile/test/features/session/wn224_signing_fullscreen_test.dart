import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

/// `WN-224` — the signing page gets the screen, not the top half of it.
///
/// The sheet was drawn inside the video Stack, so the provider's page was squeezed above a
/// status line, a control row and the *Sign now* button that opened it. On a phone that
/// leaves a legal instrument in a letterbox — and the button underneath is worse than
/// untidy: it asks the server for a second single-use link and reloads the page over a
/// signature already part-way through.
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

  Widget screen({required VoidCallback onSign, Widget? signing}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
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
          signActionLabel: 'Sign now',
          signingStatus: 'Waiting for your signature',
          signing: signing,
        ),
      ),
    ),
  );

  testWidgets('the signing sheet covers the whole session screen', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      screen(
        onSign: () {},
        signing: const ColoredBox(
          key: Key('signing-sheet'),
          color: Color(0xFF102030),
        ),
      ),
    );
    await tester.pump();

    expect(
      tester.getRect(find.byKey(const Key('signing-sheet'))),
      tester.getRect(find.byType(NotarialSessionScreen)),
      reason:
          'a document read on a phone needs every pixel of it, not the space left over '
          'above the controls',
    );
  });

  testWidgets('the action that opened it cannot be tapped through the sheet', (
    WidgetTester tester,
  ) async {
    int opened = 0;
    await tester.pumpWidget(screen(onSign: () => opened++));
    await tester.pump();

    // The button works while nothing is over it — otherwise the assertion below proves
    // nothing about the sheet.
    await tester.tap(find.text('Sign now'));
    expect(opened, 1);

    final Offset where = tester.getCenter(find.text('Sign now'));
    await tester.pumpWidget(
      screen(
        onSign: () => opened++,
        signing: const ColoredBox(
          key: Key('signing-sheet'),
          color: Color(0xFF102030),
        ),
      ),
    );
    await tester.pump();

    // `tapAt`, not `tap`: the point is that a touch at those coordinates lands on the
    // sheet, which is exactly what a user's thumb does.
    await tester.tapAt(where);
    expect(
      opened,
      1,
      reason:
          'tapping through would open a second signing link and reload the page over a '
          'signature in progress',
    );
  });
}
