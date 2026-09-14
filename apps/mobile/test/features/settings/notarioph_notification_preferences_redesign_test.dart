import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import 'notarioph_settings_test_support.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('notification categories share one compact divider group', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildNotifications());

    final Finder group = find.byKey(const Key('notification-category-group'));
    expect(group, findsOneWidget);
    expect(
      find.descendant(of: group, matching: find.byType(Divider)),
      findsNWidgets(NotificationCategory.values.length - 1),
    );
  });

  testWidgets(
    'notification first viewport contains every intersecting action',
    (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'task-6/notification-action-boundary',
        builder: (_) => buildNotifications(),
        scales: const <double>[1],
        chrome: PumpChrome.page,
        surfaceSize: referenceViewport,
        capture: false,
        capturePadding: EdgeInsets.zero,
        checkGuardRail: false,
        checkAccessibility: false,
      );

      expectInsideViewport(
        tester.getRect(find.byType(QBackControl)),
        referenceViewport,
        reason: 'back control',
      );

      final Finder categoryGroup = find.byKey(
        const Key('notification-category-group'),
      );
      final Finder quietHours = find.byKey(
        const Key('notification-quiet-hours-group'),
      );
      final Finder override = find.byKey(
        const Key('notification-quiet-hours-override-group'),
      );
      for (final (Finder finder, String reason) in <(Finder, String)>[
        (categoryGroup, 'category group'),
        (quietHours, 'quiet hours'),
      ]) {
        expectInsideViewport(
          tester.getRect(finder),
          referenceViewport,
          reason: reason,
        );
      }
      final Rect overrideRect = tester.getRect(override);
      if (overrideRect.top < referenceViewport.height) {
        expectInsideViewport(
          overrideRect,
          referenceViewport,
          reason: 'intersecting override action',
        );
      }
      final Finder cue = find.byKey(
        const Key('notification-override-continuation'),
      );
      expectInsideViewport(
        tester.getRect(cue),
        referenceViewport,
        reason: 'localized continuation cue',
      );
      expect(
        find.descendant(of: cue, matching: find.byType(InkWell)),
        findsNothing,
      );
    },
  );

  testWidgets('notification sections keep compact natural flow', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildNotifications());

    final Rect categoryGroup = tester.getRect(
      find.byKey(const Key('notification-category-group')),
    );
    final Rect firstCue = tester.getRect(
      find.byKey(const Key('notification-continuation')),
    );
    final Rect quietHours = tester.getRect(
      find.byKey(const Key('notification-quiet-hours-group')),
    );
    final Rect overrideCue = tester.getRect(
      find.byKey(const Key('notification-override-continuation')),
    );
    final Rect override = tester.getRect(
      find.byKey(const Key('notification-quiet-hours-override-group')),
    );
    expect(firstCue.top - categoryGroup.bottom, lessThanOrEqualTo(16));
    expect(quietHours.top - firstCue.bottom, lessThanOrEqualTo(96));
    expect(overrideCue.top - quietHours.bottom, lessThanOrEqualTo(16));
    expect(override.top - overrideCue.bottom, lessThanOrEqualTo(96));
  });

  testWidgets(
    'notification switches remain hit-testable at every short-phone scale',
    (WidgetTester tester) async {
      for (final double scale in <double>[1, 1.5, 2, 3.1]) {
        final Set<NotificationCategory> changed = <NotificationCategory>{};
        int quietHoursChanges = 0;
        int overrideChanges = 0;
        await pumpSettingsSurface(
          tester,
          buildNotifications(
            onCategoryChanged: (NotificationCategory category, bool _) =>
                changed.add(category),
            onQuietHoursChanged: (QuietHours? _) => quietHoursChanges++,
            onOverrideChanged: (bool _) => overrideChanges++,
          ),
          surfaceSize: shortPhoneViewport,
          textScale: scale,
        );

        final List<(Finder, VoidCallback)> actions = <(Finder, VoidCallback)>[
          for (final NotificationCategory category
              in NotificationCategory.values)
            (
              find.descendant(
                of: find.byKey(Key('notification-category-${category.name}')),
                matching: find.byType(Switch),
              ),
              () => expect(changed, contains(category)),
            ),
          (
            find.descendant(
              of: find.byKey(const Key('notification-quiet-hours-group')),
              matching: find.byType(Switch),
            ),
            () => expect(quietHoursChanges, 1),
          ),
          (
            find.descendant(
              of: find.byKey(
                const Key('notification-quiet-hours-override-group'),
              ),
              matching: find.byType(Switch),
            ),
            () => expect(overrideChanges, 1),
          ),
        ];
        for (final (Finder finder, VoidCallback verify) in actions) {
          await tester.ensureVisible(finder);
          await tester.pumpAndSettle();
          await tester.tap(finder);
          await tester.pump();
          verify();
          expect(tester.takeException(), isNull);
        }
      }
    },
  );

  testWidgets('notification quiet-hours survives 100/150/200/310%', (
    WidgetTester tester,
  ) async {
    await verifySettingsViewport(
      tester,
      name: 'task-6/notifications-quiet-hours',
      builder: (_) => buildNotifications(),
    );
  });
}
