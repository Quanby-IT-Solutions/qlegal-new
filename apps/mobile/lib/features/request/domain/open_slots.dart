import 'package:mobile/core/l10n/ph_formats.dart';

/// A lawyer's open times for the next two weeks, as the server lists them (CON-22).
///
/// `GET /appointments/enp-open-slots` answers a grid of starts, each [slotMinutes] long,
/// with every booking and pending request already taken out for its whole length. A
/// consultation longer than one slot needs that many consecutive starts, which is what
/// [startsThatFit] works out; the server refuses any other start when the request is sent.
class LawyerOpenSlots {
  const LawyerOpenSlots({
    required this.slots,
    this.slotMinutes = 30,
    this.timeZone = 'Asia/Manila',
  });

  /// Open starts, as instants.
  final List<DateTime> slots;
  final int slotMinutes;

  /// The lawyer's calendar zone. Times are still shown in Philippine time (NFR-LOC-02),
  /// which is the same clock for every lawyer on the platform today.
  final String timeZone;

  /// Reads the server's answer, or null when it cannot be trusted.
  static LawyerOpenSlots? fromJson(Object? json) {
    if (json is! Map<String, Object?>) return null;
    final Object? slots = json['slots'];
    final Object? minutes = json['slotDurationMinutes'];
    if (slots is! List) return null;
    return LawyerOpenSlots(
      slots: <DateTime>[
        for (final String iso in slots.whereType<String>())
          if (DateTime.tryParse(iso) case final DateTime at) at.toUtc(),
      ]..sort(),
      slotMinutes: minutes is num && minutes > 0 ? minutes.toInt() : 30,
      timeZone: json['timeZone'] as String? ?? 'Asia/Manila',
    );
  }

  /// The starts where [lengthMinutes] fits in consecutive open slots, in order.
  ///
  /// A 90-minute consultation at 10:00 needs 10:00, 10:30 and 11:00 all open. A start whose
  /// later slots are taken, or fall past the lawyer's day, is not offered.
  List<DateTime> startsThatFit(int lengthMinutes) {
    final Set<int> open = <int>{
      for (final DateTime at in slots) at.millisecondsSinceEpoch,
    };
    final int needed = (lengthMinutes / slotMinutes).ceil();
    final int stepMs = slotMinutes * 60000;
    return <DateTime>[
      for (final DateTime start in slots)
        if (Iterable<int>.generate(needed).every(
          (int k) => open.contains(start.millisecondsSinceEpoch + k * stepMs),
        ))
          start,
    ];
  }
}

/// A calendar day in Philippine time, the key the time step groups starts by.
DateTime manilaDay(DateTime instant) {
  final DateTime wall = PhFormats.toManila(instant);
  return DateTime.utc(wall.year, wall.month, wall.day);
}
