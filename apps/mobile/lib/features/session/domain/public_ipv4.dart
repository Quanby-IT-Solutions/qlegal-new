/// Reading a public egress address out of an ICE candidate (`WN-295`).
///
/// **The decision worth guarding, kept away from the WebRTC call.** A candidate line names
/// the host's own LAN address as often as its public one, and treating a `192.168.x.x` as
/// the device's egress would make the server's path-mismatch check fire on every phone on
/// wifi — a VPN accusation against a user who has none. Pure, so the ranges can be
/// exercised rather than reasoned about.
library;

/// The address in an ICE candidate line, when it is a routable public IPv4.
///
/// Returns null for a LAN address, a loopback, a link-local, a carrier-grade NAT address,
/// an mDNS-obfuscated candidate (`…​.local`, which is what a browser hands out instead of
/// the host address) and anything that is not an IPv4 dotted quad at all.
///
/// IPv4 only, deliberately. The server compares against what it saw on the request and
/// normalises to IPv4 (`normalizeIpv4`); handing it a v6 address would produce a mismatch
/// between two addresses of the same device, which is the false positive this whole file
/// exists to avoid.
String? publicIpv4In(String candidate) {
  // `candidate:842163049 1 udp 1686052607 203.0.113.7 54321 typ srflx raddr …`
  for (final String part in candidate.split(RegExp(r'\s+'))) {
    final String? address = _publicIpv4(part);
    if (address != null) return address;
  }
  return null;
}

/// The first public address among [candidates], or null when there is none.
String? publicIpv4Among(Iterable<String> candidates) {
  for (final String candidate in candidates) {
    final String? address = publicIpv4In(candidate);
    if (address != null) return address;
  }
  return null;
}

String? _publicIpv4(String value) {
  final List<String> octets = value.split('.');
  if (octets.length != 4) return null;
  final List<int> parts = <int>[];
  for (final String octet in octets) {
    // A leading zero is not a decimal octet — `010.1.1.1` is a different address to
    // whoever parses it as octal, and a value that can be read two ways has no place in
    // a security comparison.
    if (octet.isEmpty || octet.length > 3) return null;
    if (octet.length > 1 && octet.startsWith('0')) return null;
    final int? parsed = int.tryParse(octet);
    if (parsed == null || parsed < 0 || parsed > 255) return null;
    parts.add(parsed);
  }
  return _isPublic(parts) ? parts.join('.') : null;
}

/// Whether this address is one the public internet would route back to us.
///
/// The ranges are the ones a phone actually produces: the three private blocks behind
/// every home router and every mobile carrier NAT, loopback, link-local, and the
/// carrier-grade NAT block — which a Philippine mobile network hands out routinely, and
/// which is emphatically not this device's egress address.
bool _isPublic(List<int> parts) {
  final int a = parts[0];
  final int b = parts[1];
  if (a == 0 || a == 10 || a == 127) return false;
  if (a == 172 && b >= 16 && b <= 31) return false;
  if (a == 192 && b == 168) return false;
  // 169.254/16 link-local, and 100.64/10 carrier-grade NAT (RFC 6598).
  if (a == 169 && b == 254) return false;
  if (a == 100 && b >= 64 && b <= 127) return false;
  // 192.0.2/24, 198.51.100/24 and 203.0.113/24 are documentation ranges, and are left
  // alone on purpose: the test fixtures use them, and a device will never see one.
  //
  // Multicast and reserved. Nothing above 223 is a unicast host address.
  if (a >= 224) return false;
  return true;
}
