import 'dart:ui' show Tristate;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show SemanticsData, SemanticsNode;
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/q_icon.dart';

/// NTF-19 finding 6 — at large text a Settings switch row stacks, and the switch itself
/// was drawn with an empty title, so a screen reader reached a switch with no name: the
/// title and description were separate nodes it read first. The switch node must carry
/// the label, and a toggle through the screen reader must send the tap event TalkBack
/// reads the new state from (the same rule as `switch_tap_announcement_test.dart`).
void main() {
  const String title = 'Vibration';
  const String subtitle = 'A short buzz when something finishes';

  Future<void> pump(WidgetTester tester, double scale, ValueChanged<bool> on) {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    return tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: MediaQuery(
          data: MediaQueryData(
            size: const Size(375, 667),
            textScaler: TextScaler.linear(scale),
          ),
          child: Scaffold(
            body: SingleChildScrollView(
              child: SettingsSwitchRow(
                icon: QIcons.phone,
                title: title,
                subtitle: subtitle,
                value: true,
                onChanged: on,
              ),
            ),
          ),
        ),
      ),
    );
  }

  for (final double scale in <double>[1, 1.5, 3.1]) {
    testWidgets('at ${scale}x the switch is one labelled node that announces', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      final List<String> sent = <String>[];
      tester.binding.defaultBinaryMessenger
          .setMockDecodedMessageHandler<dynamic>(SystemChannels.accessibility, (
            dynamic message,
          ) async {
            sent.add((message as Map<Object?, Object?>)['type']! as String);
            return null;
          });
      addTearDown(
        () => tester.binding.defaultBinaryMessenger
            .setMockDecodedMessageHandler<dynamic>(
              SystemChannels.accessibility,
              null,
            ),
      );
      bool? toggledTo;
      await pump(tester, scale, (bool v) => toggledTo = v);
      await tester.pumpAndSettle();

      final FinderBase<SemanticsNode> node = find.semantics.byPredicate(
        // The merged data is what a screen reader receives; a merged node's own
        // properties do not include what its children contribute.
        (SemanticsNode n) {
          // A node merged into its parent is not one a screen reader can reach.
          if (n.isMergedIntoParent) return false;
          final SemanticsData data = n.getSemanticsData();
          return data.flagsCollection.isToggled != Tristate.none &&
              data.label.contains(title) &&
              data.label.contains(subtitle);
        },
      );
      expect(node, findsOne, reason: 'the switch node carries its name');

      sent.clear();
      tester.semantics.tap(node);
      await tester.pumpAndSettle();
      expect(toggledTo, isFalse);
      expect(sent, contains('tap'));
      semantics.dispose();
    });
  }
}
