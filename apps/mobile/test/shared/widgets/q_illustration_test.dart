import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

/// The illustration set — raster art shown at size, distinct from `QIcons`.
///
/// **The assertions are about bundling, not about drawing.** Flutter asset directories are
/// not recursive and a missing `pubspec.yaml` entry fails *silently* at runtime — the app
/// renders an empty box and nothing anywhere says why. `WN-084` was exactly that for the
/// Qee frames, and a resolution bucket that is declared but empty is the same trap wearing
/// a different hat.
void main() {
  const int oneMb = 1024 * 1024;

  group('every illustration is real and bundled', () {
    test('each asset exists at 1x and in both density buckets', () {
      expect(QIllustrations.all, isNotEmpty);
      for (final String asset in QIllustrations.all) {
        final File base = File(asset);
        expect(base.existsSync(), isTrue, reason: '$asset is not on disk');

        // `2.0x`/`3.0x` are resolved as variants of the file beside them. A bucket that is
        // absent does not fail — it silently serves the 1x image to a 3x screen, which
        // looks like a blurry asset rather than a missing one.
        for (final String density in <String>['2.0x', '3.0x']) {
          final int slash = asset.lastIndexOf('/');
          final String variant =
              '${asset.substring(0, slash)}/$density${asset.substring(slash)}';
          expect(
            File(variant).existsSync(),
            isTrue,
            reason: '$variant is missing, so $density screens get the 1x image',
          );
        }
      }
    });

    test('the folder is declared, or nothing is bundled', () {
      final String pubspec = File('pubspec.yaml').readAsStringSync();
      expect(pubspec, contains('- assets/illustrations/'));
    });

    test('nothing in the folder is unreferenced', () {
      // Art nobody uses is art somebody exported and forgot, and it ships anyway.
      final Set<String> onDisk = Directory('assets/illustrations')
          .listSync()
          .whereType<File>()
          .map((File f) => 'assets/illustrations/${f.uri.pathSegments.last}')
          .toSet();
      expect(onDisk, QIllustrations.all.toSet());
    });

    test('the set stays inside its weight budget (PERF-06)', () {
      // The three sources were 2.3MB between them. Shipping those verbatim would have cost
      // more than the entire brand pack for three pictures.
      final int total = Directory('assets/illustrations')
          .listSync(recursive: true)
          .whereType<File>()
          .fold(0, (int sum, File f) => sum + f.lengthSync());
      expect(
        total,
        lessThan(oneMb),
        reason:
            'the illustration set is ${(total / oneMb).toStringAsFixed(2)}MB',
      );
    });
  });
}
