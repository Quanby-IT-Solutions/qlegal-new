import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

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
    final Rect precedingRight = tester.getRect(
      find.byKey(const Key('privacy-right-viewConsents')),
    );
    final Rect nextRight = tester.getRect(
      find.byKey(const Key('privacy-right-withdrawConsent')),
    );
    expect(precedingRight.bottom, lessThanOrEqualTo(cue.top));
    expect(cue.bottom, lessThanOrEqualTo(nextRight.top));
    expect(nextRight.top - cue.bottom, lessThanOrEqualTo(16));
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
}
