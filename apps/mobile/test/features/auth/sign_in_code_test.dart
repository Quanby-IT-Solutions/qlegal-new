import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';

/// `WN-089` — the dead end BEN-6 would otherwise have shipped.
///
/// An account created by passwordless onboarding has no password. On a reinstall its owner
/// reaches Annex A screen 5, is correctly told they already have an account, and is routed
/// to sign-in — where, before this, the only control was a password they never set. SF-26
/// prohibits dead ends.
void main() {
  Widget app({String initialEmail = ''}) => ProviderScope(
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: LoginScreen(initialEmail: initialEmail),
    ),
  );

  group('WN089-T01 — sign-in offers a way in without a password', () {
    testWidgets('the entry is present and says what will happen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app());
      await tester.pump();

      // Named for the outcome, not the mechanism: "one-time passcode" is jargon to the
      // user this app is written for (SF-19).
      expect(find.text('Email me a sign-in code'), findsOneWidget);
    });

    testWidgets('it is a full-size target, like every other control (SF-10)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app());
      await tester.pump();

      final Finder entry = find.ancestor(
        of: find.text('Email me a sign-in code'),
        matching: find.byType(TextButton),
      );
      expect(tester.getSize(entry).height, greaterThanOrEqualTo(48));
    });

    testWidgets('it carries the address, so it is not typed twice', (
      WidgetTester tester,
    ) async {
      // The whole point of arriving here from ONB-5 is that the address is already known.
      await tester.pumpWidget(app(initialEmail: 'juan@example.ph'));
      await tester.pump();

      expect(find.text('juan@example.ph'), findsOneWidget);
    });
  });

  group('WN089-T02 — the redirect lets the code screen through', () {
    test('a user mid-onboarding who taps it is not bounced to Welcome', () {
      // **Asserted through `resolve`, not by inspecting the path.** `isAuthRoute` is an
      // exact-equality list, so `/login/code` being nested under `/login` buys it nothing
      // — the first version of this test checked the prefix, passed, and would have
      // shipped a control that silently did nothing. That is `WN-083` for the third time.
      final RouteDecision decision = RouteRules.resolve(
        location: AppRoutes.loginCode,
        isOnboardingDone: false,
        hasSession: false,
        isAuthenticated: false,
        resumeApplied: false,
        resume: null,
      );

      expect(decision.redirect, isNull);
    });
  });
}
