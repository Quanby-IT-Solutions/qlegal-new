import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/shared/widgets/q_icon.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'notarioph_settings_test_support.dart';

/// `NPH-UI-4` — nothing on Settings says the same thing twice.
///
/// Three small things read as clutter to an older user: a "Continue" cue that looked like
/// a button and did nothing, a section heading repeating its only row, and two rows
/// sharing one icon. The cue is covered by the redesign geometry tests; the other two are
/// pinned here.
void main() {
  late SharedPreferences preferences;

  setUp(() async => preferences = await prepareSettingsPreferences());

  /// `NPH-UI-4` asked for "Privacy and my data" to appear once, as a row rather than as a
  /// group heading. `WN-290` removed the row with the data-rights screen behind it, so the
  /// clarity the ticket was about is now that the words are not on the screen at all — a
  /// heading for a destination that no longer exists would be the same defect wearing the
  /// other hat.
  testWidgets('"Privacy and my data" is gone, heading and row alike', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildSettings(preferences: preferences));

    expect(find.text('Privacy and my data'), findsNothing);
    expect(find.byKey(const Key('settings-row-privacy')), findsNothing);
  });

  testWidgets('Text size and Appearance carry different icons', (
    WidgetTester tester,
  ) async {
    await pumpSettingsSurface(tester, buildSettings(preferences: preferences));

    String iconOf(Finder row) => tester
        .widget<QIcon>(
          find.descendant(of: row, matching: find.byType(QIcon)).first,
        )
        .asset;

    final String textSize = iconOf(
      find.byKey(const Key('settings-group-display')),
    );
    final String appearance = iconOf(
      find.byKey(const Key('settings-row-appearance')),
    );
    expect(textSize, QIcons.textSize);
    expect(appearance, QIcons.settings);
  });

  /// UI pass 2026-10-14, finding 5: Text size drew a magnifier and a dropdown chevron
  /// beside siblings with ">", and Vibration drew a telephone handset.
  testWidgets('UIP5 — Text size and Vibration say what they are, and Text size '
      'ends in the same chevron as its siblings', (WidgetTester tester) async {
    await pumpSettingsSurface(tester, buildSettings(preferences: preferences));

    final Finder control = find.byKey(const Key('settings-text-size-control'));
    final Iterable<String> icons = tester
        .widgetList<QIcon>(
          find.descendant(of: control, matching: find.byType(QIcon)),
        )
        .map((QIcon i) => i.asset);
    expect(icons, contains(QIcons.textSize));
    expect(icons, contains(QIcons.next));
    expect(icons, isNot(contains(QIcons.search)));
    expect(
      find.descendant(of: control, matching: find.byIcon(Icons.expand_more)),
      findsNothing,
    );

    final Finder vibration = find.ancestor(
      of: find.text('Vibration'),
      matching: find.byType(Row),
    );
    final Iterable<String> rowIcons = tester
        .widgetList<QIcon>(
          find.descendant(of: vibration.first, matching: find.byType(QIcon)),
        )
        .map((QIcon i) => i.asset);
    expect(rowIcons, contains(QIcons.vibration));
    expect(rowIcons, isNot(contains(QIcons.phone)));
  });
}
