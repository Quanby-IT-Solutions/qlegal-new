import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';

/// How the app was showing when a notification was tapped (FR-NOT-03, AC-F-05).
///
/// Named rather than inferred, because the three states fail differently: foreground has a
/// router and can navigate immediately; background has a router whose stack must not be
/// duplicated; terminated has no router at all yet and the target must be **held** until
/// the first frame. AC-F-05 requires all three to be tested, so all three are values.
enum PushDeliveryState { foreground, background, terminated }

/// A message as it comes off the wire (NOT-1, INT-08).
///
/// **Data-only, by design.** FCM and APNs will render a `notification` block themselves,
/// with whatever text the sender put in it, on the lock screen of a phone lying on a
/// table. FR-NOT-06 forbids sensitive content there, and the app cannot redact text it
/// never sees. So the contract is that the server sends *data* and the app composes what
/// is displayed — which is the only arrangement in which [lockScreen] can be honoured.
/// Recorded as a requirement on the backend gap in WN-051.
class PushPayload {
  const PushPayload({
    required this.id,
    required this.category,
    required this.title,
    required this.body,
    required this.sentAt,
    this.routeName,
    this.deepLinkPath,
  });

  final String id;
  final NotificationCategory category;
  final String title;
  final String body;
  final DateTime sentAt;

  /// A **registry route name** (FR-NAV-07), never a URL.
  ///
  /// A path from the network is a path an attacker can choose. A name is looked up in
  /// [RouteRegistry]; anything unrecognised resolves to nothing and the tap opens the
  /// notification centre instead of a screen the sender picked.
  final String? routeName;

  /// An in-app path this payload names directly (`WN-255`).
  ///
  /// **Only ever set by the app itself, never parsed from the network.** [parse] does not
  /// read it, and that is the point: the registry exists because a path from the network
  /// is a path an attacker can choose. A direct-message alert is built in-process and
  /// knows the conversation it arrived in — something a route name cannot carry — so it
  /// names the destination outright.
  final String? deepLinkPath;

  /// Parses a push data map. Returns `null` for anything it cannot trust.
  ///
  /// Silence is the right failure here: a malformed push is a bug on the sending side, and
  /// showing the user "notification error" tells them about a problem they cannot act on.
  /// The parse failure is worth logging, not displaying.
  static PushPayload? parse(Map<String, Object?> data) {
    final Object? id = data['id'];
    final Object? title = data['title'];
    final Object? body = data['body'];
    final NotificationCategory? category = NotificationCategory.parse(
      data['category'] as String?,
    );
    if (id is! String || id.isEmpty) return null;
    if (title is! String || title.isEmpty) return null;
    if (body is! String) return null;
    if (category == null) return null;
    final DateTime sentAt =
        DateTime.tryParse(data['sentAt'] as String? ?? '') ?? DateTime.now();
    return PushPayload(
      id: id,
      category: category,
      title: title,
      body: body,
      sentAt: sentAt,
      routeName: data['route'] as String?,
      deepLinkPath: _registeredPath(data['path']),
    );
  }

  /// A server-named destination for one record, or null (CON-17).
  ///
  /// **A route name cannot say which appointment.** `session_lobby` opened a lobby for no
  /// appointment and `request_quote` resolved to the literal `/request/quote/:id`, so a
  /// consultation notification could never land on the consultation. `path` names the
  /// record, and is held to the same rule a route name is: it must be an app path the
  /// registry knows (templates included), or it is dropped and the route name, if any,
  /// decides. The route's gate is still the router's to apply, as for every deep link.
  static String? _registeredPath(Object? value) {
    if (value is! String) return null;
    final String path = value.trim();
    if (!path.startsWith('/')) return null;
    return RouteRegistry.byPath(path) == null ? null : path;
  }

  AppNotification toNotification() => AppNotification(
    id: id,
    category: category,
    title: title,
    body: body,
    receivedAt: sentAt,
    deepLink: destination(),
  );

  /// The path to open, or `null` when the sender named no route or an unknown one.
  ///
  /// Deliberately does **not** check the route's gate. The router's own redirect owns
  /// that (NAV-1), and duplicating the rule here would mean two places to keep in step —
  /// a deep link into a session route while signed out lands on sign-in and resumes,
  /// which is FR-NAV-05's behaviour and not this class's to re-decide.
  String? destination() {
    // **An explicit path wins** (`WN-255`). `routeName` resolves through the registry,
    // which knows paths and not the thing a notification is *about* — so a direct message
    // could only ever point at a screen, never at the conversation it arrived in. A
    // locally-built payload may name the destination outright; a server's `path` was
    // already checked against the registry in [parse] (CON-17).
    final String? explicit = deepLinkPath?.trim();
    if (explicit != null && explicit.isNotEmpty) return explicit;
    final String? name = routeName;
    if (name == null) return null;
    return RouteRegistry.byName(name)?.path;
  }

  /// What travels in the OS notification's own `payload` field (FR-NOT-03).
  ///
  /// **The route name travels with it, rather than being looked up later.** A tap that
  /// launches a terminated app is resolved before any provider, store or session exists,
  /// so anything the resolution needs has to be in the notification itself. The name is
  /// still a *name*: [readTapPayload] resolves it through [RouteRegistry] at tap time, so
  /// an unrecognised one opens the notification centre rather than a screen the sender
  /// chose.
  ///
  /// **An explicit [deepLinkPath] travels too, as [destination] prefers it** (NTF-19 rows
  /// 14-16). A message alert names its conversation only through the path (`WN-255`), so
  /// a payload that carried the route name alone dropped it, and every banner tap opened
  /// the centre instead of the conversation. A path starts with `/` and a route name
  /// never does, which is how [readTapPayload] tells them apart.
  String get tapPayload {
    final String? explicit = deepLinkPath?.trim();
    if (explicit != null && explicit.isNotEmpty) return '$id|$explicit';
    return routeName == null ? id : '$id|$routeName';
  }

  /// Reads a [tapPayload] back. [path] is `null` when no route was named, the name is not
  /// in the registry, or the path is not a registered route: the check a route name gets,
  /// a path gets too, so a banner still cannot open a screen the registry does not know.
  static ({String id, String? path}) readTapPayload(String raw) {
    final int cut = raw.indexOf('|');
    if (cut < 0) return (id: raw, path: null);
    final String id = raw.substring(0, cut);
    final String target = raw.substring(cut + 1);
    if (target.startsWith('/')) {
      return (
        id: id,
        path: RouteRegistry.byPath(target) == null ? null : target,
      );
    }
    return (id: id, path: RouteRegistry.byName(target)?.path);
  }

  /// What may appear on a locked screen (FR-NOT-06).
  ///
  /// Returns the app's name and a neutral sentence — never [title] or [body], both of
  /// which can name a document, a counterparty or a legal act. "Deed of Sale — 14 Mabini
  /// St is ready" on a lock screen tells everyone in the jeepney what the user is doing.
  LockScreenPreview lockScreen(AppL10n l10n) => LockScreenPreview(
    title: l10n.notLockScreenTitle,
    body: l10n.notLockScreenBody,
  );

  /// What may appear once the device is unlocked — the real message.
  LockScreenPreview unlockedPreview() =>
      LockScreenPreview(title: title, body: body);
}

/// The two lines the OS will draw. Held as a type so a caller cannot pass the unredacted
/// pair where the redacted one belongs by getting the argument order right by accident.
class LockScreenPreview {
  const LockScreenPreview({required this.title, required this.body});

  final String title;
  final String body;

  @override
  bool operator ==(Object other) =>
      other is LockScreenPreview && other.title == title && other.body == body;

  @override
  int get hashCode => Object.hash(title, body);
}
