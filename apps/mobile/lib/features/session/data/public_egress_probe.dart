import 'dart:async';

import 'package:flutter_webrtc/flutter_webrtc.dart' as rtc;

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/session/domain/public_ipv4.dart';

/// This device's public egress address, for the server's path-mismatch check (`WN-295`).
///
/// **Web's second VPN detector, which mobile was not wired to.** The server compares the
/// IP it saw on the request against the one the client reports reaching the internet from,
/// and calls a disagreement `vpn_detected` — `VPN_IP_PATH_MISMATCH`. Web discovers its own
/// address and sends it as `browserPublicIp`; mobile sent nothing, so `browserIp` was
/// always null, the mismatch could never be found, and that detector was dead on the
/// phone.
///
/// It is the detector that matters for a **split-tunnel** VPN — one configured to exclude
/// our API host, which is a normal setting in Android VPN clients ("Apps that use the
/// VPN"). A phone-wide VPN is already caught, because the server sees the tunnel's exit
/// address itself; a per-app one is invisible to that check and visible to this one.
abstract interface class PublicEgressProbe {
  /// This device's public IPv4, or null when it could not be established.
  ///
  /// **Null is not an answer about VPNs.** A probe that could not run has found no
  /// mismatch and must not be reported as one — the server treats an absent
  /// `browserPublicIp` as "no second opinion", which is exactly right.
  Future<String?> publicIpv4();
}

/// A STUN binding against the configured server.
///
/// **No new third party, and no vendor baked into a security gate.** Web reaches
/// `api64.ipify.org` with Google's STUN behind it; both are third parties learning a
/// user's address from a legal-services app, and neither is pinned (SEC-01 covers the API
/// host only). So the server is build configuration — [AppConfig.stunUrls] — and with
/// nothing configured this probe answers null and the app behaves exactly as it does
/// today. Point it at the deployment's own LiveKit/coturn host and the detector turns on
/// with no third party involved at all.
class StunEgressProbe implements PublicEgressProbe {
  StunEgressProbe({List<String>? stunUrls, this.timeout = _timeout})
    : stunUrls = stunUrls ?? AppConfig.stunUrls;

  /// `stun:host:3478` entries. Empty disables the probe.
  final List<String> stunUrls;

  /// How long to gather candidates for.
  ///
  /// Short on purpose: this runs in front of a user waiting at the lobby, before the GPS
  /// fix, and a device-check screen that stalls for a VPN opinion is worse than one that
  /// goes without it.
  final Duration timeout;

  static const Duration _timeout = Duration(seconds: 3);

  @override
  Future<String?> publicIpv4() async {
    if (stunUrls.isEmpty) return null;

    rtc.RTCPeerConnection? connection;
    final Completer<String?> found = Completer<String?>();
    Timer? deadline;
    try {
      connection = await rtc.createPeerConnection(<String, Object?>{
        'iceServers': <Map<String, Object?>>[
          <String, Object?>{'urls': stunUrls},
        ],
        // Nothing is ever sent over this connection. It exists to make the platform
        // perform one STUN binding and tell us what came back.
        'iceCandidatePoolSize': 0,
      });

      connection.onIceCandidate = (rtc.RTCIceCandidate candidate) {
        if (found.isCompleted) return;
        final String? line = candidate.candidate;
        if (line == null) return;
        final String? address = publicIpv4In(line);
        if (address != null) found.complete(address);
      };

      // A data channel rather than a track: gathering needs something to negotiate, and
      // asking for a microphone here would put a permission prompt in front of a check
      // the user did not ask for.
      await connection.createDataChannel(
        'egress',
        rtc.RTCDataChannelInit()..negotiated = false,
      );
      final rtc.RTCSessionDescription offer = await connection.createOffer();
      await connection.setLocalDescription(offer);

      deadline = Timer(timeout, () {
        if (!found.isCompleted) found.complete(null);
      });
      return await found.future;
    } on Object catch (error) {
      // Null, never a guess. The gate is the server's; this only ever adds a second
      // opinion, and a failed probe has no opinion to add.
      QDiagnostics.debugPrint('[location] egress probe could not run: $error');
      return null;
    } finally {
      deadline?.cancel();
      if (connection != null) {
        try {
          await connection.close();
          await connection.dispose();
        } on Object catch (error) {
          QDiagnostics.debugPrint(
            '[location] egress probe would not close: $error',
          );
        }
      }
    }
  }
}

/// Used where no probe can run — the suite, and any build with no STUN server configured.
class UnavailableEgressProbe implements PublicEgressProbe {
  const UnavailableEgressProbe();

  @override
  Future<String?> publicIpv4() async => null;
}
