import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// QA-NOTIF-1 AC4 — a tapped notification reaches its screen (FR-NOT-03, AC-F-05).
///
/// **Nothing received a tap before this.** `_plugin.initialize` was called with settings
/// and no `onDidReceiveNotificationResponse`, so the OS delivered the response to nobody;
/// `PendingDeepLink` — with its `offer`, its one-shot `take`, and a doc comment describing
/// the terminated case exactly — had no writer anywhere in `lib/`. Tapping a notification
/// opened the app and nothing else.
void main() {
  PushPayload payload({String? routeName}) => PushPayload(
    id: 'n-1',
    category: NotificationCategory.document,
    title: 'Your document is ready',
    body: 'Deed of Sale',
    sentAt: DateTime(2026, 9, 16, 10),
    routeName: routeName,
  );

  group('NOTIF1-T01 — what travels in the notification, and what comes back', () {
    test('the route name rides with the id, and resolves to a path', () {
      final String raw = payload(routeName: 'documents').tapPayload;
      final ({String id, String? path}) read = PushPayload.readTapPayload(raw);

      expect(read.id, 'n-1');
      expect(
        read.path,
        isNotNull,
        reason:
            'a terminated launch is resolved before any store exists to look an id up '
            'in, so the destination has to travel in the notification itself',
      );
    });

    test('a route the registry does not know resolves to nothing', () {
      final ({String id, String? path}) read = PushPayload.readTapPayload(
        'n-1|whatever_the_sender_fancied',
      );

      expect(read.id, 'n-1');
      expect(
        read.path,
        isNull,
        reason:
            'a path from the network is a path an attacker can choose; a name is looked '
            'up, and an unrecognised one resolves to nothing',
      );
    });

    test('a notification with no route carries just its id', () {
      expect(payload().tapPayload, 'n-1');
      expect(PushPayload.readTapPayload('n-1').path, isNull);
    });
  });

  group('NOTIF1-T02 — the claim rule (AC4)', () {
    const DeepLinkIntent gated = DeepLinkIntent(
      path: '/documents',
      state: PushDeliveryState.terminated,
    );

    test('a gated target is NOT claimed while signed out', () {
      final ({bool claim, String? redirect}) outcome = deepLinkClaim(
        intent: gated,
        isOpenRoute: false,
        hasSession: false,
        location: '/login',
      );

      expect(outcome.claim, isFalse);
      expect(
        outcome.redirect,
        isNull,
        reason:
            'RouteRules would answer this by sending the user to sign-in, and the link '
            'would be spent on that bounce — so signing in would land them on Home '
            'having lost what they tapped',
      );
    });

    test('and IS claimed on the pass after sign-in — AC4 in one line', () {
      final ({bool claim, String? redirect}) outcome = deepLinkClaim(
        intent: gated,
        isOpenRoute: false,
        hasSession: true,
        location: '/home',
      );

      expect(outcome.claim, isTrue);
      expect(outcome.redirect, '/documents');
    });

    test('an open target goes straight there, with no session', () {
      final ({bool claim, String? redirect}) outcome = deepLinkClaim(
        intent: const DeepLinkIntent(
          path: '/help',
          state: PushDeliveryState.background,
        ),
        isOpenRoute: true,
        hasSession: false,
        location: '/login',
      );

      expect(outcome.claim, isTrue);
      expect(outcome.redirect, '/help');
    });

    test('a user already on the target claims it but is sent nowhere', () {
      final ({bool claim, String? redirect}) outcome = deepLinkClaim(
        intent: gated,
        isOpenRoute: false,
        hasSession: true,
        location: '/documents',
      );

      expect(
        outcome.claim,
        isTrue,
        reason: 'an unclaimed link would fire again on the next redirect pass',
      );
      expect(
        outcome.redirect,
        isNull,
        reason:
            'returning the current location is a redirect go_router reads as a loop',
      );
    });
  });

  _captures();

  group('NOTIF1-T03 — taps are received, in all three delivery states', () {
    Future<PendingDeepLink> parked(_TapPresenter presenter) async {
      final ProviderContainer container = ProviderContainer(
        overrides: [notificationPresenterProvider.overrideWithValue(presenter)],
      );
      addTearDown(container.dispose);
      await container.read(notificationTapRouterProvider.future);
      return container.read(pendingDeepLinkProvider);
    }

    test('terminated — the launch tap is asked for and parked', () async {
      final PendingDeepLink pending = await parked(
        _TapPresenter(launchTap: 'n-1|documents'),
      );

      expect(pending.peek()?.path, '/documents');
      expect(pending.peek()?.state, PushDeliveryState.terminated);
    });

    test('foreground — a tap while running is parked', () async {
      final _TapPresenter presenter = _TapPresenter();
      final PendingDeepLink pending = await parked(presenter);
      expect(pending.hasPending, isFalse);

      presenter.tap('n-1|documents');
      await Future<void>.delayed(Duration.zero);

      expect(pending.peek()?.path, '/documents');
      expect(pending.peek()?.state, PushDeliveryState.foreground);
    });

    test(
      'an unresolvable route parks the notification centre, not nothing',
      () async {
        final PendingDeepLink pending = await parked(
          _TapPresenter(launchTap: 'n-1|a_route_that_does_not_exist'),
        );

        expect(
          pending.peek()?.path,
          AppRoutes.notifications,
          reason:
              'the user tapped a banner to find out what happened, and the centre is the '
              'list of what happened — a tap that goes nowhere is the dead end SF-26 bans',
        );
      },
    );

    test('the launch tap is claimed once', () async {
      final _TapPresenter presenter = _TapPresenter(launchTap: 'n-1|documents');
      await parked(presenter);

      expect(presenter.launchTapReads, 1);
      expect(
        await presenter.takeLaunchTap(),
        isNull,
        reason:
            'a second reader would re-navigate a user who has since moved on',
      );
    });
  });
}

/// The states the ticket asks for that had no capture: the pre-prompt in the language it
/// ships in, an empty centre, and a centre with nothing left unread.
///
/// The populated centre and the pseudo-localised pre-prompt already had theirs (NOT1-T08).
void _captures() {
  final DateTime now = DateTime(2026, 9, 16, 15, 30);

  AppNotification note({
    required String id,
    NotificationCategory category = NotificationCategory.session,
    String title = 'Your notary is ready',
    String body = 'Join when you are',
    DateTime? at,
    bool isRead = false,
  }) => AppNotification(
    id: id,
    category: category,
    title: title,
    body: body,
    receivedAt: at ?? DateTime(2026, 9, 16, 14, 20),
    isRead: isRead,
  );

  group('QA-NOTIF-1 — the states with no capture, at 100 / 150 / 200 %', () {
    testWidgets('the pre-prompt, in English', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'not-1/pre-prompt-english',
        // The screen carries its own Material/SafeArea/QRefreshable chrome (a `ListView`
        // since the iOS refresh-jitter fix), which a sliver viewport cannot nest inside
        // the default `PumpChrome.component`'s `SingleChildScrollView` — "Vertical
        // viewport was given unbounded height."
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotificationCentreScreen(
          inbox: NotificationInbox.empty,
          now: now,
          onOpen: (AppNotification _) {},
          onMarkAllRead: () {},
          prePromptMoment: PermissionMoment.notificationCentreOpened,
          onAllowNotifications: () {},
          onDeclineNotifications: () {},
          isPushUnavailable: true,
        ),
      );
    });

    testWidgets('an empty centre', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'not-1/empty',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotificationCentreScreen(
          inbox: NotificationInbox.empty,
          now: now,
          onOpen: (AppNotification _) {},
          onMarkAllRead: () {},
        ),
      );
    });

    /// AC1's other half: mark-all-read has done its work, so the control that would do it
    /// again is gone. The populated capture shows the button; this shows its absence.
    testWidgets('nothing left unread', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'not-1/all-read',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotificationCentreScreen(
          inbox: NotificationInbox(<AppNotification>[
            note(id: 'a', isRead: true),
            note(
              id: 'b',
              category: NotificationCategory.document,
              title: 'Your document is ready',
              body: 'Your notarized document is complete',
              at: DateTime(2026, 9, 14, 10, 43),
              isRead: true,
            ),
          ]),
          now: now,
          onOpen: (AppNotification _) {},
          onMarkAllRead: () {},
        ),
      );
    });
  });
}

/// A presenter that can deliver taps, which the real one could not until this ticket.
class _TapPresenter implements NotificationPresenter {
  _TapPresenter({this.launchTap});

  String? launchTap;
  int launchTapReads = 0;

  final StreamController<String> _taps = StreamController<String>.broadcast();

  void tap(String raw) => _taps.add(raw);

  @override
  Stream<String> get taps => _taps.stream;

  @override
  Future<String?> takeLaunchTap() async {
    launchTapReads++;
    final String? tap = launchTap;
    launchTap = null;
    return tap;
  }

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {}

  @override
  Future<void> dismiss(String payloadId) async {}
}
