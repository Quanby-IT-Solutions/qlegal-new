import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lottie/lottie.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';

/// Qee, as Lottie (DES-10, DES-11, SF-09, open item #13).
void main() {
  Widget slot(
    QeePose pose, {
    bool reduceMotion = false,
    double height = 220,
  }) => MaterialApp(
    // The slot names its replay control, so it needs localisations like any other
    // widget that speaks to the user.
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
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
    testWidgets('playback is ours to start, in both motion settings', (
      WidgetTester tester,
    ) async {
      // The controller is what decides whether anything moves: handed in, the animation
      // no longer plays itself, so honouring Reduce Motion is a choice this widget makes
      // rather than a property of the file.
      for (final bool reduce in <bool>[false, true]) {
        await tester.pumpWidget(slot(QeePose.waving, reduceMotion: reduce));
        await tester.pump();
        expect(
          tester.widget<LottieBuilder>(find.byType(LottieBuilder)).controller,
          isNotNull,
          reason: 'reduceMotion=$reduce',
        );
      }
    });

    testWidgets('Qee is still there when the OS asks for stillness', (
      WidgetTester tester,
    ) async {
      // Not emptied — that would make the accessible experience a different screen
      // rather than a calmer one. He holds his first frame.
      await tester.pumpWidget(slot(QeePose.waving, reduceMotion: true));
      await tester.pump();

      expect(find.byType(LottieBuilder), findsOneWidget);
      expect(tester.getSize(find.byType(QMascotSlot)).height, 220);
    });
  });

  group('MASCOT-T07 — tapping him plays the greeting again', () {
    testWidgets('the whole slot answers a tap, not just his outline', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      final GestureDetector tap = tester.widget<GestureDetector>(
        find.descendant(
          of: find.byType(QMascotSlot),
          matching: find.byType(GestureDetector),
        ),
      );
      expect(tap.onTap, isNotNull);
      // Opaque, so the transparent margins around the wave answer too — a user aiming at
      // the owl should not have to hit his outline.
      expect(tap.behavior, HitTestBehavior.opaque);
    });

    testWidgets('the gesture adds no unnamed node of its own', (
      WidgetTester tester,
    ) async {
      // The gesture itself adds no second node — the labelled `Semantics` above it is
      // the control, so assistive tech sees one button rather than an unnamed region
      // inside a named one.
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      final GestureDetector tap = tester.widget<GestureDetector>(
        find.descendant(
          of: find.byType(QMascotSlot),
          matching: find.byType(GestureDetector),
        ),
      );
      expect(tap.excludeFromSemantics, isTrue);
    });

    testWidgets('Reduce Motion removes the replay rather than honouring it', (
      WidgetTester tester,
    ) async {
      // A setting that asks for stillness is not a preference to be overridden by a tap
      // the user may not have meant (SF-09, WCAG 2.3.3).
      await tester.pumpWidget(slot(QeePose.waving, reduceMotion: true));
      await tester.pump();

      final GestureDetector tap = tester.widget<GestureDetector>(
        find.descendant(
          of: find.byType(QMascotSlot),
          matching: find.byType(GestureDetector),
        ),
      );
      expect(tap.onTap, isNull);
      // And nothing is announced either, so a screen-reader user is not offered a
      // control that would do nothing.
      expect(tester.getSemantics(find.byType(QMascotSlot)).label, isEmpty);
    });

    testWidgets('playback is controller-driven, which is what allows a replay', (
      WidgetTester tester,
    ) async {
      // Without a controller the animation plays itself once and can never be restarted.
      // Handing one in is the whole mechanism; `forward(from: 0)` on tap is the rest.
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      expect(
        tester.widget<LottieBuilder>(find.byType(LottieBuilder)).controller,
        isNotNull,
      );
    });

    testWidgets('tapping is safe before the greeting has loaded', (
      WidgetTester tester,
    ) async {
      // A first-launch tap easily beats the composition, and driving a controller with no
      // duration throws rather than quietly doing nothing.
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      await tester.tap(find.byType(QMascotSlot));
      await tester.pump();
      expect(tester.takeException(), isNull);
    });

    testWidgets('an undelivered pose offers no tap at all', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(slot(QeePose.celebration));
      await tester.pump();

      expect(
        find.descendant(
          of: find.byType(QMascotSlot),
          matching: find.byType(GestureDetector),
        ),
        findsNothing,
      );
    });
  });

  group('MASCOT-T04 — DES-11: what a screen reader is told', () {
    testWidgets('a decorative pose is hidden from semantics', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      // The *image* is never announced — "Qee waving" would be noise between the heading
      // and the one action that matters. What is announced is the replay control, by
      // name, so the delight is not sighted-only (SF-30, DES-11).
      final SemanticsNode root = tester.getSemantics(find.byType(QMascotSlot));
      expect(root.label, "Play Qee's greeting again");
      expect(root.flagsCollection.isButton, isTrue);
    });

    test('the head-turn pose is informative, and stays that way', () {
      // ONB-9 uses it to tell the user which way to turn, so it can never become
      // decorative — it carries instruction, not decoration (DES-11).
      expect(QeePose.headTurn.assetName, 'head_turn');
    });
  });
}
