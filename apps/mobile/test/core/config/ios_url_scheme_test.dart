import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-165` — the Apple client id and its URL scheme live in files that must agree.
///
/// `GOOGLE_IOS_CLIENT_ID` is a dart-define; the reversed form is in each Apple target's
/// `Info.plist`, which the platform reads before any Dart runs. Setting one without the
/// other opens the sign-in sheet and never comes back — a hang, not an error, and nothing
/// in a build would say so.
///
/// **Both Apple targets, not just iOS** (`WN-195`). `google_sign_in_ios` declares
/// `sharedDarwinSource` and serves macOS from the same code, and both targets ship the same
/// bundle identifier — so the one OAuth client covers both. This test checked iOS alone, so
/// macOS shipped with no scheme at all and its sign-in had nowhere to return to. A check
/// that covers one of two identical cases is how the second one gets forgotten.
void main() {
  final Map<String, dynamic> dev =
      jsonDecode(File('config/dev.json').readAsStringSync())
          as Map<String, dynamic>;
  final String clientId = (dev['GOOGLE_IOS_CLIENT_ID'] as String?) ?? '';

  /// Every Apple target the one OAuth client has to serve.
  const Map<String, String> targets = <String, String>{
    'iOS': 'ios/Runner/Info.plist',
    'macOS': 'macos/Runner/Info.plist',
  };

  /// `<id>.apps.googleusercontent.com` → `com.googleusercontent.apps.<id>`.
  String reversed(String id) =>
      'com.googleusercontent.apps.${id.replaceAll('.apps.googleusercontent.com', '')}';

  group('WIR-26 — the sign-in sheet has somewhere to come back to', () {
    targets.forEach((String name, String path) {
      final String plist = File(path).readAsStringSync();

      test('$name registers the scheme for the configured client', () {
        if (clientId.isEmpty) {
          expect(
            plist.contains('com.googleusercontent.apps.'),
            isFalse,
            reason:
                'no Apple client is configured, so a leftover scheme in $path would '
                'point at a client that no longer exists',
          );
          return;
        }
        expect(
          plist,
          contains(reversed(clientId)),
          reason:
              '$path must carry the reversed form of the id in config/dev.json '
              '(${reversed(clientId)}). Changing one without the other is a hang on '
              'the sign-in sheet, not a build failure.',
        );
      });

      test('$name registers no scheme for a client we do not configure', () {
        final Iterable<RegExpMatch> schemes = RegExp(
          r'com\.googleusercontent\.apps\.[\w-]+',
        ).allMatches(plist);
        for (final RegExpMatch m in schemes) {
          expect(
            m.group(0),
            reversed(clientId),
            reason:
                'a stale reversed client id in $path claims a URL scheme for '
                'an OAuth client this build does not use',
          );
        }
      });
    });

    test('the Apple targets agree with each other', () {
      // They share a bundle identifier and therefore share the OAuth client. Two plists
      // that must match is the shape that already drifted once.
      final List<String> found = targets.values
          .map(
            (String path) => RegExp(
              r'com\.googleusercontent\.apps\.[\w-]+',
            ).firstMatch(File(path).readAsStringSync())?.group(0),
          )
          .whereType<String>()
          .toList();
      expect(
        found,
        hasLength(targets.length),
        reason:
            'every Apple target needs the scheme, not just the one someone remembered',
      );
      expect(found.toSet(), hasLength(1), reason: 'same client, same scheme');
    });
  });
}
