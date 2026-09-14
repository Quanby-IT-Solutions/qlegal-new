import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/invitation/data/invitation_client.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_screen.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// INV-1 — FR-INV-01..06, FR-ON-RES-05, FR-DOC-06, SF-26, INT-07.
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
    ResolvedInvitation? invitation,
    bool isResolving = false,
    bool isAvailable = true,
    VoidCallback? onOpen,
    VoidCallback? onHelp,
    VoidCallback? onSwitch,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        key: ValueKey<String>(
          '${invitation?.outcome.name}-$isAvailable-$isResolving',
        ),
        body: InvitationScreen(
          invitation: invitation,
          isResolving: isResolving,
          isAvailable: isAvailable,
          onOpen: onOpen ?? () {},
          onGetHelp: onHelp ?? () {},
          onSwitchAccount: onSwitch ?? () {},
          onBack: () {},
        ),
      ),
    ),
  );

  group('INV1-T01 — the link parser (AC 1, AC 2, FR-INV-01)', () {
    test('a universal link and the custom scheme both resolve', () {
      expect(
        InvitationLink.tokenOf(
          Uri.parse('https://qlegal.ph/invite/abcd1234efgh'),
        ),
        'abcd1234efgh',
      );
      expect(
        InvitationLink.tokenOf(Uri.parse('qlegal://invite/abcd1234efgh')),
        'abcd1234efgh',
        reason:
            'a link that works only in the ideal case fails for the user with the unusual '
            'mail app, who is exactly the person this flow is for',
      );
      expect(
        InvitationLink.tokenOf(
          Uri.parse('https://www.qlegal.ph/invite/abcd1234efgh'),
        ),
        'abcd1234efgh',
        reason: 'subdomains, because mail clients rewrite hosts',
      );
    });

    test('anything else is not an invitation', () {
      for (final String other in <String>[
        'https://example.com/invite/abcd1234efgh',
        'https://qlegal.ph/documents/abcd1234efgh',
        'https://qlegal.ph/invite',
        'qlegal://invite/short',
        'mailto:someone@example.com',
      ]) {
        expect(InvitationLink.tokenOf(Uri.parse(other)), isNull, reason: other);
      }
    });

    test('a token shorter than the backend accepts is not sent', () {
      expect(
        InvitationLink.minimumTokenLength,
        greaterThanOrEqualTo(8),
        reason:
            "the backend's own invite schemas require 8 and 16 characters; a two-character "
            'segment is a different route that happens to sit under /invite',
      );
    });
  });

  group('INV1-T02 — six outcomes, none of them a dead end (AC 5, FR-INV-05)', () {
    test('every non-ready outcome offers a human', () {
      expect(InvitationOutcome.values, hasLength(6));
      for (final InvitationOutcome outcome in InvitationOutcome.values) {
        if (outcome == InvitationOutcome.ready) continue;
        expect(
          outcome.offersSupport,
          isTrue,
          reason:
              '${outcome.name}: the person looking at this was asked to do something by '
              'someone they know — no next step means telephoning that person',
        );
        expect(outcome.isActionable, isFalse, reason: outcome.name);
      }
      expect(InvitationOutcome.ready.isActionable, isTrue);
    });

    testWidgets('each outcome has its own words, icon and way onward', (
      WidgetTester tester,
    ) async {
      const Map<InvitationOutcome, String> headings =
          <InvitationOutcome, String>{
            InvitationOutcome.ready: 'Someone asked you to sign',
            InvitationOutcome.invalid: "We couldn't open that invitation",
            InvitationOutcome.expired: 'That invitation has expired',
            InvitationOutcome.completed: "You've already signed this",
            InvitationOutcome.revoked: 'That invitation was withdrawn',
            InvitationOutcome.emailMismatch:
                'This invitation is for a different email',
          };

      final Set<String> icons = <String>{};
      for (final MapEntry<InvitationOutcome, String> entry
          in headings.entries) {
        await tester.pumpWidget(
          screen(
            invitation: ResolvedInvitation(
              outcome: entry.key,
              senderName: 'Maria Santos',
              documentTitle: 'Deed of Sale',
              invitedEmail: 'maria@example.com',
            ),
          ),
        );
        await tester.pump();
        expect(find.text(entry.value), findsOneWidget, reason: entry.key.name);
        icons.add(
          tester
              .widget<QIcon>(
                find.byWidgetPredicate(
                  (Widget w) => w is QIcon && w.size == 32,
                ),
              )
              .asset,
        );
      }
      expect(
        icons,
        hasLength(6),
        reason: 'an outcome told apart only by colour fails SF-07',
      );
    });

    testWidgets('"already signed" is reassuring, not an error', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          invitation: const ResolvedInvitation.failed(
            InvitationOutcome.completed,
          ),
        ),
      );
      await tester.pump();

      expect(
        find.textContaining('Nothing more is needed from you'),
        findsOneWidget,
        reason: 'the user did what was asked',
      );
      expect(find.byIcon(Icons.error_outline), findsNothing);
    });

    testWidgets('an invalid link blames the link, not the person', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          invitation: const ResolvedInvitation.failed(
            InvitationOutcome.invalid,
          ),
        ),
      );
      await tester.pump();

      expect(
        find.textContaining('copied incompletely'),
        findsOneWidget,
        reason:
            'the commonest cause, named — a truncated paste, not a forged link',
      );
    });

    testWidgets('every outcome reports its own funnel step', (
      WidgetTester tester,
    ) async {
      for (final InvitationOutcome outcome in InvitationOutcome.values) {
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
        sink.clear();
        await tester.pumpWidget(
          screen(invitation: ResolvedInvitation.failed(outcome)),
        );
        await tester.pump();
        expect(
          sink.payloads.firstWhere(
            (Map<String, Object> p) => p['event'] == 'step_viewed',
          ),
          containsPair(
            'step',
            'invitation_${outcome.name.replaceAllMapped(RegExp('[A-Z]'), (Match m) => '_${m.group(0)!.toLowerCase()}')}',
          ),
          reason: outcome.name,
        );
      }
    });
  });

  group('INV1-T03 — the email mismatch names both sides (AC 6, FR-INV-06)', () {
    testWidgets('both addresses, and two ways out', (
      WidgetTester tester,
    ) async {
      int switched = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: AnalyticsScope(
            service: analytics,
            child: Scaffold(
              body: InvitationScreen(
                invitation: const ResolvedInvitation(
                  outcome: InvitationOutcome.emailMismatch,
                  invitedEmail: 'maria@example.com',
                ),
                signedInEmail: 'juan@example.com',
                onOpen: () {},
                onGetHelp: () {},
                onSwitchAccount: () => switched++,
                onBack: () {},
              ),
            ),
          ),
        ),
      );
      await tester.pump();

      expect(
        find.textContaining('It was sent to maria@example.com'),
        findsOneWidget,
      );
      expect(
        find.textContaining("you're signed in as juan@example.com"),
        findsOneWidget,
        reason:
            'the user usually cannot remember which account they are in — which is the '
            'entire cause of this state',
      );

      await tester.tap(find.text('Sign in as maria@example.com'));
      await tester.pumpAndSettle();
      expect(switched, 1);
      expect(find.text('Get help with this invitation'), findsOneWidget);
    });

    test('an unknown address never mismatches', () {
      const ResolvedInvitation invitation = ResolvedInvitation(
        outcome: InvitationOutcome.ready,
        invitedEmail: 'maria@example.com',
      );
      expect(
        invitation.matches(null),
        isTrue,
        reason:
            'a signed-out user has no address to compare, and treating that as a mismatch '
            'would send every first-time invitee to the wrong screen — the journey '
            'FR-INV-03 exists to serve',
      );
      expect(invitation.matches('MARIA@Example.com'), isTrue);
      expect(invitation.matches('juan@example.com'), isFalse);
      expect(
        const ResolvedInvitation(
          outcome: InvitationOutcome.ready,
        ).matches('someone@example.com'),
        isTrue,
        reason: 'an invitation that names no address cannot disagree with one',
      );
    });
  });

  group('INV1-T04 — intent (c) and the DOC-2 status (AC 3, AC 4)', () {
    test('the reserved route is the one now registered', () {
      expect(IntentDestination.invitedRoute, AppRoutes.invitation);
      expect(
        RouteRegistry.byPath(AppRoutes.invitationWithToken),
        isNotNull,
        reason: 'ONB-10 has routed intent (c) here since it landed',
      );
    });

    test('the invitation route is open, not session-gated', () {
      expect(
        RouteRegistry.byName('invitation')!.gate,
        RouteGate.open,
        reason:
            'FR-INV-03: an unauthenticated invitee opens the link and is then onboarded — '
            'a session gate would redirect the one user this route is for',
      );
    });

    test('DOC-2 already carries the plain status the criterion names', () {
      expect(
        DocumentStatusMapper.map(
          scanStatus: 'clean',
          lifecycle: 'pending_signatures',
          isInvitation: true,
        ),
        PlainStatus.invitedToSign,
        reason: 'FR-DOC-06 / FR-INV-04 — "You are invited to sign"',
      );
    });
  });

  group('INV1-T05 — no resolution contract, and it says so (INT-07)', () {
    test('the shipped client refuses rather than calling a link invalid', () {
      const InvitationClient client = UnavailableInvitationClient();
      expect(
        client.resolve('abcd1234efgh'),
        throwsA(anything),
        reason:
            'returning `invalid` would tell the user their link is bad when it may be '
            'perfectly good, sending them back for a replacement that fails identically',
      );
    });

    testWidgets('the screen says the app cannot, never that the link is bad', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(isAvailable: false));
      await tester.pump();

      expect(find.text("We can't open invitations yet"), findsOneWidget);
      expect(find.textContaining('Get in touch'), findsOneWidget);
      expect(
        find.text("We couldn't open that invitation"),
        findsNothing,
        reason:
            'the two states are different and the user acts on them differently',
      );
    });

    testWidgets('resolving is named, not a bare spinner', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(isResolving: true));
      await tester.pump();
      expect(find.text('Opening your invitation'), findsOneWidget);
    });
  });

  group('INV1-T06 — every scale, and the pseudo-locale', () {
    testWidgets('the ready state at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'inv-1/ready',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => InvitationScreen(
          invitation: const ResolvedInvitation(
            outcome: InvitationOutcome.ready,
            senderName: 'Maria Santos',
            documentTitle: 'Deed of Sale',
          ),
          onOpen: () {},
          onGetHelp: () {},
          onBack: () {},
        ),
      );
    });

    testWidgets('and the mismatch at +40% message length', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'inv-1/mismatch-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => InvitationScreen(
          invitation: const ResolvedInvitation(
            outcome: InvitationOutcome.emailMismatch,
            invitedEmail: 'maria@example.com',
          ),
          signedInEmail: 'juan@example.com',
          onOpen: () {},
          onGetHelp: () {},
          onSwitchAccount: () {},
          onBack: () {},
        ),
      );
    });
  });
}
