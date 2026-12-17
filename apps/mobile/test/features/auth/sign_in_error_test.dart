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
import 'package:mobile/features/auth/presentation/widgets/login_problem.dart';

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
    await tester.ensureVisible(find.byKey(const Key('login-primary')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('login-primary')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
  }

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

    testWidgets('a refused sign-in closes the keyboard so the reason is seen', (
      WidgetTester tester,
    ) async {
      // MQA-13 finding A (iOS, 2026-11-04): after a refused sign-in the keyboard stayed
      // open over the reason and the Sign in button, so the user saw half a sentence and
      // no way to try again. The reason is drawn on the form (`WN-125`); it only helps if
      // the keyboard is out of its way.
      await attempt(tester, FailureKind.unauthorized);

      expect(find.text("That didn't match"), findsOneWidget);
      expect(tester.testTextInput.isVisible, isFalse);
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
      expect(find.textContaining('Support reference: QL20'), findsOneWidget);
      expect(find.textContaining('serverCode'), findsNothing);
    });
  });
  testWidgets(
    'a refusal sent from the keyboard at 200% on a small phone scrolls its reason into view',
    (WidgetTester tester) async {
      // MQA-13 finding F (iOS simulator, 375x667, 200% text, 2026-11-06): pressing the
      // keyboard's done key on a wrong password closed the keyboard, but the reason was
      // drawn below the fold, so the screen looked unchanged until the user scrolled.
      tester.view.physicalSize = const Size(750, 1334);
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authClientProvider.overrideWithValue(
              _Rejecting(FailureKind.unauthorized),
            ),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            builder: (BuildContext context, Widget? child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: const TextScaler.linear(2)),
              child: child!,
            ),
            home: const LoginScreen(),
          ),
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
      await tester.enterText(find.byType(TextField).last, 'wrongpassword');
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle(const Duration(milliseconds: 100));

      final Rect reason = tester.getRect(find.byType(LoginProblem));
      expect(
        reason.top,
        greaterThanOrEqualTo(0),
        reason: 'reason above the screen',
      );
      expect(
        reason.bottom,
        lessThanOrEqualTo(667),
        reason: 'reason below the fold',
      );
    },
  );
}
