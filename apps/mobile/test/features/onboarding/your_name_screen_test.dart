import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/domain/name_validation.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-4 — FR-ON-04, FR-ON-RES-02, SF-06, SF-07, SF-13, SF-19, Annex A screen 4.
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
  /// **The action is no longer pinned below a fixed layout — the page scrolls.** On the
  /// default 800 x 600 test window Continue sits below the fold, and a tap on it lands on
  /// nothing rather than failing loudly. Tests that measure a phone viewport set their own
  /// size after calling this.
  Future<void> tallSurface(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(390, 2600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
  }

  Widget screen({
    void Function(String, String, String, String)? onContinue,
    void Function(String, String, String, String)? onChanged,
    String first = '',
    String last = '',
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: YourNameScreen(
        onContinue: onContinue ?? (String _, String _, String _, String _) {},
        onBack: () {},
        onChanged: onChanged,
        initialFirstName: first,
        initialLastName: last,
      ),
    ),
  );

  group('ONB4-T01 — the name rules mirror the published contract', () {
    test('real Philippine names are accepted', () {
      // The rule the server publishes is `^[\p{L}\s'.-]+$` in
      // packages/contracts/src/modules/v1/auth-profile/auth-profile.schema.ts.
      // An ASCII-only client rule is a defect that shows up only for the people it
      // excludes.
      for (final String name in <String>[
        'Juan',
        'Dela Cruz',
        "O'Brien",
        'Peña',
        'Ñuñez',
        'Dela Cruz-Reyes',
        'Jose Ma.',
      ]) {
        expect(NameValidator.validate(name), isNull, reason: name);
      }
    });

    test('what the server would refuse, the client refuses the same way', () {
      expect(
        NameValidator.validate('Juan123'),
        NameProblem.disallowedCharacters,
      );
      expect(
        NameValidator.validate('<script>'),
        NameProblem.disallowedCharacters,
      );
      expect(
        NameValidator.validate('juan@example.ph'),
        NameProblem.disallowedCharacters,
      );
      expect(
        NameValidator.validate('a' * (NameValidator.maxLength + 1)),
        NameProblem.tooLong,
      );
    });

    test('whitespace-only is empty, not "disallowed"', () {
      expect(NameValidator.validate(''), NameProblem.empty);
      expect(
        NameValidator.validate('   '),
        NameProblem.empty,
        reason:
            'telling someone their space bar contains illegal characters helps nobody',
      );
    });

    test('the ceiling is the server\'s, exactly', () {
      expect(NameValidator.maxLength, 255);
      expect(NameValidator.validate('a' * 255), isNull);
    });
  });

  group('ONB4-T02 — the screen matches Annex A (AC 1)', () {
    testWidgets('two labelled single-column fields, verbatim', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      // Sentence case, not the letter-spaced eyebrow (`NPH-OB-1` AC8).
      expect(find.text('Create your account'), findsOneWidget);
      expect(find.text('Your name.'), findsOneWidget);
      expect(find.text('First name'), findsOneWidget);
      expect(find.text('Enter your first name'), findsOneWidget);
      expect(find.text('Last name'), findsOneWidget);
      expect(find.text('Enter your last name'), findsOneWidget);
      // Four now, not two: the two required parts plus the optional middle name and
      // suffix the Client asked for, to match `apps/web` (`WN-100`). Still single-column,
      // which is what AC 1 is actually about — names are not a two-column form.
      expect(find.byType(QTextField), findsNWidgets(4));
    });

    test('the optional parts follow the same rule apps/web applies (WN-114)', () {
      // Optional means "may be empty", not "unchecked". `apps/web`'s `optionalName` holds a
      // non-empty value to the same letters-only pattern, and caps a suffix at 32 — without
      // this, mobile accepted "Juan123" as a middle name and web did not.
      expect(OptionalNameValidator.validate(''), isNull);
      expect(OptionalNameValidator.validate('   '), isNull);
      expect(OptionalNameValidator.validate('Santos'), isNull);
      // The same Philippine names the required fields accept.
      expect(OptionalNameValidator.validate('Peña'), isNull);
      expect(OptionalNameValidator.validate("Dela Cruz-Reyes"), isNull);

      expect(
        OptionalNameValidator.validate('Juan123'),
        NameProblem.disallowedCharacters,
      );
      expect(
        OptionalNameValidator.validate(
          'J' * 40,
          maxLength: OptionalNameValidator.suffixMaxLength,
        ),
        NameProblem.tooLong,
        reason: 'a suffix is Jr or III, and web caps it at 32',
      );
      // A middle name is a name, so it keeps a name's ceiling rather than the suffix's.
      expect(OptionalNameValidator.validate('J' * 40), isNull);
    });

    testWidgets('a middle name with digits is refused, as on the web', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      bool advanced = false;
      await tester.pumpWidget(
        screen(onContinue: (_, _, _, _) => advanced = true),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).at(0), 'Juan');
      await tester.enterText(find.byType(TextField).at(1), 'Santos123');
      await tester.enterText(find.byType(TextField).at(2), 'Dela Cruz');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(advanced, isFalse, reason: 'web would have rejected this');
      expect(
        find.text(
          'Names can use letters, spaces, hyphens and apostrophes. Please remove '
          'anything else.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('middle name and suffix, optional — a recorded deviation', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      // **ONB-4 excluded these, and the Client asked for them** (`WN-100`). The ticket
      // says "Out of scope: Optional middle name/suffix unless present in Annex A (they
      // are not — excluded)", and the reason was that Annex A screen 4 does not draw them.
      //
      // `apps/web` collects both, so the two clients were producing different records for
      // the same person — and this flow goes on to check a government ID where a Philippine
      // middle name is part of the legal name. The deviation is deliberate and is recorded
      // rather than absorbed. It needed DSG-1 sign-off like any other change to an approved
      // screen, and has it: signed off by the product owner on 2026-08-31 (`WN-137`).
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.textContaining('Middle name'), findsOneWidget);
      expect(find.textContaining('Suffix'), findsOneWidget);
      // Optional in the label, not merely by absence of validation: a field with no
      // marking is a field people believe they have to fill in.
      expect(find.textContaining('(optional)'), findsNWidgets(2));
    });

    testWidgets('the keyboard is configured for names (AC 2)', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      for (final QTextField field in tester.widgetList<QTextField>(
        find.byType(QTextField),
      )) {
        expect(field.keyboardType, TextInputType.name);
        expect(field.textCapitalization, TextCapitalization.words);
        expect(
          field.autocorrect,
          isFalse,
          reason:
              'autocorrect rewrites surnames it does not recognise, and this one goes on '
              'a notarial record',
        );
      }
    });
  });

  group('ONB4-T03 — validated on submit, never per keystroke (AC 3)', () {
    testWidgets('typing rubbish shows nothing until Continue is pressed', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'Juan123');
      await tester.pump();

      expect(
        find.textContaining('Names can use letters'),
        findsNothing,
        reason:
            'a field that turns red while someone is still typing their own name tells '
            'them they are wrong before they have finished being right',
      );
    });

    testWidgets('empty submit shows a plain-language error beneath the field', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      bool advanced = false;
      await tester.pumpWidget(
        screen(
          onContinue: (String _, String _, String _, String _) =>
              advanced = true,
        ),
      );
      await tester.pump();

      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(advanced, isFalse);
      expect(
        find.textContaining('Please enter your first name'),
        findsOneWidget,
      );
      // SF-19: what happened → why → what to do, and never blaming language.
      expect(find.textContaining('invalid'), findsNothing);
      expect(find.textContaining('failed'), findsNothing);
    });

    testWidgets('a name error clears once the field is fixed and returns if '
        'emptied again (MQA-1 F1)', (WidgetTester tester) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Please enter your first name'),
        findsOneWidget,
      );
      expect(
        find.textContaining('Please enter your last name'),
        findsOneWidget,
      );

      // Fixed without pressing Continue again.
      await tester.enterText(find.byType(TextField).at(0), 'Juan');
      await tester.enterText(find.byType(TextField).at(2), 'Dela Cruz');
      await tester.pump();
      expect(find.textContaining('Please enter your first name'), findsNothing);
      expect(find.textContaining('Please enter your last name'), findsNothing);

      // Emptied again: the message comes back.
      await tester.enterText(find.byType(TextField).at(0), '');
      await tester.pump();
      expect(
        find.textContaining('Please enter your first name'),
        findsOneWidget,
      );
      expect(find.textContaining('Please enter your last name'), findsNothing);
    });

    testWidgets('the error carries an icon, not colour alone (SF-06, SF-07)', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(
        find.byIcon(Icons.error_outline),
        findsWidgets,
        reason:
            'colour alone fails SF-07 outright, and fails anyone reading in greyscale or '
            'with a colour-vision difference',
      );
    });

    testWidgets(
      'disallowed characters are named in words the user can act on',
      (WidgetTester tester) async {
        await tallSurface(tester);
        await tester.pumpWidget(screen());
        await tester.pump();

        await tester.enterText(find.byType(TextField).first, 'Juan123');
        await tester.enterText(find.byType(TextField).at(2), 'Dela Cruz');
        await tester.tap(find.text('Continue'));
        await tester.pumpAndSettle();

        expect(find.textContaining('letters, spaces, hyphens'), findsOneWidget);
        // The pattern itself is never shown — a regex is not plain language.
        expect(find.textContaining(r'\p{L}'), findsNothing);
      },
    );

    testWidgets('valid input advances, trimmed', (WidgetTester tester) async {
      await tallSurface(tester);
      String? gotFirst;
      String? gotLast;
      await tester.pumpWidget(
        screen(
          onContinue: (String f, String _, String l, String _) {
            gotFirst = f;
            gotLast = l;
          },
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, '  Juan  ');
      await tester.enterText(find.byType(TextField).at(2), 'Dela Cruz');
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(gotFirst, 'Juan');
      expect(gotLast, 'Dela Cruz');
    });
  });

  group('ONB4-T04 — entered values persist (FR-ON-RES-02)', () {
    testWidgets('restored values are shown', (WidgetTester tester) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen(first: 'Juan', last: 'Dela Cruz'));
      await tester.pump();

      expect(find.text('Juan'), findsOneWidget);
      expect(find.text('Dela Cruz'), findsOneWidget);
    });

    testWidgets('every edit is reported, not only on leaving', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      final List<String> saves = <String>[];
      await tester.pumpWidget(
        screen(
          onChanged: (String f, String _, String l, String _) =>
              saves.add('$f|$l'),
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'Juan');
      await tester.pump();

      expect(
        saves.last,
        'Juan|',
        reason:
            'a draft saved only on a deliberate exit survives exactly the case where it '
            'was not needed — the app can be backgrounded and killed',
      );
    });
  });

  group(
    'ONB4-T05 — the legal note is stated before proof is asked for (AC 5)',
    () {
      testWidgets('it names the ID and the notarial record', (
        WidgetTester tester,
      ) async {
        await tallSurface(tester);
        await tester.pumpWidget(screen());
        await tester.pump();

        expect(find.textContaining('government-issued ID'), findsOneWidget);
        expect(find.textContaining('notarial record'), findsOneWidget);
      });
    },
  );

  group('ONB4-T06 — the funnel records step 4, and every scale holds', () {
    testWidgets('mounting reports step 4', (WidgetTester tester) async {
      await tallSurface(tester);
      await tester.pumpWidget(screen());
      await tester.pump();

      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('step', 'your_name'));
      expect(viewed, containsPair('step_index', 4));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await tallSurface(tester);
      await SnapshotHarness.verify(
        tester,
        name: 'onb-4/your-name',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => YourNameScreen(
          onContinue: (String _, String _, String _, String _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('390x844 keeps the title, guidance, and action separated', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();

      final Rect header = tester.getRect(
        find.byKey(const Key('your-name-header')),
      );
      final Rect title = tester.getRect(
        find.byKey(const Key('your-name-title')),
      );
      expectInsideTask2Surface(title);
      expect(header.top, greaterThanOrEqualTo(0));
      expect(header.bottom, lessThanOrEqualTo(title.top));
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));

      // **This screen scrolls on a phone, and the other onboarding screens do not.**
      // Four name fields is what does it — two of them optional, both kept because the
      // Client asked for them and the deviation was signed off (`WN-100`, `WN-137`). So
      // the action is reached rather than always on screen, and what must hold is that it
      // lands inside the surface with the guidance still above it.
      await tester.scrollUntilVisible(
        find.byKey(const Key('your-name-primary')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();

      final Rect action = tester.getRect(
        find.byKey(const Key('your-name-primary')),
      );
      final Rect guidance = tester.getRect(
        find.byKey(const Key('your-name-last-content')),
      );
      expectInsideTask2Surface(action);
      expectVerticallySeparated(guidance, action);
      expect(action.bottom, lessThanOrEqualTo(844));
      expect(tester.takeException(), isNull);
    });

    testWidgets('and with values restored, which is the taller layout', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      // Named for what it shows. The harness renders; it cannot tap, so it cannot reach
      // the submitted state — an evidence file called "-error" that shows no error is
      // worse than no file. The error state's own scale behaviour belongs to
      // `QTextField`, which FND-1 already puts through this harness with `errorText` set.
      await SnapshotHarness.verify(
        tester,
        name: 'onb-4/your-name-prefilled',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => YourNameScreen(
          onContinue: (String _, String _, String _, String _) {},
          onBack: () {},
          initialFirstName: 'Juan123',
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await tallSurface(tester);
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-4/your-name-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => YourNameScreen(
          onContinue: (String _, String _, String _, String _) {},
          onBack: () {},
        ),
      );
    });
  });
}
