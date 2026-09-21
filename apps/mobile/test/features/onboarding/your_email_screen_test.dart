import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/http_email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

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

  group('ONB5-T09 — a failed submission must not take the app down', () {
    testWidgets('an offline submission recovers instead of crashing', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          onSubmit: (String _, String _) async =>
              EmailSubmission.failed(FailureMapper.of(FailureKind.offline)),
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'juan@example.ph');
      await tester.enterText(find.byType(TextField).last, 'correcthorse');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      // `FailureKind.offline` maps to `FailureRecovery.alternative`
      // (failure_mapper.dart:42), and this screen used to build its QErrorView with
      // `onRetry` alone. SF-26 is enforced by an assertion, so the omission did not
      // degrade — the whole app went red on a sign-up that could not reach the server.
      expect(
        tester.takeException(),
        isNull,
        reason:
            'a screen that omits the alternative does not show a worse error, it crashes',
      );
      expect(find.byType(QErrorView), findsOneWidget);
    });
  });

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
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text("What's your email?"), findsOneWidget);
      expect(
        find.text(
          "We'll use your email to secure your account and send important updates.",
        ),
        findsOneWidget,
      );
      expect(find.text('Email address'), findsOneWidget);
      // **Two fields now, and this is a recorded deviation** (`WN-100`). ONB-5 AC 1 says
      // "single email field", and the account it creates is the one `apps/web` creates —
      // which needs a password, because the web app can only sign in with a password or
      // Google. An account with no credential is one its owner cannot use there at all.
      expect(find.byType(QTextField), findsNWidgets(2));
      expect(find.text('Create a password'), findsOneWidget);
    });

    testWidgets('the keyboard is configured for an address', (
      WidgetTester tester,
    ) async {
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
      await tester.pumpWidget(screen());
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'juan');
      // The screen now also asks for a password (`WN-100`), so a submit that is
      // meant to reach the registrar has to satisfy it.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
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
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.enterText(find.byType(TextField).first, 'ju');
      await tester.pump();

      expect(find.textContaining("doesn't look complete"), findsNothing);
    });

    testWidgets('a malformed address never reaches the backend', (
      WidgetTester tester,
    ) async {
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
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(submitted, isEmpty);
    });
  });

  /// The screen asks for a password and then never checks it (`QA-ONB-2`).
  ///
  /// `_submit` validates the address, then posts `_password.text` whatever it holds, and
  /// `_passwordProblem` — the state that builds the field's own message — is declared,
  /// read once, and never assigned. `PasswordValidator` is never called. So an empty
  /// password costs a round trip and comes back as the generic "Some details need another
  /// look" card with a support reference, on a screen that already owns the words "Please
  /// choose a password."
  ///
  /// Found by driving the real app on a simulator against a local backend: the submission
  /// failed with reference QL42 and named no field. The address is checked here for exactly
  /// this reason; the password was simply left out.
  group('ONB5-T10 — the password is checked before the server sees it', () {
    testWidgets('an empty password never reaches the backend, and says so', (
      WidgetTester tester,
    ) async {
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

      await tester.enterText(find.byType(TextField).first, 'juan@example.com');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(
        submitted,
        isEmpty,
        reason:
            'the server refuses it anyway — the round trip only costs the user the reason',
      );
      expect(find.text('Please choose a password.'), findsOneWidget);
    });

    testWidgets('a short password is refused with the number, not a code', (
      WidgetTester tester,
    ) async {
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

      await tester.enterText(find.byType(TextField).first, 'juan@example.com');
      await tester.enterText(find.byType(TextField).at(1), 'short');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(submitted, isEmpty);
      expect(
        find.textContaining('at least 8 characters'),
        findsOneWidget,
        reason:
            'the rule was stated before submission; it must be stated after it too',
      );
    });

    testWidgets('a password that satisfies the rule still gets through', (
      WidgetTester tester,
    ) async {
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

      await tester.enterText(find.byType(TextField).first, 'juan@example.com');
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(submitted, <String>['juan@example.com']);
    });
  });

  group('ONB5-T05 — a duplicate is a door, not a wall (AC 3)', () {
    testWidgets('it offers sign-in and carries the address', (
      WidgetTester tester,
    ) async {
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
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(advanced, isFalse);
    });
  });

  group('ONB5-T06 — a valid new address advances (AC 4)', () {
    testWidgets('accepted → ONB-6, with the address normalised', (
      WidgetTester tester,
    ) async {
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
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(submitted, <String>['juan@example.ph']);
      expect(advanced, isTrue);
    });

    testWidgets('a real failure uses the shared error surface, with a way back', (
      WidgetTester tester,
    ) async {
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
      // The screen now also asks for a password (`WN-100`), so a submit that is
      // meant to reach the registrar has to satisfy it.
      await tester.enterText(find.byType(TextField).at(1), 'correcthorse');
      await tester.tap(find.text('Continue'));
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
    testWidgets('mounting reports step 5', (WidgetTester tester) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('step', 'your_email'));
      expect(viewed, containsPair('step_index', 5));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-5/your-email',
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

    testWidgets('and at +40% message length', (WidgetTester tester) async {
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
