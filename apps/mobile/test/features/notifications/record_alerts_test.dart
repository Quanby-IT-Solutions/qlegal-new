import 'package:flutter_test/flutter_test.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/notifications/data/message_alerts.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/domain/record_alerts.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _Presenter implements NotificationPresenter {
  final List<(PushPayload, LockScreenPreview)> shown =
      <(PushPayload, LockScreenPreview)>[];

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async =>
      shown.add((payload, preview));

  @override
  Future<void> dismiss(String payloadId) async {}

  @override
  Future<void> dismissAll() async {}

  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}

class _FakeSocket implements io.Socket {
  final Map<String, void Function(Object?)> handlers =
      <String, void Function(Object?)>{};

  void deliver(String event, Object? data) => handlers[event]?.call(data);

  @override
  Function() on(String event, dynamic Function(dynamic) handler) {
    handlers[event] = (Object? data) => handler(data);
    return () => handlers.remove(event);
  }

  @override
  io.Socket connect() => this;

  @override
  void clearListeners() => handlers.clear();

  @override
  void dispose() {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// Every switch on the notification settings screen has a producer (Sean, 2026-10-06).
///
/// Before this, only Messages did: Session, Document, Invitation and Account switched
/// nothing on and nothing off. The server already emits these moments to the user's room
/// over Socket.IO, so the message channel now listens for them too.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  final DateTime at = DateTime.utc(2026, 10, 6, 10); // 18:00 Manila

  PushPayload? alert(String event, Object? data, AlertAudience audience) =>
      recordAlertFor(event, data, audience: audience, l10n: l10n, at: at);

  const Map<String, String> appt = <String, String>{'appointmentId': 'a-1'};
  Map<String, String> apptAt(String status) => <String, String>{
    ...appt,
    'status': status,
  };
  Map<String, String> review(String status) => <String, String>{
    'reviewRequestId': 'r-1',
    'status': status,
  };

  group('which events reach which switch', () {
    test('client: booked, room open and done are Session; claim and quote are '
        'Document', () {
      final Map<(String, Object?), (NotificationCategory, String)> want =
          <(String, Object?), (NotificationCategory, String)>{
            (RecordAlertEvents.appointmentUpdated, apptAt('confirmed')): (
              NotificationCategory.session,
              AppRoutes.sessionLobbyFor('a-1'),
            ),
            (RecordAlertEvents.appointmentUpdated, apptAt('in_session')): (
              NotificationCategory.session,
              AppRoutes.sessionLobbyFor('a-1'),
            ),
            (RecordAlertEvents.appointmentUpdated, apptAt('ended')): (
              NotificationCategory.session,
              AppRoutes.documents,
            ),
            (RecordAlertEvents.signerReady, appt): (
              NotificationCategory.session,
              AppRoutes.sessionLobbyFor('a-1'),
            ),
            (RecordAlertEvents.reviewUpdated, review('pending')): (
              NotificationCategory.document,
              AppRoutes.documents,
            ),
            (RecordAlertEvents.reviewUpdated, review('quote_sent')): (
              NotificationCategory.document,
              AppRoutes.requestQuoteFor('r-1'),
            ),
            (
              RecordAlertEvents.identityUpdated,
              <String, String>{'transactionId': 't-1'},
            ): (
              NotificationCategory.account,
              AppRoutes.home,
            ),
          };
      want.forEach((
        (String, Object?) input,
        (NotificationCategory, String) expected,
      ) {
        final PushPayload? got = alert(
          input.$1,
          input.$2,
          AlertAudience.client,
        );
        expect(got, isNotNull, reason: '${input.$1} ${input.$2}');
        expect(got!.category, expected.$1, reason: '${input.$1} ${input.$2}');
        expect(got.deepLinkPath, expected.$2, reason: input.$1);
        expect(
          RouteRegistry.byPath(got.deepLinkPath!.split('?').first),
          isNotNull,
          reason: 'a tap must land on a registered screen',
        );
      });
    });

    test('lawyer: a client paid is Session; a new or direct request is '
        'Document', () {
      expect(
        alert(
          RecordAlertEvents.appointmentUpdated,
          apptAt('confirmed'),
          AlertAudience.lawyer,
        )?.title,
        l10n.notAlertClientPaidTitle,
      );
      expect(
        alert(
          RecordAlertEvents.reviewOpen,
          review('open'),
          AlertAudience.lawyer,
        )?.title,
        l10n.notAlertNewRequestTitle,
      );
      expect(
        alert(
          RecordAlertEvents.reviewPending,
          review('pending'),
          AlertAudience.lawyer,
        )?.title,
        l10n.notAlertDirectRequestTitle,
      );
    });

    test('nobody is told about their own act', () {
      // The lawyer claims, quotes, approves and opens the room; the client never sees
      // the pool. The payloads carry no actor, so this is decided by role.
      for (final Map<String, String> data in <Map<String, String>>[
        review('pending'),
        review('quote_sent'),
        review('approved'),
      ]) {
        expect(
          alert(RecordAlertEvents.reviewUpdated, data, AlertAudience.lawyer),
          isNull,
        );
      }
      expect(
        alert(
          RecordAlertEvents.appointmentUpdated,
          apptAt('in_session'),
          AlertAudience.lawyer,
        ),
        isNull,
      );
      expect(
        alert(
          RecordAlertEvents.reviewOpen,
          review('open'),
          AlertAudience.client,
        ),
        isNull,
      );
    });

    test('"approved" raises nothing: the server sets it when the client '
        'accepts the quote, so it is their own act', () {
      // Found on the device, 2026-10-06: paying for a consultation raised "Your document
      // was approved" beside "Your session is booked". Every `approved` emit is inside
      // `acceptQuote` (`document-review-requests.service.ts`), the client's own call.
      for (final AlertAudience who in AlertAudience.values) {
        expect(
          alert(RecordAlertEvents.reviewUpdated, review('approved'), who),
          isNull,
        );
      }
    });

    test('a cancellation raises nothing: either side can cancel and the '
        'payload does not say which', () {
      for (final AlertAudience who in AlertAudience.values) {
        expect(
          alert(RecordAlertEvents.appointmentUpdated, apptAt('cancelled'), who),
          isNull,
        );
      }
    });

    test('the same moment emitted twice is one card, not two', () {
      final PushPayload? a = alert(
        RecordAlertEvents.appointmentUpdated,
        apptAt('confirmed'),
        AlertAudience.client,
      );
      final PushPayload? b = alert(
        RecordAlertEvents.appointmentUpdated,
        apptAt('confirmed'),
        AlertAudience.client,
      );
      expect(a!.id, b!.id);
    });

    test('malformed data raises nothing', () {
      expect(
        alert(RecordAlertEvents.appointmentUpdated, 'x', AlertAudience.client),
        isNull,
      );
      expect(
        alert(RecordAlertEvents.appointmentUpdated, <String, String>{
          'status': 'confirmed',
        }, AlertAudience.client),
        isNull,
      );
    });

    test('Invitation has no producer yet: the server sends no live event '
        '(CON-BE-6)', () {
      // Recorded rather than faked: the day the backend emits one, this fails and the
      // mapping gets its Invitation case.
      for (final String event in RecordAlertEvents.all) {
        for (final AlertAudience who in AlertAudience.values) {
          for (final Object data in <Object>[
            apptAt('confirmed'),
            review('quote_sent'),
            review('open'),
          ]) {
            expect(
              alert(event, data, who)?.category,
              isNot(NotificationCategory.invitation),
            );
          }
        }
      }
    });
  });

  group('through the channel and the gateway', () {
    late _Presenter presenter;
    late _FakeSocket socket;
    late NotificationStore store;
    late MessageAlerts alerts;
    int refreshed = 0;
    final List<String> updatedEvents = <String>[];
    final List<PushPayload> announced = <PushPayload>[];
    const LockScreenPreview update = LockScreenPreview(
      title: 'NotarioPH',
      body: 'You have an update.',
    );

    MessageAlerts build({bool withRecords = true}) => MessageAlerts(
      delivery: PushDelivery(gateway: PushGateway(store), presenter: presenter),
      readHeaders: () async => const <String, String>{
        'Authorization': 'Bearer tok',
      },
      isUnread: (String _) async => true,
      redactedPreview: () =>
          const LockScreenPreview(title: 'NotarioPH', body: 'New message.'),
      buildPayload: (String id, DateTime at) => PushPayload(
        id: 'dm:$id',
        category: NotificationCategory.message,
        title: 't',
        body: 'b',
        sentAt: at,
      ),
      buildRecordPayload: withRecords
          ? (String event, Object? data, DateTime at) async => recordAlertFor(
              event,
              data,
              audience: AlertAudience.client,
              l10n: l10n,
              at: at,
            )
          : null,
      recordPreview: () => update,
      announceSession: announced.add,
      onRecordUpdated: (String event) {
        refreshed++;
        updatedEvents.add(event);
      },
      connect: (String uri, Map<String, Object?> options) => socket,
      now: () => at,
    );

    Future<void> emit(String event, Object? data) async {
      socket.deliver(event, data);
      await pumpEventQueue();
    }

    setUp(() async {
      presenter = _Presenter();
      socket = _FakeSocket();
      store = NotificationStore(InMemorySecureStore());
      refreshed = 0;
      updatedEvents.clear();
      announced.clear();
      alerts = build();
      await alerts.start();
    });

    test('CONDEV17-T02 the lawyer opening the room is said in the app, '
        'not only raised as a banner (CON-DEV-17 item 2)', () async {
      await emit(RecordAlertEvents.appointmentUpdated, apptAt('in_session'));

      expect(announced, hasLength(1));
      expect(announced.single.title, l10n.notAlertRoomOpenTitle);
      expect(announced.single.body, l10n.notAlertRoomOpenBody);
      expect(presenter.shown, hasLength(1), reason: 'the banner still rises');
    });

    test('CONDEV17-T03 it is said even with the Session banner switched off, '
        'and a quote is never said', () async {
      await store.savePreferences(
        const NotificationPreferences().toggle(
          NotificationCategory.session,
          false,
        ),
      );
      await emit(RecordAlertEvents.reviewUpdated, review('quote_sent'));
      await emit(RecordAlertEvents.appointmentUpdated, apptAt('in_session'));

      expect(announced.map((PushPayload p) => p.title), <String>[
        l10n.notAlertRoomOpenTitle,
      ]);
    });

    test('a quote raises a banner with the update preview and a card in '
        'the centre', () async {
      await emit(RecordAlertEvents.reviewUpdated, review('quote_sent'));

      expect(presenter.shown, hasLength(1));
      expect(
        presenter.shown.single.$2,
        update,
        reason: 'never "a new message" on the lock screen for a quote',
      );
      final List<AppNotification> cards =
          (await store.readInbox()).notifications;
      expect(cards.single.category, NotificationCategory.document);
      expect(cards.single.title, l10n.notAlertQuoteReadyTitle);
      expect(refreshed, 1, reason: 'the centre re-reads its inbox');
    });

    test('the Document switch off: no banner (the card stays, as for every '
        'non-message category)', () async {
      await store.savePreferences(
        const NotificationPreferences().toggle(
          NotificationCategory.document,
          false,
        ),
      );
      await emit(RecordAlertEvents.reviewUpdated, review('quote_sent'));

      expect(presenter.shown, isEmpty);
      expect((await store.readInbox()).notifications, hasLength(1));
    });

    test('quiet hours hold a quote but let "your session is ready" '
        'through', () async {
      await store.savePreferences(
        const NotificationPreferences(
          quietHours: QuietHours(fromMinute: 17 * 60, toMinute: 19 * 60),
        ),
      );
      await emit(RecordAlertEvents.reviewUpdated, review('quote_sent'));
      await emit(RecordAlertEvents.appointmentUpdated, apptAt('in_session'));

      expect(
        presenter.shown.map(((PushPayload, LockScreenPreview) s) => s.$1.title),
        <String>[l10n.notAlertRoomOpenTitle],
      );
    });

    test('a repeated emit replaces its card rather than stacking', () async {
      await emit(RecordAlertEvents.appointmentUpdated, apptAt('confirmed'));
      await emit(RecordAlertEvents.appointmentUpdated, apptAt('confirmed'));

      expect((await store.readInbox()).notifications, hasLength(1));
    });

    test(
      'every record event refreshes what shows its status, news or not',
      () async {
        // Found on the device, 2026-10-06: "Your session is complete" opened Documents still
        // reading "Waiting for a lawyer" until a pull to refresh. `approved` raises no alert
        // but changes the row just the same.
        await emit(RecordAlertEvents.reviewUpdated, review('approved'));
        await emit(RecordAlertEvents.appointmentUpdated, apptAt('ended'));

        expect(refreshed, 2);
      },
    );

    test(
      'without a record builder the channel listens for messages only',
      () async {
        await alerts.stop();
        socket = _FakeSocket();
        alerts = build(withRecords: false);
        await alerts.start();

        expect(
          socket.handlers.keys,
          contains(MessageAlerts.conversationUpdated),
        );
        expect(
          socket.handlers.keys.where(RecordAlertEvents.all.contains),
          isEmpty,
        );
      },
    );
  });
}
