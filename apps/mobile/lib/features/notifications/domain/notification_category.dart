import 'package:mobile/core/l10n/l10n.dart';

/// The kinds of message the app may send (NOT-1, FR-NOT-05).
///
/// **Four, not one per event.** FR-NOT-05 requires the user to control what they receive,
/// and a list with one switch per server event is a list nobody reads. These are the four
/// things the user story says a person waits for; every payload maps onto one of them, and
/// a payload that maps onto none is dropped rather than delivered uncategorised — an
/// uncategorised notification is one the user has no way to switch off.
enum NotificationCategory {
  /// "Your notary is ready now." The only category permitted to override quiet hours.
  session,

  /// A document finished, needs another copy, or is ready to download.
  document,

  /// Someone asked this user to sign (INV-1).
  invitation,

  /// Sign-in and security notices.
  account,

  /// A direct message from the Q-Legal team (`WN-150`).
  ///
  /// **Its own category, not folded into [account].** A message is a person writing to this
  /// user and expecting a reply; an account notice is the system telling them something.
  /// Someone who silences security notices has not asked to stop hearing from their notary,
  /// and FR-NOT-05's switches only mean anything if they separate what a user would.
  ///
  /// Safe to add: preferences store the categories switched **off**, so this arrives on for
  /// everyone who saved theirs before it existed.
  message;

  String labelOf(AppL10n l10n) => switch (this) {
    NotificationCategory.session => l10n.notCategorySession,
    NotificationCategory.document => l10n.notCategoryDocument,
    NotificationCategory.invitation => l10n.notCategoryInvitation,
    NotificationCategory.account => l10n.notCategoryAccount,
    NotificationCategory.message => l10n.notCategoryMessage,
  };

  /// Whether a message in this category may be delivered inside quiet hours.
  ///
  /// **A property of the category, not of the payload.** If the server could set this per
  /// message, every message would arrive marked urgent — that is what happens to every
  /// such flag. FR-NOT-05 permits the override only for time-critical notices, and only
  /// one category is time-critical: a notary who is ready now cannot be told to wait until
  /// seven in the morning.
  bool get isTimeCritical => this == NotificationCategory.session;

  static NotificationCategory? parse(String? raw) {
    for (final NotificationCategory c in NotificationCategory.values) {
      if (c.name == raw) return c;
    }
    return null;
  }
}

/// A nightly window in which the app stays silent (FR-NOT-05).
///
/// Held as Manila wall-clock minutes-past-midnight rather than as `DateTime`s, because the
/// user is setting "nine at night", not an instant. Crossing midnight is the normal case,
/// not the edge case, so [contains] handles the wrap rather than assuming from < to.
class QuietHours {
  const QuietHours({required this.fromMinute, required this.toMinute});

  /// The default the app proposes: 9pm to 7am.
  static const QuietHours nightly = QuietHours(
    fromMinute: 21 * 60,
    toMinute: 7 * 60,
  );

  final int fromMinute;
  final int toMinute;

  /// A window of zero length is nothing, not everything.
  bool get isEmpty => fromMinute == toMinute;

  /// Whether [instant] falls inside the window, read in Manila time.
  ///
  /// The device's own clock is not consulted for the *comparison*: a user in Manila whose
  /// phone is still set to the timezone they flew in from would otherwise be woken at
  /// what their settings screen calls 9pm.
  bool contains(DateTime instant) {
    if (isEmpty) return false;
    final DateTime manila = PhFormats.toManila(instant);
    final int minute = manila.hour * 60 + manila.minute;
    return toMinute > fromMinute
        ? minute >= fromMinute && minute < toMinute
        : minute >= fromMinute || minute < toMinute;
  }

  /// `9:00 PM` / `7:00 AM`, for the sentence on the settings screen (SET-1 consumes this).
  String describeFrom() => _format(fromMinute);
  String describeTo() => _format(toMinute);

  static String _format(int minute) {
    // Formatted through `PhFormats` so the AM/PM spacing matches every other time in the
    // app — see the narrow-no-break-space note there.
    final DateTime asUtcMidnightManila = DateTime.utc(
      2026,
      1,
      1,
    ).subtract(PhFormats.manilaOffset).add(Duration(minutes: minute));
    return PhFormats.time(asUtcMidnightManila);
  }

  Map<String, Object?> toJson() => <String, Object?>{
    'fromMinute': fromMinute,
    'toMinute': toMinute,
  };

  static QuietHours? fromJson(Map<String, Object?> json) {
    final Object? from = json['fromMinute'];
    final Object? to = json['toMinute'];
    if (from is! int || to is! int) return null;
    if (from < 0 || from >= 1440 || to < 0 || to >= 1440) return null;
    return QuietHours(fromMinute: from, toMinute: to);
  }

  @override
  bool operator ==(Object other) =>
      other is QuietHours &&
      other.fromMinute == fromMinute &&
      other.toMinute == toMinute;

  @override
  int get hashCode => Object.hash(fromMinute, toMinute);
}

/// What the user has chosen to receive (FR-NOT-05).
///
/// Owned here, read by SET-1 — the ticket puts the preference *screen* out of scope and
/// this API in scope, so the rules live with the delivery decision they govern rather than
/// being re-implemented behind a settings toggle.
class NotificationPreferences {
  const NotificationPreferences({
    this.disabled = const <NotificationCategory>{},
    this.quietHours,
    this.allowTimeCriticalOverride = true,
  });

  /// Categories switched **off**, so a category added by a later ticket arrives on rather
  /// than silently off for every user who saved their preferences before it existed.
  final Set<NotificationCategory> disabled;

  final QuietHours? quietHours;

  /// Consent for the one permitted override (FR-NOT-05).
  ///
  /// The criterion allows time-critical notices to break quiet hours "where consented", so
  /// there is a switch for it. It defaults to on because a user who set quiet hours and
  /// then booked a notary session has asked for both, and missing the session is the worse
  /// of the two failures — but it is a decision they can reverse.
  final bool allowTimeCriticalOverride;

  bool allows(NotificationCategory category) => !disabled.contains(category);

  /// Whether a message in [category] may be shown at [at].
  ///
  /// The whole delivery rule in one place: switched off beats everything; then quiet
  /// hours; then the consented override.
  bool permits(NotificationCategory category, DateTime at) {
    if (!allows(category)) return false;
    final QuietHours? quiet = quietHours;
    if (quiet == null || !quiet.contains(at)) return true;
    return category.isTimeCritical && allowTimeCriticalOverride;
  }

  NotificationPreferences copyWith({
    Set<NotificationCategory>? disabled,
    QuietHours? quietHours,
    bool clearQuietHours = false,
    bool? allowTimeCriticalOverride,
  }) => NotificationPreferences(
    disabled: disabled ?? this.disabled,
    quietHours: clearQuietHours ? null : (quietHours ?? this.quietHours),
    allowTimeCriticalOverride:
        allowTimeCriticalOverride ?? this.allowTimeCriticalOverride,
  );

  NotificationPreferences toggle(NotificationCategory category, bool on) {
    final Set<NotificationCategory> next = <NotificationCategory>{...disabled};
    if (on) {
      next.remove(category);
    } else {
      next.add(category);
    }
    return copyWith(disabled: next);
  }

  Map<String, Object?> toJson() => <String, Object?>{
    'disabled': disabled.map((NotificationCategory c) => c.name).toList(),
    if (quietHours != null) 'quietHours': quietHours!.toJson(),
    'allowTimeCriticalOverride': allowTimeCriticalOverride,
  };

  static NotificationPreferences fromJson(Map<String, Object?> json) {
    final Object? rawDisabled = json['disabled'];
    final Object? rawQuiet = json['quietHours'];
    return NotificationPreferences(
      disabled: rawDisabled is List
          // `is String`, not `as String?`: the cast throws on a number, and one malformed
          // entry would take every preference with it — which for this class means
          // silently reverting a user's notification choices. Same defect found in OPS-1.
          ? rawDisabled
                .whereType<String>()
                .map(NotificationCategory.parse)
                .nonNulls
                .toSet()
          : const <NotificationCategory>{},
      quietHours: rawQuiet is Map<String, Object?>
          ? QuietHours.fromJson(rawQuiet)
          : null,
      // Absent means "not answered yet", which is the default, not a refusal.
      allowTimeCriticalOverride: json['allowTimeCriticalOverride'] != false,
    );
  }
}
