import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

/// What the app should do with a message that has just arrived (FR-NOT-05, FR-NOT-06).
class PushDecision {
  const PushDecision({
    required this.shouldDisplay,
    required this.suppressedBy,
    required this.preview,
  });

  /// Whether an OS banner may be raised now.
  final bool shouldDisplay;

  /// Why not, when [shouldDisplay] is false — so the reason is inspectable rather than
  /// being inferred from a bare `false` months later.
  final PushSuppression? suppressedBy;

  /// What the banner may say. Redacted for a locked device (FR-NOT-06).
  final LockScreenPreview preview;
}

/// Why a message was not shown.
enum PushSuppression {
  /// The user switched this category off (FR-NOT-05).
  categoryOff,

  /// Inside quiet hours, and not a consented time-critical notice (FR-NOT-05).
  quietHours,
}

/// Turns an incoming push into a stored notification and a display decision (NOT-1).
///
/// **The record is always kept; only the banner is conditional.** Quiet hours and a
/// category switch are instructions about *interrupting* the user, not about withholding
/// information from them — a user who turned off document notifications and then goes
/// looking in the notification centre should find their document there. Dropping the
/// record instead would mean the only way to see a message is to have been interrupted by
/// it.
class PushGateway {
  const PushGateway(this._store);

  final NotificationStore _store;

  /// Records [payload] and says whether it may be shown at [at] on a device that is
  /// [locked] or not.
  ///
  /// [redacted] is `PushPayload.lockScreen`'s result, passed in rather than looked up:
  /// this class holds no Flutter import, because a terminated-state push is handled in a
  /// background isolate where there is no `BuildContext` to read the catalogue from.
  Future<PushDecision> receive(
    PushPayload payload, {
    required DateTime at,
    required bool locked,
    required LockScreenPreview redacted,
  }) async {
    // **A message card is derived, not recorded** (`WN-259`). Web builds one per
    // conversation with an unread count and nothing else: read the thread and the card is
    // gone, because the card *is* the unread state. Storing the socket alert as well gave
    // mobile a second card for the same message — generic where the derived one had the
    // sender's name — and one that outlived being read, because nothing ever removed it.
    //
    // The banner still fires below; it is only the inbox row that comes from `unread()`.
    // Every other category is an event that happened and belongs in the record whatever
    // the user does next, which is why this is an exception and not a new rule.
    if (payload.category != NotificationCategory.message) {
      final NotificationInbox inbox = await _store.readInbox();
      await _store.saveInbox(
        inbox.merge(<AppNotification>[payload.toNotification()]),
      );
    }

    final NotificationPreferences preferences = await _store.readPreferences();
    final NotificationCategory category = payload.category;

    if (!preferences.allows(category)) {
      return PushDecision(
        shouldDisplay: false,
        suppressedBy: PushSuppression.categoryOff,
        preview: payload.unlockedPreview(),
      );
    }
    if (!preferences.permits(category, at)) {
      return PushDecision(
        shouldDisplay: false,
        suppressedBy: PushSuppression.quietHours,
        preview: payload.unlockedPreview(),
      );
    }
    return PushDecision(
      shouldDisplay: true,
      suppressedBy: null,
      // FR-NOT-06 — the locked case gets the app's name and nothing else. Decided here,
      // beside the delivery rule, so a caller cannot forget to redact: there is no path
      // through this method that returns the unredacted preview for a locked device.
      preview: locked ? redacted : payload.unlockedPreview(),
    );
  }
}

/// Where a tapped notification should take the user, and from which app state
/// (FR-NOT-03, AC-F-05).
class DeepLinkIntent {
  const DeepLinkIntent({required this.path, required this.state});

  final String path;
  final PushDeliveryState state;
}

/// Where a claimed tap should send the user, or `null` to leave it parked (FR-NOT-03).
///
/// **Pure, and separate from the router for the reason `RouteRules.resolve` is** — the
/// whole of AC4 is decided here and can be tested without an app.
///
/// The rule is narrow on purpose. It answers one question: *may this link be spent yet?*
/// A link into a gated route, tapped while signed out, must stay parked — `RouteRules`
/// would answer it by sending the user to sign-in, and the link would be spent on that
/// bounce, so signing in would land them on Home having lost what they tapped. Everything
/// past that, including the browse-only user who needs the verification explanation
/// rather than a bounce, stays the router's to decide.
/// Returns whether to [claim] the parked link, and where to [redirect] if anywhere. The
/// two are not the same answer: a user already standing on the target has the link claimed
/// so it cannot fire later, and is sent nowhere, because returning the current location is
/// a redirect go_router reads as a loop.
({bool claim, String? redirect}) deepLinkClaim({
  required DeepLinkIntent? intent,
  required bool isOpenRoute,
  required bool hasSession,
  required String location,
}) {
  if (intent == null) return (claim: false, redirect: null);
  if (!isOpenRoute && !hasSession) return (claim: false, redirect: null);
  return (claim: true, redirect: intent.path == location ? null : intent.path);
}

/// Holds a deep link that arrived before there was anywhere to send it (FR-NOT-03).
///
/// **The terminated case is the whole reason this exists.** A tap that launches the app
/// delivers its payload before the first frame, when no router is mounted; navigating then
/// is a no-op and the user lands on Home wondering what they tapped. The target is parked
/// here and claimed once — [take] clears it, so a rebuild does not re-navigate the user
/// away from wherever they have since gone.
class PendingDeepLink {
  DeepLinkIntent? _pending;

  bool get hasPending => _pending != null;

  /// Looks without claiming.
  ///
  /// The router has to know **where** a parked link goes before it can decide whether it
  /// may go there yet: a link into a session route tapped while signed out must stay
  /// parked until sign-in, and [take]ing it to find that out would spend it on a bounce
  /// to the login screen.
  DeepLinkIntent? peek() => _pending;

  void offer(DeepLinkIntent intent) => _pending = intent;

  DeepLinkIntent? take() {
    final DeepLinkIntent? intent = _pending;
    _pending = null;
    return intent;
  }
}
