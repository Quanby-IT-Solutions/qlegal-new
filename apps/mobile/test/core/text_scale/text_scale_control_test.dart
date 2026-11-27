import 'dart:ui' show Tristate;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_control.dart';
import 'package:mobile/core/text_scale/text_scale_scope.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../../support/target_measurement.dart';

/// The text-size control (SF-02) — the widget SET-1 mounts.
void main() {
  late SharedPreferences prefs;

  setUp(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  String labelOf(AppTextScale scale) => switch (scale) {
    AppTextScale.normal => 'Normal',
    AppTextScale.large => 'Large',
    AppTextScale.larger => 'Larger',
    AppTextScale.largest => 'Largest',
    AppTextScale.maximum => 'Biggest',
  };

  Widget control(BuildContext context) => QTextSizeControl(
    title: 'Text size',
    description: 'Choose the size that is easiest for you to read.',
    previewText: 'Your notarized document is ready to download.',
    stepLabel: labelOf,
    stepSemanticLabel: (AppTextScale scale, int index, int total) =>
        '${labelOf(scale)}, ${scale.percent} percent, $index of $total',
  );

  /// The control as the app mounts it: inside a [ProviderScope], beneath the
  /// [TextScaleScope] that applies the chosen step. Testing it without the scope would
  /// test a control that cannot show its own effect.
  Widget mounted(BuildContext context) => ProviderScope(
    overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    child: TextScaleScope(child: Builder(builder: control)),
  );

  Future<void> pumpControl(
    WidgetTester tester, {
    double textScale = 1.0,
  }) async {
    await pumpComponent(
      tester,
      Builder(builder: mounted),
      textScale: textScale,
    );
  }

  group('the control offers the steps', () {
    testWidgets('all five, labelled', (WidgetTester tester) async {
      await pumpControl(tester);

      for (final AppTextScale scale in AppTextScale.values) {
        expect(find.text(labelOf(scale)), findsOneWidget);
      }
    });

    testWidgets('with the preview and the description', (
      WidgetTester tester,
    ) async {
      await pumpControl(tester);

      expect(find.text('Text size'), findsOneWidget);
      expect(
        find.text('Your notarized document is ready to download.'),
        findsOneWidget,
      );
    });
  });

  group('choosing a step', () {
    testWidgets('applies it and persists it', (WidgetTester tester) async {
      await pumpControl(tester);

      await tester.tap(find.text('Larger'));
      await tester.pump();

      expect(prefs.getString('text_scale'), 'larger');
    });

    testWidgets('the preview grows with the choice', (
      WidgetTester tester,
    ) async {
      await pumpControl(tester);
      final double before = tester
          .getSize(find.text('Your notarized document is ready to download.'))
          .height;

      await tester.tap(find.text('Biggest'));
      await tester.pump();

      // The point of the preview: the effect is visible without leaving the screen.
      expect(
        tester
            .getSize(find.text('Your notarized document is ready to download.'))
            .height,
        greaterThan(before),
      );
    });
  });

  group('accessibility', () {
    testWidgets('selection is announced, with position and percentage', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpControl(tester);

      expect(
        find.bySemanticsLabel('Larger, 150 percent, 3 of 5'),
        findsOneWidget,
      );
      expect(
        tester
            .getSemantics(find.bySemanticsLabel('Normal, 100 percent, 1 of 5'))
            .getSemanticsData()
            .flagsCollection
            .isSelected,
        Tristate.isTrue,
      );

      handle.dispose();
    });

    testWidgets('selection carries a mark, not only a colour (SF-07)', (
      WidgetTester tester,
    ) async {
      await pumpControl(tester);

      // One filled radio mark, four empty ones — distinguishable in greyscale.
      expect(find.byIcon(Icons.radio_button_checked), findsOneWidget);
      expect(find.byIcon(Icons.radio_button_unchecked), findsNWidgets(4));
    });

    testWidgets('every step meets SF-10 and SF-11 at every scale', (
      WidgetTester tester,
    ) async {
      for (final double scale in SnapshotHarness.contractualScales) {
        final SemanticsHandle handle = tester.ensureSemantics();
        await pumpControl(tester, textScale: scale);

        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
        await expectLater(
          tester,
          meetsGuideline(minimumNeighbourSpacingGuideline),
        );
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));

        handle.dispose();
      }
    });
  });

  group('the control survives its own setting', () {
    testWidgets('every scale, through the harness', (
      WidgetTester tester,
    ) async {
      // The control that sets the text size is the one screen guaranteed to be looked at
      // while the text is at its largest, so it had better survive it.
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-2/text-size-control',
        builder: mounted,
      );
    });
  });
}
