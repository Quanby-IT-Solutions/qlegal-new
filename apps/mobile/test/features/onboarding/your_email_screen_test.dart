import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/http_email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-5 — FR-ON-05, SF-19, Annex A screen 5.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  /// A surface tall enough to hold the whole form.
  ///
  /// The action is no longer pinned below a fixed layout — the page scrolls — so on the
  /// default 800 x 600 test window Continue sits below the fold and a tap on it lands on
  /// nothing. Tests that measure a phone viewport set their own size after calling this.
  Future<void> tallSurface(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(390, 2600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
  }

  Widget screen({
    Future<EmailSubmission> Function(String, String)? onSubmit,
    VoidCallback? onAdvance,
    ValueChanged<String>? onSignInWith,
    String initial = '',
    VoidCallback? onUseGoogle,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: YourEmailScreen(
        initialEmail: initial,
        onUseGoogle: onUseGoogle,
        onSubmit:
            onSubmit ??
            (String _, String _) async => const EmailSubmission.accepted(),
        onAdvance: onAdvance ?? () {},
        onSignInWith: onSignInWith ?? (String _) {},
        onBack: () {},
      ),
    ),
  );

  group(
    'ONB5-T01 — validation is permissive, because the server is authoritative',
    () {
      test('addresses people actually have are accepted', () {
        for (final String email in <String>[
          'juan@example.ph',
          'juan.dela.cruz@example.com.ph',
          'juan+notary@example.ph',
          "o'brien@example.ie",
          'juan_123@sub.domain.example',
        ]) {
          expect(
            EmailValidator.validate(email),
            isNull,
            reason:
                '$email is valid; a client rule stricter than the server rejects accounts '
                'that would have worked',
          );
        }
      });

      test('only what is plainly incomplete is refused', () {
        expect(EmailValidator.validate(''), EmailProblem.empty);
        expect(EmailValidator.validate('   '), EmailProblem.empty);
        expect(EmailValidator.validate('juan'), EmailProblem.incomplete);
        expect(EmailValidator.validate('juan@'), EmailProblem.incomplete);
        expect(
          EmailValidator.validate('juan@example'),
          EmailProblem.incomplete,
        );
        expect(EmailValidator.validate('@example.ph'), EmailProblem.incomplete);
        expect(
          EmailValidator.validate('a b@example.ph'),
          EmailProblem.incomplete,
        );
      });

      test('normalising makes the account anchor stable', () {
        expect(
          EmailValidator.normalise('  Juan@Example.PH '),
          'juan@example.ph',
        );
        // Treating Juan@ and juan@ as two people is how duplicate accounts get made —
        // which is the outcome AC 3 exists to prevent.
        expect(
          EmailValidator.normalise('JUAN@EXAMPLE.PH'),
          EmailValidator.normalise('juan@example.ph'),
        );
      });
    },
  );

  group('ONB5-T02 — the duplicate signal is the backend\'s own', () {
    test('Better Auth\'s code and message are both recognised', () {
      // apps/web/features/landing/lib/operator-landing-auth.ts detects it the same way,
      // so the two clients agree about what a duplicate looks like.
      expect(
        DuplicateAccountSignal.matches(errorCode: DuplicateAccountSignal.code),
        isTrue,
      );
      expect(
        DuplicateAccountSignal.matches(errorCode: 'USER_ALREADY_EXISTS'),
        isTrue,
      );
      expect(
        DuplicateAccountSignal.matches(
          message: 'A user with this email already exists',
        ),
        isTrue,
      );
    });

    test('unrelated failures are not mistaken for duplicates', () {
      expect(
        DuplicateAccountSignal.matches(errorCode: 'INVALID_EMAIL'),
        isFalse,
      );
      expect(
        DuplicateAccountSignal.matches(message: 'Network unreachable'),
        isFalse,
      );
      expect(DuplicateAccountSignal.matches(), isFalse);
    });
  });

  group('ONB5-T03 — the screen matches Annex A (AC 1)', () {
    testWidgets('one field, and copy that says why', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text('CREATE YOUR ACCOUNT'), findsOneWidget);
      expect(find.text('Your email.'), findsOneWidget);
      expect(
        find.text(
          "We'll use your email for account access and important updates. "
          'Create a secure password to keep your account safe.',
        ),
        findsOneWidget,
      );
      expect(find.text('Email address'), findsOneWidget);
      // **Two fields now, and this is a recorded deviation** (`WN-100`). ONB-5 AC 1 says
      // "single email field", and the account it creates is the one `apps/web` creates —
      // which needs a password, because the web app can only sign in with a password or
      // Google. An account with no credential is one its owner cannot use there at all.
      // **Three fields now.** Two were already a recorded deviation (`WN-100`): ONB-5
      // AC 1 says "single email field", and the account it creates is the one `apps/web`
      // creates — which needs a password, because the web app can only sign in with a
      // password or Google. The third is the reference's confirmation, which earns its
      // place because this screen never shows the password back: a typo is not a mistake
      // the user can see, it is one they meet at the sign-in screen.
      expect(find.byType(QTextField), findsNWidgets(3));
      expect(find.text('Create a password'), findsOneWidget);
      expect(find.text('Confirm password'), findsOneWidget);
    });

    testWidgets('the keyboard is configured for an address', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      final QTextField field = tester.widget<QTextField>(
        find.byType(QTextField).first,
      );
      expect(field.keyboardType, TextInputType.emailAddress);
      expect(field.textCapitalization, TextCapitalization.none);
      expect(
        field.autocorrect,
        isFalse,
        reason:
            'an address is not a sentence; capitalising and correcting it both change '
            'something the user typed correctly',
      );
    });
  });

  group('ONB5-T04 — a malformed address teaches (AC 2)', () {
    testWidgets('the approved plain pattern, by example', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'juan');
      // The screen now also asks for a password (`WN-100`), so a submit that is
      // meant to reach the registrar has to satisfy it.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(
        find.text(
          "That email address doesn't look complete. It should look like juan@email.com.",
        ),
        findsOneWidget,
      );
      // Teaches rather than scolds (SF-19).
      expect(find.textContaining('invalid'), findsNothing);
      expect(find.textContaining('Error'), findsNothing);
    });

    testWidgets('nothing is shown while the user is still typing', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.enterText(find.byType(TextField).first, 'ju');
      await tester.pump();

      expect(find.textContaining("doesn't look complete"), findsNothing);
    });

    testWidgets('a malformed address never reaches the backend', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      final List<String> submitted = <String>[];
      await tester.pumpWidget(
        screen(
          onSubmit: (String email, String _) async {
            submitted.add(email);
            return const EmailSubmission.accepted();
          },
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'juan@');
      // The screen now also asks for a password (`WN-100`), so a submit that is
      // meant to reach the registrar has to satisfy it.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(submitted, isEmpty);
    });
  });

  group('ONB5-T05 — a duplicate is a door, not a wall (AC 3)', () {
    testWidgets('it offers sign-in and carries the address', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      String? signInWith;
      await tester.pumpWidget(
        screen(
          onSubmit: (String email, String _) async =>
              EmailSubmission.alreadyRegistered(email),
          onSignInWith: (String email) => signInWith = email,
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'Juan@Example.PH');
      // The screen now also asks for a password (`WN-100`), so a submit that is
      // meant to reach the registrar has to satisfy it.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(find.text('You already have an account'), findsOneWidget);
      expect(find.text('Sign in instead'), findsOneWidget);

      // Never a bare error: the error surface is not used for this.
      expect(find.byType(QErrorView), findsNothing);

      // The card lands below the mascot slot, so it can be off-screen at this size.
      await tester.ensureVisible(find.text('Sign in instead'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign in instead'));
      await tester.pump();
      expect(
        signInWith,
        'juan@example.ph',
        reason:
            'normalised, and carried — retyping what you just typed to be told you had '
            'typed it before is the part that makes a duplicate feel like a telling-off',
      );
    });

    testWidgets('it does not advance to ONB-6', (WidgetTester tester) async {
      await tallSurface(tester);
      bool advanced = false;
      await tester.pumpWidget(
        screen(
          onSubmit: (String email, String _) async =>
              EmailSubmission.alreadyRegistered(email),
          onAdvance: () => advanced = true,
        ),
      );
      await tester.pump();
      await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
      // The screen now also asks for a password (`WN-100`), so a submit that is
      // meant to reach the registrar has to satisfy it.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(advanced, isFalse);
    });
  });

  group('ONB5-T06 — a valid new address advances (AC 4)', () {
    testWidgets('accepted → ONB-6, with the address normalised', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      final List<String> submitted = <String>[];
      bool advanced = false;
      await tester.pumpWidget(
        screen(
          onSubmit: (String email, String _) async {
            submitted.add(email);
            return const EmailSubmission.accepted();
          },
          onAdvance: () => advanced = true,
        ),
      );
      await tester.pump();

      await tester.enterText(
        find.byType(TextField).first,
        '  Juan@Example.ph ',
      );
      // The screen now also asks for a password (`WN-100`), so a submit that is
      // meant to reach the registrar has to satisfy it.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(submitted, <String>['juan@example.ph']);
      expect(advanced, isTrue);
    });

    testWidgets('a real failure uses the shared error surface, with a way back', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(
        screen(
          onSubmit: (String _, String _) async =>
              EmailSubmission.failed(FailureMapper.of(FailureKind.server)),
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
      // The screen now also asks for a password (`WN-100`), so a submit that is
      // meant to reach the registrar has to satisfy it.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(find.byType(QErrorView), findsOneWidget);
      expect(find.text('Try again'), findsOneWidget);
      // And it is distinguishable from the duplicate path.
      expect(find.text('You already have an account'), findsNothing);
    });

    testWidgets('the failure card is scrolled into view, not left below the fold', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      // Found on device: the user typed an address, tapped Continue, and the explanation
      // rendered under the pinned action where they never saw it. `QFormLayout` scrolls
      // its children, so the card was reachable — but only by a user who knew to look.
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(
        screen(
          onSubmit: (String _, String _) async =>
              EmailSubmission.failed(FailureMapper.of(FailureKind.server)),
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
      // The screen now also asks for a password (`WN-100`) and a confirmation, so a
      // submit that is meant to reach the registrar has to satisfy both.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.enterText(find.byType(TextField).at(2), 'correcthorse');
      // **Submitted from the keyboard, not by tapping.** The point of this test is a
      // small screen, where the action is below the fold — and scrolling to it is exactly
      // what the user has not done when the failure arrives. The confirm field's "done"
      // action submits, which is the path a user who never sees the button takes.
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await tester.pumpAndSettle();

      final Rect card = tester.getRect(find.byType(QErrorView));
      expect(
        card.top,
        greaterThanOrEqualTo(0.0),
        reason: 'the failure card is above the top of the viewport',
      );
      expect(
        card.bottom,
        lessThanOrEqualTo(kSmallestSupportedScreen.height),
        reason:
            'the failure card renders below the fold — the user is told nothing they can '
            'see',
      );
    });

    testWidgets('the Google shortcut is offered here too, and gated the same way', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      // A user who scrolled past it on screen 4 has no other chance to take it, and this
      // is the screen whose cost — type an address, wait for a code, type that too —
      // Google removes entirely (`WN-093`).
      await tester.pumpWidget(screen());
      await tester.pump();
      // **Found by type, not by text.** The wording lives inside Google's supplied artwork
      // now, so there is no `Text` to match — the label a user hears comes from the widget's
      // `semanticLabel`. See `GoogleSignInButton` for why the button is theirs and not ours.
      expect(find.byType(GoogleSignInButton), findsNothing);

      await tester.pumpWidget(screen(onUseGoogle: () {}));
      await tester.pump();
      expect(find.byType(GoogleSignInButton), findsOneWidget);
    });

    test('the refusing seam is no longer what ships', () async {
      // **The refusal test became the wiring test** (UTILIZE-TICKETS sequencing rule 2):
      // `UnavailableEmailRegistrar` is kept as the documented shape of a seam that refuses
      // rather than pretends, and WIR25 proves the real one against the real route.
      const EmailRegistrar refusing = UnavailableEmailRegistrar();
      final EmailSubmission result = await refusing.submit(
        const RegistrationDetails(
          firstName: 'Juan',
          lastName: 'Dela Cruz',
          email: 'juan@example.ph',
        ),
        'correcthorse',
      );
      expect(result, isA<EmailSubmissionFailed>());
      // Registration goes through the same route `apps/web` uses (`WN-100`).
      expect(
        HttpEmailRegistrar.signUpEndpoint,
        endsWith('/auth/sign-up/email'),
      );
    });
  });

  group('ONB5-T07 — the funnel records step 5, and every scale holds', () {
    testWidgets('390x844 keeps title, final field, and action separated', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();

      final Rect title = tester.getRect(
        find.byKey(const Key('your-email-title')),
      );
      expectInsideTask2Surface(title);
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));

      // Three fields and a rules card make this page taller than a phone, so the action
      // is reached rather than always on screen. What must hold is that it lands inside
      // the surface with the last field still above it.
      await tester.scrollUntilVisible(
        find.byKey(const Key('your-email-primary')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      final Rect action = tester.getRect(
        find.byKey(const Key('your-email-primary')),
      );
      final Rect lastField = tester.getRect(
        find.byKey(const Key('your-email-last-content')),
      );
      expectInsideTask2Surface(action);
      expectVerticallySeparated(lastField, action);
      expect(action.bottom, lessThanOrEqualTo(844));
    });

    testWidgets('mounting reports step 5', (WidgetTester tester) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('step', 'your_email'));
      expect(viewed, containsPair('step_index', 5));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await tallSurface(tester);
      await SnapshotHarness.verify(
        tester,
        name: 'onb-5/your-email',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => YourEmailScreen(
          onSubmit: (String _, String _) async =>
              const EmailSubmission.accepted(),
          onAdvance: () {},
          onSignInWith: (String _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('the keyboard never leaves the action unreachable', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));

      // **The action is no longer pinned, so there is no gutter to reserve.** What
      // replaced that guarantee is this one: with the keyboard up, on the smallest
      // supported screen, at 200% font scale, the page still lays out without overflowing
      // and the action can be scrolled to and pressed.
      await tester.pumpWidget(
        MediaQuery(
          data: const MediaQueryData(
            size: kSmallestSupportedScreen,
            textScaler: TextScaler.linear(2),
            viewInsets: EdgeInsets.only(bottom: AppSpacing.huge * 5),
          ),
          child: screen(),
        ),
      );
      await tester.pumpAndSettle();

      await tester.scrollUntilVisible(
        find.byKey(const Key('your-email-primary')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      final Rect action = tester.getRect(
        find.byKey(const Key('your-email-primary')),
      );
      expect(action.top, greaterThanOrEqualTo(0.0));
      expect(action.bottom, lessThanOrEqualTo(kSmallestSupportedScreen.height));
      expect(tester.takeException(), isNull);
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await tallSurface(tester);
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-5/your-email-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => YourEmailScreen(
          onSubmit: (String _, String _) async =>
              const EmailSubmission.accepted(),
          onAdvance: () {},
          onSignInWith: (String _) {},
          onBack: () {},
        ),
      );
    });
  });
}
