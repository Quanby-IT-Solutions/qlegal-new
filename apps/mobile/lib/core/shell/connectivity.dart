import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';

/// Whether the app can currently reach the service.
enum ConnectivityStatus {
  /// Reachable as far as the app knows. The default: an app that starts by declaring
  /// itself offline shows an alarming banner to everyone for the first second.
  online,

  /// The **device** has no usable connection. NFR-OFF-01's persistent indicator is shown,
  /// and the copy tells the user to check their signal — advice they can act on.
  offline,

  /// The device is connected and **the service is not answering** (WIR-2).
  ///
  /// A separate state because the two need different words. Telling someone to check their
  /// connection when the fault is ours sends them to restart a router that is working
  /// perfectly, and is the kind of wrong advice that costs a support call.
  serviceUnavailable;

  /// Whether the service cannot be reached, for **any** reason.
  ///
  /// Every consumer that gates behaviour — disable a control, show the cached list, skip a
  /// fetch — wants this question, and both non-online states answer it the same way. The
  /// *reason* is only interesting to the copy, which reads [isServiceOutage].
  bool get isOffline => this != ConnectivityStatus.online;

  /// Whether the fault is ours rather than the user's connection.
  bool get isServiceOutage => this == ConnectivityStatus.serviceUnavailable;
}

/// What a probe learned. Three answers, because there are three situations.
///
/// Returned as a value rather than a `bool` so a probe cannot express "reachable" and
/// "the service is up" with the same token — which is precisely how WIR-2's distinction
/// was lost before it existed.
enum Reachability {
  reachable,
  deviceOffline,
  serviceUnavailable;

  ConnectivityStatus get status => switch (this) {
    Reachability.reachable => ConnectivityStatus.online,
    Reachability.deviceOffline => ConnectivityStatus.offline,
    Reachability.serviceUnavailable => ConnectivityStatus.serviceUnavailable,
  };
}

/// How reachability is discovered.
///
/// An interface rather than a package call, for the same reason OBS-1's sink and FND-4's
/// chat opener are: the decision of *which* mechanism to use is separable from every
/// consumer of the result. Swapping in `connectivity_plus`, or a platform channel, or a
/// vendor SDK is one implementation and no change anywhere else.
abstract interface class ConnectivityProbe {
  /// Whether the service is reachable right now.
  ///
  /// Kept as a `bool` because that is the question the network layer asks after a failed
  /// request. [probe] answers the richer one.
  Future<bool> isReachable();

  /// What is actually wrong, when something is (WIR-2).
  ///
  /// Required rather than defaulted, so every probe states what it can genuinely
  /// distinguish. A default that quietly collapsed the two outages would let a probe claim
  /// a precision it does not have — which is the failure this method exists to remove.
  Future<Reachability> probe();
}

/// The default probe: a DNS lookup against the API host.
///
/// **Not a periodic poll.** PERF-08 bounds battery consumption and a timer that wakes the
/// radio every few seconds to ask a question nobody asked is exactly how that budget is
/// spent. Reachability is checked when a request has just failed — the moment the answer
/// actually matters — and then, only while offline, on a slow backoff to notice the
/// connection returning.
class DnsConnectivityProbe implements ConnectivityProbe {
  const DnsConnectivityProbe({required this.host, this.timeout = _timeout});

  static const Duration _timeout = Duration(seconds: 3);

  final String host;
  final Duration timeout;

  @override
  Future<bool> isReachable() async {
    try {
      final List<InternetAddress> result = await InternetAddress.lookup(
        host,
      ).timeout(timeout);
      return result.isNotEmpty && result.first.rawAddress.isNotEmpty;
    } on SocketException {
      return false;
    } on TimeoutException {
      return false;
    }
  }

  /// **DNS cannot see service health.** A name that resolves says the device has a working
  /// connection and nothing whatever about whether the API is answering, so this probe
  /// never reports [Reachability.serviceUnavailable] — it says only what it knows.
  /// `HealthConnectivityProbe` is the one that can tell the difference.
  @override
  Future<Reachability> probe() async =>
      await isReachable() ? Reachability.reachable : Reachability.deviceOffline;
}

/// Tracks reachability and tells the shell about it (NFR-OFF-01).
///
/// The monitor is deliberately *reactive first*: the network layer reports a failure that
/// looks like a connection problem, the monitor confirms it, and only then does the banner
/// appear. That ordering avoids the two failure modes a naive implementation has — a
/// banner that appears while requests are plainly succeeding, and a banner that stays up
/// after the connection is back.
class ConnectivityMonitor extends ChangeNotifier {
  ConnectivityMonitor({
    required ConnectivityProbe probe,
    Duration recheckInterval = const Duration(seconds: 10),
  }) : _probe = probe,
       _recheckInterval = recheckInterval;

  final ConnectivityProbe _probe;
  final Duration _recheckInterval;

  Timer? _recheck;
  ConnectivityStatus _status = ConnectivityStatus.online;

  ConnectivityStatus get status => _status;
  bool get isOffline => _status.isOffline;

  /// Called by the network layer when a request failed in a way that suggests no
  /// connection. Confirms before showing anything.
  Future<void> reportPossibleLoss() async {
    final Reachability result = await _probe.probe();
    _set(result.status);
    if (result != Reachability.reachable) _startRecheck();
  }

  /// Called when any request succeeds. Cheap, synchronous, and the thing that stops the
  /// banner outliving the outage.
  void reportSuccess() {
    if (_status == ConnectivityStatus.online) return;
    _set(ConnectivityStatus.online);
  }

  /// Checks now, whatever the current belief. Used by the banner's own retry.
  Future<bool> check() async {
    final Reachability result = await _probe.probe();
    _set(result.status);
    if (result != Reachability.reachable) _startRecheck();
    return result == Reachability.reachable;
  }

  void _startRecheck() {
    _recheck?.cancel();
    _recheck = Timer.periodic(_recheckInterval, (Timer timer) async {
      final Reachability result = await _probe.probe();
      // Updated on every tick, not only on recovery: an outage that changes *kind* —
      // the signal returns but the service is still down — must change the words the
      // user is reading, or they keep acting on advice that no longer applies.
      _set(result.status);
      if (result == Reachability.reachable) {
        timer.cancel();
        _recheck = null;
      }
    });
  }

  void _set(ConnectivityStatus next) {
    if (_status == next) return;
    _status = next;
    if (next == ConnectivityStatus.online) {
      _recheck?.cancel();
      _recheck = null;
    }
    notifyListeners();
  }

  @override
  void dispose() {
    _recheck?.cancel();
    _recheck = null;
    super.dispose();
  }
}
