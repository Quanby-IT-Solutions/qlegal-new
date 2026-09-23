import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/security/certificate_pinning.dart';
import 'package:mobile/core/security/device_integrity.dart';
import 'package:mobile/core/security/log_redaction.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/security/retention.dart';
import 'package:mobile/core/security/screen_capture.dart';

/// HRD-1 — SEC-01..06, SEC-11, SEC-14, AC-N-04.
void main() {
  group('HRD1-T01 — TLS pinning (SEC-01, MASVS-NETWORK-4)', () {
    test('unconfigured is a named state, not an empty list', () {
      const PinnedCertificates none = PinnedCertificates.none();
      expect(none.isEnforcing, isFalse);
      expect(
        none.isValid,
        isTrue,
        reason:
            'shipping without pins is a decision (open item #21), not a broken config',
      );
    });

    test(
      'a single pin is refused, because rotation would need a store release',
      () {
        const PinnedCertificates one = PinnedCertificates(<String>{
          'sha256/AAAA',
        });
        expect(
          one.isValid,
          isFalse,
          reason:
              'the backup pin is the only way out of a compromised key that does not '
              'require every user to install an update first',
        );
        expect(
          const PinnedCertificates(<String>{
            'sha256/AAAA',
            'sha256/BBBB',
          }).isValid,
          isTrue,
        );
      },
    );

    test('parsing rejects a malformed pin rather than dropping it', () {
      expect(PinnedCertificates.parse('sha256/AAAA, sha256/BBBB'), <String>{
        'sha256/AAAA',
        'sha256/BBBB',
      });
      expect(PinnedCertificates.parse('  '), isEmpty);
      expect(
        () => PinnedCertificates.parse('sha256/AAAA,oops'),
        throwsFormatException,
        reason:
            'a typo that silently disables pinning is worse than one that fails loudly',
      );
    });

    test('pins apply to their own host and to no other', () {
      final _FakeCert cert = _FakeCert(<int>[1, 2, 3]);
      final PinnedCertificates pinned = PinnedCertificates(<String>{
        PinnedCertificates.spkiPinOf(cert),
        'sha256/BACKUP',
      }, expectedHost: 'qlegal.ph');

      expect(pinned.accepts(cert, 'qlegal.ph'), isTrue);
      expect(
        pinned.accepts(_FakeCert(<int>[9, 9, 9]), 'qlegal.ph'),
        isFalse,
        reason:
            'a different key on our own host is the case pinning exists for',
      );
      expect(
        pinned.accepts(_FakeCert(<int>[9, 9, 9]), 'maps.example.com'),
        isTrue,
        reason:
            'pinning a host we do not control breaks it the moment its operator rotates a '
            'key we never knew about',
      );
    });

    test('a pin is over the key, not the certificate', () {
      // Same key, renewed certificate — the pin must not move.
      final _FakeCert renewed = _FakeCert(<int>[1, 2, 3]);
      expect(
        PinnedCertificates.spkiPinOf(renewed),
        PinnedCertificates.spkiPinOf(_FakeCert(<int>[1, 2, 3])),
      );
      expect(PinnedCertificates.spkiPinOf(renewed), startsWith('sha256/'));
    });
  });

  group('HRD1-T02 — nothing sensitive reaches a log (SEC-03)', () {
    test('an email address is removed however it is labelled', () {
      for (final String line in <String>[
        'user=maria.santos@example.com',
        'sending to maria.santos@example.com now',
        '{"contact":"maria.santos@example.com"}',
      ]) {
        expect(LogRedaction.apply(line), isNot(contains('maria.santos')));
        expect(LogRedaction.containsSensitive(line), isTrue, reason: line);
      }
    });

    test('a bearer token and a set-cookie are removed', () {
      expect(
        LogRedaction.apply(
          'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc.def',
        ),
        isNot(contains('eyJhbGciOiJIUzI1NiJ9')),
      );
      expect(
        LogRedaction.apply('set-cookie: session=abcdefghijklmnop1234'),
        isNot(contains('abcdefghijklmnop1234')),
      );
    });

    test('an ID photo arriving as a data URI is removed whole', () {
      const String line =
          'capture: data:image/jpeg;base64,AAAABBBBCCCCDDDDEEEEFFFF';
      final String redacted = LogRedaction.apply(line);
      expect(redacted, isNot(contains('AAAABBBB')));
      expect(
        redacted,
        isNot(contains('base64')),
        reason: 'half a photo in a log is still a photo',
      );
    });

    test('a phone number is removed', () {
      expect(
        LogRedaction.apply('called +63 917 123 4567'),
        isNot(contains('917')),
      );
    });

    test("ordinary diagnostics survive, or the redactor would not be used", () {
      for (final String benign in <String>[
        'step_viewed onboarding identity_verification',
        'QL40 connection lost, retrying',
        'resume: identityIntro via server',
      ]) {
        expect(LogRedaction.apply(benign), benign, reason: benign);
        expect(LogRedaction.containsSensitive(benign), isFalse, reason: benign);
      }
    });
  });

  group('HRD1-T03 — the screenshot matrix, gaps included (SEC-06)', () {
    test('it covers what SEC-06 names and nothing else', () {
      expect(
        ScreenCaptureMatrix.surfaces.map((ProtectedSurface s) => s.id),
        containsAll(<String>[
          'id_capture',
          'liveness',
          'document_preview',
          'notarial_session',
        ]),
      );
      expect(
        ScreenCaptureMatrix.forId('welcome'),
        isNull,
        reason:
            'blanket protection stops a senior user screenshotting an instruction to send '
            'to the relative helping them — for them the screenshot is the help channel',
      );
    });

    test(
      'every surface carries a rationale, because the matrix is an audit artefact',
      () {
        for (final ProtectedSurface surface in ScreenCaptureMatrix.surfaces) {
          expect(surface.rationale, isNotEmpty, reason: surface.id);
          expect(surface.screens, isNotEmpty, reason: surface.id);
        }
      },
    );

    test('the iOS gap is stated rather than papered over', () {
      expect(
        ScreenCaptureMatrix.gaps,
        hasLength(ScreenCaptureMatrix.surfaces.length),
        reason:
            'iOS cannot block a screenshot at all; a matrix that claimed otherwise would '
            'be the document a reviewer relies on, and it would be wrong',
      );
      for (final ProtectedSurface surface in ScreenCaptureMatrix.surfaces) {
        expect(surface.android, ScreenCaptureProtection.blocked);
        // `none`, not `obscuredInBackgroundOnly`: nothing draws the app-switcher cover
        // that value promises, so claiming it understated the gap (PAL-25 F2). This
        // assertion is what pinned the false value in place — it asserted the enum, and
        // the enum was never read by anything that could make it true.
        expect(surface.ios, ScreenCaptureProtection.none, reason: surface.id);
      }
    });

    test('a development host claims no protection', () {
      expect(
        ScreenCaptureMatrix.effectiveFor(
          ScreenCaptureMatrix.surfaces.first,
          platform: TargetPlatform.macOS,
        ),
        ScreenCaptureProtection.none,
        reason:
            'a desktop debug run must not look compliant when nothing enforces',
      );
    });
  });

  group('HRD1-T04 — the wrapper sets and clears the flag (SEC-06)', () {
    late List<MethodCall> calls;
    late MethodChannel channel;

    setUp(() {
      calls = <MethodCall>[];
      channel = const MethodChannel('test/screen_capture');
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (MethodCall call) async {
            calls.add(call);
            return null;
          });
      // `const MethodChannel('test/screen_capture')` is canonicalised, so every test in
      // this file that names it gets the SAME object — and the count this fix adds is
      // keyed on that identity. Without this, an earlier test's surfaces that were not
      // fully disposed would leave a stale count for the next one to inherit.
      QProtectedSurface.resetSecureCountsForTesting();
    });

    testWidgets('protected on mount, released on dispose', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: QProtectedSurface(
            surfaceId: 'id_capture',
            channel: channel,
            platformOverride: TargetPlatform.android,
            child: const Text('capture'),
          ),
        ),
      );
      await tester.pump();
      expect(calls.single.arguments, <String, bool>{'secure': true});

      await tester.pumpWidget(const MaterialApp(home: Text('elsewhere')));
      await tester.pump();
      expect(
        calls.last.arguments,
        <String, bool>{'secure': false},
        reason:
            'left on, the next screen inherits it and the user cannot screenshot a help '
            'article — a support call nobody can diagnose',
      );
    });

    testWidgets('on iOS it claims nothing, because it can enforce nothing', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: QProtectedSurface(
            surfaceId: 'id_capture',
            channel: channel,
            platformOverride: TargetPlatform.iOS,
            child: const Text('capture'),
          ),
        ),
      );
      await tester.pump();
      expect(calls, isEmpty);
    });
  });

  group('HRD1-T04b — protection is reference-counted, not per-instance '
      '(PLAT-1 fix 1, QA-PLAT-1 AC1)', () {
    late List<MethodCall> calls;
    late MethodChannel channel;

    setUp(() {
      calls = <MethodCall>[];
      channel = const MethodChannel('test/screen_capture');
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (MethodCall call) async {
            calls.add(call);
            return null;
          });
      QProtectedSurface.resetSecureCountsForTesting();
    });

    testWidgets(
      'A mounted, B mounted, A disposed leaves it secure; B disposed releases it',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          MaterialApp(
            home: Column(
              children: <Widget>[
                QProtectedSurface(
                  key: const ValueKey<String>('a'),
                  surfaceId: 'id_capture',
                  channel: channel,
                  platformOverride: TargetPlatform.android,
                  child: const Text('A'),
                ),
                QProtectedSurface(
                  key: const ValueKey<String>('b'),
                  surfaceId: 'liveness',
                  channel: channel,
                  platformOverride: TargetPlatform.android,
                  child: const Text('B'),
                ),
              ],
            ),
          ),
        );
        await tester.pump();
        expect(
          calls.single.arguments,
          <String, bool>{'secure': true},
          reason: 'the first of the two to mount is the one that acquires it',
        );

        // A disposed. B (same key, same element) survives the rebuild.
        await tester.pumpWidget(
          MaterialApp(
            home: Column(
              children: <Widget>[
                QProtectedSurface(
                  key: const ValueKey<String>('b'),
                  surfaceId: 'liveness',
                  channel: channel,
                  platformOverride: TargetPlatform.android,
                  child: const Text('B'),
                ),
              ],
            ),
          ),
        );
        await tester.pump();
        expect(
          calls,
          hasLength(1),
          reason:
              'B is still mounted, so A disposing must not tell the host to release — '
              'the old per-instance version did exactly this and left the window open',
        );

        // B disposed too. Now the count is genuinely zero.
        await tester.pumpWidget(const MaterialApp(home: Text('elsewhere')));
        await tester.pump();
        expect(calls, hasLength(2));
        expect(calls.last.arguments, <String, bool>{'secure': false});
      },
    );

    testWidgets(
      'sheet 2 opens as sheet 1 closes in one frame: the session is never left open',
      (WidgetTester tester) async {
        bool sheet1 = true;
        bool sheet2 = false;

        await tester.pumpWidget(
          MaterialApp(
            home: StatefulBuilder(
              builder: (BuildContext context, StateSetter setState) => Scaffold(
                body: Column(
                  children: <Widget>[
                    QProtectedSurface(
                      key: const ValueKey<String>('session'),
                      surfaceId: 'notarial_session',
                      channel: channel,
                      platformOverride: TargetPlatform.android,
                      child: TextButton(
                        onPressed: () => setState(() {
                          sheet1 = false;
                          sheet2 = true;
                        }),
                        child: const Text('Sign now'),
                      ),
                    ),
                    if (sheet1)
                      QProtectedSurface(
                        key: const ValueKey<String>('sheet1'),
                        surfaceId: 'document_preview',
                        channel: channel,
                        platformOverride: TargetPlatform.android,
                        child: const Text('Before you sign'),
                      ),
                    if (sheet2)
                      QProtectedSurface(
                        key: const ValueKey<String>('sheet2'),
                        surfaceId: 'document_preview',
                        channel: channel,
                        platformOverride: TargetPlatform.android,
                        child: const Text('DocOnChain signing'),
                      ),
                  ],
                ),
              ),
            ),
          ),
        );
        await tester.pump();
        expect(calls, hasLength(1));
        expect(calls.single.arguments, <String, bool>{'secure': true});

        // The exact production race: sheet 1's dispose and sheet 2's init happen inside
        // the same setState/rebuild that "Sign now" triggers.
        await tester.tap(find.text('Sign now'));
        await tester.pump();

        expect(
          calls,
          hasLength(1),
          reason:
              'the session and sheet 2 both still hold the flag between them, so '
              'nothing should have told the host to release it — this is the exact '
              'QA-PLAT-1 AC1 sequence, where the old code released and re-acquired in '
              'the wrong order and left the window unprotected between the two calls',
        );
      },
    );
  });

  group('HRD1-T05 — the root policy is the Client\'s (SEC-11, open item #15)', () {
    test(
      'the shipped probe reports unknown, never a verdict it has not earned',
      () async {
        const DeviceIntegrityProbe probe = UnavailableDeviceIntegrityProbe();
        expect(await probe.check(), DeviceIntegrity.unknown);
      },
    );

    test('an undecided policy never blocks anyone', () {
      const DeviceIntegrityPolicy undecided = DeviceIntegrityPolicy(null);
      expect(undecided.isDecided, isFalse);
      for (final DeviceIntegrity integrity in DeviceIntegrity.values) {
        expect(undecided.blocks(integrity), isFalse, reason: integrity.name);
        expect(undecided.warns(integrity), isFalse, reason: integrity.name);
        expect(undecided.records(integrity), isFalse, reason: integrity.name);
      }
    });

    test(
      'each of the three policies does its own thing, and only to a compromised device',
      () {
        const DeviceIntegrityPolicy block = DeviceIntegrityPolicy(
          RootPolicy.block,
        );
        expect(block.blocks(DeviceIntegrity.compromised), isTrue);
        expect(
          block.records(DeviceIntegrity.compromised),
          isTrue,
          reason: 'a lockout with no record is an unexplainable support call',
        );
        expect(
          block.blocks(DeviceIntegrity.unknown),
          isFalse,
          reason:
              'a check that could not run must not lock out a user whose only fault is a '
              'platform the checker does not know',
        );

        expect(
          const DeviceIntegrityPolicy(
            RootPolicy.warn,
          ).warns(DeviceIntegrity.compromised),
          isTrue,
        );
        expect(
          const DeviceIntegrityPolicy(
            RootPolicy.allowWithLogging,
          ).blocks(DeviceIntegrity.compromised),
          isFalse,
        );
      },
    );
  });

  group(
    'HRD1-T06 — retention is a mechanism without a number (SEC-05, open item #14)',
    () {
      test('undecided expires nothing, and says it is undecided', () {
        const RetentionPolicy undecided = RetentionPolicy.undecided();
        expect(undecided.isDecided, isFalse);
        expect(
          undecided.hasExpired(DateTime.utc(2020), now: DateTime.utc(2026)),
          isFalse,
          reason:
              'a number here would be the Developer setting the Client\'s data-retention '
              'policy; sign-out already purges everything unconditionally',
        );
      });

      test('a decided limit expires on schedule', () {
        final RetentionPolicy policy = RetentionPolicy.of(
          const Duration(days: 30),
        );
        expect(
          policy.hasExpired(
            DateTime.utc(2026, 7),
            now: DateTime.utc(2026, 8, 15),
          ),
          isTrue,
        );
        expect(
          policy.hasExpired(
            DateTime.utc(2026, 8, 10),
            now: DateTime.utc(2026, 8, 15),
          ),
          isFalse,
        );
      });

      test('a limit at or below zero is refused', () {
        expect(() => RetentionPolicy.of(Duration.zero), throwsArgumentError);
        expect(
          () => RetentionPolicy.of(const Duration(days: -1)),
          throwsArgumentError,
          reason:
              'it would delete an artefact in the same breath as writing it',
        );
      });
    },
  );
}

/// A certificate whose DER is whatever the test says. Only [X509Certificate.der] is read.
class _FakeCert implements X509Certificate {
  _FakeCert(List<int> der) : der = Uint8List.fromList(der);

  @override
  final Uint8List der;

  @override
  Uint8List get sha1 => Uint8List(0);
  @override
  String get pem => '';
  @override
  String get subject => '';
  @override
  String get issuer => '';
  @override
  DateTime get startValidity => DateTime.utc(2026);
  @override
  DateTime get endValidity => DateTime.utc(2027);
}
