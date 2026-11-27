import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// A download on iOS has somewhere the user can see it.
///
/// Reported twice, and both times the file was on disk the whole while: an iOS app's
/// container is invisible to the Files app unless the app declares it. Without these two
/// keys the download is written, confirmed, and unreachable — "i downloaded it says saved
/// to the phone but i dont see it on the downloads folder".
///
/// Asserted here because a plist is not Dart: nothing else in this suite would notice it
/// being dropped in a merge, and the symptom is invisible in the app itself.
void main() {
  late String plist;

  setUpAll(() {
    plist = File('ios/Runner/Info.plist').readAsStringSync();
  });

  test('the app says its documents are the user\'s to browse', () {
    // Files → On My iPhone → NotarioPH.
    expect(
      plist.contains('<key>UIFileSharingEnabled</key>'),
      isTrue,
      reason: 'without this the saved document cannot be reached on the phone',
    );
    expect(
      plist.contains('<key>LSSupportsOpeningDocumentsInPlace</key>'),
      isTrue,
      reason:
          'and without this the Files app lists them read-only, so opening one copies '
          'it rather than opening the document that is there',
    );
  });

  test('both are enabled, not merely present', () {
    // A key with `<false/>` under it reads as declared and does nothing.
    for (final String key in <String>[
      'UIFileSharingEnabled',
      'LSSupportsOpeningDocumentsInPlace',
    ]) {
      final int at = plist.indexOf('<key>$key</key>');
      expect(at, isNot(-1));
      final String following = plist.substring(at, at + 120);
      expect(
        following.contains('<true/>'),
        isTrue,
        reason: '$key is declared but switched off',
      );
    }
  });
}
