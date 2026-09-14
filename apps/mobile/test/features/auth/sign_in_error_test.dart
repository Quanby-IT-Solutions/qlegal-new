import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

class _Rejecting implements AuthClient {
  _Rejecting(this.kind, {this.retryAfter});

  final FailureKind kind;
  final Duration? retryAfter;

  @override
  Future<Session> issue({
    required String email,
    required String password,
  }) async => throw FailureMapper.of(kind, retryAfter: retryAfter);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// `WN-122` — a wrong password was reported as an expired session.
void main() {
  Future<void> attempt(
    WidgetTester tester,
    FailureKind kind, {
    Duration? retryAfter,
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authClientProvider.overrideWithValue(
            _Rejecting(kind, retryAfter: retryAfter),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const LoginScreen(),
        ),
      ),
    );
    await tester.pump();

    await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
    await tester.enterText(find.byType(TextField).last, 'wrongpassword');
    await tester.tap(find.text('Sign in'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
  }

  group('AUTH1-T28 — the form does not invent a rule the server lacks', () {
    testWidgets('prefill, password reveal, and validation are user-visible', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: const LoginScreen(initialEmail: 'juan@example.ph'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final BuildContext context = tester.element(
        find.byKey(const Key('login-title')),
      );
      final AppL10n l10n = context.l10n;
      final Finder email = find.bySemanticsIdentifier('login-email-input');
      final Finder password = find.bySemanticsIdentifier(
        'login-password-input',
      );
      expect(find.text(l10n.onbEmailLabel), findsOneWidget);
      expect(find.text(l10n.signInPasswordLabel), findsOneWidget);
      expect(tester.getSemantics(email).value, 'juan@example.ph');

      await tester.tap(password);
      tester.testTextInput.enterText('abc1234');
      await tester.pump();
      expect(tester.getSemantics(password).flagsCollection.isObscured, isTrue);
      await tester.tap(find.byTooltip(l10n.onbPasswordShow));
      await tester.pump();
      expect(find.byTooltip(l10n.onbPasswordHide), findsOneWidget);
      expect(tester.getSemantics(password).flagsCollection.isObscured, isFalse);
      expect(tester.getSemantics(password).value, 'abc1234');

      await tester.tap(find.text(l10n.signInAction));
      await tester.pump();
      expect(find.text(l10n.signInPasswordTooShort), findsOneWidget);
    });

    testWidgets(
      'sign-in survives 100 / 150 / 200 % and records fresh captures',
      (WidgetTester tester) async {
        await SnapshotHarness.verify(
          tester,
          name: 'auth-1/sign-in',
          chrome: PumpChrome.page,
          surfaceSize: const Size(390, 844),
          checkGuardRail: false,
          builder: (BuildContext context) =>
              const ProviderScope(child: LoginScreen()),
        );
      },
    );

    testWidgets(
      '390x844 keeps sign-in heading and final prompt above the action',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              theme: AppTheme.light(),
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              home: const LoginScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final Rect title = tester.getRect(find.byKey(const Key('login-title')));
        final Rect finalPrompt = tester.getRect(
          find.byKey(const Key('login-last-content')),
        );
        final Rect action = tester.getRect(
          find.byKey(const Key('login-primary')),
        );
        expectInsideTask2Surface(title);
        expectInsideTask2Surface(finalPrompt);
        expectInsideTask2Surface(action);
        expectVerticallySeparated(finalPrompt, action);

        expect(title.left, greaterThanOrEqualTo(0));
        expect(title.right, lessThanOrEqualTo(390));
        expect(title.top, greaterThanOrEqualTo(0));
        expect(action.bottom, lessThanOrEqualTo(844));
        expect(finalPrompt.bottom, lessThanOrEqualTo(action.top));
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('a seven-character password is refused before it is sent', (
      WidgetTester tester,
    ) async {
      // Verified against the running backend: seven characters answers
      // `PASSWORD_TOO_SHORT`, eight succeeds. The screen accepted six, so the field said a
      // password was acceptable and the server then refused it. A client validating to a
      // boundary the server does not have is worse than one that does not validate: it
      // teaches the user a rule that is not real (`WN-133`).
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: const LoginScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
        find.descendant(
          of: find.byKey(const Key('login-email-field')),
          matching: find.byType(TextField),
        ),
        'juan@example.ph',
      );
      await tester.enterText(
        find.descendant(
          of: find.byKey(const Key('login-password-field')),
          matching: find.byType(TextField),
        ),
        'abc1234',
      );
      await tester.tap(find.text('Sign in'));
      await tester.pumpAndSettle();

      // At least one: the field renders the message and the semantics tree carries it too,
      // which is the point — an error a screen reader cannot announce is not an error.
      expect(
        find.textContaining('at least 8 characters'),
        findsAtLeastNWidgets(1),
      );
    });
  });

  group('AUTH1-T24 — a refused sign-in says what was refused', () {
    testWidgets('a 401 is about the credentials, not about a session', (
      WidgetTester tester,
    ) async {
      // The shell maps 401 to `unauthorized`, whose copy is "we signed you out after a
      // while away — your progress is saved". Right almost everywhere, and wrong on the one
      // call that *creates* a session: nothing can have expired. Three wrong passwords read
      // as no error handling at all, because the message was not about what happened.
      await attempt(tester, FailureKind.unauthorized);

      // On the form, not in an overlay: `WN-125` found the overlay was never seen.
      expect(find.byType(SnackBar), findsNothing);
      expect(find.text("That didn't match"), findsOneWidget);
      expect(find.textContaining("don't match an account"), findsOneWidget);
      expect(
        find.textContaining('signed you out after a while away'),
        findsNothing,
        reason: 'nothing had expired — the user had no session to lose',
      );
    });

    testWidgets('every refusal reads the same, whatever was wrong with it', (
      WidgetTester tester,
    ) async {
      // **Verified against the running server**: a wrong password, an address with no
      // account, and an address whose account has no password all answer the identical
      // `401 INVALID_EMAIL_OR_PASSWORD`. Better Auth will not say which, and the app must
      // not guess — "no account with that email" lets anyone test addresses to learn who
      // holds one, which for a notarisation service discloses who is using legal services.
      //
      // So the message has to cover all three without choosing, and this asserts it does
      // not name one.
      await attempt(tester, FailureKind.unauthorized);

      final String body = tester
          .widgetList<Text>(find.byType(Text))
          .map((Text t) => t.data ?? '')
          .firstWhere((String t) => t.contains("don't match an account"));

      expect(body, isNot(contains('not registered')));
      expect(body, isNot(contains('no account with')));
      // And it offers the other way in, which works for an account that has no password.
      // Was 'sign-in code' until that entry was removed (`WN-134`). The copy must name a
      // way forward that exists — advice pointing at a control the screen no longer draws
      // is the dead end SF-26 prohibits, worded politely.
      expect(body, contains('reset your password'));
    });

    testWidgets('a rate limit says wait, not that the server broke', (
      WidgetTester tester,
    ) async {
      // FND-6 carries a 429 as `server` **with a `retryAfter`** — the only thing separating
      // "we are busy" from "we are broken", and the same test AUTH-3's recovery screen
      // makes. Without it a throttle read as the server's fault and offered a retry that
      // would fail again.
      await attempt(
        tester,
        FailureKind.server,
        retryAfter: const Duration(minutes: 1),
      );

      expect(find.text('Too many attempts'), findsOneWidget);
      expect(find.textContaining('Wait a minute'), findsOneWidget);
      expect(find.textContaining('QL20'), findsNothing);
    });

    testWidgets('a real outage still gets the shell\'s words and its code', (
      WidgetTester tester,
    ) async {
      // Only 401 is reinterpreted. Everything else is FND-6's to describe, support code
      // and all, because those failures are genuinely about the server.
      await attempt(tester, FailureKind.server);

      expect(find.byType(SnackBar), findsNothing);
      expect(find.text("That didn't match"), findsNothing);
      expect(find.textContaining('QL20'), findsOneWidget);
    });
  });
}
