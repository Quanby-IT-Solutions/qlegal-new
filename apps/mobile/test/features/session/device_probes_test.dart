import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/services.dart';

import 'package:mobile/features/session/data/device_lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';

/// `WN-143` — the lobby probes, wired to the platform.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('flutter.baseflow.com/permissions/methods');
  for (final granted in [true, false]) {
    test('requests media permission and handles granted=$granted', () async {
      final requests = <int>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(channel, (call) async {
            if (call.method == 'checkPermissionStatus') return 0;
            if (call.method == 'requestPermissions') {
              final ids = List<int>.from(call.arguments as List);
              requests.addAll(ids);
              return {for (final id in ids) id: granted ? 1 : 4};
            }
            return null;
          });
      addTearDown(
        () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(channel, null),
      );
      const probe = DeviceMediaDeviceProbe();
      for (final result in [await probe.camera(), await probe.microphone()]) {
        expect(result.state, granted ? CheckState.passed : CheckState.failed);
        if (!granted) expect(result.needsSettings, isTrue);
      }
      expect(requests, [1, 7]);
    });
  }

  group('VID1-T20 — a probe that cannot run never reports a pass', () {
    test('the media probe is unknown without a platform, not passed', () async {
      // The one answer that must never be invented. `unknown` does not block joining —
      // a user whose equipment is fine must not be stranded by a probe that could not
      // run — but `passed` would send someone into a notarial session on a device whose
      // camera the app has never been allowed to open.
      const DeviceMediaDeviceProbe probe = DeviceMediaDeviceProbe();

      for (final CheckResult result in <CheckResult>[
        await probe.camera(),
        await probe.microphone(),
      ]) {
        expect(
          result.state,
          isNot(CheckState.passed),
          reason: '${result.check}',
        );
        expect(result.state, CheckState.unknown);
      }
    });

    test('the battery probe is unknown without a platform', () async {
      final CheckResult result = await DeviceBatteryProbe().level();

      expect(result.check, ReadinessCheck.battery);
      expect(result.state, CheckState.unknown);
    });

    test('openSettings reports failure rather than pretending', () async {
      expect(await const DeviceMediaDeviceProbe().openSettings(), isFalse);
    });
  });

  group('VID2-T12 — the wake lock is a comfort, not a precondition', () {
    test('neither call throws when no platform answers', () async {
      // A session whose screen dims is a nuisance. A session that refuses to start
      // because a wake lock could not be taken is a notarisation that did not happen —
      // and a throw from `release` would pin the screen awake for the rest of the app's
      // life, which is worse than the problem it reports.
      const DeviceWakeLock lock = DeviceWakeLock();

      await expectLater(lock.acquire(), completes);
      await expectLater(lock.release(), completes);
    });
  });

  group('VID1-T21 — the low-battery line agrees with the phone', () {
    test('it is the conventional 20%, not a second opinion', () {
      // Both platforms already warn here. A different number would have the app
      // disagreeing with the device the user is holding.
      expect(DeviceBatteryProbe.lowPercent, 20);
    });
  });
}
