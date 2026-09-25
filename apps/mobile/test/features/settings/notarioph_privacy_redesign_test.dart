import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import 'notarioph_settings_test_support.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('privacy keeps complete rights cards in natural order', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildPrivacy());

    final Rect cue = tester.getRect(
      find.byKey(const Key('privacy-continuation')),
    );
    // The first right, the cue, then the rest — `viewConsents` and `withdrawConsent`
    // used to hold these two positions. Both left `DataRight`: viewing and withdrawing a
    // consent are done on the consent record itself now.
    final Rect precedingRight = tester.getRect(
      find.byKey(const Key('privacy-right-requestCopy')),
    );
    final Rect nextRight = tester.getRect(
      find.byKey(const Key('privacy-right-deleteAccount')),
    );
    expect(precedingRight.bottom, lessThanOrEqualTo(cue.top));
    expect(cue.bottom, lessThanOrEqualTo(nextRight.top));
    expect(nextRight.top - cue.bottom, lessThanOrEqualTo(16));
    final Finder cueFinder = find.byKey(const Key('privacy-continuation'));
    expect(
      find.descendant(of: cueFinder, matching: find.text('Continue')),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: cueFinder,
        matching: find.text('Delete my account'),
      ),
      findsNothing,
      reason: 'the noninteractive cue must not repeat the actionable title',
    );
  });

  testWidgets('privacy unavailable state survives 100/150/200/310%', (
    WidgetTester tester,
  ) async {
    await verifySettingsViewport(
      tester,
      name: 'task-6/privacy-unavailable',
      builder: (_) => buildPrivacy(),
    );
  });

  testWidgets('privacy remains reachable at every short-phone scale', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verify(
      tester,
      name: 'task-6/short-phone-privacy',
      builder: (_) => buildPrivacy(),
      surfaceSize: shortPhoneViewport,
      chrome: PumpChrome.page,
      capture: false,
    );
  });

  testWidgets('privacy does not restore another detail scroll offset', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(
      tester,
      buildPrivacy(),
      surfaceSize: shortPhoneViewport,
      textScale: 3.1,
    );
    final ScrollableState scroll = tester.state<ScrollableState>(
      find.descendant(
        of: find.byKey(const Key('settings-detail-scroll')),
        matching: find.byType(Scrollable),
      ),
    );
    scroll.position.jumpTo(scroll.position.maxScrollExtent);
    await tester.pump();

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    await pumpSettingsSurface(tester, buildPrivacy());

    expect(tester.getTopLeft(find.byType(QBackControl)).dy, 24);
  });
}
