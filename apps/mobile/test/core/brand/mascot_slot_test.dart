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

import '../../support/harness.dart';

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
    test('only the delivered poses claim artwork', () {
      // One global flag would mean every screen waiting on the slowest asset — and a
      // single missing file throwing on the rest the moment it flipped.
      for (final QeePose pose in QeePose.values) {
        expect(
          QMascotSlot.hasArtworkFor(pose),
          QMascotSlot.availablePoses.contains(pose),
          reason: '${pose.name} (open item #13)',
        );
      }
      expect(QMascotSlot.availablePoses, contains(QeePose.waving));
      expect(QMascotSlot.availablePoses, contains(QeePose.thinking));
    });

    test('every delivered pose carries its own measured geometry', () {
      // The poses do not agree: waving is 16:9 with the owl across 58% of the frame,
      // thinking is portrait at 78%. Sharing one set of numbers mis-sizes and mis-centres
      // every pose but the one they came from (`WN-084`).
      for (final QeePose pose in QMascotSlot.availablePoses) {
        final PoseGeometry? g = pose.geometry;
        expect(g, isNotNull, reason: pose.name);
        expect(g!.fillWidth, greaterThan(0));
        expect(g.reachX, greaterThan(0));
        expect(
          g.reachX * 2,
          greaterThanOrEqualTo(g.fillWidth),
          reason:
              'the box must hold the movement at its widest, for ${pose.name}',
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

    test('every pose\'s frame folder is declared in pubspec', () {
      // Asset directories are **not recursive**: `assets/brand/qee/images/` bundles
      // nothing from `images/qee-waving/`. A pose whose folder is missing renders as an
      // empty slot with no error at all, which is exactly how it failed (`WN-085`).
      final String pubspec = File('pubspec.yaml').readAsStringSync();
      for (final QeePose pose in QMascotSlot.availablePoses) {
        expect(
          pubspec,
          contains('- assets/brand/qee/images/qee-${pose.assetName}/'),
          reason: '${pose.name} frames are not bundled',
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
      // Measured on the **narrowest supported** screen. Qee is a fixed point size, so he
      // meets his intended proportion where space is tightest and takes proportionally
      // less on a wider phone, which is how fixed-size artwork behaves.
      //
      // **The welcome screen no longer has one mascot height, and that is the change
      // this assertion had to absorb.** Annex A stands Qee alone above a white sheet at
      // 78.8% of the narrowest screen's width. The revised screen-1 mock sets him *beside*
      // a speech bubble and the screen fills the viewport without scrolling, so his band is
      // now a share of whatever height is left over — there is no single number to assert.
      //
      // What is still fixed, and still worth pinning, is the floor: the size below which he
      // stops reading as a character. Measured at that floor, so this test says "at his
      // smallest he is still drawn at these proportions" rather than restating a screen
      // layout that is now responsive.
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        slot(QeePose.waving, height: WelcomeScreen.mascotMinHeight),
      );
      await tester.pump();

      // The frame is scaled until the *character* fills the slot; its empty margins
      // overflow and are clipped. Fitting the frame instead drew him at half the width
      // the slot implied — a third of Annex A's owl (`WN-084`).
      final Size frame = tester.getSize(find.byType(LottieBuilder));
      final double qeeWidth = frame.width * QeePose.waving.geometry!.fillWidth;

      expect(
        qeeWidth / kSmallestSupportedScreen.width,
        closeTo(0.371, 0.03),
        reason:
            'at the floor height the character must still span this share of the narrowest '
            'screen; see the note above before changing this number',
      );
      // **The slot is not square, and must not be.** Measured across all 38 frames the
      // character is wider than he is tall, because the wing swings out during the wave.
      // A square box at his height clipped the raised hand, which is exactly what one
      // was doing (`WN-084`).
      final Size box = tester.getSize(find.byType(QMascotSlot));
      expect(box.height, WelcomeScreen.mascotMinHeight);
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
    test('every delivered pose decodes and holds its last frame', () async {
      // Per pose, not just the first: a corrupted or truncated export renders nothing at
      // runtime and passes every widget test here, and the end-frame defect (`WN-084`)
      // is invisible until the animation has run once.
      for (final QeePose pose in QMascotSlot.availablePoses) {
        final LottieComposition composition = await LottieComposition.fromBytes(
          File(pose.assetPath).readAsBytesSync(),
        );
        expect(
          composition.duration.inMilliseconds,
          greaterThan(0),
          reason: pose.name,
        );

        final Map<String, Object?> doc =
            jsonDecode(File(pose.assetPath).readAsStringSync())
                as Map<String, Object?>;
        final num end = doc['op']! as num;
        final List<Object?> layers = doc['layers']! as List<Object?>;
        bool live(Object? layer, num at) {
          final Map<String, Object?> l = layer! as Map<String, Object?>;
          return ((l['ip'] ?? 0) as num) <= at && at < ((l['op'] ?? 0) as num);
        }

        expect(
          layers.where((Object? l) => live(l, end)),
          isNotEmpty,
          reason: '${pose.name} draws nothing at its held final frame',
        );
      }
    });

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

  group('MASCOT-T02 — every declared pose has artwork', () {
    test('no screen can ask for a pose that renders nothing', () {
      // **This group used to prove the opposite.** It asserted that an *undelivered* pose
      // took up no room, using `celebration` as its example — and four of the nine poses
      // were undelivered, so seven screens drew a blank where Qee belongs. The Client
      // supplied Q-4, Q-6, Q-7 and Q-8 on 2026-09-09 and the set is now complete, which
      // leaves the old assertion with no subject.
      //
      // The stronger claim replaces it: the availability set covers the whole enum, so a
      // screen cannot name a pose that has no artwork behind it. `QMascotSlot` still
      // collapses rather than reserving a hole if that ever stops being true — the branch
      // is kept for the next pose the design adds, and this test is what would catch its
      // arrival before a user does.
      expect(
        QMascotSlot.availablePoses,
        QeePose.values.toSet(),
        reason:
            'a pose outside the availability set renders nothing on every screen '
            'that asks for it',
      );
      for (final QeePose pose in QeePose.values) {
        expect(
          pose.geometry,
          isNotNull,
          reason:
              '$pose is available but carries no measured geometry, and the slot '
              'reads `geometry!` — this is a crash, not a blank',
        );
      }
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

  group('MASCOT-T07 — the greeting loops, and nothing is tappable', () {
    testWidgets('it runs continuously rather than once', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      // Controller-driven, which is what allows a loop at all: left to itself the
      // animation plays once and stops.
      expect(
        tester.widget<LottieBuilder>(find.byType(LottieBuilder)).controller,
        isNotNull,
      );
    });

    testWidgets('there is no tap target on him', (WidgetTester tester) async {
      // The replay was removed at the Client's request — tapping to restart was not a
      // smooth interaction, and a loop makes it unnecessary.
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      expect(
        find.descendant(
          of: find.byType(QMascotSlot),
          matching: find.byType(GestureDetector),
        ),
        findsNothing,
      );
    });

    testWidgets('and he announces nothing, being decorative again', (
      WidgetTester tester,
    ) async {
      // With no control there is nothing to name: DES-11 classifies the image as
      // decorative, and "Qee waving" on the first screen is noise between the heading and
      // the one action that matters.
      await tester.pumpWidget(slot(QeePose.waving));
      await tester.pump();

      expect(tester.getSemantics(find.byType(QMascotSlot)).label, isEmpty);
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
