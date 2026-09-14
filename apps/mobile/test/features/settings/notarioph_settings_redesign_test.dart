import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_provider.dart';
import 'package:mobile/shared/widgets/q_continuation_cue.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import 'notarioph_settings_test_support.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late SharedPreferences preferences;

  setUp(() async => preferences = await prepareSettingsPreferences());

  testWidgets('settings is one viewport-sized scroll screen with 24dp groups', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildSettings(preferences: preferences));

    expect(
      tester.getSize(find.byKey(const Key('settings-screen-viewport'))),
      referenceViewport,
    );
    expect(find.byKey(const Key('settings-screen-scroll')), findsOneWidget);
    expect(find.byKey(const Key('settings-profile-summary')), findsOneWidget);
    for (final String group in <String>[
      'display',
      'feedback',
      'privacy',
      'about',
    ]) {
      final Rect rect = tester.getRect(
        find.byKey(Key('settings-group-$group')),
      );
      expect(rect.left, 24, reason: '$group left gutter');
      expect(rect.right, 366, reason: '$group right gutter');
    }
  });

  testWidgets('settings groups expose compact whole-row targets and dividers', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildSettings(preferences: preferences));

    for (final String row in <String>[
      'appearance',
      'language',
      'haptics',
      'sounds',
      'notifications',
      'privacy',
      'legal',
      'contact',
    ]) {
      expect(find.byKey(Key('settings-row-$row')), findsOneWidget);
    }
    expect(
      tester.getSize(find.byKey(const Key('settings-row-language'))).height,
      greaterThanOrEqualTo(48),
    );
    expect(
      find.descendant(
        of: find.byKey(const Key('settings-group-feedback')),
        matching: find.byType(Divider),
      ),
      findsOneWidget,
    );
  });

  testWidgets('settings describes and opens the light appearance state', (
    WidgetTester tester,
  ) async {
    int opened = 0;
    await pumpSettingsSurface(
      tester,
      buildSettings(preferences: preferences, onAppearance: () => opened++),
    );

    expect(find.text('Light appearance'), findsOneWidget);
    await tester.tap(find.byKey(const Key('settings-row-appearance')));
    await tester.pump();
    expect(opened, 1);
  });

  testWidgets(
    'settings first viewport fully contains feedback and Notifications',
    (WidgetTester tester) async {
      int hapticTaps = 0;
      int soundTaps = 0;
      int notificationTaps = 0;
      await SnapshotHarness.verify(
        tester,
        name: 'task-6/settings-single-cue-geometry',
        builder: (_) => buildSettings(
          preferences: preferences,
          onHapticChanged: (bool _) => hapticTaps++,
          onSoundChanged: (bool _) => soundTaps++,
          onNotifications: () => notificationTaps++,
        ),
        scales: const <double>[1],
        chrome: PumpChrome.page,
        surfaceSize: referenceViewport,
        capture: false,
        checkGuardRail: false,
        checkAccessibility: false,
      );

      expect(find.byType(QContinuationCue), findsOneWidget);
      final Rect feedback = tester.getRect(
        find.byKey(const Key('settings-group-feedback')),
      );
      final Rect cue = tester.getRect(
        find.byKey(const Key('settings-main-continuation')),
      );
      final Rect notifications = tester.getRect(
        find.byKey(const Key('settings-group-feedback-notifications')),
      );
      expect(feedback.bottom, lessThanOrEqualTo(cue.top));
      expect(cue.bottom, lessThanOrEqualTo(notifications.top));
      expect(cue.top - feedback.bottom, lessThanOrEqualTo(16));
      expect(notifications.top - cue.bottom, lessThanOrEqualTo(16));
      for (final String row in <String>['haptics', 'sounds', 'notifications']) {
        expectInsideViewport(
          tester.getRect(find.byKey(Key('settings-row-$row'))),
          referenceViewport,
          reason: row,
        );
      }

      await tester.tap(find.byKey(const Key('settings-row-haptics')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('settings-row-sounds')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('settings-row-notifications')));
      await tester.pump();
      expect((hapticTaps, soundTaps, notificationTaps), (1, 1, 1));
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('compact text-size control updates the existing controller', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildSettings(preferences: preferences));
    final ProviderContainer container = ProviderScope.containerOf(
      tester.element(find.byKey(const Key('settings-text-size-control'))),
    );
    expect(container.read(textScaleControllerProvider), AppTextScale.normal);

    await tester.tap(find.byKey(const Key('settings-text-size-control')));
    await tester.pumpAndSettle();
    await tester.tap(
      find.byWidgetPredicate(
        (Widget widget) =>
            widget is PopupMenuItem<AppTextScale> &&
            widget.value == AppTextScale.maximum,
      ),
    );
    await tester.pumpAndSettle();
    expect(container.read(textScaleControllerProvider), AppTextScale.maximum);
  });

  testWidgets('lower settings actions remain tappable on a short phone', (
    WidgetTester tester,
  ) async {
    int notificationTaps = 0;
    int privacyTaps = 0;
    await pumpSettingsSurface(
      tester,
      buildSettings(
        preferences: preferences,
        onNotifications: () => notificationTaps++,
        onPrivacy: () => privacyTaps++,
      ),
      surfaceSize: shortPhoneViewport,
    );

    for (final (Key key, VoidCallback verify) in <(Key, VoidCallback)>[
      (
        const Key('settings-row-notifications'),
        () => expect(notificationTaps, 1),
      ),
      (const Key('settings-row-privacy'), () => expect(privacyTaps, 1)),
    ]) {
      await tester.ensureVisible(find.byKey(key));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(key));
      await tester.pump();
      verify();
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets('settings survives 100/150/200/310%', (
    WidgetTester tester,
  ) async {
    await verifySettingsViewport(
      tester,
      name: 'task-6/settings-normal',
      builder: (_) => buildSettings(preferences: preferences),
    );
  });

  testWidgets('settings remains reachable at every short-phone scale', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verify(
      tester,
      name: 'task-6/short-phone-settings',
      builder: (_) => buildSettings(preferences: preferences),
      surfaceSize: shortPhoneViewport,
      chrome: PumpChrome.page,
      capture: false,
    );
  });
}
