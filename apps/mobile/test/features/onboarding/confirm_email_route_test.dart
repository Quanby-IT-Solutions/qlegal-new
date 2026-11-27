import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/confirm_email_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// PAL-111 — the email code step for an account that is already signed in.
///
/// [ConfirmEmailRoute] is the same `VerifyEmailScreen` the sign-up flow uses, fed from
/// the profile instead of the sign-up draft, and it leaves by popping a bool.
void main() {
  const UserProfile unconfirmed = UserProfile(
    id: 'u1',
    name: 'Juan Cruz',
    email: 'juan@example.ph',
    isEmailVerified: false,
  );

  late _Verifier verifier;
  late int profileReads;
  late Completer<UserProfile?>? gate;

  setUp(() {
    verifier = _Verifier();
    profileReads = 0;
    gate = null;
  });

  /// Pumps a launcher page whose button pushes the route and records what it popped.
  /// [pushed] false mounts the route at `/confirm-email` with nothing beneath it.
  Future<List<bool?>> pump(
    WidgetTester tester, {
    bool pushed = true,
    bool settle = true,
  }) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final List<bool?> results = <bool?>[];
    final GoRouter router = GoRouter(
      initialLocation: pushed ? '/launch' : AppRoutes.confirmEmail,
      routes: <RouteBase>[
        GoRoute(
          path: '/launch',
          builder: (BuildContext context, _) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () async => results.add(
                  await context.push<bool>(AppRoutes.confirmEmail),
                ),
                child: const Text('open'),
              ),
            ),
          ),
        ),
        GoRoute(
          path: AppRoutes.confirmEmail,
          builder: (_, _) => const ConfirmEmailRoute(),
        ),
        GoRoute(
          path: AppRoutes.home,
          builder: (_, _) => const Scaffold(body: Text('home-screen')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        retry: (int _, Object _) => null,
        overrides: [
          currentProfileProvider.overrideWith((Ref ref) {
            profileReads++;
            final Completer<UserProfile?>? held = gate;
            return held != null ? held.future : Future.value(unconfirmed);
          }),
          onboardingEmailVerifierProvider.overrideWithValue(
            (String _) => verifier,
          ),
          openEmailAppProvider.overrideWithValue(() async {}),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
          builder: (BuildContext context, Widget? child) => AnalyticsScope(
            service: AnalyticsService.disabled(),
            child: child!,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    if (pushed) {
      await tester.tap(find.text('open'));
      // The loading view spins forever, so a held profile can only be pumped by frame.
      if (settle) {
        await tester.pumpAndSettle();
      } else {
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 500));
      }
    }
    return results;
  }

  testWidgets('waits for the profile before showing the code step', (
    WidgetTester tester,
  ) async {
    gate = Completer<UserProfile?>();
    await pump(tester, settle: false);

    expect(find.byType(QLoadingView), findsOneWidget);
    expect(find.text('Verify your email.'), findsNothing);
    expect(verifier.requestCalls, 0, reason: 'no address known, no code sent');

    gate!.complete(unconfirmed);
    await tester.pumpAndSettle();
    expect(find.text('Verify your email.'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('uses the profile address, asks for a code, and offers no '
      'sign-up exits', (WidgetTester tester) async {
    await pump(tester);

    expect(find.text('juan@example.ph'), findsOneWidget);
    expect(verifier.requestCalls, 1);
    expect(find.text('Change email'), findsNothing);
    expect(find.text('Verify later'), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('a wrong code keeps the step open and pops nothing', (
    WidgetTester tester,
  ) async {
    final List<bool?> results = await pump(tester);

    await tester.enterText(find.byType(EditableText), '000000');
    await tester.pumpAndSettle();

    expect(verifier.submitted, <String>['000000']);
    expect(results, isEmpty);
    expect(find.text('Verify your email.'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('the right code pops true and refreshes the held-back data', (
    WidgetTester tester,
  ) async {
    final List<bool?> results = await pump(tester);
    final int readsBefore = profileReads;

    await tester.enterText(find.byType(EditableText), '123456');
    await tester.pumpAndSettle();

    expect(results, <bool?>[true]);
    expect(find.text('Verify your email.'), findsNothing);
    expect(
      profileReads,
      greaterThan(readsBefore),
      reason: 'the profile is invalidated so Home leaves its limited state',
    );
  });

  testWidgets('Back pops false, so the caller does not carry on', (
    WidgetTester tester,
  ) async {
    final List<bool?> results = await pump(tester);

    await tester.tap(find.byType(QBackControl).first);
    await tester.pumpAndSettle();

    expect(results, <bool?>[false]);
    expect(find.text('open'), findsOneWidget);
  });

  testWidgets('opened with nothing beneath it, Back falls to Home', (
    WidgetTester tester,
  ) async {
    await pump(tester, pushed: false);

    await tester.tap(find.byType(QBackControl).first);
    await tester.pumpAndSettle();

    expect(find.text('home-screen'), findsOneWidget);
  });
}

class _Verifier implements EmailVerifier {
  DateTime? expiresAt;
  int requestCalls = 0;
  final List<String> submitted = <String>[];

  @override
  Future<EmailVerificationStatus> status() async =>
      EmailVerificationStatus(isVerified: false, expiresAt: expiresAt);

  @override
  Future<EmailVerificationStatus> requestCode() async {
    requestCalls++;
    expiresAt = DateTime.now().add(const Duration(minutes: 5));
    return EmailVerificationStatus(isVerified: false, expiresAt: expiresAt);
  }

  @override
  Future<bool> submitCode(String code) async {
    submitted.add(code);
    return code == '123456';
  }
}
