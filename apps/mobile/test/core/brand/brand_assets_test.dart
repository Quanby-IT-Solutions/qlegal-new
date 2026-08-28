import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/mascot_slot.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// DES-06, DES-07, DES-10, DES-11 — the supplied mark, used as supplied.
/// What the brand pack may weigh (PERF-06).
///
/// **Raised from 1 MB deliberately, and recorded** (`WN-085`). The original figure was
/// chosen when the pack was two small PNGs. The Client then began supplying Qee as
/// video-derived Lottie — 2.4 MB per pose before resampling — and three of them do not fit
/// 1 MB at any quality worth shipping: holding it meant 340px frames at 8.3 fps, softer
/// than the screens they are drawn on.
///
/// 2 MB holds the three delivered poses at a consistent 400px and 12.5 fps. It does **not**
/// hold the remaining six, and that is intentional — see the test below.
const int brandPackBudgetBytes = 2 * 1024 * 1024;

void main() {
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

    test('the budget still forces the vector-export decision', () {
      // **The headroom is the point.** 2 MB holds the three delivered poses at a quality
      // that is already softer than the screens they draw on. Six remain, needing roughly
      // 2 MB more, so this figure must not quietly absorb them: the next delivery should
      // meet a failing gate and a conversation, not a silent re-raise (`WN-085`).
      final int bytes = Directory('assets/brand')
          .listSync(recursive: true)
          .whereType<File>()
          .fold(0, (int sum, File f) => sum + f.lengthSync());
      final int poses = QMascotSlot.availablePoses.length;
      final int perPose = bytes ~/ (poses == 0 ? 1 : poses);

      expect(
        bytes + perPose,
        greaterThan(brandPackBudgetBytes),
        reason:
            'a fourth pose must not fit. If it does, the budget has drifted ahead of the '
            'decision it exists to force (WN-085).',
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
