import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_colors.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/mascot_slot.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// DES-06, DES-07, DES-10, DES-11 — the supplied mark, used as supplied.
/// What the brand pack may weigh (PERF-06).
///
/// **Derived from the requirement, not from history.** PERF-06 bounds the *application
/// binary* — "≤ [TO BE CONFIRMED — recommended 80 MB download size per platform]". The
/// earlier 1 MB figure was invented when the pack was two PNGs and had no basis in that
/// envelope; holding it meant degrading the Client's artwork to 340px frames at 8.3 fps to
/// protect a number nobody had asked for. It was raised twice, once per delivery, which is
/// a ratchet rather than a budget.
///
/// 6 MB is **7.5% of the recommended envelope** and holds all nine Qee poses at the
/// current encode with room to spare, so the figure stops moving per delivery. It is still
/// a real bound: the per-pose ceiling below is what keeps an individual asset honest, and
/// that is the check a careless export would actually trip.
///
/// See `WN-085` and `WN-087`.
const int brandPackBudgetBytes = 6 * 1024 * 1024;

/// What any single Qee pose may weigh.
///
/// The pack total is now generous enough that it would not notice one bad export. This is
/// the bound that would: a pose arriving unresampled is 2.4 MB, and it fails here.
const int posePackBudgetBytes = 700 * 1024;

void main() {
  _googleSignInButton();
  group('ONB1-T01 — the assets ship, at every density', () {
    test('every declared asset exists in all three buckets', () {
      for (final String asset in <String>[
        BrandAssets.lockup,
        BrandAssets.mark,
      ]) {
        final String name = asset.split('/').last;
        for (final String bucket in <String>['', '2.0x/', '3.0x/']) {
          final File file = File('assets/brand/$bucket$name');
          expect(
            file.existsSync(),
            isTrue,
            reason:
                '$bucket$name is missing — a device at that density gets a blur',
          );
          expect(file.lengthSync(), greaterThan(0));
        }
      }
    });

    test('the pack stays small enough not to matter to PERF-06', () {
      final int bytes = Directory('assets/brand')
          .listSync(recursive: true)
          .whereType<File>()
          .fold(0, (int sum, File f) => sum + f.lengthSync());
      expect(
        bytes,
        lessThan(brandPackBudgetBytes),
        reason:
            'PERF-06 bounds the download; the brand pack must not be the reason. This '
            'figure was raised deliberately once the Client began delivering '
            'video-derived Lottie poses — see WN-085 for what it does and does not cover.',
      );
    });

    test('no single pose is allowed to be careless', () {
      // The pack total is generous enough that it would not notice one bad export; this
      // is the bound that would. A pose arriving as delivered — 2.4 MB of full-resolution
      // video frames — fails here, which is the case worth catching (`WN-087`).
      for (final QeePose pose in QMascotSlot.availablePoses) {
        final Directory frames = Directory(
          'assets/brand/qee/images/qee-${pose.assetName}',
        );
        final int bytes =
            File(pose.assetPath).lengthSync() +
            frames.listSync().whereType<File>().fold(
              0,
              (int sum, File f) => sum + f.lengthSync(),
            );
        expect(
          bytes,
          lessThan(posePackBudgetBytes),
          reason:
              '${pose.name} is ${(bytes / 1024).round()} KB; run '
              'scripts/design/optimise-qee-lottie.py rather than bundling the delivery',
        );
      }
    });

    test('every frame a pose references is actually on disk', () {
      // The failure this catches is silent, which is why it is worth a test: `lottie`
      // resolves each image as a real file at `dirname(json) + u + p`, so a pose whose
      // frames are missing — or whose folder was never added to `pubspec.yaml`, since
      // asset directories are not recursive — renders an **empty slot** rather than an
      // error. That is exactly how the first delivery shipped (`WN-084`), and nothing
      // asserted the references resolved.
      for (final QeePose pose in QMascotSlot.availablePoses) {
        final Map<String, Object?> doc =
            jsonDecode(File(pose.assetPath).readAsStringSync())
                as Map<String, Object?>;
        final List<Object?> assets = doc['assets']! as List<Object?>;
        expect(assets, isNotEmpty, reason: pose.name);

        for (final Object? entry in assets) {
          final Map<String, Object?> asset = entry! as Map<String, Object?>;
          final String u = (asset['u'] ?? '') as String;
          final String file = (asset['p'] ?? '') as String;

          expect(
            file.startsWith('data:'),
            isFalse,
            reason:
                '${pose.name} still embeds base64; `lottie` never decodes it and the '
                'slot draws nothing — run scripts/design/optimise-qee-lottie.py',
          );
          expect(
            File('assets/brand/qee/$u$file').existsSync(),
            isTrue,
            reason: '${pose.name} references $u$file, which is not bundled',
          );
        }
      }
    });

    test('a delivered pose has been measured', () {
      // `PoseGeometry` is null "until the pose is delivered", and `QMascotSlot` sizes and
      // positions Qee from it. A delivered pose that nobody measured is drawn to the
      // wrong size on every screen that asks for it — quietly, because there is nothing
      // to compare it against.
      for (final QeePose pose in QMascotSlot.availablePoses) {
        expect(
          pose.geometry,
          isNotNull,
          reason:
              '${pose.name} is available but unmeasured — run '
              'scripts/design/measure-qee-geometry.py over its bundled .json',
        );
      }
    });

    testWidgets('the lockup gets its own ground on the dark appearance', (
      WidgetTester tester,
    ) async {
      // **Measured, not judged** (`WN-138`). Sampling every opaque pixel of the delivered
      // file against the dark surface `#2C0D46`: half the ink is rgb(72,0,96) at 1.15:1
      // and a fifth rgb(72,0,144) at 1.34:1. WCAG asks 3:1 of a graphic and 4.5:1 of text,
      // and "QUANBY LEGAL" is text — on dark it all but disappears.
      //
      // The artwork is untouched: DES-10 forbids recolouring it and a dark lockup is the
      // Client's to supply. Only what sits behind it changes.
      Future<void> pump(ThemeData theme) => tester.pumpWidget(
        MaterialApp(
          theme: theme,
          home: const Center(
            child: QBrandLockup(
              height: 28,
              semantics: QImageSemantics.decorative(),
            ),
          ),
        ),
      );

      bool hasLightBacking() => find
          .byType(DecoratedBox)
          .evaluate()
          .map((Element e) => (e.widget as DecoratedBox).decoration)
          .whereType<BoxDecoration>()
          .any((BoxDecoration d) => d.color == AppPalette.white);

      await pump(AppTheme.light());
      await tester.pumpAndSettle();
      expect(
        hasLightBacking(),
        isFalse,
        reason: 'the light appearance is what the file was drawn for',
      );

      await pump(AppTheme.dark());
      await tester.pumpAndSettle();
      expect(
        hasLightBacking(),
        isTrue,
        reason: 'dark ink on a dark surface is the wordmark disappearing',
      );
    });

    test('no Qee asset has been invented (DES-10, open item #13)', () {
      // The guard's job has not changed: **we** must not draw Qee. What changed is that
      // the Client has begun delivering the pack, so the rule is now that every Qee file
      // present is one `QMascotSlot.availablePoses` claims, at exactly its contract path.
      // A stand-in, a re-pose or a stray export would still fail this.
      final List<String> mascotish = Directory('assets')
          .listSync(recursive: true)
          .whereType<File>()
          .map((File f) => f.path)
          .where(
            (String p) =>
                p.toLowerCase().contains('qee') ||
                p.toLowerCase().contains('owl') ||
                p.toLowerCase().contains('mascot'),
          )
          .toList();

      final Set<String> delivered = QMascotSlot.availablePoses
          .map((QeePose pose) => pose.assetPath)
          .toSet();

      // Every Qee *animation* is a pose the Client delivered, at exactly the path its
      // pose declares. A stand-in, a re-pose or a stray export still fails this.
      expect(
        mascotish.where((String p) => p.endsWith('.json')).toSet(),
        delivered,
        reason:
            'DES-10 forbids redrawing or re-posing Qee. Only poses the Client has '
            'delivered may exist, and only at the path their pose declares (WN-084).',
      );

      // Everything else must be a frame extracted from one of those animations —
      // `lottie` resolves images as real files, so a delivered pose brings a folder of
      // them with it (`WN-084`). Nothing may sit outside such a folder.
      final Set<String> frameFolders = delivered
          .map(
            (String json) =>
                '${json.substring(0, json.lastIndexOf('/'))}/images/',
          )
          .toSet();
      final Iterable<String> strays = mascotish
          .where((String p) => !p.endsWith('.json'))
          .where((String p) => !frameFolders.any(p.startsWith));

      expect(
        strays,
        isEmpty,
        reason:
            'a Qee file outside a delivered pose\'s frame folder is an invented one',
      );
    });
  });

  group('ONB1-T02 — used exactly as supplied (DES-06)', () {
    testWidgets('the lockup renders and keeps the supplied proportions', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QBrandLockup(
          height: 80,
          semantics: QImageSemantics.informative('Quanby Legal'),
        ),
      );

      final Size size = tester.getSize(find.byType(QBrandLockup));
      expect(size.height, 80);
      expect(
        size.width / size.height,
        closeTo(BrandAssets.lockupAspectRatio, 0.01),
        reason:
            'a caller that could set both dimensions could distort the mark',
      );
    });

    testWidgets('nothing recolours it — there is no parameter that could', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QBrandLockup(height: 64, semantics: QImageSemantics.decorative()),
      );

      final Image image = tester.widget<Image>(find.byType(Image));
      expect(image.color, isNull, reason: 'DES-06: no recolouring');
      expect(image.colorBlendMode, isNull, reason: 'DES-06: no effects');
      expect(image.opacity, isNull);
    });

    testWidgets('a zero height is refused', (WidgetTester tester) async {
      expect(
        () => QBrandLockup(
          height: 0,
          semantics: const QImageSemantics.decorative(),
        ),
        throwsA(isA<AssertionError>()),
      );
    });

    testWidgets('the mark-only variant renders the mark, not the lockup', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QBrandLockup(
          height: 48,
          semantics: QImageSemantics.decorative(),
          variant: BrandLockupVariant.markOnly,
        ),
      );

      final Image image = tester.widget<Image>(find.byType(Image));
      expect((image.image as AssetImage).assetName, BrandAssets.mark);
    });
  });

  group('ONB1-T03 — classified for the accessibility layer (DES-11)', () {
    testWidgets('informative carries its description', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QBrandLockup(
          height: 64,
          semantics: QImageSemantics.informative('Quanby Legal'),
        ),
      );

      expect(find.bySemanticsLabel('Quanby Legal'), findsOneWidget);
    });

    testWidgets('decorative is hidden entirely', (WidgetTester tester) async {
      await pumpComponent(
        tester,
        const QBrandLockup(height: 64, semantics: QImageSemantics.decorative()),
      );

      expect(find.bySemanticsLabel('Quanby Legal'), findsNothing);
    });
  });

  group('ONB1-T04 — DES-07 is not invented', () {
    testWidgets('the widget adds no clear space of its own', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QBrandLockup(height: 60, semantics: QImageSemantics.decorative()),
      );

      // Minimum clear space and minimum reproduction size are [TO BE CONFIRMED] in the
      // TOR itself. Padding invented here would be an assumed brand value already
      // scattered across every screen by the time the guidelines arrive. Scoped to the
      // widget's own subtree — the harness wraps what it pumps in padding of its own.
      expect(
        find.descendant(
          of: find.byType(QBrandLockup),
          matching: find.byType(Padding),
        ),
        findsNothing,
      );
      expect(tester.getSize(find.byType(QBrandLockup)).height, 60);
    });
  });

  group('ONB1-T05 — it survives every scale', () {
    testWidgets('through the FND-2 harness', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-1/brand-lockup',
        builder: (BuildContext context) => const QBrandLockup(
          height: 72,
          semantics: QImageSemantics.informative('Quanby Legal'),
        ),
      );
    });
  });
}

/// Google's sign-in button ships, at every density, exactly as Google supplies it.
///
/// **The whole button, not the logo.** Google's branding guidelines list "the Google icon
/// or logo by itself without the button boundary and without text" among the things not to
/// do, so an earlier version of this app — our secondary button with their mark as a
/// leading icon — was not compliant. These files are copied byte-for-byte from the official
/// `signin-assets` pack; this test is what notices if one is regenerated, recoloured or
/// resized by hand.
///
/// @see https://developers.google.com/identity/branding-guidelines
void _googleSignInButton() {
  group('the Google button is bundled at every density', () {
    test('both modes exist at 1x, 2x and 3x', () {
      for (final String asset in <String>[
        BrandAssets.googleSignInLight,
        BrandAssets.googleSignInDark,
      ]) {
        final int slash = asset.lastIndexOf('/');
        for (final String density in <String>['', '2.0x/', '3.0x/']) {
          final String path =
              '${asset.substring(0, slash + 1)}$density${asset.substring(slash + 1)}';
          expect(
            File(path).existsSync(),
            isTrue,
            reason:
                '$path is missing, so that density falls back and looks soft',
          );
        }
      }
    });

    test('the artwork is unaltered — a 180x40 PNG with alpha', () {
      // Google permits scaling with the aspect ratio preserved and nothing else. A file
      // that is no longer 180x40, or that lost its alpha, has been edited.
      for (final String asset in <String>[
        BrandAssets.googleSignInLight,
        BrandAssets.googleSignInDark,
      ]) {
        final List<int> bytes = File(asset).readAsBytesSync();
        expect(bytes.sublist(1, 4), <int>[
          0x50,
          0x4E,
          0x47,
        ], reason: '$asset is not a PNG');
        final int width =
            (bytes[16] << 24) |
            (bytes[17] << 16) |
            (bytes[18] << 8) |
            bytes[19];
        final int height =
            (bytes[20] << 24) |
            (bytes[21] << 16) |
            (bytes[22] << 8) |
            bytes[23];
        expect(width, 180, reason: '$asset has been resized');
        expect(height, 40, reason: '$asset has been resized');
        expect(bytes[25], 6, reason: '$asset has no alpha channel');
      }
    });
  });
}
