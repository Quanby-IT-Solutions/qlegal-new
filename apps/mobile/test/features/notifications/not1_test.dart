import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// NOT-1 — FR-NOT-01..06, SEC-10, SF-15, INT-08, AC-F-05.
void main() {
  // 2026-08-27 14:00 Manila == 06:00 UTC.
  final DateTime now = DateTime.utc(2026, 8, 27, 6);
  DateTime manila(int hour, int minute, {int day = 27}) => DateTime.utc(
    2026,
    8,
    day,
    hour,
    minute,
  ).subtract(const Duration(hours: 8));

  AppNotification note({
    String id = 'n1',
    NotificationCategory category = NotificationCategory.session,
    String title = 'Your notary session is ready',
    String body =
        "Your session for 'Authorization Letter' is starting at 2:00 PM",
    DateTime? at,
    bool isRead = false,
    String? deepLink,
  }) => AppNotification(
    id: id,
    category: category,
    title: title,
    body: body,
    receivedAt: at ?? manila(10, 48),
    isRead: isRead,
    deepLink: deepLink,
  );

  Widget centre({
    required NotificationInbox inbox,
    void Function(AppNotification)? onOpen,
    VoidCallback? onMarkAllRead,
    PermissionMoment? moment,
    bool unavailable = false,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      key: ValueKey<String>(
        '${inbox.notifications.length}-${inbox.unreadCount}-$moment-$unavailable',
      ),
      body: NotificationCentreScreen(
        inbox: inbox,
        now: now,
        onOpen: onOpen ?? (AppNotification _) {},
        onMarkAllRead: onMarkAllRead ?? () {},
        prePromptMoment: moment,
        onAllowNotifications: moment == null ? null : () {},
        onDeclineNotifications: moment == null ? null : () {},
        isPushUnavailable: unavailable,
      ),
    ),
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — registration on sign-in, de-registration on sign-out (FR-NOT-01).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('NOT1-T01 — FR-NOT-01: the token lifecycle', () {
    test('the shipped registrar refuses rather than pretending', () async {
      const PushRegistrar registrar = UnavailablePushRegistrar();
      await expectLater(registrar.register(), throwsA(isA<Object>()));
      await expectLater(registrar.deregister('t'), throwsA(isA<Object>()));
      await expectLater(registrar.refresh('t'), throwsA(isA<Object>()));
    });

    test('the token is kept so sign-out can name what to retire', () async {
      final NotificationStore store = NotificationStore(InMemorySecureStore());
      await store.saveToken('device-token-1');
      expect(await store.readToken(), 'device-token-1');
    });

    test(
      'clearing the drawer removes the token, messages and the prompt answer',
      () async {
        final InMemorySecureStore vault = InMemorySecureStore();
        final NotificationStore store = NotificationStore(vault);
        await store.saveToken('device-token-1');
        await store.saveInbox(NotificationInbox(<AppNotification>[note()]));
        await store.savePreferences(const NotificationPreferences());
        await store.declinePrePrompt();
        expect(vault.values, isNotEmpty);

        await store.clear();

        // Nothing survives with the `notifications_` prefix — a message names the document
        // and the token receives this user's notifications (SEC-05, FR-AU-05).
        expect(
          vault.values.keys.where(
            (String k) => k.startsWith(NotificationStore.prefix),
          ),
          isEmpty,
        );
        expect(await store.readToken(), isNull);
        expect((await store.readInbox()).isEmpty, isTrue);
        expect(await store.hasDeclinedPrePrompt(), isFalse);
      },
    );

    test(
      'the drawer is its own namespace, never AUTH-1 keys (D-02, SEC-02)',
      () {
        for (final String key in <String>[
          NotificationStore.inboxKey,
          NotificationStore.preferencesKey,
          NotificationStore.tokenKey,
          NotificationStore.prePromptDeclinedKey,
        ]) {
          expect(key, startsWith('notifications_'));
          expect(key, isNot(startsWith('auth_')));
          expect(key, isNot(startsWith('draft_')));
        }
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — contextual permission, never on first launch (FR-NOT-02, SEC-10).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('NOT1-T02 — FR-NOT-02 / SEC-10: asking for permission', () {
    test('first launch is not a moment at which the app may ask', () {
      // The rule is enforced by the type, not by discipline: there is no
      // `PermissionMoment.appLaunch`, so no caller can ask there. WN-026 records the
      // breach this replaces.
      expect(
        PermissionMoment.values.map((PermissionMoment m) => m.name),
        <String>[
          'onboardingComplete',
          'requestSubmitted',
          'notificationCentreOpened',
          'preferenceEnabled',
        ],
      );
      expect(
        PermissionMoment.values.map((PermissionMoment m) => m.name),
        isNot(contains('appLaunch')),
      );
    });

    test('the pre-prompt shows only before the OS has been asked', () {
      const NotificationPermissionPolicy fresh = NotificationPermissionPolicy(
        authorization: NotificationAuthorization.notDetermined,
        hasDeclinedPrePrompt: false,
      );
      expect(fresh.mayPrompt(PermissionMoment.requestSubmitted), isTrue);

      for (final NotificationAuthorization spent in <NotificationAuthorization>[
        NotificationAuthorization.granted,
        NotificationAuthorization.denied,
        NotificationAuthorization.unknown,
      ]) {
        expect(
          NotificationPermissionPolicy(
            authorization: spent,
            hasDeclinedPrePrompt: false,
          ).mayPrompt(PermissionMoment.requestSubmitted),
          isFalse,
          reason: '$spent must not be re-asked',
        );
      }
    });

    test('"Not now" is remembered and stops the next ask', () {
      const NotificationPermissionPolicy declined =
          NotificationPermissionPolicy(
            authorization: NotificationAuthorization.notDetermined,
            hasDeclinedPrePrompt: true,
          );
      expect(
        declined.mayPrompt(PermissionMoment.notificationCentreOpened),
        isFalse,
      );
    });

    test(
      'the system dialog is unreachable without a yes to the pre-prompt',
      () {
        const NotificationPermissionPolicy policy =
            NotificationPermissionPolicy(
              authorization: NotificationAuthorization.notDetermined,
              hasDeclinedPrePrompt: false,
            );
        expect(
          policy.mayRequestSystemDialog(userAcceptedPrePrompt: false),
          isFalse,
        );
        expect(
          policy.mayRequestSystemDialog(userAcceptedPrePrompt: true),
          isTrue,
        );
      },
    );

    test('the shipped permission seam cannot report granted', () async {
      const NotificationPermission permission =
          UnavailableNotificationPermission();
      expect(await permission.status(), NotificationAuthorization.unknown);
      expect(await permission.request(), NotificationAuthorization.unknown);
      expect(await permission.openSettings(), isFalse);
    });

    testWidgets(
      'the pre-prompt states what will and will not be sent, and offers both answers',
      (WidgetTester tester) async {
        int allowed = 0;
        int declined = 0;
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: Scaffold(
              body: NotificationCentreScreen(
                inbox: NotificationInbox.empty,
                now: now,
                onOpen: (AppNotification _) {},
                onMarkAllRead: () {},
                prePromptMoment: PermissionMoment.requestSubmitted,
                onAllowNotifications: () => allowed++,
                onDeclineNotifications: () => declined++,
              ),
            ),
          ),
        );
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotificationCentreScreen)),
        );

        expect(find.text(l10n.notPrePromptTitle), findsOneWidget);
        expect(find.text(l10n.notPrePromptBody), findsOneWidget);
        // The rationale is the *reason we are asking now* — a booked session.
        expect(find.text(l10n.notCategorySession), findsOneWidget);

        await tester.tap(find.text(l10n.notPrePromptDecline));
        await tester.pump();
        expect(declined, 1);
        expect(allowed, 0, reason: 'declining must never reach the OS dialog');

        await tester.tap(find.text(l10n.notPrePromptAllow));
        await tester.pump();
        expect(allowed, 1);
      },
    );

    testWidgets(
      'with no push transport the screen says so, and blames the app',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          centre(inbox: NotificationInbox.empty, unavailable: true),
        );
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotificationCentreScreen)),
        );
        expect(find.text(l10n.notUnavailableTitle), findsOneWidget);
        expect(find.text(l10n.notUnavailableBody), findsOneWidget);
        // SF-26 — names where the same information is available meanwhile.
        expect(l10n.notUnavailableBody.toLowerCase(), contains('documents'));
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — deep links from foreground, background and terminated (FR-NOT-03, AC-F-05).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('NOT1-T03 — FR-NOT-03 / AC-F-05: tapping a notification', () {
    PushPayload payload({String? route}) => PushPayload(
      id: 'p1',
      category: NotificationCategory.document,
      title: 'Your document is ready',
      body: 'Your notarized document is complete and ready to download',
      sentAt: manila(14, 20),
      routeName: route,
    );

    test(
      'a named route resolves to the registry path, never to a sender-chosen URL',
      () {
        expect(
          payload(route: 'documents').destination(),
          RouteRegistry.byName('documents')!.path,
        );
        // Anything the registry does not publish resolves to nothing: a path arriving from
        // the network is a path an attacker chooses.
        expect(
          payload(route: 'https://evil.example.com/steal').destination(),
          isNull,
        );
        expect(payload(route: '/documents').destination(), isNull);
        expect(payload(route: 'not-a-route').destination(), isNull);
        expect(payload().destination(), isNull);
      },
    );

    test(
      'every deep-link target the app can produce is a published route (FR-NAV-07)',
      () {
        for (final String name in <String>[
          'home',
          'documents',
          'notifications',
          'help',
        ]) {
          expect(
            RouteRegistry.byName(name),
            isNotNull,
            reason: '$name must be published',
          );
        }
      },
    );

    test(
      'all three delivery states are modelled, because all three fail differently',
      () {
        expect(PushDeliveryState.values, hasLength(3));
        expect(
          PushDeliveryState.values.map((PushDeliveryState s) => s.name),
          <String>['foreground', 'background', 'terminated'],
        );
      },
    );

    test('a terminated-state target is held until something can claim it', () {
      final PendingDeepLink pending = PendingDeepLink();
      expect(pending.hasPending, isFalse);
      expect(pending.take(), isNull);

      pending.offer(
        const DeepLinkIntent(
          path: '/documents',
          state: PushDeliveryState.terminated,
        ),
      );
      expect(pending.hasPending, isTrue);

      final DeepLinkIntent? claimed = pending.take();
      expect(claimed!.path, '/documents');
      expect(claimed.state, PushDeliveryState.terminated);
      // Claimed once. A rebuild must not re-navigate a user away from where they have
      // since gone.
      expect(pending.take(), isNull);
      expect(pending.hasPending, isFalse);
    });

    testWidgets(
      'foreground — tapping a row marks it read and follows its link',
      (WidgetTester tester) async {
        final List<String> followed = <String>[];
        await tester.pumpWidget(
          centre(
            inbox: NotificationInbox(<AppNotification>[
              note(deepLink: '/documents'),
            ]),
            onOpen: (AppNotification n) => followed.add(n.deepLink ?? ''),
          ),
        );
        await tester.tap(find.text('Your notary session is ready'));
        await tester.pump();
        expect(followed, <String>['/documents']);
      },
    );

    test(
      'a malformed payload is dropped, not shown as an error the user cannot act on',
      () {
        expect(PushPayload.parse(<String, Object?>{}), isNull);
        expect(
          PushPayload.parse(<String, Object?>{
            'id': '',
            'title': 't',
            'body': 'b',
            'category': 'document',
          }),
          isNull,
        );
        expect(
          PushPayload.parse(<String, Object?>{
            'id': 'x',
            'title': 't',
            'body': 'b',
            'category': 'nonsense',
          }),
          isNull,
        );
        final PushPayload? ok = PushPayload.parse(<String, Object?>{
          'id': 'x',
          'title': 't',
          'body': 'b',
          'category': 'document',
          'sentAt': '2026-08-27T06:00:00Z',
          'route': 'documents',
        });
        expect(ok, isNotNull);
        expect(ok!.category, NotificationCategory.document);
        expect(ok.destination(), RouteRegistry.byName('documents')!.path);
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — the notification centre (FR-NOT-04, Annex A-2 screen 11).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('NOT1-T04 — FR-NOT-04: the notification centre', () {
    testWidgets(
      'Annex A-2 screen 11: heading, sections, titles, stamps and read state',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          centre(
            inbox: NotificationInbox(<AppNotification>[
              note(id: 'a', at: manila(10, 48)),
              note(
                id: 'b',
                category: NotificationCategory.document,
                title: 'Your document is ready',
                body:
                    'Your notarized document is complete and ready to download',
                at: manila(14, 20),
              ),
              note(
                id: 'c',
                category: NotificationCategory.account,
                title: 'Identity verified',
                body: 'Your identity has been confirmed',
                at: manila(10, 43, day: 26),
                isRead: true,
              ),
            ]),
          ),
        );
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotificationCentreScreen)),
        );

        expect(find.text(l10n.notCentreTitle), findsOneWidget);
        expect(find.text(l10n.notSectionToday), findsOneWidget);
        expect(find.text(l10n.notSectionEarlier), findsOneWidget);
        expect(find.text('Your notary session is ready'), findsOneWidget);
        expect(find.text('Your document is ready'), findsOneWidget);
        expect(find.text('Identity verified'), findsOneWidget);

        // Today's rows carry a time; earlier ones carry a date as well, because a bare time
        // on a day-old message reads as "just now".
        expect(find.text(PhFormats.time(manila(10, 48))), findsOneWidget);
        expect(
          find.text(PhFormats.dateTime(manila(10, 43, day: 26))),
          findsOneWidget,
        );
        expect(find.text(l10n.notMarkAllRead), findsOneWidget);
      },
    );

    testWidgets(
      'read state is announced in words, not left to a dot (SF-07, SF-30)',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          centre(
            inbox: NotificationInbox(<AppNotification>[
              note(id: 'a'),
              note(
                id: 'b',
                title: 'Document uploaded',
                at: manila(9, 0),
                isRead: true,
              ),
            ]),
          ),
        );
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotificationCentreScreen)),
        );

        final Iterable<Semantics> nodes = tester
            .widgetList<Semantics>(find.byType(Semantics))
            .where((Semantics s) => s.properties.label != null);
        final List<String> labels = nodes
            .map((Semantics s) => s.properties.label!)
            .toList();

        expect(
          labels.any(
            (String l) =>
                l.startsWith(l10n.notUnread) &&
                l.contains('Your notary session is ready'),
          ),
          isTrue,
          reason: 'an unread row must say so',
        );
        expect(
          labels.any(
            (String l) =>
                l.startsWith(l10n.notRead) && l.contains('Document uploaded'),
          ),
          isTrue,
          reason:
              'a read row must say so too — the absence of a word is not a state',
        );
      },
    );

    testWidgets('"Mark all as read" appears only when it would do something', (
      WidgetTester tester,
    ) async {
      int marked = 0;
      await tester.pumpWidget(
        centre(
          inbox: NotificationInbox(<AppNotification>[note()]),
          onMarkAllRead: () => marked++,
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotificationCentreScreen)),
      );
      await tester.tap(find.text(l10n.notMarkAllRead));
      await tester.pump();
      expect(marked, 1);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(
        centre(inbox: NotificationInbox(<AppNotification>[note(isRead: true)])),
      );
      expect(find.text(l10n.notMarkAllRead), findsNothing);
    });

    testWidgets('an empty centre explains what would appear here', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(centre(inbox: NotificationInbox.empty));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotificationCentreScreen)),
      );
      expect(find.text(l10n.notEmptyTitle), findsOneWidget);
      expect(find.text(l10n.notEmptyBody), findsOneWidget);
      expect(find.byType(QGuidanceSlot), findsOneWidget);
    });

    test('mark-all-as-read is idempotent', () {
      final NotificationInbox inbox = NotificationInbox(<AppNotification>[
        note(id: 'a'),
        note(id: 'b', isRead: true),
      ]);
      expect(inbox.unreadCount, 1);
      final NotificationInbox once = inbox.markAllRead();
      final NotificationInbox twice = once.markAllRead();
      expect(once.unreadCount, 0);
      expect(twice.unreadCount, 0);
      expect(twice.notifications.length, 2);
    });

    test('a re-delivered message does not become unread again', () {
      final NotificationInbox read = NotificationInbox(<AppNotification>[
        note(id: 'a'),
      ]).markAllRead();
      final NotificationInbox merged = read.merge(<AppNotification>[
        note(id: 'a'),
      ]);
      expect(merged.notifications, hasLength(1), reason: 'same id, one row');
      expect(
        merged.unreadCount,
        0,
        reason: 'a badge that will not clear starts here',
      );
    });

    test('the list is newest first and split on the Manila day', () {
      final NotificationInbox inbox = NotificationInbox(<AppNotification>[
        note(id: 'old', at: manila(10, 0, day: 26)),
        note(id: 'new', at: manila(13, 0)),
      ]);
      expect(inbox.notifications.first.id, 'new');
      expect(inbox.today(now).map((AppNotification n) => n.id), <String>[
        'new',
      ]);
      expect(inbox.earlier(now).map((AppNotification n) => n.id), <String>[
        'old',
      ]);
    });

    test('a corrupt row costs that row, not the list', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      final NotificationStore store = NotificationStore(vault);
      await vault.write(
        NotificationStore.inboxKey,
        '[{"id":"a","category":"document","title":"t","body":"b","receivedAt":"2026-08-27T06:00:00Z"},'
        '{"id":"b","category":"nope"}]',
      );
      final NotificationInbox inbox = await store.readInbox();
      expect(inbox.notifications.map((AppNotification n) => n.id), <String>[
        'a',
      ]);
    });

    test('an unparseable blob reads as empty rather than throwing', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      await vault.write(NotificationStore.inboxKey, 'not json');
      expect((await NotificationStore(vault).readInbox()).isEmpty, isTrue);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 5 — preferences and quiet hours (FR-NOT-05).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('NOT1-T05 — FR-NOT-05: preferences and quiet hours', () {
    test('a window that crosses midnight is the normal case', () {
      const QuietHours quiet = QuietHours.nightly; // 9pm–7am
      expect(quiet.contains(manila(22, 0)), isTrue);
      expect(quiet.contains(manila(3, 0)), isTrue);
      expect(quiet.contains(manila(6, 59)), isTrue);
      expect(quiet.contains(manila(7, 0)), isFalse);
      expect(quiet.contains(manila(14, 0)), isFalse);
      expect(quiet.contains(manila(20, 59)), isFalse);
    });

    test('the window is read in Manila time, not the handset timezone', () {
      // 21:00 Manila is 13:00 UTC. A comparison done in UTC would call this daytime.
      expect(
        QuietHours.nightly.contains(DateTime.utc(2026, 8, 27, 13, 0)),
        isTrue,
      );
      expect(
        QuietHours.nightly.contains(DateTime.utc(2026, 8, 27, 6, 0)),
        isFalse,
      );
    });

    test('an empty window silences nothing', () {
      const QuietHours none = QuietHours(fromMinute: 0, toMinute: 0);
      expect(none.isEmpty, isTrue);
      expect(none.contains(manila(3, 0)), isFalse);
    });

    test('a switched-off category is not delivered, at any hour', () {
      final NotificationPreferences prefs = const NotificationPreferences()
          .toggle(NotificationCategory.document, false);
      expect(
        prefs.permits(NotificationCategory.document, manila(14, 0)),
        isFalse,
      );
      expect(
        prefs.permits(NotificationCategory.session, manila(14, 0)),
        isTrue,
      );
    });

    test(
      'only the time-critical category may cross quiet hours, and only with consent',
      () {
        const NotificationPreferences consented = NotificationPreferences(
          quietHours: QuietHours.nightly,
        );
        final DateTime night = manila(23, 0);

        // "Your notary is ready now" — the one thing that cannot wait until seven.
        expect(consented.permits(NotificationCategory.session, night), isTrue);
        for (final NotificationCategory quiet in <NotificationCategory>[
          NotificationCategory.document,
          NotificationCategory.invitation,
          NotificationCategory.account,
        ]) {
          expect(
            consented.permits(quiet, night),
            isFalse,
            reason: '$quiet must wait',
          );
          expect(quiet.isTimeCritical, isFalse);
        }

        // Consent withdrawn: nothing crosses.
        final NotificationPreferences withdrawn = consented.copyWith(
          allowTimeCriticalOverride: false,
        );
        expect(withdrawn.permits(NotificationCategory.session, night), isFalse);
        // …and it still arrives normally outside the window.
        expect(
          withdrawn.permits(NotificationCategory.session, manila(14, 0)),
          isTrue,
        );
      },
    );

    test(
      'exactly one category is time-critical — urgency is not per-message',
      () {
        expect(
          NotificationCategory.values.where(
            (NotificationCategory c) => c.isTimeCritical,
          ),
          <NotificationCategory>[NotificationCategory.session],
        );
      },
    );

    test(
      'preferences round-trip, and a category added later defaults to on',
      () async {
        final NotificationStore store = NotificationStore(
          InMemorySecureStore(),
        );
        await store.savePreferences(
          const NotificationPreferences(
            quietHours: QuietHours.nightly,
          ).toggle(NotificationCategory.invitation, false),
        );
        final NotificationPreferences read = await store.readPreferences();
        expect(read.allows(NotificationCategory.invitation), isFalse);
        expect(read.allows(NotificationCategory.document), isTrue);
        expect(read.quietHours, QuietHours.nightly);
        expect(read.allowTimeCriticalOverride, isTrue);
      },
    );

    test('a malformed entry costs that entry, not every preference', () {
      // `as String?` throws on a number; one bad entry would then silently revert a
      // user's notification choices. Found while building OPS-1's identically-shaped
      // parser, and fixed in both.
      final NotificationPreferences prefs = NotificationPreferences.fromJson(
        <String, Object?>{
          'disabled': <Object?>['document', 42, null, 'a_category_we_removed'],
        },
      );
      expect(prefs.allows(NotificationCategory.document), isFalse);
      expect(prefs.allows(NotificationCategory.session), isTrue);
      expect(prefs.disabled, <NotificationCategory>{
        NotificationCategory.document,
      });
    });

    test(
      'a corrupt preferences blob defaults to permissive, never to silence',
      () async {
        final InMemorySecureStore vault = InMemorySecureStore();
        await vault.write(NotificationStore.preferencesKey, '{{{');
        final NotificationPreferences prefs = await NotificationStore(
          vault,
        ).readPreferences();
        for (final NotificationCategory c in NotificationCategory.values) {
          expect(prefs.allows(c), isTrue);
        }
        expect(prefs.quietHours, isNull);
      },
    );

    test('the window is described in 12-hour Manila time (NFR-LOC-02)', () {
      expect(QuietHours.nightly.describeFrom(), PhFormats.time(manila(21, 0)));
      expect(QuietHours.nightly.describeTo(), PhFormats.time(manila(7, 0)));
    });

    test('quiet hours suppress the banner but keep the message', () async {
      final NotificationStore store = NotificationStore(InMemorySecureStore());
      await store.savePreferences(
        const NotificationPreferences(quietHours: QuietHours.nightly),
      );
      final PushGateway gateway = PushGateway(store);

      final PushDecision decision = await gateway.receive(
        PushPayload(
          id: 'd1',
          category: NotificationCategory.document,
          title: 'Your document is ready',
          body: 'ready to download',
          sentAt: manila(23, 0),
        ),
        at: manila(23, 0),
        locked: false,
        redacted: const LockScreenPreview(title: 'QLegal', body: 'x'),
      );

      expect(decision.shouldDisplay, isFalse);
      expect(decision.suppressedBy, PushSuppression.quietHours);
      // The record survives: a user who goes looking must find it.
      final NotificationInbox inbox = await store.readInbox();
      expect(inbox.notifications.single.id, 'd1');
    });

    test(
      'a switched-off category is suppressed for the stated reason',
      () async {
        final NotificationStore store = NotificationStore(
          InMemorySecureStore(),
        );
        await store.savePreferences(
          const NotificationPreferences().toggle(
            NotificationCategory.document,
            false,
          ),
        );
        final PushDecision decision = await PushGateway(store).receive(
          PushPayload(
            id: 'd2',
            category: NotificationCategory.document,
            title: 't',
            body: 'b',
            sentAt: manila(14, 0),
          ),
          at: manila(14, 0),
          locked: false,
          redacted: const LockScreenPreview(title: 'QLegal', body: 'x'),
        );
        expect(decision.shouldDisplay, isFalse);
        expect(decision.suppressedBy, PushSuppression.categoryOff);
        expect((await store.readInbox()).notifications.single.id, 'd2');
      },
    );

    test(
      'a permitted message is displayed with no suppression reason',
      () async {
        final NotificationStore store = NotificationStore(
          InMemorySecureStore(),
        );
        final PushDecision decision = await PushGateway(store).receive(
          PushPayload(
            id: 'd3',
            category: NotificationCategory.session,
            title: 'Your notary is ready now',
            body: 'Join your session',
            sentAt: manila(14, 0),
          ),
          at: manila(14, 0),
          locked: false,
          redacted: const LockScreenPreview(title: 'QLegal', body: 'x'),
        );
        expect(decision.shouldDisplay, isTrue);
        expect(decision.suppressedBy, isNull);
        expect(decision.preview.title, 'Your notary is ready now');
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 6 — lock-screen previews (FR-NOT-06, SEC-05).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('NOT1-T06 — FR-NOT-06: nothing sensitive on a locked screen', () {
    final PushPayload sensitive = PushPayload(
      id: 's1',
      category: NotificationCategory.document,
      title: "Your 'Deed of Sale — 14 Mabini St' is ready",
      body: 'Notarized by Atty. Reyes for Maria Santos',
      sentAt: manila(22, 30),
    );

    testWidgets(
      'the locked preview carries the app name and nothing about the document',
      (WidgetTester tester) async {
        await tester.pumpWidget(centre(inbox: NotificationInbox.empty));
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotificationCentreScreen)),
        );
        final LockScreenPreview locked = sensitive.lockScreen(l10n);

        expect(locked.title, l10n.notLockScreenTitle);
        expect(locked.body, l10n.notLockScreenBody);
        for (final String secret in <String>[
          'Deed of Sale',
          'Mabini',
          'Atty. Reyes',
          'Maria Santos',
          'Notarized',
        ]) {
          expect(locked.title, isNot(contains(secret)));
          expect(locked.body, isNot(contains(secret)));
        }
        // And it is genuinely different from the message itself.
        expect(locked, isNot(sensitive.unlockedPreview()));
      },
    );

    testWidgets(
      'a locked device gets the redacted pair, an unlocked one the message',
      (WidgetTester tester) async {
        await tester.pumpWidget(centre(inbox: NotificationInbox.empty));
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(NotificationCentreScreen)),
        );
        final LockScreenPreview redacted = sensitive.lockScreen(l10n);
        final NotificationStore store = NotificationStore(
          InMemorySecureStore(),
        );
        final PushGateway gateway = PushGateway(store);

        final PushDecision lockedDecision = await gateway.receive(
          sensitive,
          at: manila(14, 0),
          locked: true,
          redacted: redacted,
        );
        expect(lockedDecision.shouldDisplay, isTrue);
        expect(lockedDecision.preview, redacted);

        final PushDecision unlockedDecision = await gateway.receive(
          sensitive,
          at: manila(14, 0),
          locked: false,
          redacted: redacted,
        );
        expect(unlockedDecision.preview, sensitive.unlockedPreview());
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // FR-ON-RES-04 — the abandonment reminder that is deliberately not built (WN-035).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('NOT1-T07 — FR-ON-RES-04: no unsolicited re-engagement (WN-035)', () {
    testWidgets('no category and no copy exists for a mid-flow reminder', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(centre(inbox: NotificationInbox.empty));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotificationCentreScreen)),
      );

      // ONB-11 left FR-ON-RES-04 BLOCKED on Annex E open item #17 with nothing built, and
      // recorded why: a reminder is an unsolicited message to someone who stopped
      // part-way through handing over their identity documents, and the consent basis is
      // the Client's to state. NOT-1 is the ticket that makes sending one *possible*, so
      // it is the ticket that must prove it still is not happening.
      //
      // The trigger already exists — OBS-1 emits `step_abandoned` — which is exactly why
      // an absence needs a test rather than an assumption. This fails the day someone
      // adds the channel, which is the moment to ask whether #17 was ever answered.
      final List<String> categoryWords = <String>[
        for (final NotificationCategory c in NotificationCategory.values)
          '${c.name} ${c.labelOf(l10n)}'.toLowerCase(),
      ];
      for (final String forbidden in <String>[
        'reminder',
        'remind',
        'come back',
        'finish',
        'incomplete',
        'abandoned',
      ]) {
        expect(
          categoryWords.any((String w) => w.contains(forbidden)),
          isFalse,
          reason:
              'FR-ON-RES-04 is blocked on Annex E #17; "$forbidden" would be a '
              'Developer-invented communications policy (WN-035)',
        );
      }

      // And none of NOT-1's own copy invites one either. The pre-prompt is exempt and
      // checked separately below: it uses the word to *promise the opposite*.
      for (final String copy in <String>[
        l10n.notEmptyBody,
        l10n.notCategorySession,
        l10n.notCategoryDocument,
        l10n.notCategoryInvitation,
        l10n.notCategoryAccount,
      ]) {
        expect(copy.toLowerCase(), isNot(contains('remind')));
      }
      // The pre-prompt says so out loud, because "no reminders you didn't ask for" is the
      // reason a person agrees to notifications at all.
      expect(l10n.notPrePromptBody.toLowerCase(), contains("didn't ask for"));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // Layout — SF-03, DES-20, NFR-LOC-01.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('NOT1-T08 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets('compact all and unread filters narrow the visible entries', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        centre(
          inbox: NotificationInbox(<AppNotification>[
            note(id: 'unread', title: 'Unread entry'),
            note(id: 'read', title: 'Read entry', isRead: true),
          ]),
          onOpen: (AppNotification _) {},
          onMarkAllRead: () {},
        ),
      );
      await tester.pump();

      expect(find.byKey(const Key('notification-filters')), findsOneWidget);
      expect(find.byKey(const Key('notification-filter-all')), findsOneWidget);
      expect(
        find.byKey(const Key('notification-filter-unread')),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('notification-filter-unread')));
      await tester.pump();
      expect(find.text('Unread entry'), findsOneWidget);
      expect(find.text('Read entry'), findsNothing);
    });

    testWidgets('the centre survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'not-1/notification-centre',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotificationCentreScreen(
          inbox: NotificationInbox(<AppNotification>[
            note(id: 'a'),
            note(
              id: 'b',
              category: NotificationCategory.document,
              title: 'Your document is ready',
              body: 'Your notarized document is complete and ready to download',
              at: manila(14, 20),
            ),
            note(
              id: 'c',
              category: NotificationCategory.account,
              title: 'Identity verified',
              body: 'Your identity has been confirmed',
              at: manila(10, 43, day: 26),
              isRead: true,
            ),
          ]),
          now: now,
          onOpen: (AppNotification _) {},
          onMarkAllRead: () {},
        ),
      );
    });

    testWidgets('the pre-prompt survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'not-1/pre-prompt',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => NotificationCentreScreen(
          inbox: NotificationInbox.empty,
          now: now,
          onOpen: (AppNotification _) {},
          onMarkAllRead: () {},
          prePromptMoment: PermissionMoment.onboardingComplete,
          onAllowNotifications: () {},
          onDeclineNotifications: () {},
          isPushUnavailable: true,
        ),
      );
    });
  });
}
