import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/widgets/login_form_content.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_form_parts.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/screens/sign_up_screen.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// MQA-1 F2 — the Google button's accessible name is its visible label (WCAG 2.5.3).
///
/// Since the auth redesign both screens draw one grey "Continue with Google" pill whose
/// words are real text, so the accessible name and the visible words are the same string.
void main() {
  const String visibleLabel = 'Continue with Google';

  Widget app(Widget home) => ProviderScope(
    overrides: [
      draftSecureStorageProvider.overrideWithValue(InMemorySecureStore()),
    ],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: home,
    ),
  );

  Future<void> expectNamed(WidgetTester tester, Widget home) async {
    await tester.binding.setSurfaceSize(const Size(390, 2600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final SemanticsHandle handle = tester.ensureSemantics();
    await tester.pumpWidget(app(home));
    await tester.pump();
    final Finder button = find.byType(GoogleContinueButton);
    expect(button, findsOneWidget);
    expect(
      find.descendant(of: button, matching: find.text(visibleLabel)),
      findsOneWidget,
    );
    expect(tester.getSemantics(button).label, visibleLabel);
    handle.dispose();
  }

  testWidgets('the sign-up screen names the button as it reads', (
    WidgetTester tester,
  ) async {
    await expectNamed(
      tester,
      SignUpScreen(
        onSubmit: (RegistrationDetails _, String _) async =>
            const EmailSubmission.accepted(),
        onAdvance: () {},
        onSignInWith: (String _) {},
        onLogin: () {},
        onGoogle: () {},
        onOpenTerms: () {},
        onOpenPrivacy: () {},
      ),
    );
  });

  testWidgets('the login screen uses the same wording', (
    WidgetTester tester,
  ) async {
    // The form as a build with a Google client id draws it (the test binary has none).
    await expectNamed(
      tester,
      LoginFormContent(
        fields: LoginFields(
          emailController: TextEditingController(),
          passwordController: TextEditingController(),
          emailFocus: FocusNode(),
          passwordFocus: FocusNode(),
        ),
        state: const LoginFormState(
          isBusy: false,
          isGoogleBusy: false,
          obscurePassword: true,
          failureTitle: null,
          failureBody: null,
        ),
        actions: LoginFormActions(
          onSubmit: () {},
          onGoogle: () {},
          onTogglePassword: () {},
          onRecovery: () {},
          onCreateAccount: () {},
          onRememberMeChanged: (bool _) {},
        ),
      ),
    );
  });
}
