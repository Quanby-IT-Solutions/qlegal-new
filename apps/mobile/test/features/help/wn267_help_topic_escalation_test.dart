import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `WN-267` — opening a help answer crashed the screen.
///
/// **A control nobody could press, and no words saying why.** `onChat` and `onCall` are
/// both nullable, and both their doc comments say a channel that cannot be reached gets no
/// control — "a control that would fail is worse than one that is not drawn". The screen
/// drew them anyway and passed the nulls straight to `onPressed`, so the Call button was
/// neither enabled nor explained. That is exactly what SF-08 asserts against, and the
/// assertion takes down the whole subtree rather than the one button:
///
///     SF-08: a disabled control must explain why it is unavailable and what to do.
///     'package:mobile/shared/widgets/q_button.dart': line 58
///
/// Staging configures no hotline, so `help_route.dart` passed `onCall: null` and **every**
/// help answer crashed on open. Every test here had passed both callbacks, which is why it
/// shipped.
void main() {
  Widget wrap(Widget child) => MaterialApp(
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
      child: Scaffold(body: child),
    ),
  );

  Widget topic({
    VoidCallback? onChat,
    VoidCallback? onCall,
    bool offline = false,
  }) => wrap(
    HelpTopicScreen(
      title: 'What is a jurat?',
      body: 'A jurat is a notarial act.',
      onChat: onChat,
      onCall: onCall,
      isOffline: offline,
      onBack: () {},
    ),
  );

  testWidgets('no hotline configured — the answer still opens', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(topic(onChat: () {}));
    await tester.pump();

    expect(
      tester.takeException(),
      isNull,
      reason:
          'this is the crash: onCall was null and the button was drawn anyway',
    );
    expect(find.text('What is a jurat?'), findsOneWidget);
    expect(find.text(l10n.helpChat), findsOneWidget);
    expect(
      find.text(l10n.helpCall),
      findsNothing,
      reason: 'there is no number to ring, so no control promises one',
    );
  });

  testWidgets('nobody on chat — the call control still stands alone', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(topic(onCall: () {}));
    await tester.pump();

    expect(tester.takeException(), isNull);
    expect(find.text(l10n.helpChat), findsNothing);
    expect(find.text(l10n.helpCall), findsOneWidget);
  });

  testWidgets('neither channel — the heading gets an answer, not empty space', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(topic());
    await tester.pump();

    expect(tester.takeException(), isNull);
    // FR-SUP-04 asks for escalation one tap away. Where there is none, "Still stuck?"
    // over nothing is the one outcome worse than a disabled button.
    expect(find.text(l10n.helpStillStuck), findsOneWidget);
    expect(
      find.text(l10n.helpNoEscalation(l10n.supTicketTitle)),
      findsOneWidget,
    );
    expect(find.byType(QButton), findsNothing);
  });

  testWidgets('offline with chat reachable is still a reason, not a removal', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(topic(onChat: () {}, onCall: () {}, offline: true));
    await tester.pump();

    expect(tester.takeException(), isNull);
    // The distinction the fix rests on: a channel that exists and is momentarily unusable
    // is disabled *with* a reason; one there is no route to at all is not drawn.
    expect(find.text(l10n.helpChat), findsOneWidget);
    expect(find.text(l10n.helpOfflineNotice), findsOneWidget);
    expect(find.text(l10n.helpCall), findsOneWidget);
  });
}
