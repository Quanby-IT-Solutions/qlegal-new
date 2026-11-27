import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/onboarding/presentation/screens/camera_permission_screens.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// ONB-7 AC 3 and AC 4 — the pre-permission explanation and the denial recovery.
///
/// Their own file because they are their own screens: the explanation must be the thing
/// the user was reading when the OS dialog appears, and the recovery must work for someone
/// who cannot grant the permission at all.
void main() {
  group('ONB7-T04 — the explanation precedes the prompt (AC 3)', () {
    testWidgets(
      'the explanation precedes the prompt, on its own screen (AC 3)',
      (WidgetTester tester) async {
        int requests = 0;
        await pumpComponent(
          tester,
          CameraPrePermissionScreen(onRequest: () => requests++, onBack: () {}),
          chrome: PumpChrome.page,
        );

        expect(find.text("Next, we'll need your camera"), findsOneWidget);
        expect(
          find.textContaining('the camera takes a photo of your ID'),
          findsOneWidget,
        );
        expect(requests, 0);

        await tester.tap(find.text('Continue'));
        await tester.pump();
        expect(requests, 1);
      },
    );
  });

  group('ONB7-T05 — denial recovers, and never dead-ends (AC 4, SF-26)', () {
    testWidgets('it explains the consequence and offers Settings', (
      WidgetTester tester,
    ) async {
      int opened = 0;
      await pumpComponent(
        tester,
        CameraDeniedScreen(onOpenSettings: () async => opened++, onBack: () {}),
        chrome: PumpChrome.page,
      );

      expect(find.text("We can't verify without the camera"), findsOneWidget);
      expect(find.text('Open Settings'), findsOneWidget);

      await tester.tap(find.text('Open Settings'));
      await tester.pump();
      expect(opened, 1);
    });

    testWidgets('the human path is named, not drawn twice', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        CameraDeniedScreen(onOpenSettings: () async {}, onBack: () {}),
        chrome: PumpChrome.page,
      );

      // A managed device can restrict the camera outright, so Settings is not always
      // enough — the copy names the person who can arrange another way.
      expect(find.textContaining('talk to us'), findsOneWidget);
      // And FND-4's audit stays clean: no screen grows its own help button.
      expect(find.text('Get help'), findsNothing);
    });

    testWidgets('there is no blaming language anywhere on it (SF-19)', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        CameraDeniedScreen(onOpenSettings: () async {}, onBack: () {}),
        chrome: PumpChrome.page,
      );
      for (final String word in <String>[
        'denied',
        'refused',
        'failed',
        'error',
      ]) {
        expect(find.textContaining(word), findsNothing, reason: word);
      }
    });
  });

  group('ONB7-T07 — the recovery survives every scale', () {
    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-7/camera-denied',
        chrome: PumpChrome.page,
        builder: (BuildContext context) =>
            CameraDeniedScreen(onOpenSettings: () async {}, onBack: () {}),
      );
    });
  });
}
