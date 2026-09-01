import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-165` — the iOS client id and its URL scheme live in two files that must agree.
///
/// `GOOGLE_IOS_CLIENT_ID` is a dart-define; the reversed form is in `Info.plist`, which the
/// platform reads before any Dart runs. Setting one without the other opens the sign-in
/// sheet and never comes back — a hang, not an error, and nothing in a build would say so.
void main() {
  final Map<String, dynamic> dev =
      jsonDecode(File('config/dev.json').readAsStringSync())
          as Map<String, dynamic>;
  final String clientId = (dev['GOOGLE_IOS_CLIENT_ID'] as String?) ?? '';
  final String plist = File('ios/Runner/Info.plist').readAsStringSync();

  /// `<id>.apps.googleusercontent.com` → `com.googleusercontent.apps.<id>`.
  String reversed(String id) =>
      'com.googleusercontent.apps.${id.replaceAll('.apps.googleusercontent.com', '')}';

  group('WIR-26 — the sign-in sheet has somewhere to come back to', () {
    test('the configured iOS client has its scheme registered', () {
      if (clientId.isEmpty) {
        expect(
          plist.contains('com.googleusercontent.apps.'),
          isFalse,
          reason:
              'no iOS client is configured, so a leftover scheme would point at '
              'a client that no longer exists',
        );
        return;
      }
      expect(
        plist,
        contains(reversed(clientId)),
        reason:
            'Info.plist must carry the reversed form of the id in config/dev.json '
            '(${reversed(clientId)}). Changing one without the other is a hang on '
            'the sign-in sheet, not a build failure.',
      );
    });

    test('no scheme is registered for a client we do not configure', () {
      final Iterable<RegExpMatch> schemes = RegExp(
        r'com\.googleusercontent\.apps\.[\w-]+',
      ).allMatches(plist);
      for (final RegExpMatch m in schemes) {
        expect(
          m.group(0),
          reversed(clientId),
          reason:
              'a stale reversed client id in Info.plist claims a URL scheme for '
              'an OAuth client this build does not use',
        );
      }
    });
  });
}
