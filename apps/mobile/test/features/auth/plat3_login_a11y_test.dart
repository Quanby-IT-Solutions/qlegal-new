import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/auth/presentation/screens/login_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// QA-PLAT-3 — the login screen, which had no snapshot coverage at all.
///
/// Forty-one of the app's forty-two screens run through [SnapshotHarness], and every call
/// asserts the things PLAT-3's criteria ask for: no clipping at 100/150/200 % (AC2), no
/// control lost or unlabelled and tap targets re-measured at each scale (AC3), and the
/// `en_XA` pseudo-locale ride-along that stands in for Filipino expansion (AC5).
///
/// `LoginScreen` was the exception, and it is the first screen every user sees. Four test
/// files exercise its behaviour — a wrong password, a duplicate address, the support
/// affordance — and none of them renders it at scale or under expansion, so no evidence
/// existed that the front door survives a user who has set their text larger.
///
/// Nothing prevented it: the screen reads its providers on submit rather than on build, so
/// it mounts in a bare scope. It is `PumpChrome.page` because it brings its own `Scaffold`
/// and its own scroll view.
///
/// **The contractual scales pass; the 310 % guard rail does not, and it is waived here
/// rather than hidden.** SF-03 fixes 200 % as the level every screen must survive and this
/// screen meets it. Beyond the contract the "Email address" label ellipsises, because
/// `AppTextField` renders it through `InputDecoration(labelText:)` — the single-line
/// floating label — while the rest of the app uses `QTextField`, which puts the label in
/// its own wrapping `Text` above the field. **Login is the only screen still on
/// `AppTextField`**, and moving it across is a refactor of QA-AUTH-1's surface, so it is
/// reported as a finding and given its own ticket rather than done here.
void main() {
  Widget login({String initialEmail = ''}) => ProviderScope(
    child: LoginScreen(initialEmail: initialEmail),
  );

  group('QA-PLAT-3 AC2, AC3, AC5 — the front door holds at scale', () {
    testWidgets('empty, at 100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'plat-3/login-empty',
        chrome: PumpChrome.page,
        checkGuardRail: false, // see the note above — 310% truncation, reported
        builder: (BuildContext context) => login(),
      );
    });

    testWidgets('carrying an address from the duplicate route', (
      WidgetTester tester,
    ) async {
      // ONB-5 AC3 routes here with `?email=…` so a returning user is not asked to retype
      // what they just typed. A pre-filled field is a different layout: the longest realistic
      // address is the one that would push the field into its label.
      await SnapshotHarness.verify(
        tester,
        name: 'plat-3/login-prefilled',
        chrome: PumpChrome.page,
        checkGuardRail: false, // see the note above — 310% truncation, reported
        builder: (BuildContext context) =>
            login(initialEmail: 'juan.miguel.delacruz@halimbawa.example.ph'),
      );
    });
  });
}
