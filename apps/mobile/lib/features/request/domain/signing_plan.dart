/// Who signs, in what order, and when (NPR-2).
///
/// **Transcribed from `packages/contracts/src/modules/v1/shared/schemas.ts`** — the ENP sets
/// every value here when it sends the quote, and none of it is inferred on the client. The
/// quote used to arrive with a total and a list of times and nothing about the people, so a
/// principal could not see that two other signers were expected, nor that their own slot was
/// an hour after everybody else's.
library;

/// `SigningModeEnum` — whether the instrument is signed live or was signed beforehand.
enum SigningMode {
  live('live'),
  preSigned('pre_signed');

  const SigningMode(this.wireName);

  final String wireName;

  /// **Unrecognised is not `live`.** Defaulting an unknown mode to the one that asks the
  /// principal to sign in session would put a signature prompt in front of someone whose
  /// document the ENP marked already signed.
  static SigningMode? fromWire(Object? value) {
    for (final SigningMode mode in values) {
      if (mode.wireName == value) return mode;
    }
    return null;
  }
}

/// `SessionSignerRoleSchema` — the three parts a participant may play.
enum SessionSignerRole {
  enp('enp'),
  principal('principal'),
  witness('witness');

  const SessionSignerRole(this.wireName);

  final String wireName;

  static SessionSignerRole? fromWire(Object? value) {
    for (final SessionSignerRole role in values) {
      if (role.wireName == value) return role;
    }
    return null;
  }
}

/// One signer and the instant the ENP scheduled them for.
class SessionSignerSlot {
  const SessionSignerSlot({required this.role, required this.scheduledAt});

  final SessionSignerRole role;

  /// In UTC. Rendered in Asia/Manila by `PhFormats`, like every other instant.
  final DateTime scheduledAt;

  /// The shape [fromJson] reads, for the list cache (MQA-6).
  Map<String, Object?> toJson() => <String, Object?>{
    'role': role.wireName,
    'scheduledAt': scheduledAt.toUtc().toIso8601String(),
  };

  static SessionSignerSlot? fromJson(Map<String, Object?> json) {
    final SessionSignerRole? role = SessionSignerRole.fromWire(json['role']);
    final Object? at = json['scheduledAt'];
    if (role == null || at is! String) return null;
    final DateTime? parsed = DateTime.tryParse(at);
    // A slot with an unreadable time is dropped rather than shown at the epoch: a schedule
    // the client cannot read is not one it may guess at.
    return parsed == null
        ? null
        : SessionSignerSlot(role: role, scheduledAt: parsed.toUtc());
  }

  @override
  bool operator ==(Object other) =>
      other is SessionSignerSlot &&
      other.role == role &&
      other.scheduledAt.isAtSameMomentAs(scheduledAt);

  @override
  int get hashCode => Object.hash(role, scheduledAt.toUtc());
}

/// The whole signing arrangement for one quote.
class SigningPlan {
  const SigningPlan({
    this.signingMode,
    this.expectedSignerCount,
    this.roles = const <SessionSignerRole>[],
    this.slots = const <SessionSignerSlot>[],
  });

  /// What an older server, or a quote sent before schedules existed, reports.
  const SigningPlan.unstated()
    : signingMode = null,
      expectedSignerCount = null,
      roles = const <SessionSignerRole>[],
      slots = const <SessionSignerSlot>[];

  final SigningMode? signingMode;

  /// `expectedSessionSignerCount` — ENP plus principal plus any co-signers.
  final int? expectedSignerCount;

  /// `sessionSignerRoles`, in the ENP's own order.
  final List<SessionSignerRole> roles;

  /// `sessionSignerSlots` — per-signer role and schedule. Empty when not yet scheduled.
  final List<SessionSignerSlot> slots;

  /// Whether there is anything here worth showing the client.
  bool get isStated =>
      signingMode != null ||
      expectedSignerCount != null ||
      roles.isNotEmpty ||
      slots.isNotEmpty;

  /// Whether every signer shares one scheduled minute.
  ///
  /// `areSignerSchedulesShared` on the shared contract, to the minute and for the same
  /// reason: two slots a few seconds apart are one meeting, and treating them as two would
  /// split a booking that was never split.
  ///
  /// **An empty plan counts as shared**, matching the contract: there is one meeting until
  /// the ENP says otherwise.
  bool get schedulesAreShared {
    if (slots.isEmpty) return true;
    final String first = _minuteKey(slots.first.scheduledAt);
    return slots.every(
      (SessionSignerSlot slot) => _minuteKey(slot.scheduledAt) == first,
    );
  }

  /// The non-ENP signers. `nonEnpSessionSignerSlots`.
  ///
  /// The ENP does not pick their own time — the contract mirrors the latest signer's
  /// schedule onto them — so they are not a party to the shared-versus-split question.
  List<SessionSignerSlot> get nonEnpSlots => slots
      .where((SessionSignerSlot slot) => slot.role != SessionSignerRole.enp)
      .toList();

  /// Whether the ENP scheduled the signers separately.
  ///
  /// `shouldSplitRenIntoChildMeetings`. NPR-3 uses the same answer to decide which child
  /// appointment the principal joins; here it decides only whether the quote shows one time
  /// or several.
  bool get hasSplitSchedules => !schedulesAreShared && nonEnpSlots.isNotEmpty;

  /// The distinct instants, earliest first — what a shared schedule collapses to one of.
  List<DateTime> get distinctScheduledInstants {
    final Map<String, DateTime> byMinute = <String, DateTime>{};
    for (final SessionSignerSlot slot in slots) {
      byMinute.putIfAbsent(
        _minuteKey(slot.scheduledAt),
        () => slot.scheduledAt,
      );
    }
    final List<DateTime> out = byMinute.values.toList()
      ..sort((DateTime a, DateTime b) => a.compareTo(b));
    return out;
  }

  static String _minuteKey(DateTime at) =>
      at.toUtc().toIso8601String().substring(0, 16);

  /// The row keys [fromJson] reads, for the list cache (MQA-6). Spread into the row, not
  /// nested, so one reader serves the server's row and the cached one.
  Map<String, Object?> toJson() => <String, Object?>{
    'signingMode': signingMode?.wireName,
    'expectedSessionSignerCount': expectedSignerCount,
    'sessionSignerRoles': <String>[
      for (final SessionSignerRole role in roles) role.wireName,
    ],
    'sessionSignerSlots': <Map<String, Object?>>[
      for (final SessionSignerSlot slot in slots) slot.toJson(),
    ],
  };

  /// Reads the plan from a quote or appointment row.
  ///
  /// **Every field is optional on the way in.** An older server states none of this, and a
  /// quote that arrives without a signing plan is a quote without a signing plan — not a
  /// reason to refuse the rest of it.
  static SigningPlan fromJson(Map<String, Object?> json) {
    final Object? count = json['expectedSessionSignerCount'];
    final Object? roles = json['sessionSignerRoles'];
    final Object? slots = json['sessionSignerSlots'];
    return SigningPlan(
      signingMode: SigningMode.fromWire(json['signingMode']),
      expectedSignerCount: count is num && count > 0 ? count.toInt() : null,
      roles: <SessionSignerRole>[
        if (roles is List)
          for (final Object? role in roles)
            if (SessionSignerRole.fromWire(role) case final SessionSignerRole r)
              r,
      ],
      slots: <SessionSignerSlot>[
        if (slots is List)
          for (final Object? slot in slots)
            if (slot is Map<String, Object?>)
              if (SessionSignerSlot.fromJson(slot)
                  case final SessionSignerSlot s)
                s,
      ],
    );
  }
}
