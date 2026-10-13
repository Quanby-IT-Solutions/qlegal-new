import 'package:flutter/foundation.dart';

/// The longest payload read as a link. Two UUIDs and a host fit well inside it; the
/// document reader's 200 would sit too close to a real signing link.
const int kMaxSigningScanLength = 400;

/// Which signing page a scanned link points at.
enum SigningScanKind {
  /// `…/appointments/{id}/ien-sign`, an in-person signing.
  inPerson,

  /// `…/appointments/{id}/enb-sign`, a notarial book entry signing.
  book,
}

/// A notary's signing QR, read.
@immutable
class SigningScan {
  const SigningScan({
    required this.appointmentId,
    required this.kind,
    this.documentFileId,
    this.role,
  });

  final String appointmentId;
  final SigningScanKind kind;
  final String? documentFileId;
  final String? role;
}

/// What reading a payload produced.
sealed class SigningScanResult {
  const SigningScanResult();
}

/// Not a signing link at all. The scanner carries on with the other readers.
final class SigningScanNone extends SigningScanResult {
  const SigningScanNone();
}

/// Shaped like a signing link but not ours: another host, or an unreadable id.
///
/// **Its own result so it is refused, not passed on.** The document reader takes the last
/// path segment of any link for a vault code, which would turn `ien-sign` into a
/// verification request.
final class SigningScanRefused extends SigningScanResult {
  const SigningScanRefused();
}

final class SigningScanAccepted extends SigningScanResult {
  const SigningScanAccepted(this.scan);

  final SigningScan scan;
}

/// Reads a scanned payload as a notary's signing link (IEN-5, PAL-137).
///
/// Paths are the ones the server builds: `…/appointments/{id}/ien-sign?documentFileId=…&role=…`
/// (`IenAttestationService.buildIenSignPageUrl`, see `appointmentLinkFrom`) and
/// `…/appointments/{id}/enb-sign`. **The host must be this app's own web host**, taken from
/// [apiBase]: the same host, or a sibling under the same parent domain (`api.x.ph` and
/// `x.ph`). A QR from anywhere else is refused, because a code that opens a sign page is
/// the kind a stranger can print.
SigningScanResult signingScanFrom(String? payload, {required Uri apiBase}) {
  final String raw = (payload ?? '').trim();
  if (raw.isEmpty || raw.length > kMaxSigningScanLength) {
    return const SigningScanNone();
  }
  final Uri? uri = Uri.tryParse(raw);
  if (uri == null || (uri.scheme != 'http' && uri.scheme != 'https')) {
    return const SigningScanNone();
  }

  final List<String> parts = uri.pathSegments
      .where((String s) => s.trim().isNotEmpty)
      .toList();
  final int at = parts.indexOf('appointments');
  if (at < 0 || at + 2 >= parts.length) return const SigningScanNone();
  final SigningScanKind? kind = switch (parts[at + 2]) {
    'ien-sign' => SigningScanKind.inPerson,
    'enb-sign' => SigningScanKind.book,
    _ => null,
  };
  if (kind == null) return const SigningScanNone();

  final String id = parts[at + 1].trim();
  if (id.isEmpty || !ownsHost(uri.host, apiBase.host)) {
    return const SigningScanRefused();
  }
  String? query(String key) {
    final String value = (uri.queryParameters[key] ?? '').trim();
    return value.isEmpty ? null : value;
  }

  return SigningScanAccepted(
    SigningScan(
      appointmentId: id,
      kind: kind,
      documentFileId: query('documentFileId'),
      role: query('role'),
    ),
  );
}

/// Whether [host] is [ownHost] or shares its parent domain (the last two labels).
///
/// Exact for an IP or a single label (`localhost`, `10.0.2.2`), where there is no parent.
@visibleForTesting
bool ownsHost(String host, String ownHost) {
  final String a = host.toLowerCase();
  final String b = ownHost.toLowerCase();
  if (a.isEmpty || b.isEmpty) return false;
  if (a == b) return true;
  final bool isIp = RegExp(r'^[0-9.]+$').hasMatch(b) || b.contains(':');
  final List<String> bl = b.split('.');
  if (isIp || bl.length < 2) return false;
  // `x.com.ph` has the parent `com.ph`, which is every business in the country: keep a
  // third label when the second-level one is a generic registry label.
  const Set<String> registry = <String>{
    'com',
    'co',
    'org',
    'net',
    'gov',
    'edu',
  };
  final int keep =
      bl.length >= 3 &&
          bl.last.length == 2 &&
          registry.contains(bl[bl.length - 2])
      ? 3
      : 2;
  final String parent = bl.sublist(bl.length - keep).join('.');
  return a == parent || a.endsWith('.$parent');
}
