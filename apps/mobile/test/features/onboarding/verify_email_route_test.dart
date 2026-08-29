import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// ONB-6's wiring, and AC 6 — the flow resumes here across a relaunch.
void main() {
  late InMemorySecureStore vault;
  late List<String> visited;

  setUp(() {
    vault = InMemorySecureStore();
    visited = <String>[];
  });

  Widget app({bool openEmailCalled = false}) {
    final GoRouter router = GoRouter(
      routes: <RouteBase>[
        GoRoute(
          path: '/',
          builder: (BuildContext context, GoRouterState state) =>
              const VerifyEmailRoute(),
        ),
        GoRoute(
          path: '/onboarding/your-email',
          builder: (BuildContext context, GoRouterState state) {
            visited.add(state.uri.toString());
            return const Scaffold(body: Text('your email'));
          },
        ),
      ],
    );
    addTearDown(router.dispose);

    return ProviderScope(
      overrides: [
        draftSecureStorageProvider.overrideWithValue(vault),
        // **The factory, not the plain provider.** The route binds the transport to the
        // address ONB-5 stored (BEN-6), so overriding `emailVerifierProvider` here would
        // leave these tests driving a real `OtpEmailVerifier` over a real Dio while
        // appearing to inject a fake — the `WN-083` failure shape exactly.
        onboardingEmailVerifierProvider.overrideWithValue(
          (String _) => _QuietVerifier(),
        ),
        openEmailAppProvider.overrideWithValue(() async {}),
      ],
      child: MaterialApp.router(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        routerConfig: router,
      ),
    );
  }

  group('ONB6-T08 — the flow resumes here after a relaunch (AC 6)', () {
    testWidgets('the address comes from the draft, not from the route', (
      WidgetTester tester,
    ) async {
      // What a relaunch looks like: nothing in memory, everything on disk.
      await DraftStore(vault).save(YourEmailRoute.draftId, <String, String>{
        YourEmailRoute.emailKey: 'juan@example.ph',
      });

      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      expect(
        find.text('juan@example.ph'),
        findsOneWidget,
        reason:
            'a route parameter does not survive a process death; FND-6\'s store does',
      );

      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets(
      'no address sends the user back rather than showing an empty screen',
      (WidgetTester tester) async {
        await tester.pumpWidget(app());
        await tester.pumpAndSettle();

        expect(find.text('your email'), findsOneWidget);
        expect(
          visited,
          isNotEmpty,
          reason:
              'reaching this screen without an address means there is nothing to verify '
              'and nothing to resend to',
        );

        await tester.pumpWidget(const SizedBox.shrink());
      },
    );
  });

  group('ONB6-T09 — Change email keeps what was typed (AC 4)', () {
    testWidgets('the draft is untouched, so screen 5 reopens with the value', (
      WidgetTester tester,
    ) async {
      await DraftStore(vault).save(YourEmailRoute.draftId, <String, String>{
        YourEmailRoute.emailKey: 'juan@example.ph',
      });

      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Change email'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Change email'));
      await tester.pumpAndSettle();

      expect(find.text('your email'), findsOneWidget);
      final Map<String, String> stored = await DraftStore(
        vault,
      ).read(YourEmailRoute.draftId);
      expect(
        stored[YourEmailRoute.emailKey],
        'juan@example.ph',
        reason:
            '"prior data intact" is the absence of an action here, not a restore — and '
            'this asserts nothing quietly clears it',
      );

      await tester.pumpWidget(const SizedBox.shrink());
    });
  });
}

/// A verifier that never resolves anything, so the screen sits in its waiting state.
class _QuietVerifier implements EmailVerifier {
  @override
  Future<EmailVerificationStatus> status() async => EmailVerificationStatus(
    isVerified: false,
    expiresAt: DateTime.now().add(const Duration(minutes: 5)),
  );

  @override
  Future<EmailVerificationStatus> requestCode() async => status();

  @override
  Future<bool> submitCode(String code) async => false;
}
