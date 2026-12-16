import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/sign_out_confirmation.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/data/remembered_login.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_form_parts.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_hero.dart';
import 'package:mobile/features/auth/presentation/widgets/login_form_content.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/screens/sign_up_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// The auth redesign: Login as the signed-out start, one-page sign-up with submit-only
/// required checks and real-time format checks, Google as the only third-party option,
/// and the sign-out action sheet.
void main() {
  late InMemorySecureStore vault;

  setUp(() => vault = InMemorySecureStore());

  Widget app(Widget home) => ProviderScope(
    overrides: [draftSecureStorageProvider.overrideWithValue(vault)],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: home,
    ),
  );

  Future<void> pump(WidgetTester tester, Widget home) async {
    await tester.binding.setSurfaceSize(const Size(390, 1800));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(app(home));
    await tester.pump();
  }

  final List<(RegistrationDetails, String)> submitted =
      <(RegistrationDetails, String)>[];

  SignUpScreen signUp({VoidCallback? onAdvance}) => SignUpScreen(
    onSubmit: (RegistrationDetails details, String password) async {
      submitted.add((details, password));
      return const EmailSubmission.accepted();
    },
    onAdvance: onAdvance ?? () {},
    onSignInWith: (String _) {},
    onLogin: () {},
    onGoogle: () {},
    onOpenTerms: () {},
    onOpenPrivacy: () {},
  );

  Finder field(String id) => find.byKey(Key(id));
  Finder input(String id) =>
      find.descendant(of: field(id), matching: find.byType(TextField));
  Future<void> type(WidgetTester tester, String id, String text) async {
    await tester.enterText(input(id), text);
    await tester.pump();
  }

  bool shaking(WidgetTester tester, String id) => tester
      .state<AuthShakeState>(
        find.descendant(of: field(id), matching: find.byType(AuthShake)),
      )
      .isShaking;

  Color borderOf(WidgetTester tester, String id) {
    final AnimatedContainer box = tester.widget<AnimatedContainer>(
      find
          .descendant(of: field(id), matching: find.byType(AnimatedContainer))
          .first,
    );
    final BoxDecoration decoration = box.decoration! as BoxDecoration;
    return (decoration.border! as Border).top.color;
  }

  setUp(submitted.clear);

  group('Sign up: required fields are checked on submit only', () {
    testWidgets('nothing is red before Create account', (
      WidgetTester tester,
    ) async {
      await pump(tester, signUp());
      expect(find.byIcon(Icons.error_outline), findsNothing);
      expect(find.text('First name is required'), findsNothing);
      // Typing into one field and clearing it does not raise "required" either.
      await type(tester, 'sign-up-first-name', 'J');
      await type(tester, 'sign-up-first-name', '');
      expect(find.text('First name is required'), findsNothing);
    });

    testWidgets(
      'every empty required field turns red, shakes once and says so',
      (WidgetTester tester) async {
        await pump(tester, signUp());
        await tester.tap(find.text('Create account'));
        await tester.pump();

        for (final (String id, String message) in const <(String, String)>[
          ('sign-up-first-name', 'First name is required'),
          ('sign-up-last-name', 'Last name is required'),
          ('sign-up-email', 'Email is required'),
          ('sign-up-password', 'Password is required'),
          ('sign-up-confirm-password', 'Confirm your password'),
        ]) {
          expect(
            find.descendant(of: field(id), matching: find.text(message)),
            findsOneWidget,
            reason: id,
          );
          expect(
            find.descendant(
              of: field(id),
              matching: find.byIcon(Icons.error_outline),
            ),
            findsOneWidget,
            reason: id,
          );
          expect(borderOf(tester, id), AuthPalette.error, reason: id);
          expect(shaking(tester, id), isTrue, reason: id);
        }
        // Middle name and suffix are optional: no red, no shake.
        for (final String id in <String>[
          'sign-up-middle-name',
          'sign-up-suffix',
        ]) {
          expect(borderOf(tester, id), isNot(AuthPalette.error), reason: id);
          expect(shaking(tester, id), isFalse, reason: id);
        }
        await tester.pumpAndSettle();
        expect(shaking(tester, 'sign-up-email'), isFalse, reason: 'once');
        expect(submitted, isEmpty);

        // Typing into a field clears its "required" message.
        await type(tester, 'sign-up-first-name', 'Juan');
        expect(find.text('First name is required'), findsNothing);
        expect(find.text('Last name is required'), findsOneWidget);
      },
    );
  });

  group('Sign up: real-time checks', () {
    testWidgets('the email shape is checked as it is typed', (
      WidgetTester tester,
    ) async {
      await pump(tester, signUp());
      await type(tester, 'sign-up-email', 'juan@');
      expect(find.text('Enter a valid email address'), findsOneWidget);
      await type(tester, 'sign-up-email', 'juan@example.ph');
      expect(find.text('Enter a valid email address'), findsNothing);
    });

    testWidgets('password rules, one at a time, in order', (
      WidgetTester tester,
    ) async {
      await pump(tester, signUp());
      for (final (String typed, String? expected) in const <(String, String?)>[
        ('Ab1!', 'Use at least 6 characters'),
        ('ABCDEF', 'Add a lowercase letter'),
        ('abcdef', 'Add an uppercase letter'),
        ('Abcdef', 'Add a number'),
        ('Abcde1', 'Add a special character'),
        ('Abcd1!', null),
      ]) {
        await type(tester, 'sign-up-password', typed);
        final Finder helper = find.descendant(
          of: field('sign-up-password'),
          matching: find.byType(AuthFieldHelper),
        );
        final AuthFieldHelper shown = tester.widget<AuthFieldHelper>(helper);
        expect(shown.message, expected, reason: typed);
      }
    });

    testWidgets('a confirmation that differs says so as it is typed', (
      WidgetTester tester,
    ) async {
      await pump(tester, signUp());
      await type(tester, 'sign-up-password', 'Abcd1!');
      await type(tester, 'sign-up-confirm-password', 'Abcd');
      expect(find.text("Passwords don't match"), findsOneWidget);
      await type(tester, 'sign-up-confirm-password', 'Abcd1!');
      expect(find.text("Passwords don't match"), findsNothing);
    });
  });

  group('Sign up: Terms', () {
    Future<void> fillValid(WidgetTester tester) async {
      await type(tester, 'sign-up-first-name', 'Juan');
      await type(tester, 'sign-up-middle-name', 'Santos');
      await type(tester, 'sign-up-last-name', 'Dela Cruz');
      await type(tester, 'sign-up-suffix', 'Jr.');
      await type(tester, 'sign-up-email', 'Juan@Example.ph ');
      await type(tester, 'sign-up-password', 'Abcd1!');
      await type(tester, 'sign-up-confirm-password', 'Abcd1!');
    }

    testWidgets('unticked on submit: red outline and a shake, no helper', (
      WidgetTester tester,
    ) async {
      await pump(tester, signUp());
      await fillValid(tester);
      await tester.tap(find.text('Create account'));
      await tester.pump();

      final AnimatedContainer box = tester.widget<AnimatedContainer>(
        find.byKey(const Key('auth-checkbox-box')),
      );
      final Border border =
          (box.decoration! as BoxDecoration).border! as Border;
      expect(border.top.color, AuthPalette.error);
      expect(
        tester
            .state<AuthShakeState>(
              find.descendant(
                of: find.byKey(const Key('sign-up-terms')),
                matching: find.byType(AuthShake),
              ),
            )
            .isShaking,
        isTrue,
      );
      expect(find.byIcon(Icons.error_outline), findsNothing);
      expect(
        find.text('Agree to the Terms and Privacy Policy to continue'),
        findsNothing,
        reason: 'announced to a screen reader, never drawn',
      );
      await tester.pumpAndSettle();
      expect(submitted, isEmpty);
    });

    testWidgets('ticked, the existing payload is sent and the flow advances', (
      WidgetTester tester,
    ) async {
      int advanced = 0;
      await pump(tester, signUp(onAdvance: () => advanced++));
      await fillValid(tester);
      await tester.tap(find.textContaining('I agree to the'));
      await tester.pump();
      await tester.tap(find.text('Create account'));
      await tester.pumpAndSettle();

      expect(submitted, hasLength(1));
      final (RegistrationDetails details, String password) = submitted.single;
      expect(details.firstName, 'Juan');
      expect(details.middleName, 'Santos');
      expect(details.lastName, 'Dela Cruz');
      expect(details.suffix, 'Jr.');
      expect(details.email, 'juan@example.ph');
      expect(password, 'Abcd1!');
      expect(advanced, 1);
    });
  });

  group('Google is the only third-party option', () {
    for (final (String name, Widget Function() screen)
        in <(String, Widget Function())>[
          // A build with a Google client id; the test binary has none (see WIR26-T02).
          (
            'login',
            () => LoginFormContent(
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
          ),
          ('sign up', () => signUp()),
        ]) {
      testWidgets('on $name', (WidgetTester tester) async {
        await pump(tester, screen());
        expect(find.byType(GoogleContinueButton), findsOneWidget);
        expect(find.text('Continue with Google'), findsOneWidget);
        expect(find.text('Or continue with'), findsOneWidget);
        expect(find.byType(AppleSignInButton), findsNothing);
        expect(find.textContaining('Apple'), findsNothing);
      });
    }
  });

  group('Login', () {
    testWidgets('the hero, the sheet and the form are all there', (
      WidgetTester tester,
    ) async {
      await pump(tester, const LoginScreen());
      expect(find.byKey(const Key('auth-hero-headline')), findsOneWidget);
      expect(
        find.bySemanticsLabel('Sign in to get your documents notarized'),
        findsOneWidget,
      );
      expect(find.text('Login'), findsNWidgets(2));
      expect(find.text("Don't have an account?"), findsOneWidget);
      expect(find.text('Sign up'), findsOneWidget);
      expect(find.text('Remember me'), findsOneWidget);
      expect(find.text('Forgot password?'), findsOneWidget);
    });

    testWidgets('an empty submit marks both fields, nothing earlier', (
      WidgetTester tester,
    ) async {
      await pump(tester, const LoginScreen());
      expect(find.text('Email is required'), findsNothing);
      await tester.tap(find.byKey(const Key('login-primary')));
      await tester.pump();
      expect(find.text('Email is required'), findsOneWidget);
      expect(find.text('Password is required'), findsOneWidget);
      expect(shaking(tester, 'login-email-field'), isTrue);
      await tester.pumpAndSettle();
    });

    testWidgets('Remember me fills the address it remembered', (
      WidgetTester tester,
    ) async {
      await vault.write(RememberedLogin.key, 'lola@example.ph');
      await pump(tester, const LoginScreen());
      await tester.pumpAndSettle();
      expect(
        tester.widget<TextField>(input('login-email-field')).controller!.text,
        'lola@example.ph',
      );
      final AnimatedContainer box = tester.widget<AnimatedContainer>(
        find.byKey(const Key('auth-checkbox-box')),
      );
      expect((box.decoration! as BoxDecoration).color, AuthPalette.action);
    });
  });

  group('No landing page: a signed-out app goes straight to Login', () {
    test('the landing and chooser routes are gone from the registry', () {
      final Set<String> paths = <String>{
        for (final AppRoute route in RouteRegistry.routes) route.path,
      };
      for (final String gone in <String>[
        '/onboarding/welcome',
        '/onboarding/how-it-works',
        '/onboarding/choose-option',
        '/onboarding/your-name',
        '/onboarding/your-email',
      ]) {
        expect(paths, isNot(contains(gone)), reason: gone);
      }
      expect(paths, contains(AppRoutes.signUp));
    });

    test('a signed-out cold start lands on Login', () {
      expect(
        RouteRules.resolve(
          location: '/',
          isOnboardingDone: false,
          hasSession: false,
          resume: null,
          resumeApplied: true,
        ).redirect,
        AppRoutes.login,
      );
    });
  });

  group('The sign-out confirmation is an action sheet', () {
    Future<List<bool>> open(WidgetTester tester) async {
      final List<bool> results = <bool>[];
      await tester.pumpWidget(
        app(
          Builder(
            builder: (BuildContext context) => Scaffold(
              body: Center(
                child: TextButton(
                  onPressed: () async =>
                      results.add(await showSignOutSheet(context)),
                  child: const Text('open'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      return results;
    }

    testWidgets(
      'title, message, default stay, destructive sign out, no cancel',
      (WidgetTester tester) async {
        await open(tester);
        final CupertinoActionSheet sheet = tester.widget<CupertinoActionSheet>(
          find.byType(CupertinoActionSheet),
        );
        expect(sheet.cancelButton, isNull);
        expect(sheet.actions, hasLength(2));
        expect(find.text('Sign out of Notario?'), findsOneWidget);
        expect(
          find.text("You'll need to log in again to see your requests."),
          findsOneWidget,
        );
        final CupertinoActionSheetAction stay = tester
            .widget<CupertinoActionSheetAction>(
              find.byKey(const Key('sign-out-stay')),
            );
        final CupertinoActionSheetAction out = tester
            .widget<CupertinoActionSheetAction>(
              find.byKey(const Key('sign-out-confirm')),
            );
        expect(stay.isDefaultAction, isTrue);
        expect(stay.isDestructiveAction, isFalse);
        expect(out.isDestructiveAction, isTrue);
        expect(find.text('Stay signed in'), findsOneWidget);
        expect(find.text('Sign out'), findsOneWidget);
        expect(find.byType(AlertDialog), findsNothing);
      },
    );

    testWidgets('Stay signed in keeps the session; Sign out confirms', (
      WidgetTester tester,
    ) async {
      final List<bool> results = await open(tester);
      await tester.tap(find.text('Stay signed in'));
      await tester.pumpAndSettle();
      expect(results, <bool>[false]);

      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign out'));
      await tester.pumpAndSettle();
      expect(results, <bool>[false, true]);
    });
  });
}
