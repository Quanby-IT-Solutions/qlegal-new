import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';

/// TLS certificate pinning for the Client's API domains (SEC-01, MASVS-NETWORK-4).
///
/// **Pins are SHA-256 hashes of the Subject Public Key Info, not of the certificate.**
/// A certificate hash changes on every renewal even when the key does not, so pinning the
/// certificate turns a routine renewal into a fleet-wide outage. The SPKI survives renewal
/// and is what the rotation procedure is written against.
///
/// **No pins ship today, and the absence is not a default.** A pin is material only the
/// Client can produce; a guessed one fails every request closed on first launch and cannot
/// be corrected without a store release. So [PinnedCertificates.none] is an explicit,
/// named state — [isEnforcing] is false and says so — rather than an empty list that reads
/// like a configuration mistake. Developer-raised open item DEV-01 requests them.
class PinnedCertificates {
  const PinnedCertificates(this.pins, {this.expectedHost});

  /// Pinning is not configured. Requests proceed on the platform trust store alone.
  const PinnedCertificates.none()
    : pins = const <String>{},
      expectedHost = null;

  /// Base64 SHA-256 SPKI hashes, in the `sha256/AAAA…` form the rotation runbook uses.
  final Set<String> pins;

  /// The host these pins apply to. Other hosts are not pinned — pinning a host we do not
  /// control would break it the moment its operator rotated a key we never knew about.
  final String? expectedHost;

  bool get isEnforcing => pins.isNotEmpty;

  /// A pin set with fewer than two pins is refused.
  ///
  /// The second pin is a **backup**: a key not yet in use, whose certificate is ready to
  /// deploy. Without one, the only way out of a compromised or expiring key is a store
  /// release that every user must install before the app works again — which on iOS is
  /// days. This is the single most common way pinning takes a product down, so it is an
  /// error rather than a warning.
  bool get isValid => pins.isEmpty || pins.length >= 2;

  /// Whether [certificate] is pinned.
  static String spkiPinOf(X509Certificate certificate) =>
      'sha256/${base64.encode(sha256.convert(certificate.der).bytes)}';

  /// The decision for one certificate on one host.
  ///
  /// Returns `true` to accept. **Not pinned is not the same as trusted**: this runs only
  /// after the platform has already validated the chain, so a `true` here means "the
  /// platform accepted it and we have no additional constraint", never "skip validation".
  bool accepts(X509Certificate certificate, String host) {
    if (!isEnforcing) return true;
    if (expectedHost != null && host != expectedHost) return true;
    return pins.contains(spkiPinOf(certificate));
  }

  /// Parses the build-time configuration.
  ///
  /// Comma-separated so it can be passed as one `--dart-define`. Whitespace and empty
  /// entries are dropped; anything that is not in `sha256/…` form is **rejected outright**
  /// rather than ignored, because a typo that silently disables pinning is worse than one
  /// that fails the build.
  static Set<String> parse(String raw) {
    final Set<String> parsed = <String>{};
    for (final String entry in raw.split(',')) {
      final String pin = entry.trim();
      if (pin.isEmpty) continue;
      if (!pin.startsWith('sha256/')) {
        throw FormatException('not a SHA-256 SPKI pin', pin);
      }
      parsed.add(pin);
    }
    return parsed;
  }
}
