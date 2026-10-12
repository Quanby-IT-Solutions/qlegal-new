import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/profile_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SET-2 — the profile, at every scale and in the states that differ.
///
/// Through the FND-2 harness: four font scales, bold text, high contrast, reading order,
/// tap targets and neighbour spacing, plus the pseudo-locale ride-along and the evidence
/// PNGs. A screen a user reads their own name on is one that has to survive 200% text.
void main() {
  const UserProfile filled = UserProfile(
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

  /// The same account once its identity is verified: the card says so, and the check is
  /// no longer offered.
  const UserProfile verified = UserProfile(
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
    identityStatus: IdentityStatus.verified,
  );

  /// A new account: nothing but a name and an email, which is most of them.
  const UserProfile empty = UserProfile(
    id: 'user-1',
    name: 'Maria Clara Santos',
    email: 'maria@example.ph',
    accountRoleBadge: 'client',
  );

  Widget profile(UserProfile held) =>
      ProfileScreen(profile: held, onVerifyIdentity: () {}, onBack: () {});

  testWidgets('SET2-D01 — the profile survives every scale', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verify(
      tester,
      name: 'set-2/profile',
      builder: (BuildContext context) => profile(filled),
      // The screen owns its own scrolling, as Settings does.
      chrome: PumpChrome.bare,
    );
  });

  testWidgets('SET2-D02 — and so does a profile with nothing filled in', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verify(
      tester,
      name: 'set-2/profile-empty',
      builder: (BuildContext context) => profile(empty),
      chrome: PumpChrome.bare,
    );
  });

  testWidgets('SET2-D03 — and the verified state', (WidgetTester tester) async {
    await SnapshotHarness.verify(
      tester,
      name: 'set-2/profile-verified',
      builder: (BuildContext context) => profile(verified),
      chrome: PumpChrome.bare,
    );
  });

  testWidgets('SET2-D04 — the longest-string sample fits too', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verifyPseudoLocalised(
      tester,
      name: 'set-2/profile',
      builder: (BuildContext context) => profile(filled),
      chrome: PumpChrome.bare,
    );
  });
}
