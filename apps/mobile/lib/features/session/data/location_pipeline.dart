import 'package:flutter/foundation.dart';

import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/public_egress_probe.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';

/// Where a location check ended.
enum LocationPipelineStatus {
  /// The server ruled the user is in the Philippines.
  verified,

  /// A definite refusal, or a fix the device could not give. [LocationPipelineResult.failure]
  /// says which.
  failed,

  /// The server could not answer. Never a pass and never a block.
  unknown,
}

/// The result of one run of the location check.
@immutable
class LocationPipelineResult {
  const LocationPipelineResult.verified(DeviceFix this.fix)
    : status = LocationPipelineStatus.verified,
      failure = null;

  const LocationPipelineResult.failed(CheckFailure this.failure)
    : status = LocationPipelineStatus.failed,
      fix = null;

  const LocationPipelineResult.unknown()
    : status = LocationPipelineStatus.unknown,
      failure = null,
      fix = null;

  final LocationPipelineStatus status;

  /// Why it failed, in the lobby's own vocabulary so both screens say the same sentence.
  final CheckFailure? failure;

  /// The position the server accepted. Present only when [status] is verified.
  final DeviceFix? fix;

  /// The check as the lobby's readiness list shows it.
  CheckResult asCheckResult() => switch (status) {
    LocationPipelineStatus.verified => const CheckResult.passed(
      ReadinessCheck.location,
    ),
    LocationPipelineStatus.failed => CheckResult(
      check: ReadinessCheck.location,
      state: CheckState.failed,
      failure: failure,
    ),
    LocationPipelineStatus.unknown => const CheckResult.unknown(
      ReadinessCheck.location,
    ),
  };
}

/// The Philippines check, as web runs it (`WN-282`, `lobby-location-blocker.tsx`).
///
/// **Extracted from the video lobby so the in-person sign page runs the very same
/// pipeline** (IEN-2). The lobby and the sign page both need "VPN pre-check, then a fix,
/// then the server's verdict", and two copies would drift: one screen would start accepting
/// a fix the other refuses. The lobby keeps its own state (when the last pass happened, what
/// the readiness row shows); this class owns only the three steps.
///
/// Three gates, in this order and for these reasons:
///
/// 1. **The VPN pre-check, before any prompt.** Somebody behind a VPN will be refused
///    whatever their phone reports, and asking them for their location first spends the one
///    permission request they have on a question that cannot help them.
/// 2. **A position from the device**, progressively: see [GeolocatorLocationProbe].
/// 3. **The server's verdict**, which is the only one that counts: it reverse-geocodes the
///    coordinates, applies the accuracy threshold and the jurisdiction rules, and writes
///    the audit row later calls insist on.
class LocationPipeline {
  const LocationPipeline({
    required SessionLobbyClient client,
    required PublicEgressProbe egress,
    required DeviceLocationProbe location,
  }) : _client = client,
       _egress = egress,
       _location = location;

  final SessionLobbyClient _client;
  final PublicEgressProbe _egress;
  final DeviceLocationProbe _location;

  /// The VPN pre-check, as an objection or as nothing at all.
  ///
  /// Null is not a pass. A pre-check that could not run has not said the user is behind
  /// anything, and the server runs its own detection during the verification anyway.
  Future<LocationPipelineResult?> vpnObjection({String? egress}) async {
    try {
      final String? address = egress ?? await _egress.publicIpv4();
      final VpnCheck vpn = await _client.vpnCheck(publicIpv4: address);
      if (!vpn.isBlocking) return null;
    } on Object {
      return null;
    }
    return const LocationPipelineResult.failed(CheckFailure.behindVpn);
  }

  /// Runs all three steps for [appointmentId].
  Future<LocationPipelineResult> run(String appointmentId) async {
    // Before the pre-check, because the pre-check is what compares it (`WN-295`). Null on a
    // build with no STUN server, which sends no second opinion.
    final String? egress = await _egress.publicIpv4();

    final LocationPipelineResult? objection = await vpnObjection(
      egress: egress,
    );
    if (objection != null) return objection;

    final DeviceFixOutcome outcome = await _location.fix();
    final DeviceFix? fix = outcome.fix;
    if (fix == null) {
      return LocationPipelineResult.failed(switch (outcome.failure!) {
        DeviceFixFailure.permissionDenied => CheckFailure.permissionDenied,
        DeviceFixFailure.servicesOff => CheckFailure.locationOff,
        DeviceFixFailure.unavailable ||
        DeviceFixFailure.timeout => CheckFailure.locationUnavailable,
      });
    }

    try {
      final LocationOutcome verdict = await _client.verifyLocation(
        appointmentId: appointmentId,
        latitude: fix.latitude,
        longitude: fix.longitude,
        // Sent on the verify too, not only the pre-check: this is the call whose answer is
        // written to the audit record.
        publicIpv4: egress,
        accuracyMeters: fix.accuracyMeters,
      );
      if (verdict.verdict == LocationVerdict.allowed) {
        return LocationPipelineResult.verified(fix);
      }
      // A fix too loose to rule on is a failure with a fix, not a shrug: the server answers
      // `gps_accuracy_low` above `SESSION_GPS_MAX_ACCURACY_M` (200 m by default).
      if (verdict.reason == 'gps_accuracy_low') {
        return const LocationPipelineResult.failed(
          CheckFailure.locationUnavailable,
        );
      }
      return switch (verdict.verdict) {
        LocationVerdict.outside => const LocationPipelineResult.failed(
          CheckFailure.outsideJurisdiction,
        ),
        LocationVerdict.behindVpn => const LocationPipelineResult.failed(
          CheckFailure.behindVpn,
        ),
        _ => const LocationPipelineResult.unknown(),
      };
    } on Object {
      // The server could not answer. Unknown, never a pass.
      return const LocationPipelineResult.unknown();
    }
  }
}
