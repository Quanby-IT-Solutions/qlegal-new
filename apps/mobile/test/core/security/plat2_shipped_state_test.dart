import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/biometric_unlock.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/security/certificate_pinning.dart';

/// QA-PLAT-2 — what the security wiring is set to **in the build that ships**.
///
/// `HRD1-T01` proves `PinnedCertificates` behaves correctly; nothing asserted what it is
/// actually given. The same gap covers the two native manifests and the Android backup
/// rules: each is a decision recorded only in a comment, and a comment does not fail when
/// somebody changes the file.
///
/// **These are tripwires, not complaints.** Each currently-empty state is a deliberate hold
/// on an open item, and each assertion is written so that *answering* the open item breaks
/// the test — which is the prompt to update the security record rather than a defect.
void main() {
  String readRepoFile(String path) {
    final File file = File(path);
    expect(
      file.existsSync(),
      isTrue,
      reason: '$path is part of the shipped app and this check depends on it',
    );
    return file.readAsStringSync();
  }

  group('PLAT2-T01 — TLS pinning is OFF in the shipped build (AC1, DEV-01)', () {
    test('no pins are compiled in', () {
      expect(
        AppConfig.apiCertificatePins,
        isEmpty,
        reason:
            'open item DEV-01 is unanswered, so `API_CERTIFICATE_PINS` is empty in dev, '
            'staging and production and requests proceed on the platform trust store '
            'alone. When DEV-01 is answered this test fails, and that failure is the '
            'prompt to record that pinning is now live.',
      );
    });

    test('and that empty state is valid, so the app starts', () {
      expect(const PinnedCertificates.none().isValid, isTrue);
    });

    /// The fail-closed half, restated here because AC1 asks for it directly: a lone pin is
    /// refused, because rotating the one key it names bricks every installed app.
    test('a single pin is refused; a pin plus its backup is accepted', () {
      const String pin = 'sha256/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
      const String backup =
          'sha256/BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=';

      expect(const PinnedCertificates(<String>{pin}).isValid, isFalse);
      expect(const PinnedCertificates(<String>{pin, backup}).isValid, isTrue);
    });
  });

  group('PLAT2-T02 — biometric unlock cannot stand in for a notary (AC2)', () {
    test('the four notarial purposes are refused by name', () {
      for (final String purpose in <String>[
        'identity_verification',
        'liveness_check',
        'notarial_session',
        'document_signing',
      ]) {
        expect(
          BiometricUnlock.prohibitedPurposes.contains(purpose),
          isTrue,
          reason: 'FR-AU-06 names $purpose as one biometrics may never satisfy',
        );
      }
    });

    /// **And nothing calls it.** `biometricUnlockProvider` has no reader in `lib/`,
    /// `unlock` is never invoked, and `lib/features/settings/` mentions biometrics
    /// nowhere — so the ticket's "currently the toggle is absent" is still true even
    /// though the authenticator behind it is now a real one. The prohibition above is
    /// correct and, today, unreachable.
    ///
    /// Asserted so that **wiring it up breaks this test**, which is the moment the
    /// prohibitions stop being theoretical and want a walkthrough of their own.
    test('and there is no way for a user to reach it', () {
      final Directory lib = Directory('lib');
      final List<String> callers = <String>[];

      for (final FileSystemEntity entity in lib.listSync(recursive: true)) {
        if (entity is! File || !entity.path.endsWith('.dart')) continue;
        if (entity.path.endsWith('.g.dart')) continue;
        if (entity.path.endsWith('core/auth/biometric_unlock.dart')) continue;
        if (entity.path.endsWith('core/auth/auth_provider.dart')) continue;

        final String source = entity.readAsStringSync();
        if (source.contains('biometricUnlockProvider') ||
            source.contains('.unlock(')) {
          callers.add(entity.path);
        }
      }

      expect(
        callers,
        isEmpty,
        reason:
            'biometric unlock is now reachable from ${callers.join(", ")} — FR-AU-06 '
            'prohibitions are live rather than theoretical, and QA-PLAT-2 AC2 needs '
            'walking against the running app rather than read off the source',
      );
    });

    /// **The refusal is not only an `assert`.** An assert is compiled out of a release
    /// build, so a prohibition enforced by one alone would hold in testing and evaporate
    /// in production. `unlock` checks again at runtime.
    test('the runtime check exists alongside the assert', () {
      final String source = readRepoFile('lib/core/auth/biometric_unlock.dart');
      expect(
        source.contains('if (!isPermittedFor(purpose)) return false;'),
        isTrue,
        reason:
            'asserts are stripped from release builds; without this line the prohibition '
            'would hold in debug and disappear in the shipped app',
      );
    });
  });

  group('PLAT2-T03 — the one link that reaches the app (AC3)', () {
    /// QA-INV-1 recorded that nothing registered a link with either platform. QA D5
    /// (2026-11-28) registers exactly one: QSIGN's signing page,
    /// `https://<host>/appointments/:id/qsign-sign`, which the router maps to the in-app
    /// sign page. Anything wider — another path, plain http, a custom scheme — fails here
    /// and is the prompt to update this record.
    test('Android: one verified https App Link, for the signing page only', () {
      final String manifest = readRepoFile(
        'android/app/src/main/AndroidManifest.xml',
      );

      expect(
        'android.intent.action.VIEW'.allMatches(manifest).length,
        1,
        reason: 'one VIEW filter: the QSIGN signing link',
      );
      expect(
        'android.intent.category.BROWSABLE'.allMatches(manifest).length,
        1,
      );
      expect(manifest.contains('android:autoVerify="true"'), isTrue);
      expect(manifest.contains('android:scheme="https"'), isTrue);
      expect(manifest.contains('android:scheme="http"'), isFalse);
      expect(
        RegExp(r'android:scheme="(?!https")').hasMatch(manifest),
        isFalse,
        reason: 'no custom scheme: the app has none of its own',
      );
      expect(manifest.contains(r'android:host="${appLinkHost}"'), isTrue);
      expect(
        RegExp(
          r'android:path(Pattern|Prefix)?="([^"]+)"',
        ).allMatches(manifest).map((RegExpMatch m) => m.group(2)).toList(),
        <String>['/appointments/.*/qsign-sign'],
      );
    });

    test('iOS: one associated domain, and still one URL scheme', () {
      final String entitlements = readRepoFile(
        'ios/Runner/Runner.entitlements',
      );
      expect(
        RegExp(
          r'<string>applinks:[^<]+</string>',
        ).allMatches(entitlements).map((RegExpMatch m) => m.group(0)).toList(),
        <String>[r'<string>applinks:$(APP_LINK_HOST)</string>'],
      );

      final String project = readRepoFile(
        'ios/Runner.xcodeproj/project.pbxproj',
      );
      expect(
        'CODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;'
            .allMatches(project)
            .length,
        3,
        reason: 'Debug, Release and Profile all sign with the entitlements',
      );

      final String plist = readRepoFile('ios/Runner/Info.plist');
      expect(
        'com.googleusercontent.apps'.allMatches(plist).length,
        1,
        reason:
            'the only registered scheme belongs to Google Sign-In; the app has none of '
            'its own',
      );
    });
  });

  group('PLAT2-T04 — a new handset inherits nothing (AC4, SEC-04)', () {
    /// **Both paths, and the second is the one people forget.** `cloud-backup` is the
    /// Google account backup; `device-transfer` is the direct phone-to-phone copy and is a
    /// separate opt-out. A handset set up from the old one would otherwise arrive holding
    /// the previous owner's onboarding state.
    ///
    /// Asserted from the files because a real transfer needs two Android devices. What is
    /// provable here is that every domain is excluded on both paths, and that backup is
    /// off in the manifest regardless.
    test('backup is disabled and both rule files are attached', () {
      final String manifest = readRepoFile(
        'android/app/src/main/AndroidManifest.xml',
      );

      expect(manifest.contains('android:allowBackup="false"'), isTrue);
      expect(
        manifest.contains('android:fullBackupContent="@xml/backup_rules"'),
        isTrue,
      );
      expect(
        manifest.contains(
          'android:dataExtractionRules="@xml/data_extraction_rules"',
        ),
        isTrue,
      );
    });

    test('every domain is excluded, on cloud backup and on device transfer', () {
      const List<String> domains = <String>[
        'sharedpref',
        'database',
        'file',
        'external',
        'root',
      ];

      final String legacy = readRepoFile(
        'android/app/src/main/res/xml/backup_rules.xml',
      );
      for (final String domain in domains) {
        expect(
          legacy.contains('<exclude domain="$domain" path="." />'),
          isTrue,
          reason: 'API 30 and below: $domain is not excluded',
        );
      }

      final String modern = readRepoFile(
        'android/app/src/main/res/xml/data_extraction_rules.xml',
      );
      // Each domain twice: once under <cloud-backup>, once under <device-transfer>.
      for (final String domain in domains) {
        expect(
          '<exclude domain="$domain" path="." />'.allMatches(modern).length,
          2,
          reason:
              'API 31+: $domain must be excluded from BOTH the cloud backup and the '
              'phone-to-phone transfer, which are separate opt-outs',
        );
      }
    });
  });
}
