import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/notifications/data/device_notification_permission.dart';
import 'package:mobile/features/notifications/data/device_notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/record_alerts.dart';
import 'package:mobile/features/notifications/data/message_alerts.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/features/notifications/data/http_push_devices.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';

part 'notification_centre_route.g.dart';

/// The vault the notification drawer sits in (SEC-05).
///
/// Its own provider, on the `documents_`/`onboarding_` precedent, so tests can substitute
/// an in-memory vault and so the namespace separation from AUTH-1's `auth_` keys stays
/// visible (D-02).
@Riverpod(keepAlive: true)
SecureKeyValueStore notificationStorage(Ref ref) =>
    const FlutterSecureKeyValueStore(qSecureStorage);

@Riverpod(keepAlive: true)
NotificationStore notificationStore(Ref ref) =>
    NotificationStore(ref.watch(notificationStorageProvider));

/// Where the push token comes from (INT-08).
///
/// BEN-2 delivered the association; the token itself still needs INT-08's plugin and
/// credentials, so this half refuses and `register()` therefore still fails. Its own
/// provider so the registration lifecycle can be tested against a source that produces and
/// rotates tokens (NTF-2), and so the day credentials land only this line changes
/// (`docs/integrations/ntf-1-push-determination.md`).
@Riverpod(keepAlive: true)
PushTokenSource pushTokenSource(Ref ref) => const UnavailablePushTokenSource();

/// The push transport (INT-08). Refuses, until `FCM_*`/`APNS_*` exist — see R-24.
@Riverpod(keepAlive: true)
PushRegistrar pushRegistrar(Ref ref) => HttpPushRegistrar(
  dio: ref.watch(dioProvider),
  source: ref.watch(pushTokenSourceProvider),
  identity: DeviceIdentity(
    PreferencesKeyValueStore(ref.watch(sharedPreferencesProvider)),
  ),
);

/// The OS permission seam (SEC-10) — **real since `WN-141`**.
///
/// The refusing implementation stays in the tree and stays tested: it is what a build with
/// no plugin must do, and `WN-026` is the reason that case has a name. What changed is that
/// this build has one.
///
/// Backed by preferences rather than the Keychain: "have we shown the OS prompt" is not a
/// secret, and putting it behind the vault would make a notification question wait on a
/// biometric one.
@Riverpod(keepAlive: true)
NotificationPermission notificationPermission(Ref ref) =>
    DeviceNotificationPermission(
      PreferencesKeyValueStore(ref.watch(sharedPreferencesProvider)),
    );

@Riverpod(keepAlive: true)
PushGateway pushGateway(Ref ref) =>
    PushGateway(ref.watch(notificationStoreProvider));

/// Raises the OS notification (NOT-1, `WN-149`).
@Riverpod(keepAlive: true)
NotificationPresenter notificationPresenter(Ref ref) {
  final DeviceNotificationPresenter presenter = DeviceNotificationPresenter(
    permission: ref.watch(notificationPermissionProvider),
    // Read at the moment a channel is created, not watched: a language change must not
    // tear down the presenter and the tap stream the router is listening to.
    channelNameOf: (NotificationCategory category) =>
        category.labelOf(lookupAppL10n(ref.read(localeControllerProvider))),
  );
  ref.onDispose(presenter.dispose);
  return presenter;
}

/// The banner for a support or notary message, from the socket event (`WN-150`).
///
/// Top-level so NTF-5's test can hold it beside `supportReplyNotification`, the card for
/// the same reply: the two must carry one category, or the user's Messages switch governs
/// half of one event.
PushPayload supportMessagePayload(
  String conversationId,
  DateTime at,
  AppL10n l10n,
) {
  return PushPayload(
    // **The id the merged entry uses** (`WN-256`), so the socket alert and the unread
    // reply are one card rather than two deliveries of the same message competing in
    // the same list.
    id: supportConversationNotificationId(conversationId),
    category: NotificationCategory.message,
    title: l10n.notMessageArrivedTitle,
    body: l10n.notMessageArrivedBody,
    sentAt: at,
    // **The conversation it arrived in** (`WN-255`). This carried no destination at all,
    // so a "New message" card in the centre marked itself read on tap and did nothing
    // else — the one notification whose entire purpose is to take you to the message.
    // The id is right here in the event; it was simply being dropped.
    deepLinkPath: helpConversationDeepLink(conversationId),
  );
}

/// **The join `PushGateway` never had** (`WN-149`).
///
/// The gateway could rule on a message and nothing acted on the ruling — it has had no
/// caller since it was written. This pairs the decision with the display, so a suppressed
/// notification is suppressed in one place rather than in each caller's discretion.
/// Tells the user a message arrived, wherever they are (`WN-150`).
///
/// Started and stopped by the session, in `main.dart`: a channel opened before sign-in has
/// no token to open with, and one left open after sign-out keeps telling a signed-out
/// device things.
@Riverpod(keepAlive: true)
MessageAlerts messageAlerts(Ref ref) => MessageAlerts(
  delivery: ref.watch(pushDeliveryProvider),
  readHeaders: () async =>
      (await createTokenStore().read())?.authHeaders ??
      const <String, String>{},
  // **Resolved without a `BuildContext`, deliberately.** This fires while the user is
  // anywhere — another tab, the background, no screen at all — so there is no widget to
  // read the catalogue from. `lookupAppL10n` is the generated synchronous lookup, and
  // watching the locale controller means a language change rebuilds this provider rather
  // than leaving the notifications in the old language.
  redactedPreview: () {
    final AppL10n l10n = lookupAppL10n(ref.watch(localeControllerProvider));
    return LockScreenPreview(
      title: l10n.notLockScreenTitle,
      body: l10n.notLockScreenBody,
    );
  },
  // **The server decides whether this is news** (`WN-268`). The event goes to the sender
  // as well as the peer, so without this a user pressing "Chat with us" was notified about
  // their own context note. A message you sent leaves nothing unread for you.
  isUnread: (String conversationId) async {
    try {
      final List<DmConversation> unread = await ref
          .read(qChatProvider)
          .unread();
      return unread.any((DmConversation c) => c.id == conversationId);
    } on Object {
      // Unreachable server: raise it. A missed message is worse than one extra banner,
      // and this is the only branch where the app cannot tell.
      return true;
    }
  },
  // NTF-23: message cards are derived from the server's unread list, so a conversation
  // that changed makes the centre stale. Rebuilt in place: the screen keeps the current
  // list on screen while the new one loads.
  onConversationUpdated: (String _) =>
      ref.invalidate(notificationCentreProvider),
  buildPayload: (String conversationId, DateTime at) => supportMessagePayload(
    conversationId,
    at,
    lookupAppL10n(ref.read(localeControllerProvider)),
  ),
  // Sessions, documents and identity (Sean, 2026-10-06: every switch needs a producer).
  // **Which side the user is on comes from the profile**, because the events carry no
  // actor; a profile that cannot be read is no alert rather than a guess, since the
  // wrong guess tells a lawyer about their own quote.
  // Said to the screen reader in the app as well as raised as a banner (CON-DEV-17
  // item 2). No `BuildContext` here, so the app's own view is used; both app languages
  // read left to right.
  announceSession: (PushPayload payload) {
    final ui.FlutterView? view =
        WidgetsBinding.instance.platformDispatcher.implicitView;
    if (view == null) return;
    unawaited(
      SemanticsService.sendAnnouncement(
        view,
        QSemantics.spoken(<String?>[payload.title, payload.body]),
        TextDirection.ltr,
      ),
    );
  },
  buildRecordPayload: (String event, Object? data, DateTime at) async {
    final UserProfile? profile = await ref
        .read(currentProfileProvider.future)
        .catchError((Object _) => null);
    if (profile == null) return null;
    return recordAlertFor(
      event,
      data,
      audience: profile.isEnp ? AlertAudience.lawyer : AlertAudience.client,
      l10n: lookupAppL10n(ref.read(localeControllerProvider)),
      at: at,
    );
  },
  recordPreview: () {
    final AppL10n l10n = lookupAppL10n(ref.read(localeControllerProvider));
    return LockScreenPreview(
      title: l10n.notLockScreenTitle,
      body: l10n.notLockScreenUpdateBody,
    );
  },
  onRecordUpdated: (String event) => refreshAfterRecordEvent(ref, event),
);

/// Re-reads what a record event changed, news or not (NTF-23, PAL-92).
@visibleForTesting
void refreshAfterRecordEvent(Ref ref, String event) {
  ref.invalidate(notificationCentreProvider);
  // PAL-92: the identity decision is on the profile, which is `keepAlive` for the session.
  // Without this the banner said "Your identity check is back" and every screen kept
  // showing "being checked" until a pull to refresh on Home.
  if (event == RecordAlertEvents.identityUpdated) {
    ref.invalidate(currentProfileProvider);
    return;
  }
  // The tap on "Your session is complete" lands on Documents; without this it still read
  // "Waiting for a lawyer" until a pull to refresh. Home's recent list reads it too.
  unawaited(
    ref
        .read(documentListControllerProvider.notifier)
        .refresh()
        .catchError((Object _) {}),
  );
}

@Riverpod(keepAlive: true)
PushDelivery pushDelivery(Ref ref) => PushDelivery(
  gateway: ref.watch(pushGatewayProvider),
  presenter: ref.watch(notificationPresenterProvider),
);

/// The deep link a terminated-state launch arrived with (FR-NOT-03).
///
/// `keepAlive` and app-wide: the tap happens before any screen exists, so the holder must
/// outlive every screen that could claim it.
@Riverpod(keepAlive: true)
PendingDeepLink pendingDeepLink(Ref ref) => PendingDeepLink();

/// Turns a tapped notification into a pending destination (FR-NOT-03, `AC-F-05`).
///
/// **The writer `PendingDeepLink` never had.** The holder, its one-shot `take`, and the
/// router's own gating were all built; nothing put anything in. This listens for taps the
/// OS delivers while the app is running, and asks once for the tap that launched it from
/// terminated.
///
/// It only *parks* the destination. Claiming it is the router's, because only the redirect
/// knows whether the target's gate is satisfied yet — a link into a session route tapped
/// while signed out has to wait for sign-in rather than be spent on a bounce to the login
/// screen.
@Riverpod(keepAlive: true)
class NotificationTapRouter extends _$NotificationTapRouter {
  @override
  Future<void> build() async {
    final NotificationPresenter presenter = ref.watch(
      notificationPresenterProvider,
    );
    final PendingDeepLink pending = ref.watch(pendingDeepLinkProvider);

    final StreamSubscription<String> subscription = presenter.taps.listen((
      String raw,
    ) {
      _park(pending, raw, PushDeliveryState.foreground);
    });
    ref.onDispose(subscription.cancel);

    // Asked for once, at the first moment the app has somewhere to send the answer.
    final String? launch = await presenter.takeLaunchTap();
    if (launch != null) {
      _park(pending, launch, PushDeliveryState.terminated);
    }
  }

  void _park(PendingDeepLink pending, String raw, PushDeliveryState state) {
    final ({String id, String? path}) tap = PushPayload.readTapPayload(raw);
    final String? path = tap.path;
    if (path == null) {
      // An unnamed or unrecognised route is not a dead end: the centre lists what
      // happened, which is what the user tapped the banner to find out.
      pending.offer(
        DeepLinkIntent(path: AppRoutes.notifications, state: state),
      );
    } else {
      pending.offer(DeepLinkIntent(path: path, state: state));
    }
    ref.read(notificationTapSignalProvider).value++;
  }
}

/// Bumped whenever a destination is parked, so the router re-runs its redirect.
///
/// The tap arrives from the OS, outside any navigation, so nothing would otherwise ask
/// the redirect to look again.
@Riverpod(keepAlive: true)
ValueNotifier<int> notificationTapSignal(Ref ref) {
  final ValueNotifier<int> notifier = ValueNotifier<int>(0);
  ref.onDispose(notifier.dispose);
  return notifier;
}

/// Registers the device and retires the registration on sign-out (FR-NOT-01).
///
/// **De-registration is a purge step, not a courtesy.** Signing out on a shared handset
/// while the device still holds a live push token means the next person receives the last
/// person's "Your notarized document is ready". `SignOutPurge` runs every step even when
/// one throws, so a registrar that cannot reach the server still leaves the local token
/// deleted rather than aborting the purge — see `SignOutPurge.run`.
@Riverpod(keepAlive: true)
class PushRegistration extends _$PushRegistration {
  @override
  Future<String?> build() async {
    // **Rotation is the platform's event, not ours** (NTF-2). Listened to for as long as
    // the registration exists; [rotate] ignores a rotation when nothing is registered.
    final StreamSubscription<String> rotations = ref
        .read(pushTokenSourceProvider)
        .rotations
        .listen((String token) => unawaited(rotate(token)));
    ref.onDispose(rotations.cancel);
    return ref.read(notificationStoreProvider).readToken();
  }

  /// Called by the pre-prompt after a first grant, and by [registerOnSessionStart].
  ///
  /// Never throws: a failure is the `AsyncValue.error` state plus a diagnostic, so it can
  /// neither block sign-in nor reach the user as an error they cannot act on.
  Future<void> register() async {
    final PushRegistrar registrar = ref.read(pushRegistrarProvider);
    state = const AsyncValue<String?>.loading();
    state = await AsyncValue.guard(() async {
      final String token = await registrar.register();
      await ref.read(notificationStoreProvider).saveToken(token);
      return token;
    });
    if (state.hasError) {
      QDiagnostics.debugPrint('[push] registration failed: ${state.error}');
    }
  }

  /// Registers when a session begins, if the OS has already granted permission (NTF-2).
  ///
  /// The pre-prompt only covers the *first* grant. A user who granted on a previous
  /// session, or signs in on a second device, is otherwise never registered. Without a
  /// grant this does nothing, quietly: not having permission is a state, not a failure.
  Future<void> registerOnSessionStart() async {
    final NotificationAuthorization authorization;
    try {
      authorization = await ref.read(notificationPermissionProvider).status();
    } on Object catch (e) {
      QDiagnostics.debugPrint('[push] permission status unavailable: $e');
      return;
    }
    if (authorization != NotificationAuthorization.granted) return;
    await register();
  }

  /// Re-sends a rotated token under the same device id (FR-NOT-01, NTF-2).
  ///
  /// Only when a token is stored: no stored token means this device is not registered
  /// (never was, or the sign-out purge retired it), and the next session start registers
  /// afresh. The server upserts on `(user, device)`, so this replaces the row.
  Future<void> rotate(String token) async {
    final NotificationStore store = ref.read(notificationStoreProvider);
    if (await store.readToken() == null) return;
    state = await AsyncValue.guard(() async {
      await ref.read(pushRegistrarProvider).refresh(token);
      await store.saveToken(token);
      return token;
    });
    if (state.hasError) {
      QDiagnostics.debugPrint('[push] token refresh failed: ${state.error}');
    }
  }

  /// Called by the sign-out purge (FR-NOT-01, FR-AU-05).
  Future<void> deregister() async {
    final NotificationStore store = ref.read(notificationStoreProvider);
    final String? token = await store.readToken();
    try {
      if (token != null) {
        await ref.read(pushRegistrarProvider).deregister(token);
      }
    } on Object {
      // **Swallowed here, and only here.** Retiring the token with the server is
      // best-effort: if it fails, the local drawer is still cleared and the user is still
      // signed out. `SignOutPurge.run` rethrows the first error it collected, so letting
      // this escape would report a *failed sign-out* to someone whose session is in fact
      // gone — the worst of both answers. Every other purge step still reports its own
      // failures; this is the one whose failure the user cannot act on and does not need
      // to hear about. That a stale token may survive server-side is R-03's problem, and
      // is recorded there rather than converted into a scary dialog.
    } finally {
      // The local drawer goes whether or not the server could be told. Leaving the token
      // behind because the network was down would be the wrong half to skip.
      await store.clear();
      // So do the banners already on the device (NTF-19 row 26): a cleared inbox under a
      // shade still saying "You have a new message" is the previous account showing
      // through on a shared handset, and its tap opened that account's conversation.
      await ref.read(notificationPresenterProvider).dismissAll();
      state = const AsyncValue<String?>.data(null);
    }
  }
}

/// Where tapping [notification] goes (`WN-258`).
///
/// **The stored link first, then the id.** The inbox is persisted, so a card written
/// before its notification type carried a destination keeps `deepLink: null` for as long
/// as the row survives — and `merge` only rewrites a row when a fresh event with the same
/// id arrives. Recomputing from the id heals those rows on the next tap instead of leaving
/// the user with a card that has never done anything and a fix that never reaches it.
///
/// Null when there is genuinely nowhere to go, which keeps the tap a mark-as-read.
String? destinationOf(AppNotification notification) {
  // **A derivable destination is always recomputed** (`WN-265`). The stored link used to
  // win, and a stored link is a snapshot of where the destination was *on the day the row
  // was written* — these cards were saved when a conversation opened under `/help`, and
  // `WN-260` moved it to `/messages`. Preferring the snapshot sent every card that had
  // ever been read back to the channel menu, for good, however many times the destination
  // was corrected.
  //
  // The id is the durable fact; the path is not. So where the id names a conversation,
  // the current path for it wins.
  final String? conversationId = supportConversationIdFromNotificationId(
    notification.id,
  );
  if (conversationId != null) return helpConversationDeepLink(conversationId);

  // Everything else has no id to derive from, so the stored link is all there is.
  final String? stored = notification.deepLink?.trim();
  return stored == null || stored.isEmpty ? null : stored;
}

/// The notification centre's contents (FR-NOT-04).
@Riverpod(keepAlive: true)
class NotificationCentre extends _$NotificationCentre {
  @override
  Future<NotificationInbox> build() async {
    // NTF-12: the reply line is resolved here, the way `messageAlerts` resolves its
    // preview, rather than handed in by the screen: this provider is often built before
    // the centre has ever mounted (a cold-start link into Messages reads it), and the
    // screen's hand-off left those cards titled ''. Watching the locale rebuilds the
    // inbox in the new language when it changes.
    final AppL10n l10n = lookupAppL10n(ref.watch(localeControllerProvider));
    final NotificationInbox stored = await ref
        .read(notificationStoreProvider)
        .readInbox();
    // WIR-19 — an unread support reply belongs in the one place the user already looks
    // (FR-SUP-02). Merged rather than stored, so a reply the user reads in the thread
    // stops appearing here on the next read without a second write to keep in step.
    // NTF-23: stored message cards are dropped, not merged. A read copy written by an
    // older build would otherwise win over the server's unread state for good.
    return withCanonicalSupportCards(
      stored,
    ).withoutMessageCards.merge(await _supportReplies(l10n));
  }

  /// Unread support conversations, as inbox entries.
  ///
  /// Failing to ask is not an empty inbox: the stored notifications are returned either
  /// way, because a chat outage must not blank the list of everything else.
  Future<List<AppNotification>> _supportReplies(AppL10n l10n) async {
    try {
      final List<DmConversation> unread = await ref
          .read(qChatProvider)
          .unread();
      // **Wait for the profile.** `value?.id` of a profile still
      // loading gave a null id, `peerNameFor(null)` then falls back to participant 0, and
      // on a lawyer's account that is the lawyer: "4 unread messages from <their own
      // name>" (UI pass 1014, finding 8).
      String? selfId;
      try {
        selfId = (await ref.read(currentProfileProvider.future))?.id;
      } on Object {
        selfId = null;
      }
      return <AppNotification>[
        for (final DmConversation conversation in unread)
          supportReplyNotification(
            conversation,
            title: supportReplyLine(
              l10n,
              peerNameOf(conversation, selfId),
              conversation.unreadCount,
            ),
          ),
      ];
    } on Object catch (error) {
      // **Could not ask is not "nothing unread"** (MQA-3, 10/29). Offline, a refresh
      // answered none and the tab's badge went from 2 to nothing. When the server could
      // not be reached at all, the cards this inbox last had stand until it can be.
      final FailureKind kind = FailureMapper.map(error).kind;
      if (kind == FailureKind.offline || kind == FailureKind.timeout) {
        return <AppNotification>[
          ...?state.value?.notifications.where(
            (AppNotification n) => n.isMessageCard,
          ),
        ];
      }
      return const <AppNotification>[];
    }
  }

  /// The other party's name, or null when the only name on record is the reader's own.
  ///
  /// `DmConversation.peerNameFor` mirrors web and falls back to the first participant when
  /// every id matches the reader. For a conversation that lists only the reader, that is
  /// the reader: a card must not say the lawyer's own name wrote to them, so it names no
  /// one instead.
  static String? peerNameOf(DmConversation conversation, String? selfId) {
    if (selfId != null && conversation.peerIdFor(selfId) == selfId) return null;
    return conversation.peerNameFor(selfId);
  }

  /// Builds the card's line from the peer and the unread count (`WN-259`).
  ///
  /// **Web's own rule**: "New message from Atty. Reyes", or "3 unread messages from
  /// Atty. Reyes" — one card per conversation, naming who wrote.
  static String supportReplyLine(AppL10n l10n, String? peer, int unreadCount) {
    if (peer == null || peer.isEmpty) {
      return unreadCount > 1
          ? l10n.notMessagesUnread(unreadCount)
          : l10n.notMessageFromUnknown;
    }
    return unreadCount > 1
        ? l10n.notMessagesFrom(unreadCount, peer)
        : l10n.notMessageFrom(peer);
  }

  /// Removes the card for [conversationId] once the server says it is gone (`WN-263`).
  ///
  /// Called by the Messages screen when opening the conversation answers *not found* — the
  /// one moment the app learns a stored card's subject no longer exists. Derived cards
  /// need no help: they come from `unread()` and a deleted conversation simply stops being
  /// listed. This is for the stored ones, which nothing else would ever clear.
  Future<void> forgetConversation(String conversationId) async {
    // **Every id this conversation has ever been keyed by** (`WN-264`). The card on a
    // user's phone today was written as `dm:<id>`; `WN-256` changed new ones to
    // `support-reply-<id>`. Constructing one id and deleting that removed nothing from
    // the only inboxes that still hold a dead card. The resolver is the same one the tap
    // already uses to find the conversation, so the two cannot disagree about which rows
    // belong to it.
    bool belongsToConversation(AppNotification n) =>
        supportConversationIdFromNotificationId(n.id) == conversationId;

    // **The store first, and not only the state.** This is called from the Messages
    // screen, which can be reached from a deep link without the centre ever having been
    // built — and an unbuilt provider has a null `state.value`, so writing to state alone
    // dropped the removal on the floor in exactly the case that matters. The inbox on
    // disk is the durable thing; the state is a view of it.
    final NotificationStore store = ref.read(notificationStoreProvider);
    final NotificationInbox stored = await store.readInbox();
    final NotificationInbox next = stored.withoutWhere(belongsToConversation);
    if (next.notifications.length != stored.notifications.length) {
      await store.saveInbox(next);
    }
    final NotificationInbox? current = state.value;
    if (current != null) {
      state = AsyncValue<NotificationInbox>.data(
        current.withoutWhere(belongsToConversation),
      );
    }
  }

  Future<void> markRead(String id) async {
    final NotificationInbox? current = state.value;
    if (current == null) return;
    final NotificationInbox next = current.markRead(id);
    state = AsyncValue<NotificationInbox>.data(next);
    // NTF-11: a card opened here has been seen, so its banner is stale. A support reply
    // is left to the thread, which clears it on opening; doing it here as well would
    // cancel the same banner twice on the one tap.
    if (supportConversationIdFromNotificationId(id) == null) {
      unawaited(ref.read(notificationPresenterProvider).dismiss(id));
    }
    await ref
        .read(notificationStoreProvider)
        .saveInbox(next.withoutMessageCards);
  }

  /// FR-NOT-04's "Mark all as read". Idempotent — running it on an already-read list
  /// writes the same list back rather than failing or double-counting.
  Future<void> markAllRead() async {
    final NotificationInbox? current = state.value;
    if (current == null) return;
    final NotificationInbox next = current.markAllRead();
    state = AsyncValue<NotificationInbox>.data(next);
    await ref
        .read(notificationStoreProvider)
        .saveInbox(next.withoutMessageCards);
  }
}

/// Opens this app's page in the phone's settings (NTF-4).
///
/// A `false` answer (the platform could not open it) and a thrown one are both ignored:
/// there is nothing more the app can offer, and an error dialog about a settings screen
/// would be noise on top of the notice that is already explaining the situation.
void openNotificationSettings(WidgetRef ref) {
  unawaited(
    ref
        .read(notificationPermissionProvider)
        .openSettings()
        .then<bool>((bool opened) => opened, onError: (Object _) => false),
  );
}

/// Re-reads the OS permission whenever the app returns to the foreground (NTF-4).
///
/// The policy is read once and kept alive, so without this a user who turned
/// notifications on in the phone's settings came back to a screen still saying they are
/// off. Same shape as the identity screen's camera re-check (`identity_route.dart`).
class RecheckNotificationPermissionOnResume extends ConsumerStatefulWidget {
  const RecheckNotificationPermissionOnResume({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<RecheckNotificationPermissionOnResume> createState() =>
      _RecheckNotificationPermissionOnResumeState();
}

class _RecheckNotificationPermissionOnResumeState
    extends ConsumerState<RecheckNotificationPermissionOnResume> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onResume: () => ref.invalidate(notificationPrePromptStateProvider),
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

/// Registers the device each time a session begins (NTF-2, FR-NOT-01).
///
/// The sign-in half of the token lifecycle; the sign-out half is `SignOutPurge`. Fires
/// immediately as well, because a cold start that restores a session is a session start.
/// Watched by `App`, on the [sessionGainedRefresh] precedent: a provider nobody listens to
/// is paused, and a paused provider's `ref.listen` hears nothing.
@Riverpod(keepAlive: true)
void pushRegistrationFollowsSession(Ref ref) {
  ref.listen<bool>(hasValidSessionProvider, (bool? was, bool now) {
    if (now && was != true) {
      unawaited(
        ref.read(pushRegistrationProvider.notifier).registerOnSessionStart(),
      );
    }
  }, fireImmediately: true);
}

/// Whether the pre-prompt may be shown, and what happens to the answer (FR-NOT-02).
@Riverpod(keepAlive: true)
class NotificationPrePromptState extends _$NotificationPrePromptState {
  /// "Not now" in **this install** (NTF-20). The answer itself lives in the secure store,
  /// which on iOS is the Keychain and outlives deleting the app, so a reinstall inherited
  /// it and never offered notifications again. App preferences go with the app on both
  /// platforms, so the answer counts only when this marker agrees.
  static const String declinedThisInstallKey =
      'notifications_pre_prompt_declined_this_install';

  @override
  Future<NotificationPermissionPolicy> build() async =>
      NotificationPermissionPolicy(
        authorization: await ref.read(notificationPermissionProvider).status(),
        hasDeclinedPrePrompt:
            await ref.read(notificationStoreProvider).hasDeclinedPrePrompt() &&
            (ref
                    .read(sharedPreferencesProvider)
                    .getBool(declinedThisInstallKey) ??
                false),
      );

  /// The user said yes to **our** prompt; only now may the OS one appear.
  Future<void> allow() async {
    final NotificationPermissionPolicy? policy = state.value;
    if (policy == null) return;
    if (!policy.mayRequestSystemDialog(userAcceptedPrePrompt: true)) return;
    final NotificationAuthorization result = await ref
        .read(notificationPermissionProvider)
        .request();
    state = AsyncValue<NotificationPermissionPolicy>.data(
      NotificationPermissionPolicy(
        authorization: result,
        hasDeclinedPrePrompt: policy.hasDeclinedPrePrompt,
      ),
    );
    if (result == NotificationAuthorization.granted) {
      await ref.read(pushRegistrationProvider.notifier).register();
    }
  }

  /// "Not now". Remembered, so the same moment does not ask again on the next visit.
  Future<void> decline() async {
    final NotificationPermissionPolicy? policy = state.value;
    if (policy == null) return;
    await ref.read(notificationStoreProvider).declinePrePrompt();
    await ref
        .read(sharedPreferencesProvider)
        .setBool(declinedThisInstallKey, true);
    state = AsyncValue<NotificationPermissionPolicy>.data(
      NotificationPermissionPolicy(
        authorization: policy.authorization,
        hasDeclinedPrePrompt: true,
      ),
    );
  }
}

/// Annex A-2 screen 11, wired (NOT-1).
class NotificationCentreRoute extends ConsumerWidget {
  const NotificationCentreRoute({super.key, required this.onFollowDeepLink});

  /// Navigation is the caller's, not this screen's — the router owns where a path leads.
  final void Function(String path) onFollowDeepLink;

  /// Pull-to-refresh (NTF-8). Awaits the re-read, so the indicator stays until the inbox
  /// is in rather than reporting success the moment the old one is discarded; a failure
  /// leaves the list where it was and says so.
  Future<void> _refresh(BuildContext context, WidgetRef ref) async {
    try {
      ref.invalidate(notificationCentreProvider);
      await ref.read(notificationCentreProvider.future);
    } on Object {
      if (!context.mounted) return;
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(context.l10n.notRefreshFailed)));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<NotificationInbox> inbox = ref.watch(
      notificationCentreProvider,
    );
    final AsyncValue<NotificationPermissionPolicy> policy = ref.watch(
      notificationPrePromptStateProvider,
    );

    return RecheckNotificationPermissionOnResume(
      child: inbox.when(
        // NTF-8: a failed *refresh* keeps the list already on screen; the failure is said
        // by `_refresh` instead. Only a first load with nothing to show reaches `error`.
        skipError: true,
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (Object error, StackTrace stack) => QErrorView(
          failure: FailureMapper.map(error),
          onRetry: () => ref.invalidate(notificationCentreProvider),
          // SF-26, and **not** "Back" here: this is a bottom-tab root, so there is nothing
          // to go back to. Home is the honest destination, and `navHome` is already the
          // approved word for it rather than copy invented for a ticket that is not ours.
          alternativeLabel: context.l10n.navHome,
          onAlternative: () => context.go(AppRoutes.home),
        ),
        data: (NotificationInbox value) {
          final bool isEnp =
              ref.watch(currentProfileProvider).value?.isEnp == true;
          // ENP-002 / R-02: ENP-only — client Notifications keep brand header.
          // N-14: Navigator.pop covers root-pushed Notifications from ENP More.
          final VoidCallback? onBack = isEnp
              ? () {
                  final NavigatorState nav = Navigator.of(context);
                  if (nav.canPop()) {
                    nav.pop();
                    return;
                  }
                  context.go(AppRoutes.others);
                }
              : null;
          return NotificationCentreScreen(
            // The refetch the tabs used to get by accident (`WN-183`).
            onRefresh: () => _refresh(context, ref),
            inbox: value,
            now: DateTime.now(),
            // FR-NOT-02 / SEC-10 — the user opened this screen looking for notifications, so
            // it is a moment at which asking is not an interruption. First launch is not a
            // `PermissionMoment` at all, so no code path can ask there.
            prePromptMoment:
                policy.value?.mayPrompt(
                      PermissionMoment.notificationCentreOpened,
                    ) ==
                    true
                ? PermissionMoment.notificationCentreOpened
                : null,
            onAllowNotifications: () =>
                ref.read(notificationPrePromptStateProvider.notifier).allow(),
            onDeclineNotifications: () =>
                ref.read(notificationPrePromptStateProvider.notifier).decline(),
            isPushUnavailable: policy.value?.authorization ==
                NotificationAuthorization.unknown,
            onOpenNotificationSettings:
                policy.value?.authorization == NotificationAuthorization.denied
                ? () => openNotificationSettings(ref)
                : null,
            onMarkAllRead: () =>
                ref.read(notificationCentreProvider.notifier).markAllRead(),
            onBack: onBack,
            // The header avatar reaches Settings the same way the documents list does — Annex
            // A-2's four-destination bar has no Profile tab (`WN-059`).
            onOpenProfile: onBack == null
                ? () => context.push(AppRoutes.settings)
                : null,
            isLawyer: isEnp,
            // NTF-14: pushed, not gone to, so Back returns to the tab.
            onOpenPreferences: () =>
                context.push(AppRoutes.settingsNotifications),
            initials: onBack == null
                ? QScreenHeader.initialsFrom(
                    ref.watch(currentProfileProvider).value?.name,
                  )
                : null,
            onOpen: (AppNotification notification) {
              ref
                  .read(notificationCentreProvider.notifier)
                  .markRead(notification.id);
              final String? path = destinationOf(notification);
              if (path != null) onFollowDeepLink(path);
            },
          );
        },
      ),
    );
  }
}
