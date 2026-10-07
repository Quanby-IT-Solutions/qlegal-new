// REL-1 / TS-08 — build-time configuration injection.
//
// TC-REL-1-15: `AppConfig` reads compile-time constants, so the only way to prove that the
// per-environment injection actually reaches the app is to assert the values the binary was
// compiled with against the config file that was injected. The pipeline runs this suite once per
// environment (`--dart-define-from-file=config/<env>.json`); with no defines it exercises the
// development defaults, which is the state a developer's `flutter test` runs in.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/constants/api_constants.dart';

Map<String, dynamic> _configFor(String environment) {
  const fileNames = <String, String>{
    'development': 'config/dev.json',
    'staging': 'config/staging.json',
    'production': 'config/production.json',
  };
  final path = fileNames[environment];
  expect(
    path,
    isNotNull,
    reason:
        'APP_ENV "$environment" has no config file — TS-08 requires dev, staging and '
        'production and forbids an undeclared fourth environment',
  );
  return jsonDecode(File(path!).readAsStringSync()) as Map<String, dynamic>;
}

void main() {
  group('TC-REL-1-15 — AppConfig injection (TS-08)', () {
    test('every value matches the config file for the injected environment', () {
      final config = _configFor(AppConfig.environment);

      expect(AppConfig.environment, config['APP_ENV']);
      // **The raw injected value, not the resolved one.** TS-08 is about what the build
      // was given, and `apiBaseUrl` translates the Android emulator's host alias in
      // development so one config serves both simulators (`WN-095`). Asserting the
      // translated value here would test the translation and stop testing the injection.
      expect(AppConfig.configuredApiBaseUrl, config['API_BASE_URL']);
      expect(AppConfig.apiVersion, config['API_VERSION']);
      expect(AppConfig.platformId, config['PLATFORM_ID']);

      // The translation is development-only, so a deployed build is used verbatim —
      // this is the property that keeps it from ever rewriting a real host.
      if (!AppConfig.isDevelopment) {
        expect(AppConfig.apiBaseUrl, config['API_BASE_URL']);
      }
    });

    test(
      'with no defines the app compiles against the development environment',
      () {
        const injected = bool.hasEnvironment('APP_ENV');
        if (injected) return;

        expect(AppConfig.environment, 'development');
        expect(AppConfig.isDevelopment, isTrue);
        expect(AppConfig.isProduction, isFalse);
      },
    );

    test('the environment predicates agree with the environment name', () {
      expect(AppConfig.isProduction, AppConfig.environment == 'production');
      expect(AppConfig.isDevelopment, AppConfig.environment == 'development');
      expect(
        AppConfig.isProduction && AppConfig.isDevelopment,
        isFalse,
        reason: 'an environment cannot be both',
      );
    });

    test('no injected value carries a credential (TS-08)', () {
      // The config files are compiled into the binary and are extractable from the shipped
      // archive, so a secret arriving through this path is a leak, not a configuration choice.
      for (final value in <String>[
        AppConfig.environment,
        AppConfig.apiBaseUrl,
        AppConfig.apiVersion,
        AppConfig.platformId,
      ]) {
        expect(
          RegExp(
            r'(secret|password|api[_-]?key|token)',
            caseSensitive: false,
          ).hasMatch(value),
          isFalse,
          reason:
              '"$value" reads as a credential — inject it from the CI secret store instead',
        );
      }
    });

    test('the API base URL is https outside development', () {
      if (AppConfig.isDevelopment) return;
      expect(
        AppConfig.apiBaseUrl.startsWith('https://'),
        isTrue,
        reason:
            'staging and production traffic must not fall back to cleartext',
      );
    });
  });

  group('TC-REL-1-16 — ApiConstants consumes the injected configuration', () {
    test(
      'base URL and version come from AppConfig, not from a bundled file',
      () {
        expect(ApiConstants.baseUrl, AppConfig.apiBaseUrl);
        expect(ApiConstants.apiVersion, AppConfig.apiVersion);
        expect(ApiConstants.platformId, AppConfig.platformId);
      },
    );

    test('versioned URL is composed from both', () {
      expect(
        ApiConstants.versionedUrl,
        '${AppConfig.apiBaseUrl}/${AppConfig.apiVersion}',
      );
    });

    test('the app targets the published /api/v1 contract only (TS-05)', () {
      expect(ApiConstants.apiVersion, 'v1');
      expect(ApiConstants.versionedUrl, endsWith('/api/v1'));
    });
  });
}
