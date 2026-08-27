import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';

/// Whether the app can currently reach the service.
enum ConnectivityStatus {
  /// Reachable as far as the app knows. The default: an app that starts by declaring
  /// itself offline shows an alarming banner to everyone for the first second.
  online,

  /// Not reachable. NFR-OFF-01's persistent indicator is shown.
  offline;

  bool get isOffline => this == ConnectivityStatus.offline;
}

/// How reachability is discovered.
///
/// An interface rather than a package call, for the same reason OBS-1's sink and FND-4's
/// chat opener are: the decision of *which* mechanism to use is separable from every
/// consumer of the result. Swapping in `connectivity_plus`, or a platform channel, or a
/// vendor SDK is one implementation and no change anywhere else.
abstract interface class ConnectivityProbe {
  /// Whether the service is reachable right now.
  Future<bool> isReachable();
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
    if (await _probe.isReachable()) {
      _set(ConnectivityStatus.online);
      return;
    }
    _set(ConnectivityStatus.offline);
    _startRecheck();
  }

  /// Called when any request succeeds. Cheap, synchronous, and the thing that stops the
  /// banner outliving the outage.
  void reportSuccess() {
    if (_status == ConnectivityStatus.online) return;
    _set(ConnectivityStatus.online);
  }

  /// Checks now, whatever the current belief. Used by the banner's own retry.
  Future<bool> check() async {
    final bool reachable = await _probe.isReachable();
    _set(reachable ? ConnectivityStatus.online : ConnectivityStatus.offline);
    if (!reachable) _startRecheck();
    return reachable;
  }

  void _startRecheck() {
    _recheck?.cancel();
    _recheck = Timer.periodic(_recheckInterval, (Timer timer) async {
      if (await _probe.isReachable()) {
        timer.cancel();
        _recheck = null;
        _set(ConnectivityStatus.online);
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
