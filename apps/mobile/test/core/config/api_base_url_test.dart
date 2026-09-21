import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/config/app_config.dart';

/// `WN-095` — the address only one of the two emulators can reach.
void main() {
  group('WN095-T01 — the Android alias is not dialled from anywhere else', () {
    test('a development build resolves a host this platform can reach', () {
      // `10.0.2.2` is the Android emulator's alias for the host machine. On an iOS
      // simulator it resolves to nothing, so every request hangs to FND-6's timeout and
      // the user is told "That took longer than expected" — true, about a request that was
      // never going to arrive.
      expect(AppConfig.isDevelopment, isTrue);

      if (Platform.isAndroid) {
        expect(AppConfig.apiBaseUrl, contains(AppConfig.androidLoopbackAlias));
      } else {
        expect(
          AppConfig.apiBaseUrl,
          isNot(contains(AppConfig.androidLoopbackAlias)),
          reason:
              'a non-Android build would hang on the Android emulator alias',
        );
        // The iOS simulator shares the host's network stack, and Info.plist's
        // NSAllowsLocalNetworking already permits cleartext to it.
        expect(AppConfig.apiBaseUrl, contains('localhost'));
      }
    });

    test('the port and path are otherwise untouched', () {
      // Only the host is translated: a rewrite that also moved the port or dropped
      // `/api` would swap one unreachable address for another.
      expect(AppConfig.apiBaseUrl, endsWith(':3200/api'));
    });

    test('the configured value is preserved for inspection', () {
      // Deployed environments are used verbatim, so the raw value stays readable — this
      // translation must never be able to rewrite a real host.
      expect(
        AppConfig.configuredApiBaseUrl,
        contains(AppConfig.androidLoopbackAlias),
      );
    });
  });
}
