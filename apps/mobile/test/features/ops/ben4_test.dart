import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/ops/data/remote_config_client.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';

/// BEN-4 — NFR-REL-02, AC-F-03.
void main() {
  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — published publicly, per platform.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('BEN4-T01 — the floor arrives on the public reply', () {
    test('it rides the maintenance status, which needs no session', () {
      // A user on a build below the minimum cannot authenticate to find out they are
      // below it, so this cannot live behind a session.
      expect(
        HttpRemoteConfigClient.maintenanceEndpoint,
        endsWith('/maintenance/status'),
      );
    });

    test('each platform reads its own floor', () async {
      // The two ship separately: an iOS review that takes a week must not force an
      // Android build off the store, and one shared number would make every release the
      // slower platform's release.
      const Map<String, Object?> body = <String, Object?>{
        'enabled': false,
        'message': null,
        'minimumIosVersion': '2.0.0',
        'minimumAndroidVersion': '1.5.0',
      };
      expect(
        HttpRemoteConfigClient.minimumVersionFor(body, isIos: true),
        '2.0.0',
      );
      expect(
        HttpRemoteConfigClient.minimumVersionFor(body, isIos: false),
        '1.5.0',
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — below is forced, at or above is none.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('BEN4-T02 — the comparison', () {
    const OperationalState floor = OperationalState(minimumVersion: '1.4.0');

    test('below the floor is forced', () {
      expect(floor.requirementFor('1.3.9'), UpdateRequirement.forced);
      expect(floor.requirementFor('0.9.0'), UpdateRequirement.forced);
      expect(floor.requirementFor('1.3'), UpdateRequirement.forced);
    });

    test('a shorter version is padded, not penalised', () {
      // `1.4` and `1.4.0` are the same version. Treating the shorter one as older would
      // lock out every build whose version happens to end in a zero.
      expect(floor.requirementFor('1.4'), UpdateRequirement.none);
    });

    test('at or above the floor runs', () {
      expect(floor.requirementFor('1.4.0'), UpdateRequirement.none);
      expect(floor.requirementFor('1.4.1'), UpdateRequirement.none);
      expect(floor.requirementFor('2.0.0'), UpdateRequirement.none);
      // Build metadata is not part of the order.
      expect(floor.requirementFor('1.4.0+52'), UpdateRequirement.none);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — absent or unparseable means the app runs.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('BEN4-T03 — a mistake of ours is not an outage of theirs', () {
    test('no field at all means no minimum', () {
      // The shipped state. Null is "no floor", not "floor of zero" and not an error.
      expect(
        HttpRemoteConfigClient.minimumVersionFor(<String, Object?>{
          'enabled': false,
        }, isIos: true),
        isNull,
      );
      expect(
        const OperationalState().requirementFor('1.0.0'),
        UpdateRequirement.none,
      );
    });

    test('an explicit null, a blank string and a wrong type all mean none', () {
      for (final Object? value in <Object?>[null, '', '   ', 42, <String>[]]) {
        expect(
          HttpRemoteConfigClient.minimumVersionFor(<String, Object?>{
            'minimumIosVersion': value,
          }, isIos: true),
          isNull,
          reason: '$value',
        );
      }
    });

    test('an unparseable floor lets the app run', () {
      // Refusing over a formatting mistake in our own version string would be a total
      // outage for every user at once, caused by us.
      const OperationalState broken = OperationalState(
        minimumVersion: 'two point one',
      );
      expect(broken.requirementFor('1.0.0'), UpdateRequirement.none);
    });

    test('an unparseable *current* version also lets the app run', () {
      expect(
        const OperationalState(
          minimumVersion: '1.4.0',
        ).requirementFor('not-a-version'),
        UpdateRequirement.none,
      );
    });

    test('the permissive default has no floor', () {
      // With no last-known-good the only safe answer is permissive: a config fetch that
      // failed on a flaky connection must not lock anyone out.
      expect(OperationalState.permissive.minimumVersion, isNull);
      expect(
        OperationalState.permissive.requirementFor('0.0.1'),
        UpdateRequirement.none,
      );
    });
  });
}
