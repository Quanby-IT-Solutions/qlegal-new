import 'package:dio/dio.dart';

import 'package:mobile/core/shell/failure.dart';

/// Notices "Terms acceptance required" on **any** request and leads the user to the
/// acceptance step (SHIP-13).
///
/// **`PlatformEntryGuard` is global**, like the email guard `EmailConfirmationInterceptor`
/// watches for: an `enp`, `client` or `none` account whose `termsAcceptedAt` is null meets
/// `403 Terms acceptance required` on every route outside a short exempt list. The router
/// gates on the profile before a screen asks, so this is the net for what slipped past: a
/// profile that could not be read, a deep link, a notification tap, an acceptance recorded
/// on another device and then withdrawn. It only **observes**: the mapping to
/// [FailureKind.termsRequired] is the shell's, and it passes the error on untouched so the
/// screen that asked still stops its spinner.
///
/// Registered **after** the shell interceptor, so it reads a mapped failure rather than a
/// raw status (FR-GEN-05).
class TermsAcceptanceInterceptor extends Interceptor {
  TermsAcceptanceInterceptor({required void Function() onRequired})
    : _onRequired = onRequired;

  final void Function() _onRequired;

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    if (failureOf(err)?.kind == FailureKind.termsRequired) _onRequired();
    handler.next(err);
  }
}

/// What to do when the guard says terms are not accepted: refresh what the app thinks of
/// the account, and open the acceptance step **once** (SHIP-13).
///
/// The same first-one-wins latch as `EmailConfirmationPrompt`: a screen that fires three
/// requests raises three 403s, and the user must be handed one step, not three.
class TermsAcceptancePrompt {
  TermsAcceptancePrompt({
    required this.currentLocation,
    required this.openStep,
    required this.refreshProfile,
    this.cooldown = const Duration(seconds: 20),
    DateTime Function()? clock,
  }) : _clock = clock ?? DateTime.now;

  final String Function() currentLocation;
  final void Function() openStep;
  final void Function() refreshProfile;
  final Duration cooldown;
  final DateTime Function() _clock;

  /// Locations where opening the step would be wrong: it is already there, the user is in
  /// Annex A or identity verification (which the step itself sends them to, and which the
  /// server leaves open), or they are reading the documents the step links to.
  static bool _isHandled(String location) =>
      location.startsWith('/terms-acceptance') ||
      location.startsWith('/onboarding') ||
      location.startsWith('/settings/legal');

  DateTime? _lastOpened;

  void raise() {
    // The profile is what the router reads, so it is refreshed even when no step is opened:
    // the server has just told us what it says is true.
    refreshProfile();
    if (_isHandled(currentLocation())) return;
    final DateTime now = _clock();
    final DateTime? last = _lastOpened;
    if (last != null && now.difference(last) < cooldown) return;
    _lastOpened = now;
    openStep();
  }
}
