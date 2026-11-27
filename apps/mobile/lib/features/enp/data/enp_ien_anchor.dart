import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/public_egress_probe.dart';
import 'package:mobile/services/api/api_client.dart';

/// The notary's location anchor for an in-person session (IEN-7, PAL-139).
///
/// Paths and fields come from the contracts, not from guesses:
/// `packages/contracts/src/modules/v1/sessions/session-presence.contract.ts` and
/// `.schema.ts` (`PresenceAnchorStatusResultSchema`, `CapturePresenceAnchorInputSchema`).
/// The web card that drives the same calls is
/// `apps/web/features/quicksign/components/enp-location-anchor-card.tsx`.
final enpAnchorClientProvider = Provider<EnpAnchorClient>(
  (ref) => EnpAnchorClient(ref.watch(dioProvider)),
);

/// `PresenceAnchorStatusResult`. The server does not return the accuracy of the stored
/// fix, so the accuracy shown comes from the capture this phone just made.
class EnpAnchorStatus {
  const EnpAnchorStatus({
    required this.captured,
    required this.fresh,
    required this.capturedAt,
    required this.radiusMeters,
    required this.freshnessTtlMinutes,
    required this.blockedReason,
  });

  factory EnpAnchorStatus.fromJson(
    Map<String, dynamic> json,
  ) => EnpAnchorStatus(
    captured: json['anchorCaptured'] == true,
    fresh: json['anchorFresh'] == true,
    capturedAt: DateTime.tryParse(json['anchorCapturedAt'] as String? ?? ''),
    radiusMeters: (json['radiusMeters'] as num?)?.toInt() ?? 0,
    freshnessTtlMinutes: (json['freshnessTtlMinutes'] as num?)?.toInt() ?? 0,
    blockedReason: json['blockedReason'] as String?,
  );

  final bool captured;
  final bool fresh;
  final DateTime? capturedAt;

  /// How close a signer must stand to the anchor. The server's value; never hard-coded.
  final int radiusMeters;
  final int freshnessTtlMinutes;

  /// `anchor_missing`, `anchor_stale`, `enp_liveness_missing`, `enp_location_missing`,
  /// `gps_accuracy_low`, or null.
  final String? blockedReason;

  /// `enpAnchorReady` on the web card: captured and still fresh.
  bool get ready => captured && fresh;
}

class EnpAnchorClient {
  EnpAnchorClient(this.dio);
  final Dio dio;

  static String get statusEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/presence/enp-anchor/status';
  static String get captureEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/presence/enp-anchor';

  static Map<String, dynamic> _map(Object? data) {
    if (data is! Map) throw const FormatException('Invalid anchor response');
    return Map<String, dynamic>.from(data);
  }

  /// `GET /sessions/presence/enp-anchor/status?appointmentId=…`.
  Future<EnpAnchorStatus> status(String appointmentId) async =>
      EnpAnchorStatus.fromJson(
        _map(
          (await dio.get<Object?>(
            statusEndpoint,
            queryParameters: {'appointmentId': appointmentId},
          )).data,
        ),
      );

  /// `POST /sessions/presence/enp-anchor`. Needs today's liveness and a recent allowed
  /// location verification for this appointment; only the assigned notary may call it.
  Future<EnpAnchorStatus> capture({
    required String appointmentId,
    required double latitude,
    required double longitude,
    double? accuracyMeters,
  }) async => EnpAnchorStatus.fromJson(
    _map(
      (await dio.post<Object?>(
        captureEndpoint,
        data: {
          'appointmentId': appointmentId,
          'latitude': latitude,
          'longitude': longitude,
          'accuracyMeters': ?accuracyMeters,
        },
      )).data,
    ),
  );
}

/// Why a capture did not happen. Each one maps to a different sentence.
enum EnpAnchorFailure {
  behindVpn,
  outside,
  permissionDenied,
  locationOff,
  locationUnavailable,
  accuracyLow,
  notVerified,
}

class EnpAnchorOutcome {
  const EnpAnchorOutcome.captured(
    EnpAnchorStatus this.status,
    this.accuracyMeters,
  ) : failure = null;
  const EnpAnchorOutcome.failed(EnpAnchorFailure this.failure)
    : status = null,
      accuracyMeters = null;

  final EnpAnchorStatus? status;
  final double? accuracyMeters;
  final EnpAnchorFailure? failure;
}

/// Verify the notary's position, then store it as the anchor.
///
/// **Deliberately thin and built on the lobby's pieces**, in the order the lobby uses them
/// (public address, VPN pre-check, GPS fix, `verifyLocation`): the server only accepts the
/// anchor after a recent allowed verification (`captureEnpAnchor`). When PAL-134 extracts
/// that sequence into a shared pipeline, this class's `capture` body is the one place to
/// swap it in.
class EnpAnchorPipeline {
  const EnpAnchorPipeline({
    required this.lobby,
    required this.location,
    required this.egress,
    required this.anchors,
  });

  final SessionLobbyClient lobby;
  final DeviceLocationProbe location;
  final PublicEgressProbe egress;
  final EnpAnchorClient anchors;

  Future<EnpAnchorOutcome> capture(String appointmentId) async {
    final address = await egress.publicIpv4();

    try {
      final vpn = await lobby.vpnCheck(publicIpv4: address);
      if (vpn.isBlocking) {
        return const EnpAnchorOutcome.failed(EnpAnchorFailure.behindVpn);
      }
    } on Object {
      // A pre-check that could not run has not said the notary is behind a VPN; the
      // verification below runs its own detection.
    }

    final found = await location.fix();
    final fix = found.fix;
    if (fix == null) {
      return EnpAnchorOutcome.failed(switch (found.failure!) {
        DeviceFixFailure.permissionDenied => EnpAnchorFailure.permissionDenied,
        DeviceFixFailure.servicesOff => EnpAnchorFailure.locationOff,
        DeviceFixFailure.unavailable ||
        DeviceFixFailure.timeout => EnpAnchorFailure.locationUnavailable,
      });
    }

    final LocationOutcome verdict;
    try {
      verdict = await lobby.verifyLocation(
        appointmentId: appointmentId,
        latitude: fix.latitude,
        longitude: fix.longitude,
        publicIpv4: address,
        accuracyMeters: fix.accuracyMeters,
      );
    } on Object {
      return const EnpAnchorOutcome.failed(EnpAnchorFailure.notVerified);
    }
    if (verdict.reason == 'gps_accuracy_low') {
      return const EnpAnchorOutcome.failed(EnpAnchorFailure.accuracyLow);
    }
    switch (verdict.verdict) {
      case LocationVerdict.allowed:
        break;
      case LocationVerdict.outside:
        return const EnpAnchorOutcome.failed(EnpAnchorFailure.outside);
      case LocationVerdict.behindVpn:
        return const EnpAnchorOutcome.failed(EnpAnchorFailure.behindVpn);
      case LocationVerdict.unknown:
        return const EnpAnchorOutcome.failed(EnpAnchorFailure.notVerified);
    }

    final status = await anchors.capture(
      appointmentId: appointmentId,
      latitude: fix.latitude,
      longitude: fix.longitude,
      accuracyMeters: fix.accuracyMeters,
    );
    return EnpAnchorOutcome.captured(status, fix.accuracyMeters);
  }
}
