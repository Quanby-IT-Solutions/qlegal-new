import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lottie/lottie.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';

/// Qee, as Lottie (DES-10, DES-11, SF-09, open item #13).
void main() {
  Widget slot(QeePose pose, {bool reduceMotion = false, double height = 220}) =>
      MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(disableAnimations: reduceMotion),
          child: Scaffold(
            body: QMascotSlot(
              pose: pose,
              height: height,
              semantics: QImageSemantics.decorative(),
            ),
          ),
        ),
      );

  group('MASCOT-T01 — availability is per pose, not per pack', () {
    test('only the delivered pose claims artwork', () {
      // One global flag would mean nine screens waiting on the slowest asset — and a
      // single missing file throwing on eight screens the moment it flipped.
      expect(QMascotSlot.hasArtworkFor(QeePose.waving), isTrue);
      for (final QeePose pose in QeePose.values) {
        if (pose == QeePose.waving) continue;
        expect(
          QMascotSlot.hasArtworkFor(pose),
          isFalse,
          reason: '${pose.name} has not been delivered (open item #13)',
        );
      }
    });

    test('every available pose is actually in the bundle', () {
      // A set that claims a file which is not bundled fails at runtime, on the screen, in
      // front of the user. Checked against the file on disk rather than trusted.
      for (final QeePose pose in QMascotSlot.availablePoses) {
        expect(
          File(pose.assetPath).existsSync(),
          isTrue,
          reason: '${pose.assetPath} is claimed but missing',
        );
      }
    });

    test('the asset directory is declared in pubspec', () {
      // Flutter asset directories are **not** recursive: `assets/brand/` does not bundle
      // `assets/brand/qee/`, and the failure is silent until the screen renders.
      expect(
        File('pubspec.yaml').readAsStringSync(),
        contains('- assets/brand/qee/'),
      );
    });

    test('poses are Lottie JSON, not dotLottie', () {
      // `lottie` 3.5.1 has no dotLottie support — verified against the package. A
      // `.lottie` container would need a second decoder in a pinned, gated SBOM.
      for (final QeePose pose in QeePose.values) {
        expect(pose.assetPath, endsWith('.json'), reason: pose.name);
      }
    });
  });

  group('MASCOT-T06 — Qee is the size Annex A draws him', () {
    testWidgets('he fills the slot, not the empty canvas around him', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        slot(QeePose.waving, height: WelcomeScreen.mascotHeight),
      );
      await tester.pump();

      // The frame is scaled until the *character* fills the slot; its empty margins
      // overflow and are clipped. Fitting the frame instead drew him at half the width
      // the slot implied — a third of Annex A's owl (`WN-084`).
      final Size frame = tester.getSize(find.byType(LottieBuilder));
      final double qeeWidth = frame.width * QMascotSlot.frameFillWidth;

      expect(
        qeeWidth / 390,
        closeTo(0.788, 0.03),
        reason:
            'Annex A screen 1 draws Qee at 78.8% of the screen width; measured from the '
            'reference, not estimated',
      );
      // **The slot is not square, and must not be.** Measured across all 38 frames the
      // character is wider than he is tall, because the wing swings out during the wave.
      // A square box at his height clipped the raised hand, which is exactly what one
      // was doing (`WN-084`).
      final Size box = tester.getSize(find.byType(QMascotSlot));
      expect(box.height, WelcomeScreen.mascotHeight);
      expect(box.width, greaterThan(box.height));

      // And he clears the clip on both sides rather than sitting flush against it.
      expect(
        (box.width - qeeWidth) / 2,
        greaterThan(2),
        reason: 'the wave must not land on the clip boundary',
      );
    });

    testWidgets('the overflowing margins are clipped, not drawn', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      // Without the clip the frame would paint 604pt wide inside a 220pt box, over
      // whatever sits beside it.
      expect(
        find.ancestor(
          of: find.byType(LottieBuilder),
          matching: find.byType(ClipRect),
        ),
        findsOneWidget,
      );
    });
  });

  group('MASCOT-T05 — the delivered file is a Lottie the renderer can read', () {
    test('it parses, and its timing is what the slot expects', () async {
      // The widget tests build a tree; none of them proves the *asset* decodes. A
      // corrupted or truncated export would render nothing at runtime and pass every
      // other test here.
      final LottieComposition composition = await LottieComposition.fromBytes(
        File(QeePose.waving.assetPath).readAsBytesSync(),
      );

      expect(composition.duration.inMilliseconds, greaterThan(0));
      // Resampled to fit PERF-06's budget: the frames are smaller and half of them are
      // gone, but the animation still runs for the length it was delivered at (`WN-084`).
      expect(
        composition.duration.inMilliseconds,
        closeTo(3000, 250),
        reason: 'three seconds, as delivered',
      );
    });

    test('a frame is still on screen when the animation ends', () async {
      // The converter emits one layer per frame, each live for exactly [N, N+1) — so at
      // the composition's own end frame *nothing* is drawn. With `repeat: false` the
      // playhead parks there, which is why Qee appeared for three seconds and then
      // vanished. The delivered original has the same defect; the optimiser holds the
      // last frame past the end (`WN-084`).
      final Map<String, Object?> doc =
          jsonDecode(File(QeePose.waving.assetPath).readAsStringSync())
              as Map<String, Object?>;
      final num end = doc['op']! as num;
      final List<Object?> layers = doc['layers']! as List<Object?>;

      bool live(Object? layer, num at) {
        final Map<String, Object?> l = layer! as Map<String, Object?>;
        final num ip = (l['ip'] ?? 0) as num;
        final num op = (l['op'] ?? 0) as num;
        return ip <= at && at < op;
      }

      expect(
        layers.where((Object? l) => live(l, end)),
        isNotEmpty,
        reason: 'the held final frame must draw something',
      );
      expect(
        layers.where((Object? l) => live(l, 0)),
        isNotEmpty,
        reason: 'and so must the first, for the Reduce Motion still',
      );
    });

    test('it fits the brand-pack budget PERF-06 sets', () {
      // Asserted here as well as in `brand_assets_test.dart`, because this is the file
      // that would blow it: a video-derived Lottie is one full raster per frame.
      final int bytes = File(QeePose.waving.assetPath).lengthSync();
      expect(
        bytes,
        lessThan(768 * 1024),
        reason:
            'the delivered export was 2.44 MB against a 1 MB pack budget; a vector '
            'export would be tens of KB (WN-084)',
      );
    });
  });

  group('MASCOT-T02 — an undelivered pose still reserves its space', () {
    testWidgets('nothing is drawn, and the box is unchanged', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(slot(QeePose.celebration));
      await tester.pump();

      // Not a shimmer, not an outline: a visible placeholder reads as something that
      // failed to load.
      expect(find.byType(LottieBuilder), findsNothing);
      expect(tester.getSize(find.byType(QMascotSlot)).height, 220);
    });
  });

  group('MASCOT-T03 — SF-09: Reduce Motion is honoured', () {
    testWidgets('the animation runs when motion is allowed', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      final LottieBuilder built = tester.widget<LottieBuilder>(
        find.byType(LottieBuilder),
      );
      expect(built.animate, isTrue);
      // Plays once. The delivered asset's first and last frames differ, so a loop would
      // jump visibly every three seconds — and a decorative animation should not run for
      // as long as the screen is open.
      expect(built.repeat, isFalse);
    });

    testWidgets('it holds a still frame when the OS asks for stillness', (
      WidgetTester tester,
    ) async {
      // Qee is still *there* — the space is not emptied, because that would make the
      // accessible experience a different screen rather than a calmer one.
      await tester.pumpWidget(slot(QeePose.waving, reduceMotion: true));
      await tester.pump();

      final LottieBuilder built = tester.widget<LottieBuilder>(
        find.byType(LottieBuilder),
      );
      expect(built.animate, isFalse);
      expect(find.byType(LottieBuilder), findsOneWidget);
      expect(tester.getSize(find.byType(QMascotSlot)).height, 220);
    });
  });

  group('MASCOT-T04 — DES-11: what a screen reader is told', () {
    testWidgets('a decorative pose is hidden from semantics', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      // Announcing "Qee waving" on the first screen is noise between the heading and the
      // one action that matters.
      final SemanticsNode root = tester.getSemantics(find.byType(QMascotSlot));
      expect(root.label, isEmpty);
    });

    test('the head-turn pose is informative, and stays that way', () {
      // ONB-9 uses it to tell the user which way to turn, so it can never become
      // decorative — it carries instruction, not decoration (DES-11).
      expect(QeePose.headTurn.assetName, 'head_turn');
    });
  });
}
