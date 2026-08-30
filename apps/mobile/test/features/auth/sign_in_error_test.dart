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

class _Rejecting implements AuthClient {
  _Rejecting(this.kind);

  final FailureKind kind;

  @override
  Future<Session> issue({
    required String email,
    required String password,
  }) async => throw FailureMapper.of(kind);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// `WN-122` — a wrong password was reported as an expired session.
void main() {
  Future<void> attempt(WidgetTester tester, FailureKind kind) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authClientProvider.overrideWithValue(_Rejecting(kind))],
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
    await tester.tap(find.text('Sign In'));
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

      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.text("That didn't match"), findsOneWidget);
      expect(find.textContaining("don't match an account"), findsOneWidget);
      expect(
        find.textContaining('signed you out after a while away'),
        findsNothing,
        reason: 'nothing had expired — the user had no session to lose',
      );
    });

    testWidgets('a real outage still gets the shell\'s words and its code', (
      WidgetTester tester,
    ) async {
      // Only 401 is reinterpreted. Everything else is FND-6's to describe, support code
      // and all, because those failures are genuinely about the server.
      await attempt(tester, FailureKind.server);

      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.text("That didn't match"), findsNothing);
      expect(find.textContaining('QL20'), findsOneWidget);
    });
  });
}
