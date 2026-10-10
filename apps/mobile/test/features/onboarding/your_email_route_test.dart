import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// ONB-5's wiring: the draft store, the registrar, and where each outcome leads.
void main() {
  late InMemorySecureStore vault;
  late List<String> navigated;

  // The hand-off after sign-up reads the saved onboarding state (CON-DEV-10).
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
    vault = InMemorySecureStore();
    navigated = <String>[];
  });

  Widget app({EmailRegistrar? registrar}) {
    final GoRouter router = GoRouter(
      routes: <RouteBase>[
        GoRoute(
          path: '/',
          builder: (BuildContext context, GoRouterState state) =>
              const YourEmailRoute(),
        ),
        GoRoute(
          path: '/login',
          builder: (BuildContext context, GoRouterState state) {
            navigated.add(state.uri.toString());
            return const Scaffold(body: Text('sign in'));
          },
        ),
        GoRoute(
          // ONB-5 advances past ONB-6 to the identity intro: sign-up has no email step
          // (CON-DEV-10, PAL-89), the same hand-off Google sign-up takes.
          path: '/onboarding/identity',
          builder: (BuildContext context, GoRouterState state) {
            navigated.add(state.uri.toString());
            return const Scaffold(body: Text('next step'));
          },
        ),
        GoRoute(
          path: '/onboarding/verify-email',
          builder: (BuildContext context, GoRouterState state) {
            navigated.add(state.uri.toString());
            return const Scaffold(body: Text('verify email'));
          },
        ),
      ],
    );
    addTearDown(router.dispose);

    return ProviderScope(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        draftSecureStorageProvider.overrideWithValue(vault),
        if (registrar != null)
          emailRegistrarProvider.overrideWithValue(registrar),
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

  group('ONB5-T08 — the draft survives (FR-ON-RES-02)', () {
    testWidgets('an edit reaches the store and comes back', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app());
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
      await tester.pumpAndSettle();

      final Map<String, String> stored = await DraftStore(
        vault,
      ).read(YourEmailRoute.draftId);
      expect(stored[YourEmailRoute.emailKey], 'juan@example.ph');
    });

    testWidgets('the Keychain read shows words, not a blank screen', (
      WidgetTester tester,
    ) async {
      vault = InMemorySecureStore(readDelay: const Duration(milliseconds: 50));
      await tester.pumpWidget(app());
      await tester.pump();

      expect(find.byType(QLoadingView), findsOneWidget);
      await tester.pumpAndSettle();
      expect(find.byType(QLoadingView), findsNothing);
    });
  });

  group('ONB5-T09 — each outcome leads where the ticket says', () {
    testWidgets('accepted → the next onboarding step', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app(registrar: _FakeRegistrar.accepting()));
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      // The screen asks for the password twice (Annex A screen 5's confirmation), and a
      // submit that is meant to reach the registrar has to satisfy both.
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();

      expect(find.text('next step'), findsOneWidget);
      // CONDEV10-T01: never "Verify your email" after sign-up.
      expect(navigated, isNot(contains('/onboarding/verify-email')));
      expect(find.text('verify email'), findsNothing);
    });

    testWidgets('already registered → sign-in, with the address in the URL', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app(registrar: _FakeRegistrar.duplicate()));
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).first, 'Juan@Example.PH');
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      // The screen asks for the password twice (Annex A screen 5's confirmation), and a
      // submit that is meant to reach the registrar has to satisfy both.
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Sign in instead'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign in instead'));
      await tester.pumpAndSettle();

      expect(find.text('sign in'), findsOneWidget);
      expect(
        navigated.last,
        contains('email=juan%40example.ph'),
        reason:
            'AC 3: pre-filled. The address travels so the user does not retype what they '
            'just typed.',
      );
    });
  });
}

class _FakeRegistrar implements EmailRegistrar {
  _FakeRegistrar(this._outcome);

  factory _FakeRegistrar.accepting() =>
      _FakeRegistrar((String _) => const EmailSubmission.accepted());

  factory _FakeRegistrar.duplicate() =>
      _FakeRegistrar(EmailSubmission.alreadyRegistered);

  final EmailSubmission Function(String) _outcome;

  @override
  Future<EmailSubmission> submit(
    RegistrationDetails details,
    String password,
  ) async => _outcome(details.email);
}
