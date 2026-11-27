import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import 'package:mobile/core/security/diagnostics.dart';

/// Where the device says it is, when it will say (WIR-16, `WN-282`).
@immutable
class DeviceFix {
  const DeviceFix({
    required this.latitude,
    required this.longitude,
    this.accuracyMeters,
  });

  final double latitude;
  final double longitude;

  /// The radius the platform is confident about. Sent on, because the server refuses a
  /// fix looser than `SESSION_GPS_MAX_ACCURACY_M` — a decision that belongs there, with
  /// the rest of the jurisdiction rules, rather than in two places that can disagree.
  final double? accuracyMeters;

  /// Never printed with the coordinates: where a person is standing is the one fact in
  /// this flow that identifies them physically (SEC-03).
  @override
  String toString() => 'DeviceFix(accuracy: $accuracyMeters)';
}

/// Why there is no fix.
///
/// Each maps to a different sentence and a different way out, which is the whole reason
/// this is an enum rather than a null.
enum DeviceFixFailure {
  /// The user said no, or has not been asked yet and said no when asked.
  permissionDenied,

  /// Location services are switched off for the whole device — a Settings trip, not a
  /// permission prompt.
  servicesOff,

  /// Asked, allowed, and the platform could not produce a fix.
  unavailable,

  /// Allowed, and nothing arrived in time.
  timeout,
}

/// A fix, or the reason there is none.
@immutable
class DeviceFixOutcome {
  const DeviceFixOutcome.found(DeviceFix this.fix) : failure = null;
  const DeviceFixOutcome.failed(DeviceFixFailure this.failure) : fix = null;

  final DeviceFix? fix;
  final DeviceFixFailure? failure;
}

/// Reads this device's position for the lobby's jurisdiction check.
///
/// **A seam of its own, like every other probe in this folder.** The lobby is tested
/// without a GPS, and the pipeline — ask, prompt, fall back, time out — is the part worth
/// proving.
abstract interface class DeviceLocationProbe {
  /// Asks for a position, prompting for permission if it has not been asked yet.
  Future<DeviceFixOutcome> fix();

  /// Opens the device's location settings, for a service switched off at the OS level.
  Future<bool> openLocationSettings();
}

/// The shipped probe, over `geolocator`.
///
/// **Progressive, the way web's lobby is** (`progressive-geolocation.ts`): a fresh
/// high-accuracy fix first, and on a timeout or an unavailable position one more attempt
/// at a looser accuracy that will accept a recent cached fix. A phone indoors — which is
/// where a notarisation is taken — frequently cannot produce a high-accuracy fix at all,
/// and refusing the session over that would be refusing it over the weather.
class GeolocatorLocationProbe implements DeviceLocationProbe {
  const GeolocatorLocationProbe();

  /// How long each attempt waits. Web allows 45s for one attempt; two shorter ones answer
  /// sooner in the common case and still cover a cold GPS, and the lobby is a screen
  /// somebody is waiting in front of.
  static const Duration _firstAttempt = Duration(seconds: 20);
  static const Duration _secondAttempt = Duration(seconds: 15);

  /// How old a cached fix may be on the second attempt. Five minutes is the server's own
  /// verification lifetime, so a fix older than that could not outlive its own token.
  static const Duration _cacheHorizon = Duration(minutes: 5);

  @override
  Future<DeviceFixOutcome> fix() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        return const DeviceFixOutcome.failed(DeviceFixFailure.servicesOff);
      }
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return const DeviceFixOutcome.failed(DeviceFixFailure.permissionDenied);
      }

      final Position? best = await _attempt(
        const LocationSettings(
          accuracy: LocationAccuracy.best,
          timeLimit: _firstAttempt,
        ),
      );
      if (best != null) return DeviceFixOutcome.found(_fixFrom(best));

      final Position? medium = await _attempt(
        const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: _secondAttempt,
        ),
      );
      if (medium != null) return DeviceFixOutcome.found(_fixFrom(medium));

      // Last: whatever the platform already had. Dated, and only taken while it is still
      // inside the window the server would accept.
      final Position? last = await Geolocator.getLastKnownPosition();
      if (last != null &&
          DateTime.now().difference(last.timestamp) <= _cacheHorizon) {
        return DeviceFixOutcome.found(_fixFrom(last));
      }
      return const DeviceFixOutcome.failed(DeviceFixFailure.timeout);
    } on PermissionDeniedException {
      return const DeviceFixOutcome.failed(DeviceFixFailure.permissionDenied);
    } on LocationServiceDisabledException {
      return const DeviceFixOutcome.failed(DeviceFixFailure.servicesOff);
    } on Object catch (error) {
      QDiagnostics.debugPrint('[lobby] location probe failed: $error');
      return const DeviceFixOutcome.failed(DeviceFixFailure.unavailable);
    }
  }

  /// One attempt. A timeout is an answer here, not an error — the caller has another one
  /// to try — so it comes back as null rather than as a throw.
  Future<Position?> _attempt(LocationSettings settings) async {
    try {
      return await Geolocator.getCurrentPosition(locationSettings: settings);
    } on TimeoutException {
      return null;
    } on PositionUpdateException {
      return null;
    }
  }

  static DeviceFix _fixFrom(Position position) => DeviceFix(
    latitude: position.latitude,
    longitude: position.longitude,
    accuracyMeters: position.accuracy,
  );

  @override
  Future<bool> openLocationSettings() async {
    try {
      return await Geolocator.openLocationSettings();
    } on Object {
      return false;
    }
  }
}

/// The probe where there is no platform to ask: reports **unavailable**, never a position.
///
/// The same rule the media probes keep — a check that could not run says nothing about
/// the user.
class UnavailableLocationProbe implements DeviceLocationProbe {
  const UnavailableLocationProbe();

  @override
  Future<DeviceFixOutcome> fix() async =>
      const DeviceFixOutcome.failed(DeviceFixFailure.unavailable);

  @override
  Future<bool> openLocationSettings() async => false;
}
