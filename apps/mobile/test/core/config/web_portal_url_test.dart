import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/config/app_config.dart';

/// The lawyer's "Purchase Qredits" opened QLegal's marketing site from the NotarioPH app
/// (2026-10-14 re-walk): the web address was hard-coded to QLegal's staging host. It now
/// follows the API's host, which serves the web app too.
void main() {
  test('a deployed build follows the API host', () {
    expect(
      AppConfig.webPortalUrlFor(
        configured: '',
        apiBaseUrl: 'https://merged-notarioph.quanbyit.com/api',
        development: false,
      ),
      'https://merged-notarioph.quanbyit.com',
    );
  });

  test('WEB_PORTAL_URL wins when it is set', () {
    expect(
      AppConfig.webPortalUrlFor(
        configured: 'https://portal.example.ph',
        apiBaseUrl: 'https://merged-notarioph.quanbyit.com/api',
        development: false,
      ),
      'https://portal.example.ph',
    );
  });

  test('a development build points at the local web server', () {
    expect(
      AppConfig.webPortalUrlFor(
        configured: '',
        apiBaseUrl: 'http://10.0.2.2:3200/api',
        development: true,
      ),
      'http://localhost:3000',
    );
  });

  test('no screen hard-codes a QLegal web host any more', () {
    // Read the source the way the other source guards in this suite do.
    final String source = _read(
      'lib/features/enp/presentation/enp_dashboard_screen.dart',
    );
    expect(source.contains('qlegal.quanbyit.com'), isFalse);
  });
}

String _read(String path) => File(path).readAsStringSync();
