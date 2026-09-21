import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';

/// `WN-134` — the on-screen entry to the code sign-in was removed by request.
///
/// This file used to assert the control existed (`WN089-T01`) and validated the address
/// before opening the code screen (`WN115-T01`). Both are gone with the control, and
/// asserting them now would pin a button the product has decided not to show.
///
/// **What survives is the rule, because the route does.** `/login/code` is still
/// registered and still reachable by deep link, and `isAuthRoute` is an exact-equality
/// list — `/login/code` being nested under `/login` buys it nothing. That distinction has
/// been the cause of a silently-dead control three times (`WN-083`, `WN-089`, `WN-126`),
/// so the rule keeps its test even though nothing in the app now links to the screen.
///
/// **What was given up is recorded in `WN-134`:** an account with no password has no way
/// in from this screen. Nothing can create one today — registration collects a password
/// and Google sign-in is not drawn while `BEN-7` is unconfigured — but the moment Google
/// accounts exist, this becomes the dead end SF-26 prohibits, and the control comes back.
void main() {
  group('WN089-T02 — the redirect still lets the code screen through', () {
    test('a user mid-onboarding reaching it is not bounced to Welcome', () {
      final RouteDecision decision = RouteRules.resolve(
        location: AppRoutes.loginCode,
        isOnboardingDone: false,
        hasSession: false,
        resumeApplied: false,
        resume: null,
      );

      expect(decision.redirect, isNull);
    });
  });
}
