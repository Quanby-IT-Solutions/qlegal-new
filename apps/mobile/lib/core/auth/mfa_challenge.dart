import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'package:mobile/core/auth/http_auth_client.dart';

/// Records that the backend has asked for an OTP, and where the user was (WIR-7, `WN-038`).
///
/// **`EmailVerifiedGuard` is a global Nest guard**, so an MFA-enabled user meets
/// `403 MFA required` on most `/api/v1/*` routes — not only on sign-in. The challenge can
/// therefore arrive during a document upload, a payment or a session join, and the app has
/// to remember what the user was doing or verification becomes a trip that ends at Home.
class MfaChallengeNotifier extends ChangeNotifier {
  String? _returnTo;

  /// Where to send the user once they verify. Null when nothing is pending.
  String? get returnTo => _returnTo;

  bool get isPending => _returnTo != null;

  /// Records a challenge raised while the user was at [location].
  ///
  /// **First one wins.** A screen that fires three requests raises three 403s, and letting
  /// the last overwrite the first would return the user to whichever finished last rather
  /// than where they were.
  void raise(String location) {
    if (_returnTo != null) return;
    _returnTo = location;
    notifyListeners();
  }

  /// Verification succeeded. Returns where to go, and clears — **once**, so a rebuild
  /// cannot bounce the user back to a screen they have since left.
  String? resolve() {
    final String? destination = _returnTo;
    if (destination == null) return null;
    _returnTo = null;
    notifyListeners();
    return destination;
  }

  /// The user gave up, or signed out. Clears without navigating.
  void clear() {
    if (_returnTo == null) return;
    _returnTo = null;
    notifyListeners();
  }
}

/// Notices an MFA challenge on **any** request (WIR-7).
///
/// Deliberately separate from FND-6's `ShellInterceptor`, and it **only observes**: the
/// mapping stays the shell's, which is what FR-GEN-05 requires, and FND-6 does not learn
/// what MFA is. This reads the failure the shell already produced and records it.
class MfaChallengeInterceptor extends Interceptor {
  MfaChallengeInterceptor({
    required MfaChallengeNotifier notifier,
    required String Function() currentLocation,
  }) : _notifier = notifier,
       _location = currentLocation;

  final MfaChallengeNotifier _notifier;
  final String Function() _location;

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    if (isMfaRequired(err)) _notifier.raise(_location());
    // Passed along untouched. The request still failed, and the screen that made it still
    // needs to know — swallowing it here would leave a spinner running behind the OTP
    // prompt.
    handler.next(err);
  }
}
