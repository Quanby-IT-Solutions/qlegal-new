import 'dart:ui' as ui;
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/theme/app_tokens.dart';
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
  const List<String> decorativeAssets = <String>[
    QIllustrations.documentComplete,
    QIllustrations.documentUpload,
    QIllustrations.identityCheck,
    QIllustrations.requestSent,
    QIllustrations.documentSigning,
    QIllustrations.supportChat,
  ];

  group('every illustration is real and bundled', () {
    test('each asset exists at 1x and in both density buckets', () {
      expect(QIllustrations.all, isNotEmpty);
      for (final String asset in QIllustrations.all) {
        final File base = File(asset);
        expect(base.existsSync(), isTrue, reason: '$asset is not on disk');

        // **A vector has no density.** An SVG is rasterised at whatever size it is drawn
        // at, so a `2.0x` copy of one would be the same file shipped twice.
        if (asset.endsWith('.svg')) continue;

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
          .where(
            (File file) =>
                file.path.endsWith('.png') ||
                file.path.endsWith('.webp') ||
                file.path.endsWith('.svg'),
          )
          .map((File f) => 'assets/illustrations/${f.uri.pathSegments.last}')
          .toSet();
      expect(onDisk, QIllustrations.all.toSet());
    });

    test('the set stays inside its weight budget (PERF-06)', () {
      // The source PNGs are roughly 0.8-1.0MB each. All density variants together must stay
      // far below the cost of shipping the six full-size originals.
      final int total = Directory('assets/illustrations')
          .listSync(recursive: true)
          .whereType<File>()
          .fold(0, (int sum, File f) => sum + f.lengthSync());
      expect(
        total,
        lessThan(2 * oneMb),
        reason:
            'the illustration set is ${(total / oneMb).toStringAsFixed(2)}MB',
      );
    });

    test('added WebP assets decode from every bundled density', () async {
      for (final String asset in decorativeAssets) {
        final int slash = asset.lastIndexOf('/');
        final String filename = asset.substring(slash + 1);
        for (final (String path, int expectedPixels) in <(String, int)>[
          (asset, 320),
          ('${asset.substring(0, slash)}/2.0x/$filename', 640),
          ('${asset.substring(0, slash)}/3.0x/$filename', 960),
        ]) {
          final ByteData data = await rootBundle.load(path);
          final Uint8List bytes = data.buffer.asUint8List(
            data.offsetInBytes,
            data.lengthInBytes,
          );
          expect(String.fromCharCodes(bytes.take(4)), 'RIFF', reason: path);
          expect(
            String.fromCharCodes(bytes.skip(8).take(4)),
            'WEBP',
            reason: path,
          );

          final ui.ImmutableBuffer buffer =
              await ui.ImmutableBuffer.fromUint8List(bytes);
          final ui.ImageDescriptor descriptor =
              await ui.ImageDescriptor.encoded(buffer);
          expect(descriptor.width, expectedPixels, reason: path);
          expect(descriptor.height, expectedPixels, reason: path);

          // Decode every bundled variant, but do not rasterize eighteen full-resolution
          // images merely to prove that their compressed payload is valid.
          final ui.Codec codec = await descriptor.instantiateCodec(
            targetWidth: 1,
            targetHeight: 1,
          );
          final ui.FrameInfo frame = await codec.getNextFrame();
          expect(frame.image.width, 1, reason: path);
          expect(frame.image.height, 1, reason: path);
          frame.image.dispose();
          codec.dispose();
          descriptor.dispose();
          buffer.dispose();
        }
      }
    });

    testWidgets('added art renders contained at its intrinsic aspect ratio', (
      WidgetTester tester,
    ) async {
      for (final String asset in decorativeAssets) {
        await tester.pumpWidget(const MaterialApp(home: SizedBox()));
        final BuildContext context = tester.element(find.byType(SizedBox));
        await tester.runAsync(() => precacheImage(AssetImage(asset), context));

        await tester.pumpWidget(
          MaterialApp(
            home: Center(
              child: QIllustration(
                asset,
                height: AppSizing.illustrationMd,
                semantics: const QImageSemantics.decorative(),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final Image image = tester.widget<Image>(find.byType(Image));
        expect(image.fit, BoxFit.contain);
        expect(image.width, isNull);
        expect(
          tester.getSize(find.byType(Image)),
          const Size.square(AppSizing.illustrationMd),
        );
      }
    });

    testWidgets('sample government ID remains informative', (
      WidgetTester tester,
    ) async {
      const String description =
          'A sample government ID positioned inside the capture frame.';
      final SemanticsHandle semantics = tester.ensureSemantics();

      await tester.pumpWidget(
        const MaterialApp(
          home: QIllustration(
            QIllustrations.sampleGovernmentId,
            height: AppSizing.illustrationMd,
            semantics: QImageSemantics.informative(description),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.bySemanticsLabel(description), findsOneWidget);
      semantics.dispose();
    });
  });
}
