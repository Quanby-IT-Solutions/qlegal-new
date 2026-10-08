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
    expect(textSize, QIcons.search);
    expect(appearance, QIcons.settings);
  });
}
