import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-196` — one keychain policy, in one place.
///
/// Eight files each constructed their own `FlutterSecureStorage()`. Setting the macOS
/// option in one of them fixed nothing, because the seven that actually run at startup
/// still used the default — and the failure was a crash before the first screen painted.
/// A policy written eight times is a policy that can be changed in one.
void main() {
  final List<File> sources = Directory('lib')
      .listSync(recursive: true)
      .whereType<File>()
      .where(
        (File f) => f.path.endsWith('.dart') && !f.path.endsWith('.g.dart'),
      )
      .toList();

  const String owner = 'lib/services/storage/secure_storage_service.dart';

  test('nothing constructs its own keychain', () {
    final List<String> offenders = <String>[];
    for (final File f in sources) {
      if (f.path == owner) continue;
      if (f.readAsStringSync().contains('FlutterSecureStorage(')) {
        offenders.add(f.path);
      }
    }
    expect(
      offenders,
      isEmpty,
      reason:
          'these construct a keychain with default options instead of using '
          '`qSecureStorage`, so the macOS setting that keeps the app from crashing at '
          'startup would not apply to them',
    );
  });

  test('the shared constant is the one that carries the policy', () {
    final String source = File(owner).readAsStringSync();
    // Control: this file is the only place allowed to name the constructor, so a broken
    // search fails here too rather than reporting a clean sweep it never made.
    expect(source, contains('FlutterSecureStorage('));
    expect(source, contains('const FlutterSecureStorage qSecureStorage'));
    expect(
      source,
      contains('usesDataProtectionKeychain: false'),
      reason:
          'the data-protection keychain needs an entitlement macOS will not grant '
          'without a signing identity, and there is no Apple Team ID yet',
    );
  });
}
