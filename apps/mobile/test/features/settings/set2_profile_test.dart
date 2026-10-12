import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/profile_screen.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_profile_summary.dart';

/// SET-2 — the client's profile: a screen that shows what the app holds about them.
///
/// **The gap this fills.** A name and an email on the Settings card were everything the
/// app showed a user about themselves. The mobile number and home address the notarial
/// record carries were invisible from a phone.
///
/// **Read-only for now.** Editing is `PUT /profile/me`, which staging refuses with a 401
/// the session survives; the app does not offer an action it cannot complete, so the
/// website remains the place to change a detail.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  const UserProfile client = UserProfile(
    id: 'user-1',
    name: 'Maria Clara Santos',
    email: 'maria@example.ph',
    firstName: 'Maria',
    middleName: 'Clara',
    lastName: 'Santos',
    phone: '+639171234567',
    residentialAddress: '12 Mabini Street',
    residentialBarangay: 'Barangay Poblacion',
    residentialCityProvince: 'Makati, Metro Manila',
    isEmailVerified: true,
    accountRoleBadge: 'client',
  );

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // SET2-T01 — the record the screen is drawn from
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET2-T01 — the profile carries what a client owns', () {
    test('the fields the screen needs are read from /profile/me', () {
      final UserProfile? parsed = UserProfile.fromJson(<String, Object?>{
        'id': 'user-1',
        'name': 'Maria Clara Santos',
        'email': 'maria@example.ph',
        'firstName': 'Maria',
        'middleName': 'Clara',
        'lastName': 'Santos',
        'phone': '+639171234567',
        'residentialAddress': '12 Mabini Street',
        'residentialBarangay': 'Barangay Poblacion',
        'residentialCityProvince': 'Makati, Metro Manila',
      });

      expect(parsed?.middleName, 'Clara');
      expect(parsed?.phone, '+639171234567');
      expect(parsed?.residentialBarangay, 'Barangay Poblacion');
    });

    test('an empty string is read as unset, not as a blank detail', () {
      // The server sends null for a field never filled and an empty string for one that
      // was cleared. Both mean the same thing to a reader, and the screen draws "Not set"
      // for them rather than a row that looks like something went missing.
      final UserProfile? parsed = UserProfile.fromJson(<String, Object?>{
        'id': 'user-1',
        'name': 'Maria Clara Santos',
        'email': 'maria@example.ph',
        'phone': '   ',
        'residentialAddress': '',
      });

      expect(parsed?.phone, isNull);
      expect(parsed?.residentialAddress, isNull);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // SET2-T02 — the screen
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET2-T02 — the profile screen', () {
    testWidgets('shows every detail the record holds', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          ProfileScreen(
            profile: client,
            onVerifyIdentity: () {},
            onBack: () {},
          ),
        ),
      );

      expect(find.text('Maria Clara Santos'), findsOneWidget);
      expect(find.text('maria@example.ph'), findsOneWidget);
      expect(find.text('+639171234567'), findsOneWidget);
      expect(find.text('Barangay Poblacion'), findsOneWidget);
      expect(find.text(l10n.proEmailConfirmed), findsOneWidget);
      expect(
        find.text(l10n.msgRoleClient),
        findsNothing,
        reason: 'the role reads as a labelled line, not a bare word',
      );
      expect(
        find.textContaining(l10n.msgRoleClient, findRichText: true),
        findsOneWidget,
      );
    });

    testWidgets('and says "Not set" for the ones it does not', (
      WidgetTester tester,
    ) async {
      // A blank row reads as something the app lost. The words say it is simply not
      // there, which is also what the form will offer to fill in.
      await tester.pumpWidget(
        wrap(
          ProfileScreen(
            profile: const UserProfile(
              id: 'user-1',
              name: 'Maria Clara Santos',
              email: 'maria@example.ph',
            ),
            onVerifyIdentity: () {},
            onBack: () {},
          ),
        ),
      );

      expect(find.text(l10n.proNotSet), findsWidgets);
    });

    testWidgets('a verified client is not offered the check again', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          ProfileScreen(
            profile: const UserProfile(
              id: 'user-1',
              name: 'Maria Clara Santos',
              email: 'maria@example.ph',
              identityStatus: IdentityStatus.verified,
            ),
            onVerifyIdentity: () {},
            onBack: () {},
          ),
        ),
      );

      expect(find.text(l10n.setProfileVerified), findsOneWidget);
      // Nothing to verify, so nothing is offered.
      expect(find.byKey(const Key('profile-verify-action')), findsNothing);
    });

    testWidgets('an unverified client is offered the check, once', (
      WidgetTester tester,
    ) async {
      int verifies = 0;
      await tester.pumpWidget(
        wrap(
          ProfileScreen(
            profile: client,
            onVerifyIdentity: () => verifies++,
            onBack: () {},
          ),
        ),
      );

      expect(find.text(l10n.setProfileUnverified), findsOneWidget);
      await tester.tap(find.byKey(const Key('profile-verify-action')));
      await tester.pump();
      expect(verifies, 1);
    });

    testWidgets('and nothing on it offers an edit the app cannot complete', (
      WidgetTester tester,
    ) async {
      // `PUT /profile/me` answers 401 on staging for a session that is demonstrably
      // alive. Until that is understood, a Save the user could press is a promise the
      // app cannot keep.
      await tester.pumpWidget(
        wrap(
          ProfileScreen(
            profile: client,
            onVerifyIdentity: () {},
            onBack: () {},
          ),
        ),
      );

      expect(find.byKey(const Key('profile-edit-action')), findsNothing);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // SET2-T03 — the door
  // ───────────────────────────────────────────────────────────────────────────────────
  testWidgets('SET2-T03 — the Settings account card opens the profile', (
    WidgetTester tester,
  ) async {
    // The card already showed the name, the email and the verification state, which is
    // the summary the profile expands. It is the door rather than a new row elsewhere in
    // Settings saying the same thing twice.
    int opened = 0;
    await tester.pumpWidget(
      wrap(
        SettingsProfileSummary(
          name: 'Maria Clara Santos',
          email: 'maria@example.ph',
          isVerified: true,
          onVerify: () {},
          onOpen: () => opened++,
        ),
      ),
    );

    await tester.tap(find.text('Maria Clara Santos'));
    await tester.pumpAndSettle();
    expect(opened, 1);
  });
}
