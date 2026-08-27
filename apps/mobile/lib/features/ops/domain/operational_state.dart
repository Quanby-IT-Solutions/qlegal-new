import 'package:mobile/core/l10n/l10n.dart';

/// A risk-bearing feature the platform can switch off remotely (OPS-1, NFR-REL-05).
///
/// **Mapped onto the server's existing platform-module switches, not invented.** The
/// backend already publishes public kill-switches at `/platform-modules/*`, toggleable by a
/// super-admin without a release — which is precisely what NFR-REL-05 asks for. Three of the
/// five concern this app; `commission-applications` and `token-purchase` are ENP- and
/// warehouse-side and are deliberately absent rather than carried as dead entries.
enum FeatureFlag {
  /// `/platform-modules/notarize` — starting a notarization (REQ-1).
  notarize('notarize'),

  /// `/platform-modules/payments` — REQ-2.
  payments('payments'),

  /// `/platform-modules/appointments` — the notarial session (VID-1, VID-2).
  ///
  /// **The nearest honest switch for video.** The ticket names video as a risk-bearing
  /// feature, and there is no LiveKit flag on the server; appointments is the switch that
  /// actually stops sessions happening, because with bookings off there is no session to
  /// join. Recorded in `WN-063` rather than a flag being invented that nothing can set.
  sessions('appointments');

  const FeatureFlag(this.moduleKey);

  /// The server's module path segment.
  final String moduleKey;

  /// What the user is told when this is off. Every flag has one: NFR-REL-05 requires the
  /// app to "degrade gracefully with approved messaging", and a flag with no message
  /// degrades into a screen that silently does nothing.
  String degradedMessageOf(AppL10n l10n) => switch (this) {
    FeatureFlag.notarize => l10n.opsFeatureOffNotarize,
    FeatureFlag.payments => l10n.opsFeatureOffPayments,
    FeatureFlag.sessions => l10n.opsFeatureOffSessions,
  };

  static FeatureFlag? parse(String? key) {
    for (final FeatureFlag flag in FeatureFlag.values) {
      if (flag.moduleKey == key) return flag;
    }
    return null;
  }
}

/// Whether this build may still run (OPS-1, NFR-REL-02).
enum UpdateRequirement {
  /// Nothing to do.
  none,

  /// Below the minimum version. The app is unusable — but help stays reachable.
  forced,
}

/// The platform's operational state, as the app acts on it (OPS-1).
///
/// **One value, fetched together and cached together.** Maintenance, the minimum version
/// and the flags are three answers to the same question — "may I do this right now?" — and
/// holding them separately means three caches that can disagree about which moment they
/// describe.
class OperationalState {
  const OperationalState({
    this.isUnderMaintenance = false,
    this.maintenanceMessage,
    this.minimumVersion,
    this.disabledFlags = const <FeatureFlag>{},
    this.retrievedAt,
  });

  /// **The safe default is "everything works".**
  ///
  /// NFR-REL-05 requires a fetch failure to fall back to last-known-good, and with no
  /// last-known-good the only safe answer is permissive: a config fetch that fails on a
  /// flaky connection must not put a maintenance screen in front of a user whose platform
  /// is running perfectly. Locking the app out on our own network error would be an
  /// outage we caused.
  static const OperationalState permissive = OperationalState();

  final bool isUnderMaintenance;

  /// The server's own words, when it supplies them. Shown **in addition to** the approved
  /// copy, never instead of it: FR-GEN-10 requires the *approved* screen, and an operator
  /// typing a message into an admin form is not an approved screen.
  final String? maintenanceMessage;

  /// The lowest version this build may be. Null when the server does not say.
  final String? minimumVersion;

  final Set<FeatureFlag> disabledFlags;

  /// When this was last fetched. Null for the permissive default, which is not an answer
  /// from anyone.
  final DateTime? retrievedAt;

  bool isEnabled(FeatureFlag flag) => !disabledFlags.contains(flag);

  /// Whether [version] may still run.
  ///
  /// Compares numeric parts left to right. A version the app cannot parse is **allowed**:
  /// refusing to run because we could not read our own version string would turn a
  /// formatting mistake into a total outage for every user at once.
  UpdateRequirement requirementFor(String version) {
    final String? minimum = minimumVersion;
    if (minimum == null) return UpdateRequirement.none;
    final List<int>? current = _parse(version);
    final List<int>? floor = _parse(minimum);
    if (current == null || floor == null) return UpdateRequirement.none;
    return _compare(current, floor) < 0
        ? UpdateRequirement.forced
        : UpdateRequirement.none;
  }

  static List<int>? _parse(String version) {
    final List<String> parts = version.trim().split('.');
    if (parts.isEmpty) return null;
    final List<int> numbers = <int>[];
    for (final String part in parts) {
      // Tolerates "1.2.3+45" and "1.2.3-rc1": the build metadata is not part of the order.
      final int? value = int.tryParse(RegExp(r'^\d+').stringMatch(part) ?? '');
      if (value == null) return null;
      numbers.add(value);
    }
    return numbers;
  }

  static int _compare(List<int> a, List<int> b) {
    for (int i = 0; i < (a.length > b.length ? a.length : b.length); i++) {
      final int left = i < a.length ? a[i] : 0;
      final int right = i < b.length ? b[i] : 0;
      if (left != right) return left.compareTo(right);
    }
    return 0;
  }

  OperationalState copyWith({
    bool? isUnderMaintenance,
    String? maintenanceMessage,
    String? minimumVersion,
    Set<FeatureFlag>? disabledFlags,
    DateTime? retrievedAt,
  }) => OperationalState(
    isUnderMaintenance: isUnderMaintenance ?? this.isUnderMaintenance,
    maintenanceMessage: maintenanceMessage ?? this.maintenanceMessage,
    minimumVersion: minimumVersion ?? this.minimumVersion,
    disabledFlags: disabledFlags ?? this.disabledFlags,
    retrievedAt: retrievedAt ?? this.retrievedAt,
  );

  Map<String, Object?> toJson() => <String, Object?>{
    'isUnderMaintenance': isUnderMaintenance,
    if (maintenanceMessage != null) 'maintenanceMessage': maintenanceMessage,
    if (minimumVersion != null) 'minimumVersion': minimumVersion,
    'disabledFlags': disabledFlags.map((FeatureFlag f) => f.moduleKey).toList(),
    if (retrievedAt != null)
      'retrievedAt': retrievedAt!.toUtc().toIso8601String(),
  };

  static OperationalState? fromJson(Map<String, Object?> json) {
    final Object? flags = json['disabledFlags'];
    return OperationalState(
      isUnderMaintenance: json['isUnderMaintenance'] == true,
      maintenanceMessage: json['maintenanceMessage'] as String?,
      minimumVersion: json['minimumVersion'] as String?,
      disabledFlags: flags is List
          // `is String`, not `as String?` — a cast throws on a number, and a malformed
          // config entry must not take the whole operational state down with it. Found by
          // a test feeding the parser an int.
          ? flags.whereType<String>().map(FeatureFlag.parse).nonNulls.toSet()
          : const <FeatureFlag>{},
      retrievedAt: DateTime.tryParse(json['retrievedAt'] as String? ?? ''),
    );
  }
}
