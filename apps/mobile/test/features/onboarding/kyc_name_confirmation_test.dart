import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/terms_acceptance_client.dart';
import 'package:mobile/features/onboarding/presentation/screens/terms_acceptance_route.dart';
import 'package:mobile/features/onboarding/presentation/terms_acceptance.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// FLOW-9 (PAL-196) — confirm the name read from the ID, before the terms.
///
/// On `dev` the first passed identity check sets `kycNameReviewRequired`; the platform
/// guard lets `PUT /profile/me` through before terms, and that write clears the flag.
/// Miguel's call: a screen of its own. Today's staging sends no flag: nothing changes.
void main() {
  UserProfile profile({bool review = false, bool settled = true}) =>
      UserProfile(
        id: 'u1',
        name: 'Juan Santos Dela Cruz',
        email: 'juan@example.ph',
        role: 'client',
        firstName: 'Juan',
        middleName: 'Santos',
        lastName: 'Dela Cruz',
        owesTermsAcceptance: true,
        kycNameReviewRequired: review,
        kycNameCaptureSettled: settled,
      );

  late List<UserProfile> answers;
  late _Profiles profiles;

  Future<void> pump(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final ProviderContainer container = ProviderContainer(
      overrides: [
        currentProfileProvider.overrideWith(
          (Ref ref) async =>
              answers.length == 1 ? answers.first : answers.removeAt(0),
        ),
        termsAcceptanceClientProvider.overrideWithValue(_Terms()),
        profileClientProvider.overrideWithValue(profiles),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => AnalyticsScope(
            service: AnalyticsService.disabled(),
            child: child!,
          ),
          home: const TermsAcceptanceRoute(),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  setUp(() => profiles = _Profiles());

  testWidgets('without the flag the terms step is as it was', (
    WidgetTester tester,
  ) async {
    answers = <UserProfile>[profile()];
    await pump(tester);
    expect(find.byKey(const Key('kyc-name-title')), findsNothing);
    expect(find.text('Before you continue'), findsOneWidget);
  });

  testWidgets('with it, the name read from the ID comes first, prefilled', (
    WidgetTester tester,
  ) async {
    answers = <UserProfile>[profile(review: true)];
    await pump(tester);
    expect(find.text('Confirm your name'), findsOneWidget);
    expect(find.text('Juan'), findsOneWidget);
    expect(find.text('Dela Cruz'), findsOneWidget);
    expect(find.text('Before you continue'), findsNothing);
  });

  testWidgets('while the ID is still being read, it says so', (
    WidgetTester tester,
  ) async {
    answers = <UserProfile>[profile(review: true, settled: false)];
    await pump(tester);
    expect(find.text('Reading your ID'), findsOneWidget);
    expect(find.byKey(const Key('kyc-name-check-again')), findsOneWidget);
  });

  testWidgets('a corrected name is saved, and the terms step follows', (
    WidgetTester tester,
  ) async {
    answers = <UserProfile>[profile(review: true), profile()];
    await pump(tester);
    await tester.enterText(
      find.descendant(
        of: find.byKey(const Key('kyc-name-last')),
        matching: find.byType(EditableText),
      ),
      'De la Cruz',
    );
    await tester.tap(find.byKey(const Key('kyc-name-confirm')));
    await tester.pumpAndSettle();

    expect(profiles.saved, <String>['Juan|Santos|De la Cruz']);
    expect(find.text('Before you continue'), findsOneWidget);
  });

  testWidgets('a first and last name are required', (
    WidgetTester tester,
  ) async {
    answers = <UserProfile>[profile(review: true)];
    await pump(tester);
    await tester.enterText(
      find.descendant(
        of: find.byKey(const Key('kyc-name-first')),
        matching: find.byType(EditableText),
      ),
      '  ',
    );
    await tester.tap(find.byKey(const Key('kyc-name-confirm')));
    await tester.pumpAndSettle();
    expect(find.text('Enter your first name.'), findsOneWidget);
    expect(profiles.saved, isEmpty);
  });

  test('a server without the fields reads as no review', () {
    final UserProfile? read = UserProfile.fromJson(<String, Object?>{
      'id': 'u1',
      'name': 'Juan',
      'email': 'juan@example.ph',
    });
    expect(read!.kycNameReviewRequired, isFalse);
    expect(read.kycNameCaptureSettled, isTrue);
  });
}

class _Terms implements TermsAcceptanceClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Profiles extends UnavailableProfileClient {
  _Profiles();

  final List<String> saved = <String>[];

  @override
  Future<void> updateNameParts({
    required String firstName,
    required String middleName,
    required String lastName,
  }) async => saved.add('$firstName|$middleName|$lastName');
}
