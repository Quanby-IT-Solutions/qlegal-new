import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/q_error_view.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/password_policy.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/screens/sign_up_screen.dart';

/// MQA-1 F3 — the phone mirrors the server's five password rules and shows the server's
/// own sentence when it still refuses one.
void main() {
  group('PasswordPolicy mirrors packages/auth/src/password-policy.ts', () {
    test('each requirement, on its own', () {
      expect(
        PasswordPolicy.isMet(PasswordRequirement.length, '12345'),
        isFalse,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.length, '123456'),
        isTrue,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.number, 'abcdef'),
        isFalse,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.number, 'abcde1'),
        isTrue,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.symbol, 'abcde1'),
        isFalse,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.symbol, 'abcde!'),
        isTrue,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.uppercase, 'abcdef'),
        isFalse,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.uppercase, 'abcdeF'),
        isTrue,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.lowercase, 'ABCDEF'),
        isFalse,
      );
      expect(
        PasswordPolicy.isMet(PasswordRequirement.lowercase, 'ABCDEf'),
        isTrue,
      );
    });

    test('whitespace is not a symbol, as on the server', () {
      expect(
        PasswordPolicy.isMet(PasswordRequirement.symbol, 'abc def'),
        isFalse,
      );
    });

    test('the server sample that was refused is refused here too', () {
      // Observed 2026-10-20 on merged-notarioph: a password with no symbol answered
      // PASSWORD_MUST_INCLUDE_AT_LEAST_ONE_SYMBOL_EG____.
      expect(PasswordPolicy.unmet('Correct1horse'), <PasswordRequirement>[
        PasswordRequirement.symbol,
      ]);
      expect(PasswordPolicy.accepts('Correct1horse'), isFalse);
      expect(PasswordPolicy.accepts('Correct-1horse'), isTrue);
    });

    test('the old eight-character minimum is gone: six is enough', () {
      expect(PasswordPolicy.minLength, 6);
      expect(
        PasswordValidator.validate('aB3!x'),
        PasswordProblem.requirementsUnmet,
      );
      expect(PasswordValidator.validate('aB3!xy'), isNull);
    });

    test('empty and over-long are their own problems', () {
      expect(PasswordValidator.validate(''), PasswordProblem.empty);
      expect(
        PasswordValidator.validate('aB3!${'x' * 125}'),
        PasswordProblem.tooLong,
      );
    });
  });

  group('a PASSWORD_* refusal carries the server sentence', () {
    const String body =
        '{"code":"PASSWORD_MUST_INCLUDE_AT_LEAST_ONE_SYMBOL_EG____",'
        '"message":"Password must include: at least one symbol (e.g. ! @ # \$)"}';

    test('the mapper keeps the message for a PASSWORD_ code only', () {
      final QFailure failure = FailureMapper.fromStatus(400, body: body);
      expect(failure.kind, FailureKind.validation);
      expect(
        failure.serverMessage,
        'Password must include: at least one symbol (e.g. ! @ # \$)',
      );

      final QFailure other = FailureMapper.fromStatus(
        400,
        body: '{"code":"INVALID_EMAIL","message":"Invalid email"}',
      );
      expect(other.serverMessage, isNull);
    });

    testWidgets('the screen shows that sentence, not the generic card', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(402, 2600));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: AnalyticsScope(
            service: AnalyticsService.disabled(),
            child: SignUpScreen(
              // The phone's own rules passed; the server still refused (policy drift).
              onSubmit: (RegistrationDetails _, String _) async =>
                  EmailSubmission.failed(
                    FailureMapper.fromStatus(400, body: body),
                  ),
              onAdvance: () {},
              onSignInWith: (String _) {},
              onLogin: () {},
              onGoogle: () {},
              onOpenTerms: () {},
              onOpenPrivacy: () {},
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.enterText(
        find.byKey(const Key('sign-up-first-name')).first,
        'Juan',
      );
      await tester.enterText(
        find.byKey(const Key('sign-up-last-name')).first,
        'Dela Cruz',
      );
      await tester.enterText(
        find.byKey(const Key('sign-up-email')).first,
        'juan@example.ph',
      );
      await tester.enterText(
        find.byKey(const Key('sign-up-password')).first,
        'Correct-horse1',
      );
      await tester.enterText(
        find.byKey(const Key('sign-up-confirm-password')).first,
        'Correct-horse1',
      );
      await tester.tap(find.byKey(const Key('sign-up-terms')));
      await tester.pump();
      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();

      expect(
        find.text('Password must include: at least one symbol (e.g. ! @ # \$)'),
        findsOneWidget,
      );
      expect(find.byType(QErrorView), findsNothing);

      // Editing the password drops the stale sentence.
      await tester.enterText(
        find.byKey(const Key('sign-up-password')).first,
        'Correct-horse2',
      );
      await tester.pump();
      expect(find.textContaining('Password must include'), findsNothing);
    });
  });
}
