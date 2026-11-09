import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../support/harness.dart';
import 'support/notario_screen_entry.dart';
import 'support/notario_screen_manifest.dart';

/// MQA-13 (iOS walk, 2026-11-09, `1109-03`, `04`, `09`): Back sat at three insets across
/// the document page, the reader and the void form, and a sweep of every screen found
/// eight more 12pt in from the edge (signing, session, camera denied) and the lobby's
/// centred. Every Back now starts at the page gutter. This guard keeps it there for every
/// screen the design pack renders.
void main() {
  late List<NotarioScreenEntry> screens;
  setUpAll(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    screens = NotarioScreenManifest.screens(
      await SharedPreferences.getInstance(),
    );
  });

  testWidgets('MQA13-Back every Back starts at the page gutter', (
    WidgetTester tester,
  ) async {
    final List<String> off = <String>[];
    int checked = 0;
    for (final NotarioScreenEntry entry in screens) {
      await pumpComponent(
        tester,
        Builder(builder: entry.builder),
        surfaceSize: kSmallestSupportedScreen,
        chrome: PumpChrome.page,
      );
      tester.takeException();
      final Finder back = find.byType(QBackControl);
      if (back.evaluate().isEmpty) continue;
      checked++;
      final double left = tester.getRect(back.first).left;
      if ((left - AppLayout.pageGutter).abs() > 0.5) {
        off.add('${entry.fileName}: $left');
      }
    }
    expect(checked, greaterThan(40), reason: 'the sweep reached the screens');
    expect(off, isEmpty);
  });
}
