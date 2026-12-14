import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

/// `WN-203` — every control in the session row does something.
///
/// Help reached this state by being fixed twice: `go` ended the notarial session
/// (`WN-201`), and the `push` that replaced it silently did nothing, because `/help` is a
/// branch of the bottom-nav shell and a full-screen route outside the shell cannot push
/// one. Neither failure was caught, because nothing tapped the controls and asserted a
/// consequence. This does.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Widget screen({
    required void Function(SessionControl) onToggle,
    required VoidCallback onHelp,
    required VoidCallback onLeave,
  }) => MaterialApp(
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
          onToggle: onToggle,
          onHelp: onHelp,
          onLeave: onLeave,
          onRejoin: () {},
          onDone: () {},
        ),
      ),
    ),
  );

  testWidgets('every control reports a consequence when tapped', (
    WidgetTester tester,
  ) async {
    final List<SessionControl> toggled = <SessionControl>[];
    bool helped = false;
    await tester.pumpWidget(
      screen(
        onToggle: toggled.add,
        onHelp: () => helped = true,
        onLeave: () {},
      ),
    );
    await tester.pump();

    // The bar's two. Labels change with state, so each is found by the label it
    // currently carries.
    for (final String label in <String>['Mute', 'Camera']) {
      await tester.tap(find.byTooltip(label));
      await tester.pump();
    }
    await tester.tap(find.byKey(const Key('session-tab-more')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('session-control-speaker')));
    await tester.pump();
    expect(toggled, <SessionControl>[
      SessionControl.microphone,
      SessionControl.camera,
      SessionControl.speaker,
    ]);

    // Help — the one that was dead.
    await tester.tap(find.byKey(const Key('session-control-help')));
    await tester.pump();
    expect(
      helped,
      isTrue,
      reason:
          'Help was wired to a shell branch a full-screen route cannot push, so the '
          'button did nothing at all',
    );
  });

  testWidgets('End asks before it ends anything (SF-24)', (
    WidgetTester tester,
  ) async {
    bool left = false;
    await tester.pumpWidget(
      screen(
        onToggle: (SessionControl _) {},
        onHelp: () {},
        onLeave: () => left = true,
      ),
    );
    await tester.pump();

    await tester.tap(find.text('Leave'));
    await tester.pumpAndSettle();

    // Leaving mid-act is destructive, so it confirms first.
    expect(find.text('Leave this session?'), findsOneWidget);
    expect(find.textContaining("isn't finished"), findsOneWidget);

    // **Declining must actually decline.** Asserting only that nothing had happened while
    // the dialog was still open passed even with the confirmation ignored entirely — the
    // dialog was open either way. Choosing to stay is what tells the two apart.
    await tester.tap(find.text('Stay in the session'));
    await tester.pumpAndSettle();
    expect(
      left,
      isFalse,
      reason:
          'ending a notarial act the user declined to end is the SF-24 failure',
    );
  });

  testWidgets('confirming End actually leaves', (WidgetTester tester) async {
    // The other half: a confirmation that leads nowhere is as broken as no confirmation.
    bool left = false;
    await tester.pumpWidget(
      screen(
        onToggle: (SessionControl _) {},
        onHelp: () {},
        onLeave: () => left = true,
      ),
    );
    await tester.pump();

    await tester.tap(find.text('Leave'));
    await tester.pumpAndSettle();

    // The dialog's own words. QButton.destructive refuses "OK", "Yes" and the rest, so
    // the confirm control names the act.
    final Finder confirm = find.text('Leave the session');
    expect(
      confirm,
      findsOneWidget,
      reason: 'the dialog must name the destructive act, not offer a bare Yes',
    );
    expect(find.text('Stay in the session'), findsOneWidget);
    await tester.tap(confirm);
    await tester.pumpAndSettle();
    expect(left, isTrue);
  });
}
