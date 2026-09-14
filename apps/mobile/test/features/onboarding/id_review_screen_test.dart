import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/presentation/screens/id_review_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-8 AC 3 — "equally discoverable" Retake and Use this photo.
void main() {
  Widget review({VoidCallback? onRetake, VoidCallback? onUse}) =>
      IdReviewScreen(
        preview: const SizedBox(height: 160, key: Key('preview')),
        onRetake: onRetake ?? () {},
        onUse: onUse ?? () {},
      );

  group('ONB8-T08 — neither choice is nudged (AC 3)', () {
    testWidgets('both are present, and both work', (WidgetTester tester) async {
      int retakes = 0;
      int uses = 0;
      await pumpComponent(
        tester,
        review(onRetake: () => retakes++, onUse: () => uses++),
        chrome: PumpChrome.page,
      );

      expect(find.text('Does this look right?'), findsOneWidget);
      expect(find.byKey(const Key('preview')), findsOneWidget);

      await tester.tap(find.text('Retake'));
      await tester.pump();
      await tester.tap(find.text('Use this photo'));
      await tester.pump();

      expect(retakes, 1);
      expect(uses, 1);
    });

    testWidgets('they are the same variant — neither is the "real" button', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, review(), chrome: PumpChrome.page);

      final List<QButton> buttons = tester
          .widgetList<QButton>(find.byType(QButton))
          .toList();
      expect(buttons, hasLength(2));
      expect(
        buttons.map((QButton b) => b.variant).toSet(),
        hasLength(1),
        reason:
            'a primary beside a text link nudges toward keeping the photo, and the nudge '
            'is what produces a rejected capture two screens later',
      );
    });

    testWidgets('they are the same width', (WidgetTester tester) async {
      await pumpComponent(tester, review(), chrome: PumpChrome.page);

      expect(
        tester.getSize(find.widgetWithText(QButton, 'Retake')).width,
        tester.getSize(find.widgetWithText(QButton, 'Use this photo')).width,
      );
    });

    testWidgets('Retake is nearest the question, because it costs nothing', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, review(), chrome: PumpChrome.page);

      expect(
        tester.getRect(find.text('Retake')).top,
        lessThan(tester.getRect(find.text('Use this photo')).top),
      );
    });
  });

  group('ONB8-T09 — it survives every scale', () {
    testWidgets('390x844 keeps title, preview, and both actions separated', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        review(),
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
      );
      final Rect progress = tester.getRect(
        find.byKey(const Key('id-review-progress')),
      );
      final Rect title = tester.getRect(
        find.byKey(const Key('id-review-title')),
      );
      final Rect preview = tester.getRect(
        find.byKey(const Key('id-review-last-content')),
      );
      final Rect action = tester.getRect(
        find.byKey(const Key('id-review-primary')),
      );
      final Rect secondary = tester.getRect(
        find.byKey(const Key('id-review-secondary')),
      );
      expectInsideTask2Surface(title);
      expectInsideTask2Surface(preview);
      expectInsideTask2Surface(action);
      expectInsideTask2Surface(secondary);
      expectVerticallySeparated(preview, action);
      expect(
        action.top - preview.bottom,
        lessThanOrEqualTo(AppSpacing.xl),
        reason:
            'review choices belong with the preview, not across a blank void',
      );
      expectVerticallySeparated(action, secondary);
      expect(progress.top, greaterThanOrEqualTo(AppSpacing.xl));
      expect(progress.bottom, lessThanOrEqualTo(title.top));
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));
      expect(action.bottom, lessThanOrEqualTo(844));
      expect(preview.bottom, lessThanOrEqualTo(action.top));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-8/id-review',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => review(),
      );
    });
  });
}
