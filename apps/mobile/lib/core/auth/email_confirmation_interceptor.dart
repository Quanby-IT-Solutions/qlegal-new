import 'package:dio/dio.dart';

import 'package:mobile/core/shell/failure.dart';

/// Notices "Email verification required" on **any** request and leads the user to the code
/// step (PAL-111).
///
/// **`EmailVerifiedGuard` is global**, like the MFA guard `MfaChallengeInterceptor` watches
/// for: an account whose address is not confirmed meets `403 Email verification required`
/// on every route outside `/auth`, `/profile/me` and the verification routes themselves.
/// The screens that matter are gated before they ask (Home, Documents, Messages), so this
/// is the net for a request that slipped past: a deep link, a notification tap, a stale
/// cached screen. It only **observes**: the mapping to [FailureKind.emailUnconfirmed] is
/// the shell's, and it passes the error on untouched so the screen that asked still stops
/// its spinner.
///
/// Registered **after** the shell interceptor, so it reads a mapped failure rather than a
/// raw status (FR-GEN-05).
class EmailConfirmationInterceptor extends Interceptor {
  EmailConfirmationInterceptor({required void Function() onRequired})
    : _onRequired = onRequired;

  final void Function() _onRequired;

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    if (failureOf(err)?.kind == FailureKind.emailUnconfirmed) _onRequired();
    handler.next(err);
  }
}

/// What to do when the guard says the address is unconfirmed: refresh what the app thinks
/// of the account, and open the code step **once**.
///
/// A screen that fires three requests raises three 403s; without the latch the user would
/// be handed three code screens. The latch is "the code step is already open or was opened
/// a moment ago", the same first-one-wins rule the MFA notifier uses.
class EmailConfirmationPrompt {
  EmailConfirmationPrompt({
    required this.currentLocation,
    required this.openCodeStep,
    required this.refreshProfile,
    this.cooldown = const Duration(seconds: 20),
    DateTime Function()? clock,
  }) : _clock = clock ?? DateTime.now;

  final String Function() currentLocation;
  final void Function() openCodeStep;
  final void Function() refreshProfile;
  final Duration cooldown;
  final DateTime Function() _clock;

  /// Locations where opening the code step would be wrong: it is already there, or the
  /// user is inside Annex A, which has its own Verify email step.
  static bool _isHandled(String location) =>
      location.startsWith('/confirm-email') ||
      location.startsWith('/onboarding');

  DateTime? _lastOpened;

  void raise() {
    // The profile is what Home, Documents, Messages and Profile read, so it is refreshed
    // even when no screen is opened: the server has just told us what it says is true.
    refreshProfile();
    if (_isHandled(currentLocation())) return;
    final DateTime now = _clock();
    final DateTime? last = _lastOpened;
    if (last != null && now.difference(last) < cooldown) return;
    _lastOpened = now;
    openCodeStep();
  }
}
