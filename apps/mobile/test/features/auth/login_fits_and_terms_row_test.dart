import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/widgets/login_form_content.dart';
import 'package:mobile/features/onboarding/presentation/screens/sign_up_screen.dart';
import 'package:mobile/shared/widgets/q_confirm_action_sheet.dart';

/// Loads the app's own fonts, so text is measured at its real width rather than with
/// the square test font.
Future<void> _loadFonts() async {
  for (final (String family, List<String> files) in <(String, List<String>)>[
    ('Inter', <String>['assets/fonts/inter/Inter.ttf']),
    (
      'Montserrat',
      <String>[
        'assets/fonts/montserrat/Montserrat-Regular.ttf',
        'assets/fonts/montserrat/Montserrat-Medium.ttf',
        'assets/fonts/montserrat/Montserrat-SemiBold.ttf',
        'assets/fonts/montserrat/Montserrat-Bold.ttf',
      ],
    ),
  ]) {
    final FontLoader loader = FontLoader(family);
    for (final String file in files) {
      loader.addFont(rootBundle.load(file));
    }
    await loader.load();
  }
}

void main() {
  Widget app(Widget home) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: home,
  );

  group('Login fits the screen at rest', () {
    final TextEditingController email = TextEditingController();
    final TextEditingController password = TextEditingController();
    final FocusNode emailFocus = FocusNode();
    final FocusNode passwordFocus = FocusNode();

    Widget login() => LoginFormContent(
      fields: LoginFields(
        emailController: email,
        passwordController: password,
        emailFocus: emailFocus,
        passwordFocus: passwordFocus,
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
    );

    for (final (Size size, FakeViewPadding padding)
        in <(Size, FakeViewPadding)>[
          (const Size(390, 844), const FakeViewPadding(top: 47, bottom: 34)),
          (const Size(393, 873), const FakeViewPadding(top: 24, bottom: 24)),
          (const Size(360, 800), const FakeViewPadding(top: 24, bottom: 24)),
          (const Size(360, 800), const FakeViewPadding(top: 47, bottom: 34)),
        ]) {
      testWidgets(
        '$size, insets ${padding.top}/${padding.bottom}: no scroll, no overflow',
        (WidgetTester tester) async {
          await tester.runAsync(_loadFonts);
          tester.view.physicalSize = size;
          tester.view.devicePixelRatio = 1;
          tester.view.padding = padding;
          tester.view.viewPadding = padding;
          addTearDown(tester.view.reset);
          await tester.pumpWidget(app(login()));
          await tester.pumpAndSettle();

          expect(find.byKey(const Key('login-google')), findsOneWidget);
          final ScrollableState scrollable = tester.state<ScrollableState>(
            find.byType(Scrollable).first,
          );
          expect(scrollable.position.maxScrollExtent, 0);
          expect(
            tester.getRect(find.byKey(const Key('login-google'))).bottom,
            lessThanOrEqualTo(size.height),
          );
          expect(
            tester.getRect(find.byKey(const Key('login-forgot-password'))).top,
            tester.getRect(find.byKey(const Key('login-remember-me'))).top,
            reason: 'Remember me and Forgot password share a row',
          );
          expect(tester.takeException(), isNull);
        },
      );
    }

    testWidgets(
      'with the keyboard open the page scrolls and nothing overflows',
      (WidgetTester tester) async {
        await tester.runAsync(_loadFonts);
        tester.view.physicalSize = const Size(360, 800);
        tester.view.devicePixelRatio = 1;
        tester.view.viewInsets = const FakeViewPadding(bottom: 320);
        addTearDown(tester.view.reset);
        await tester.pumpWidget(app(login()));
        await tester.pumpAndSettle();
        await tester.tap(find.byType(TextField).first);
        await tester.pumpAndSettle();

        expect(tester.takeException(), isNull);
        await tester.ensureVisible(find.byKey(const Key('login-primary')));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      },
    );
  });

  group('Sign up: the agreement line', () {
    testWidgets('starts on the same row as its checkbox', (
      WidgetTester tester,
    ) async {
      await tester.runAsync(_loadFonts);
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        app(
          SignUpScreen(
            onSubmit: (_, _) async => throw UnimplementedError(),
            onAdvance: () {},
            onSignInWith: (String _) {},
            onLogin: () {},
            onGoogle: () {},
            onOpenTerms: () {},
            onOpenPrivacy: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();
      final Finder terms = find.byKey(const Key('sign-up-terms'));
      await tester.drag(find.byType(Scrollable).first, const Offset(0, -600));
      await tester.pumpAndSettle();

      final Rect box = tester.getRect(
        find.descendant(
          of: terms,
          matching: find.byKey(const Key('auth-checkbox-box')),
        ),
      );
      final Rect text = tester.getRect(
        find.descendant(of: terms, matching: find.byType(Text)),
      );
      expect(text.left, greaterThan(box.right), reason: 'text beside the box');
      expect(
        (text.top - box.top).abs(),
        lessThanOrEqualTo(4),
        reason: 'the first text line starts level with the checkbox',
      );
      expect(tester.takeException(), isNull);
    });
  });

  group('showQConfirmActionSheet', () {
    Future<List<bool>> open(
      WidgetTester tester, {
      String? message = 'A message',
    }) async {
      final List<bool> results = <bool>[];
      await tester.pumpWidget(
        app(
          Builder(
            builder: (BuildContext context) => Scaffold(
              body: Center(
                child: TextButton(
                  onPressed: () async => results.add(
                    await showQConfirmActionSheet(
                      context,
                      title: 'Are you sure?',
                      message: message,
                      keepLabel: 'Keep going',
                      confirmLabel: 'Do it',
                    ),
                  ),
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

    testWidgets('shows the title and message, no separate cancel', (
      WidgetTester tester,
    ) async {
      await open(tester);
      expect(find.text('Are you sure?'), findsOneWidget);
      expect(find.text('A message'), findsOneWidget);
      final CupertinoActionSheet sheet = tester.widget<CupertinoActionSheet>(
        find.byType(CupertinoActionSheet),
      );
      expect(sheet.cancelButton, isNull);
      expect(sheet.actions, hasLength(2));
      final List<CupertinoActionSheetAction> actions = tester
          .widgetList<CupertinoActionSheetAction>(
            find.byType(CupertinoActionSheetAction),
          )
          .toList();
      expect(actions[0].isDefaultAction, isTrue);
      expect(actions[0].isDestructiveAction, isFalse);
      expect(actions[1].isDestructiveAction, isTrue);
    });

    testWidgets('keep returns false', (WidgetTester tester) async {
      final List<bool> results = await open(tester);
      await tester.tap(find.text('Keep going'));
      await tester.pumpAndSettle();
      expect(results, <bool>[false]);
    });

    testWidgets('confirm returns true', (WidgetTester tester) async {
      final List<bool> results = await open(tester);
      await tester.tap(find.text('Do it'));
      await tester.pumpAndSettle();
      expect(results, <bool>[true]);
    });

    testWidgets('dismissing returns false', (WidgetTester tester) async {
      final List<bool> results = await open(tester);
      await tester.tapAt(const Offset(10, 10));
      await tester.pumpAndSettle();
      expect(results, <bool>[false]);
    });
  });
}
