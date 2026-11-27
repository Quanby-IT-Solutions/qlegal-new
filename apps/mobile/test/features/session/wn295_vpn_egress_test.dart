import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/public_egress_probe.dart';
import 'package:mobile/features/session/domain/public_ipv4.dart';

/// `WN-295` — the VPN check mobile was only running half of.
///
/// **Asked on a device:** "can we identify it if user is using vpn? just like on web?"
///
/// Mostly yes, and the half that was missing is the one that matters least often and
/// hardest to see. Detection is server-side on the client's IP (proxycheck.io + ip-api),
/// so a phone-wide VPN was already caught: every request including the API's goes through
/// the tunnel, and the server sees the exit address itself.
///
/// But the server runs a **second** detector. `resolveEffectiveClientIp` compares the
/// address it saw on the request against the one the client reports reaching the internet
/// from — `browserPublicIp` — and a disagreement is `vpn_detected`
/// (`VPN_IP_PATH_MISMATCH`). Web discovers its own address and sends it. Mobile sent
/// nothing, so `browserIp` was always null, `ipPathMismatch` was always false, and the
/// detector was dead on the phone.
///
/// It is the one that sees a **split-tunnel** VPN — configured to exclude our API host,
/// which is an ordinary setting in Android VPN clients. There the request arrives from the
/// user's real ISP address and no reputation lookup has anything to flag; only the
/// disagreement between the two paths shows it.
void main() {
  group('WN295-T01 — which address counts as this device\'s egress', () {
    test('a server-reflexive candidate gives up the public address', () {
      expect(
        publicIpv4In(
          'candidate:842163049 1 udp 1686052607 203.0.113.7 54321 typ srflx '
          'raddr 0.0.0.0 rport 0 generation 0',
        ),
        '203.0.113.7',
      );
    });

    test('a LAN address is not an egress address', () {
      // The false positive this file exists to avoid: read as the device's egress, a
      // phone's own wifi address disagrees with every server-side reading and accuses a
      // user with no VPN at all.
      for (final String host in <String>[
        '192.168.1.14',
        '10.0.0.8',
        '172.16.4.1',
        '172.31.255.255',
        '127.0.0.1',
        '169.254.10.1',
        // RFC 6598 carrier-grade NAT, which a Philippine mobile network hands out as a
        // matter of course.
        '100.64.0.1',
        '100.127.255.1',
        '0.0.0.0',
        '224.0.0.1',
        '255.255.255.255',
      ]) {
        expect(
          publicIpv4In('candidate:1 1 udp 2122260223 $host 51234 typ host'),
          isNull,
          reason: host,
        );
      }
    });

    test('an mDNS candidate hands out no address, and none is invented', () {
      // What a browser emits instead of the host address. Nothing to compare, so nothing
      // is sent.
      expect(
        publicIpv4In(
          'candidate:1 1 udp 2122260223 '
          '9b36eaac-bb2e-49bb-bb78-21c41c0d4f1f.local 51234 typ host',
        ),
        isNull,
      );
    });

    test('an address that could be read two ways is refused', () {
      // `010.1.1.1` is one address read as decimal and another read as octal. A value with
      // two readings has no place in a security comparison.
      expect(publicIpv4In('candidate x 010.1.1.1 y'), isNull);
      expect(publicIpv4In('candidate x 203.0.113.256 y'), isNull);
      expect(publicIpv4In('candidate x 203.0.113 y'), isNull);
      expect(publicIpv4In('candidate x 203.0.113.7.8 y'), isNull);
    });

    test('the public address is taken even when a LAN one comes first', () {
      expect(
        publicIpv4Among(<String>[
          'candidate:1 1 udp 2122260223 192.168.1.14 51234 typ host',
          'candidate:2 1 udp 1686052607 203.0.113.7 54321 typ srflx',
        ]),
        '203.0.113.7',
      );
      expect(
        publicIpv4Among(<String>[
          'candidate:1 1 udp 2122260223 192.168.1.14 51234 typ host',
        ]),
        isNull,
      );
    });
  });

  group('WN295-T02 — a probe with nowhere to ask says nothing', () {
    test('no configured STUN server means no claim either way', () async {
      // The shipped default. A build that has not been given a STUN host makes no network
      // call of any kind and sends no second opinion — the gate behaves exactly as it did
      // before this existed.
      final StunEgressProbe probe = StunEgressProbe(stunUrls: const <String>[]);
      expect(await probe.publicIpv4(), isNull);
    });

    test(
      'and the unavailable probe is the same answer, deliberately',
      () async {
        expect(await const UnavailableEgressProbe().publicIpv4(), isNull);
      },
    );
  });

  group('WN295-T03 — and what reaches the server', () {
    test('the egress address is sent on the pre-check', () async {
      final _Capture capture = _Capture();
      final HttpSessionJoinClient client = HttpSessionJoinClient(
        Dio()..httpClientAdapter = capture,
      );

      await client.vpnCheck(publicIpv4: '203.0.113.7');

      expect(capture.body!['browserPublicIp'], '203.0.113.7');
    });

    test('and on the verify, which is the answer that is kept', () async {
      final _Capture capture = _Capture();
      final HttpSessionJoinClient client = HttpSessionJoinClient(
        Dio()..httpClientAdapter = capture,
      );

      await client.verifyLocation(
        appointmentId: 'apt-1',
        latitude: 14.5995,
        longitude: 120.9842,
        publicIpv4: '203.0.113.7',
        accuracyMeters: 12,
      );

      expect(capture.body!['browserPublicIp'], '203.0.113.7');
      expect(capture.body!['appointmentId'], 'apt-1');
    });

    test('no address sends no field, rather than an empty one', () async {
      final _Capture capture = _Capture();
      final HttpSessionJoinClient client = HttpSessionJoinClient(
        Dio()..httpClientAdapter = capture,
      );

      await client.vpnCheck();
      expect(capture.body!.containsKey('browserPublicIp'), isFalse);

      await client.verifyLocation(
        appointmentId: 'apt-1',
        latitude: 14.5995,
        longitude: 120.9842,
      );
      expect(
        capture.body!.containsKey('browserPublicIp'),
        isFalse,
        reason:
            'the field is optional on the schema, and an absent second opinion is not '
            'the same as an empty one',
      );
    });

    test('the server saying vpn_detected still blocks, as it already did', () {
      // `WN-282` wired this; it is asserted here because the path-mismatch refusal
      // arrives under the same reason word, and a mapping that lost it would turn a
      // detected VPN into "we could not check".
      expect(
        LocationOutcome.fromJson(const <String, Object?>{
          'allowed': false,
          'reason': 'vpn_detected',
        }).verdict,
        LocationVerdict.behindVpn,
      );
    });
  });
}

class _Capture implements HttpClientAdapter {
  Map<String, Object?>? body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final Object? data = options.data;
    body = data is Map<String, Object?> ? data : <String, Object?>{};
    return ResponseBody.fromString(
      '{"checked":true,"isVpn":false,"allowed":true,"reason":"in_philippines"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
