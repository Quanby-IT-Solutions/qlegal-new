import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security_notice/security_notice_barrel.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/features/onboarding/domain/consent_record.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_intro_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-7 — FR-ON-07, SEC-07, SEC-08, SEC-10, Annex A screen 7.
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
    void Function(String)? onConsent,
    List<String> acceptedIds = const <String>[],
    String? noticeVersion,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: IdentityIntroScreen(
        onConsent: onConsent ?? (String _) {},
        onBack: () {},
        onLearnMoreAboutSecurity: () {},
        acceptedIds: acceptedIds,
        noticeVersion: noticeVersion,
      ),
    ),
  );

  group('ONB7-T01 — the screen matches Annex A (AC 1)', () {
    testWidgets('explanation, three pills, and FND-5\'s notice', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text("Let's verify your identity"), findsOneWidget);
      expect(
        find.text(
          'Because notarization is a legal process, we need to confirm that you are really you.',
        ),
        findsOneWidget,
      );
      expect(find.text('Secure & private'), findsOneWidget);
      expect(find.text('Quick & easy'), findsOneWidget);
      expect(find.text('Legally compliant'), findsOneWidget);

      // FND-5's component, consumed not rebuilt.
      expect(find.byType(QSecurityNotice), findsOneWidget);
      expect(find.text('Your data is safe with us.'), findsOneWidget);
    });

    testWidgets('the accepted-ID list is named, not guessed (open item #6)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text('IDs we accept'), findsOneWidget);
      expect(
        find.textContaining("We'll show the full list"),
        findsOneWidget,
        reason:
            'listing an ID the Client has not approved would be the Developer authoring '
            'regulatory copy (DES-32), and getting it wrong sends someone to a notary '
            'with the wrong document',
      );

      // The words a guess would use.
      for (final String guess in <String>[
        'Passport',
        'Driver',
        'UMID',
        'PhilSys',
        'SSS',
      ]) {
        expect(find.textContaining(guess), findsNothing, reason: guess);
      }
    });

    testWidgets('a supplied list is rendered instead', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(acceptedIds: const <String>['Philippine Passport', 'UMID']),
      );
      await tester.pump();

      expect(find.text('Philippine Passport'), findsOneWidget);
      expect(find.text('UMID'), findsOneWidget);
      expect(find.textContaining("We'll show the full list"), findsNothing);
    });
  });

  group('ONB7-T02 — consent is affirmative and never pre-ticked (SEC-08, AC 2)', () {
    testWidgets('disabled Continue retains an explanation', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      final QButton action = tester.widget<QButton>(
        find.byKey(const Key('identity-intro-primary')),
      );
      expect(action.onPressed, isNull);
      expect(action.disabledReason, isNotNull);
      expect(action.disabledReason, isNotEmpty);
    });

    testWidgets('it starts unticked, and Continue says why it is unavailable', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      final Checkbox box = tester.widget<Checkbox>(find.byType(Checkbox));
      expect(
        box.value,
        isFalse,
        reason: 'SEC-08 prohibits pre-ticked consent outright',
      );
      expect(
        find.text('Please agree above so we can verify your identity.'),
        findsOneWidget,
      );
    });

    testWidgets('continuing without consenting is impossible', (
      WidgetTester tester,
    ) async {
      final List<String> consents = <String>[];
      await tester.pumpWidget(screen(onConsent: consents.add));
      await tester.pump();

      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'), warnIfMissed: false);
      await tester.pumpAndSettle();

      expect(
        consents,
        isEmpty,
        reason:
            'treating continuation as consent would make it implied and bundled — the '
            'two things SEC-08 names',
      );
    });

    testWidgets('consenting then continuing carries the notice version', (
      WidgetTester tester,
    ) async {
      final List<String> consents = <String>[];
      await tester.pumpWidget(
        screen(onConsent: consents.add, noticeVersion: '2026.1'),
      );
      await tester.pump();

      await tester.ensureVisible(find.byType(Checkbox));
      await tester.pumpAndSettle();
      await tester.tap(find.byType(Checkbox));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Continue'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();

      expect(consents, <String>['2026.1']);
    });

    testWidgets(
      'with no Copy Deck version, the screen says so rather than inventing one',
      (WidgetTester tester) async {
        final List<String> consents = <String>[];
        await tester.pumpWidget(screen(onConsent: consents.add));
        await tester.pump();

        await tester.ensureVisible(find.byType(Checkbox));
        await tester.pumpAndSettle();
        await tester.tap(find.byType(Checkbox));
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.text('Continue'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Continue'));
        await tester.pumpAndSettle();

        expect(consents.single, 'Privacy Notice version pending');
        expect(
          consents.single,
          isNot(matches(RegExp(r'^\d'))),
          reason:
              'a fabricated version number is worse than an honest placeholder',
        );
      },
    );

    testWidgets('the consent is announced as what is being agreed to', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen());
      await tester.pump();

      try {
        expect(
          find.bySemanticsLabel(
            RegExp('I agree to NotarioPH verifying my identity'),
          ),
          findsWidgets,
          reason: 'not "checkbox, checked"',
        );
      } finally {
        handle.dispose();
      }
    });
  });

  group('ONB7-T03 — the consent record carries all three things SEC-08 names', () {
    test('purpose, timestamp and version, and no record without a version', () {
      final ConsentRecord record = ConsentRecord(
        purpose: ConsentPurpose.identityVerification,
        grantedAt: DateTime.utc(2026, 8, 27, 12),
        noticeVersion: '2026.1',
      );

      expect(record.toJson(), <String, String>{
        'purpose': 'identity_verification',
        'grantedAt': '2026-08-27T12:00:00.000Z',
        'noticeVersion': '2026.1',
      });

      expect(
        () => ConsentRecord(
          purpose: ConsentPurpose.identityVerification,
          grantedAt: DateTime.utc(2026),
          noticeVersion: '',
        ),
        throwsA(isA<AssertionError>()),
        reason:
            'a record that cannot say what the person read is not evidence of anything',
      );
    });

    test('it round-trips, and a partial record is refused', () {
      final ConsentRecord record = ConsentRecord(
        purpose: ConsentPurpose.identityVerification,
        grantedAt: DateTime.utc(2026, 8, 27, 12),
        noticeVersion: '2026.1',
      );
      expect(ConsentRecord.fromJson(record.toJson()), record);

      expect(ConsentRecord.fromJson(<String, Object?>{}), isNull);
      expect(
        ConsentRecord.fromJson(<String, Object?>{
          'purpose': 'identity_verification',
          'grantedAt': '2026-08-27T12:00:00.000Z',
          'noticeVersion': '',
        }),
        isNull,
      );
      expect(
        ConsentRecord.fromJson(<String, Object?>{
          'purpose': 'something_else',
          'grantedAt': '2026-08-27T12:00:00.000Z',
          'noticeVersion': '1',
        }),
        isNull,
        reason: 'an unrecognised purpose must not resolve to a known one',
      );
    });

    test('the timestamp is UTC, so the record reads the same anywhere', () {
      final ConsentRecord record = ConsentRecord(
        purpose: ConsentPurpose.identityVerification,
        grantedAt: DateTime.utc(2026, 8, 27, 4).toLocal(),
        noticeVersion: '1',
      );
      expect(record.toJson()['grantedAt'], endsWith('Z'));
    });
  });

  group('ONB7-T04 — no camera is touched on this screen (SEC-10)', () {
    test('the shipped permission never prompts', () async {
      const CameraPermission shipped = UnavailableCameraPermission();
      expect(await shipped.status(), CameraPermissionStatus.notRequested);
      expect(
        await shipped.request(),
        CameraPermissionStatus.notRequested,
        reason:
            'there is no code path in the shipped app that can raise a camera dialog, '
            'so SEC-10 holds by construction until ONB-8 chooses a plugin',
      );
    });
  });

  group('ONB7-T06 — the funnel records step 7, and every scale holds', () {
    testWidgets('390x844 scrolls final consent clear of the action', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      final Rect title = tester.getRect(
        find.byKey(const Key('identity-intro-title')),
      );
      final Rect action = tester.getRect(
        find.byKey(const Key('identity-intro-primary')),
      );
      expectInsideTask2Surface(title);
      expectInsideTask2Surface(action);
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));
      expect(action.bottom, lessThanOrEqualTo(812));
      await tester.ensureVisible(
        find.byKey(const Key('identity-intro-last-content')),
      );
      await tester.pumpAndSettle();
      final Rect last = tester.getRect(
        find.byKey(const Key('identity-intro-last-content')),
      );
      expectInsideTask2Surface(last);
      expectVerticallySeparated(last, action);
      expect(last.top, greaterThanOrEqualTo(0));
      expect(last.bottom, lessThanOrEqualTo(action.top));
    });

    testWidgets('390x844 keeps the accepted-ID card clear of the footer', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        screen(acceptedIds: const <String>['Philippine Passport', 'UMID']),
      );
      await tester.pumpAndSettle();

      final Rect acceptedIds = tester.getRect(
        find.byKey(const Key('identity-intro-accepted-ids')),
      );
      final Rect action = tester.getRect(
        find.byKey(const Key('identity-intro-primary')),
      );
      expectInsideTask2Surface(acceptedIds);
      expectVerticallySeparated(acceptedIds, action);
    });

    testWidgets('mounting reports step 7', (WidgetTester tester) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('step', 'identity_intro'));
      expect(viewed, containsPair('step_index', 7));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-7/identity-intro',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => IdentityIntroScreen(
          onConsent: (String _) {},
          onBack: () {},
          onLearnMoreAboutSecurity: () {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-7/identity-intro-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => IdentityIntroScreen(
          onConsent: (String _) {},
          onBack: () {},
          onLearnMoreAboutSecurity: () {},
        ),
      );
    });
  });
}
