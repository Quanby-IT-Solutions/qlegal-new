import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

/// Seen on an Android emulator in a live session (2026-09-23): the weak-connection
/// banner's "Switch to audio only" was the stock outlined button, a primary-coloured
/// label on the banner's dark inverse surface, and close to unreadable. The label must
/// meet 4.5:1 against whatever is actually behind it, in both themes.
void main() {
  double contrast(Color a, Color b) {
    final double la = a.computeLuminance();
    final double lb = b.computeLuminance();
    final double hi = la > lb ? la : lb;
    final double lo = la > lb ? lb : la;
    return (hi + 0.05) / (lo + 0.05);
  }

  Widget screen(ThemeData theme) => MaterialApp(
    theme: theme,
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
          state: const NotarialSessionState(isConnectionWeak: true),
          notaryName: 'Atty. Reyes',
          onSwitchToAudioOnly: () {},
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
        ),
      ),
    ),
  );

  for (final (String name, ThemeData theme) in <(String, ThemeData)>[
    ('light', AppTheme.light()),
    ('dark', AppTheme.dark()),
  ]) {
    testWidgets('"Switch to audio only" is readable on the banner ($name)', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(theme));
      await tester.pump();

      final Finder button = find.widgetWithText(
        OutlinedButton,
        l10n.vidWeakConnectionAction,
      );
      expect(button, findsOneWidget);

      final ThemeData local = Theme.of(tester.element(button));
      final ButtonStyle? style = local.outlinedButtonTheme.style;
      final Color label =
          style?.foregroundColor?.resolve(<WidgetState>{}) ??
          theme.colorScheme.primary;
      // With no fill, the label sits on the banner itself.
      final Color behind =
          style?.backgroundColor?.resolve(<WidgetState>{}) ??
          theme.colorScheme.inverseSurface;

      expect(
        contrast(label, behind),
        greaterThanOrEqualTo(4.5),
        reason: 'label $label on $behind',
      );
      expect(
        contrast(behind, theme.colorScheme.inverseSurface),
        greaterThanOrEqualTo(3),
        reason: 'the button must stand out from the banner it sits on',
      );
    });
  }
}
