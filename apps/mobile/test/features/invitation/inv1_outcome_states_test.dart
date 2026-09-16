import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// QA-INV-1 — every outcome the invitation landing can show.
///
/// `inv1_test.dart` already proves each outcome has its own words, icon and way onward.
/// What it does not do is **capture** them: only `ready` and the pseudo-localised mismatch
/// had images, and the ticket's definition of done asks for all six. The captures are the
/// larger half of this file.
///
/// The first group is a defect found while reading for those captures.
void main() {
  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Widget landing({
    ResolvedInvitation? invitation,
    bool isResolving = false,
    bool isAvailable = true,
    String? signedInEmail,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        body: InvitationScreen(
          invitation: invitation,
          isResolving: isResolving,
          isAvailable: isAvailable,
          signedInEmail: signedInEmail,
          onOpen: () {},
          onGetHelp: () {},
          onSwitchAccount: () {},
          onBack: () {},
        ),
      ),
    ),
  );

  group('QA-INV-1 — the mismatch sentence when the account is not known', () {
    /// **The app never knows the signed-in address.** `AUTH-1`'s `Session` holds an opaque
    /// `accountReference` and no email, deliberately, so `invitation_route.dart` passes
    /// `signedInEmail: null` and says so in a comment. But `invMismatchBody` is written
    /// around *two* addresses, so the null lands in the sentence as an empty string.
    ///
    /// `INV1-T03` does not catch it because it passes `signedInEmail: 'juan@example.com'`
    /// — right about the widget, wrong about the app. The same shape as `WIR14-T02` on
    /// QA-REQ-1.
    testWidgets('no blank is left where an address would be', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        landing(
          invitation: const ResolvedInvitation(
            outcome: InvitationOutcome.emailMismatch,
            invitedEmail: 'maria@example.com',
          ),
          // What the route passes. Not a contrived value.
        ),
      );
      await tester.pump();

      expect(
        find.textContaining("signed in as ."),
        findsNothing,
        reason:
            'the sentence names an address that the app cannot know, so it renders a gap '
            'and a floating full stop',
      );
      expect(
        find.textContaining('It was sent to maria@example.com'),
        findsOneWidget,
        reason: 'the address the user does need is still named',
      );
    });

    testWidgets('the known-account sentence is unchanged', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        landing(
          invitation: const ResolvedInvitation(
            outcome: InvitationOutcome.emailMismatch,
            invitedEmail: 'maria@example.com',
          ),
          signedInEmail: 'juan@example.com',
        ),
      );
      await tester.pump();

      expect(
        find.textContaining("you're signed in as juan@example.com"),
        findsOneWidget,
      );
    });
  });

  group('QA-INV-1 — every state, captured at 100 / 150 / 200 %', () {
    final Map<String, ResolvedInvitation> outcomes = <String, ResolvedInvitation>{
      'invalid': const ResolvedInvitation(outcome: InvitationOutcome.invalid),
      'expired': const ResolvedInvitation(outcome: InvitationOutcome.expired),
      'completed': const ResolvedInvitation(
        outcome: InvitationOutcome.completed,
      ),
      'revoked': const ResolvedInvitation(outcome: InvitationOutcome.revoked),
      'email-mismatch': const ResolvedInvitation(
        outcome: InvitationOutcome.emailMismatch,
        invitedEmail: 'maria@example.com',
      ),
    };

    for (final MapEntry<String, ResolvedInvitation> entry in outcomes.entries) {
      testWidgets(entry.key, (WidgetTester tester) async {
        await SnapshotHarness.verify(
          tester,
          name: 'inv-1/${entry.key}',
          chrome: PumpChrome.page,
          builder: (BuildContext context) => InvitationScreen(
            invitation: entry.value,
            // The app's own value, so the capture is of the screen a user would get.
            onOpen: () {},
            onGetHelp: () {},
            onSwitchAccount: () {},
            onBack: () {},
          ),
        );
      });
    }

    testWidgets('resolving', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'inv-1/resolving',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => InvitationScreen(
          isResolving: true,
          onOpen: () {},
          onGetHelp: () {},
          onBack: () {},
        ),
      );
    });

    /// **The state every real link reaches today** (INT-07, `WN-048`): no resolution
    /// endpoint exists, so `UnavailableInvitationClient` throws and the screen says the
    /// app cannot open invitations yet, rather than calling the user's link invalid.
    testWidgets('unavailable', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'inv-1/unavailable',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => InvitationScreen(
          isAvailable: false,
          onOpen: () {},
          onGetHelp: () {},
          onBack: () {},
        ),
      );
    });
  });
}
