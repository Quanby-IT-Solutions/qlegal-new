import 'package:mobile/features/notifications/domain/notification_category.dart';

/// Whether the OS will let the app send notifications (NOT-1, FR-NOT-02, SEC-10).
enum NotificationAuthorization {
  /// Never asked. The only state from which the OS prompt may still be shown.
  notDetermined,

  granted,

  /// Refused at the OS dialog. **Unrecoverable in-app** on both platforms — the one
  /// prompt has been spent, and the only route back is Settings.
  denied,

  /// The platform cannot answer — no plugin, no configuration.
  unknown,
}

/// The OS-level permission seam (SEC-10).
abstract interface class NotificationPermission {
  Future<NotificationAuthorization> status();

  /// Shows the **system** dialog. Called only after the user has said yes to the
  /// pre-prompt — see [NotificationPermissionPolicy].
  Future<NotificationAuthorization> request();

  /// Opens this app's notification settings, for the denied case.
  Future<bool> openSettings();
}

/// The shipped implementation: reports `unknown` and never prompts.
///
/// **This one does not throw**, unlike the other unavailable seams. A refusing permission
/// check would break every screen that merely asks "may we ask?" — and the honest answer
/// to that question, with no plugin wired, is "we do not know", which the policy below
/// already handles by not asking. Nothing silently succeeds: [request] cannot return
/// `granted`, so no caller can conclude the app may send notifications.
class UnavailableNotificationPermission implements NotificationPermission {
  const UnavailableNotificationPermission();

  @override
  Future<NotificationAuthorization> status() async =>
      NotificationAuthorization.unknown;

  @override
  Future<NotificationAuthorization> request() async =>
      NotificationAuthorization.unknown;

  @override
  Future<bool> openSettings() async => false;
}

/// The moments at which asking is permitted (FR-NOT-02, SEC-10).
///
/// The rule the criterion states is negative — *never on first launch* — and a negative
/// rule enforced by "don't call it there" is a rule that lasts until the next person adds
/// a call. So the permitted moments are an enum, the policy takes one, and first launch is
/// not a member. WN-026 records the breach this replaces: `main.dart` used to request
/// notification authorization during start-up.
enum PermissionMoment {
  /// After identity verification succeeds (ONB-10) — the user has just finished something
  /// and is about to wait for something.
  onboardingComplete,

  /// After a notarial appointment is booked (REQ-1) — "your notary is ready" is now a
  /// message this user is actually waiting for.
  requestSubmitted,

  /// The user opened the notification centre. They came looking; asking is not an
  /// interruption.
  notificationCentreOpened,

  /// The user switched a category on in Settings (SET-1).
  preferenceEnabled;

  /// The category whose value explains *why* we are asking, so the pre-prompt can be
  /// specific rather than generic.
  NotificationCategory get rationale => switch (this) {
    PermissionMoment.onboardingComplete => NotificationCategory.document,
    PermissionMoment.requestSubmitted => NotificationCategory.session,
    PermissionMoment.notificationCentreOpened => NotificationCategory.document,
    PermissionMoment.preferenceEnabled => NotificationCategory.account,
  };
}

/// Decides whether the pre-prompt may be shown (FR-NOT-02).
///
/// Kept apart from the widget that draws it: the rule is the thing worth testing, and a
/// rule embedded in a build method can only be tested by pumping a screen.
class NotificationPermissionPolicy {
  const NotificationPermissionPolicy({
    required this.authorization,
    required this.hasDeclinedPrePrompt,
  });

  final NotificationAuthorization authorization;

  /// Whether the user has already said "Not now" to our own pre-prompt.
  final bool hasDeclinedPrePrompt;

  /// Whether the pre-prompt may be shown at [moment].
  ///
  /// False when already granted (nothing to ask), when the OS has been asked and refused
  /// (the prompt is spent; nagging is what SEC-10 exists to prevent), when the platform
  /// cannot answer, and when the user has already declined ours once.
  bool mayPrompt(PermissionMoment moment) =>
      authorization == NotificationAuthorization.notDetermined &&
      !hasDeclinedPrePrompt;

  /// Whether the **system** dialog may be shown.
  ///
  /// Only reachable through an explicit yes to the pre-prompt: the OS gives one chance per
  /// install, and spending it on a user who has not been told what they are agreeing to is
  /// how an app loses notifications permanently.
  bool mayRequestSystemDialog({required bool userAcceptedPrePrompt}) =>
      userAcceptedPrePrompt &&
      authorization == NotificationAuthorization.notDetermined;
}
