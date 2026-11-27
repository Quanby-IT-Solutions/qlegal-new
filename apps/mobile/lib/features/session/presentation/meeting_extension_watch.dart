import 'dart:async';

import 'package:flutter/foundation.dart';

import 'package:mobile/features/session/data/meeting_extension_client.dart';

/// What the room keeps about the paid 30-minute extension (FLOW-4, PAL-191).
///
/// **Read only when it can matter.** The server says nothing when the notary asks for a
/// block; the client learns it from `GET …/meeting-payment`. Asking every few seconds for
/// a whole session would be a read nobody needs for 29 of every 30 minutes, so the watch
/// reads in the last minute of a block and while a block is owed, and stops once the
/// next block has started. A `session:meeting-time-block` event (a block that started)
/// is a nudge to read at once.
///
/// **One write at a time.** A second tap while the first is on its way is refused rather
/// than queued: every write here is a payment step, and the server answers a repeat with
/// an error at best.
class MeetingExtensionWatch extends ChangeNotifier {
  MeetingExtensionWatch({
    required this.client,
    required this.appointmentId,
    this.interval = const Duration(seconds: 10),
  });

  final MeetingExtensionClient client;
  final String appointmentId;
  final Duration interval;

  /// The window before zero in which the watch starts reading.
  static const Duration lastMinute = Duration(minutes: 1);

  MeetingExtension? _current;
  MeetingExtension? get current => _current;

  bool _busy = false;
  bool get busy => _busy;

  Timer? _poll;
  bool _reading = false;
  bool _disposed = false;
  DateTime? _promptedFor;

  /// Called by the room's one-second clock with the block's time left (null: no block).
  void onTick(Duration? timeLeft) {
    final bool watching =
        (timeLeft != null && timeLeft <= lastMinute) ||
        (_current?.owed ?? false);
    if (watching && _poll == null) {
      unawaited(refresh());
      _poll = Timer.periodic(interval, (Timer _) => unawaited(refresh()));
    } else if (!watching) {
      _poll?.cancel();
      _poll = null;
    }
  }

  /// Reads the server's answer. A failed read keeps the last one: the card should not
  /// vanish because one request did not come back.
  Future<void> refresh() async {
    if (_reading || _disposed) return;
    _reading = true;
    try {
      _set(await client.status(appointmentId));
    } on Object {
      // Kept as it was; the next tick asks again.
    } finally {
      _reading = false;
    }
  }

  /// Runs one write. A [MeetingExtension] answer is taken as the new state; then the
  /// status is read, since some writes (asking for a block, cash received) answer with
  /// something else. Errors are handed back for the room to say.
  Future<void> run(
    Future<Object?> Function(MeetingExtensionClient client) write,
  ) async {
    if (_busy || _disposed) return;
    _busy = true;
    notifyListeners();
    try {
      final Object? answer = await write(client);
      if (answer is MeetingExtension) _set(answer, notify: false);
    } finally {
      _busy = false;
      if (!_disposed) notifyListeners();
    }
    await refresh();
  }

  /// True once per block, at zero: the moment web asks the notary "Add another 30
  /// minutes?". [blockEndsAt] identifies the block, so a block the client paid for asks
  /// again at its own end.
  ///
  /// **Not before the first read, and not while a block is owed.** A notary rejoining past
  /// zero starts with no answer from the server, and may already have asked: the question
  /// would sit on top of a receipt waiting to be checked.
  bool takeNotaryPrompt(DateTime? blockEndsAt, Duration? timeLeft) {
    if (blockEndsAt == null || timeLeft == null || timeLeft > Duration.zero) {
      return false;
    }
    final MeetingExtension? known = _current;
    if (known == null || _promptedFor == blockEndsAt) return false;
    _promptedFor = blockEndsAt;
    return !known.owed;
  }

  void _set(MeetingExtension next, {bool notify = true}) {
    if (_disposed) return;
    _current = next;
    if (notify) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _poll?.cancel();
    _poll = null;
    super.dispose();
  }
}
