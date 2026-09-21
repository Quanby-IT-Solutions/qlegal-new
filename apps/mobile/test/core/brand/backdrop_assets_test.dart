import 'dart:io';
import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/page_backdrop.dart';

/// DES-11 — the decorative vectors authored for the onboarding flow.
///
/// These are ornament, so nothing asserts how they look. What is asserted is that they
/// are **on disk, parseable and bundled**: a decorative asset that fails any of those
/// three fails silently, leaving a blank page ornament nobody notices in review and
/// everybody notices on a device.
void main() {
  /// Every vector this flow draws — the wave backdrop and each placed motif.
  final List<String> vectors = <String>[
    BrandAssets.onboardingWaves,
    for (final QBackdropMotif motif in QBackdropMotif.all) motif.assetPath,
  ];

  group('the decorative vectors are real files', () {
    test('each is on disk and is an SVG', () {
      expect(vectors, isNotEmpty);
      for (final String asset in vectors) {
        final File file = File(asset);
        expect(file.existsSync(), isTrue, reason: '$asset is not on disk');

        final String source = file.readAsStringSync();
        expect(source, contains('<svg'), reason: asset);
        expect(
          source,
          contains('viewBox='),
          reason:
              '$asset has no viewBox, so it cannot scale to the box the backdrop gives '
              'it — it would be drawn at its literal pixel size and clipped',
        );
      }
    });

    test('a motif carries the proportions its enum claims', () {
      // The enum's aspect ratio is what sizes the motif on screen: width follows height
      // through it. If the file is re-exported at a different shape the two silently
      // disagree and the motif is drawn distorted, so the claim is checked against the
      // file rather than trusted.
      for (final QBackdropMotif motif in QBackdropMotif.all) {
        final String source = File(motif.assetPath).readAsStringSync();
        final RegExpMatch? box = RegExp(
          r'viewBox="0 0 ([\d.]+) ([\d.]+)"',
        ).firstMatch(source);
        expect(
          box,
          isNotNull,
          reason: '${motif.assetPath} has no parseable viewBox',
        );

        final double width = double.parse(box!.group(1)!);
        final double height = double.parse(box.group(2)!);
        expect(
          motif.aspectRatio,
          closeTo(width / height, 0.001),
          reason:
              '${motif.name} claims ${motif.aspectRatio} but its file is '
              '${width / height}',
        );
      }
    });
  });

  group('the backdrop stays inside its contrast budget (SF-06)', () {
    /// Relative luminance, per WCAG 2.1.
    double luminance(int rgb) {
      double channel(int v) {
        final double c = v / 255;
        return c <= 0.04045
            ? c / 12.92
            : math.pow((c + 0.055) / 1.055, 2.4) as double;
      }

      return 0.2126 * channel((rgb >> 16) & 0xFF) +
          0.7152 * channel((rgb >> 8) & 0xFF) +
          0.0722 * channel(rgb & 0xFF);
    }

    double contrast(int a, int b) {
      final double la = luminance(a), lb = luminance(b);
      final double hi = math.max(la, lb), lo = math.min(la, lb);
      return (hi + 0.05) / (lo + 0.05);
    }

    test('every painted tint keeps muted text above 4.5:1', () {
      // **This is a real regression, not a hypothetical.** An earlier draft of the wave
      // backdrop used #E1D3EF, which measures 3.98:1 against `disabledForeground` — and
      // the failure surfaced three screens away, as the identity-intro step's contrast
      // assertion on a line of disabled-reason text that had not changed. Ornament is the
      // one thing in this app that can break text it knows nothing about, so the budget
      // is asserted here rather than left to whoever edits the SVG next.
      const Map<String, int> mutedInks = <String, int>{
        'disabledForeground': 0x6B6472,
        'inkMuted': 0x5B4A69,
      };

      final String svg = File(BrandAssets.onboardingWaves).readAsStringSync();
      // Comments name the rejected value and the inks themselves, so they are stripped
      // before reading colours — otherwise the test fails on its own documentation.
      final String body = svg.replaceAll(
        RegExp(r'<!--.*?-->', dotAll: true),
        '',
      );
      final Set<String> painted = RegExp(
        r'(?:fill|stroke)="#([0-9A-Fa-f]{6})"',
      ).allMatches(body).map((RegExpMatch m) => m.group(1)!).toSet();

      expect(
        painted,
        isNotEmpty,
        reason: 'the backdrop paints nothing, or the attribute shape changed',
      );

      for (final String hex in painted) {
        final int tint = int.parse(hex, radix: 16);
        for (final MapEntry<String, int> ink in mutedInks.entries) {
          expect(
            contrast(tint, ink.value),
            greaterThanOrEqualTo(4.5),
            reason:
                '#$hex drops ${ink.key} below the SF-06 floor for normal text. '
                'Lighten the shape rather than darkening the ink.',
          );
        }
      }
    });
  });

  group('the folders are declared, or nothing is bundled', () {
    /// Flutter's asset directories are **not** recursive, so a new subdirectory that
    /// nobody added to `pubspec.yaml` ships nothing at all — and the failure surfaces as
    /// an empty page rather than as a build error.
    test('pubspec declares the directory each vector lives in', () {
      final String pubspec = File('pubspec.yaml').readAsStringSync();
      for (final String asset in vectors) {
        final String directory =
            '${asset.substring(0, asset.lastIndexOf('/'))}/';
        expect(
          pubspec,
          contains('- $directory'),
          reason: '$directory is not declared, so $asset is not bundled',
        );
      }
    });

    test('every motif file on disk is reachable through the enum', () {
      // The other direction: a file added to the folder but never named in the enum is
      // shipped weight nothing draws.
      final Set<String> onDisk = Directory('assets/brand/motifs')
          .listSync()
          .whereType<File>()
          .map((File f) => f.path)
          .where((String p) => p.endsWith('.svg'))
          .toSet();

      expect(
        onDisk,
        QBackdropMotif.all.map((QBackdropMotif m) => m.assetPath).toSet(),
      );
    });
  });
}
