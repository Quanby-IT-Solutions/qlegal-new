import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';

/// MQA-13 V (iOS, 2026-11-06): signed out, the help sheet offered nothing to act on. No
/// hotline is configured (open item #9), and chat needs a session, so the user the
/// sheet is shown to after failed sign-ins (SF-29) had no way to reach support. The
/// server already takes a support message without a session (`POST /tickets`), so the
/// signed-out sheet offers "Leave us a message", on a route that needs no sign-in.
void main() {
  Future<void> pumpSheet(
    WidgetTester tester, {
    SupportChatOpener? chat,
    VoidCallback? leaveMessage,
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: SupportSheet(
              isOffline: false,
              onDismiss: () {},
              onOpenChat: chat,
              onLeaveMessage: leaveMessage,
              onDial: (Uri uri) async => true,
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('signed out, the sheet offers a message that needs no sign-in', (
    WidgetTester tester,
  ) async {
    int opened = 0;
    await pumpSheet(tester, leaveMessage: () => opened++);

    expect(find.text('Leave us a message'), findsOneWidget);
    await tester.tap(find.text('Leave us a message'));
    expect(opened, 1);
  });

  testWidgets('signed in, chat is the channel and no message tile is added', (
    WidgetTester tester,
  ) async {
    await pumpSheet(tester, chat: (SupportContext c) async {});

    expect(find.text('Leave us a message'), findsNothing);
  });

  for (final bool onboardingDone in <bool>[false, true]) {
    test('the router lets a signed-out user reach the form '
        '(onboarding done: $onboardingDone)', () {
      final RouteDecision decision = RouteRules.resolve(
        location: AppRoutes.supportMessage,
        isOnboardingDone: onboardingDone,
        hasSession: false,
        resume: null,
        resumeApplied: true,
      );
      expect(decision.redirect, isNull);
    });
  }

  test('the message form is a route anyone can open', () {
    final AppRoute? route = RouteRegistry.byPath(AppRoutes.supportMessage);
    expect(route, isNotNull);
    expect(route!.gate, RouteGate.open);
  });
}
