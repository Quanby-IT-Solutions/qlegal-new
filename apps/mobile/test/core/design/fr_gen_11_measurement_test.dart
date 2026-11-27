import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/component_gallery.dart';
import '../../support/harness.dart';
import '../../support/target_measurement.dart';

/// FR-GEN-11 — the layout rules, measured.
///
/// FR-GEN-11 makes FND-1 the single owner of touch-target sizing (SF-10), neighbour
/// spacing (SF-11) and the gesture tap-equivalent rule (SF-14), and requires the result to
/// be "verified by an automated measurement/lint check, not by inspection alone".
///
/// Every section of the component gallery is measured at all three evidence scales,
/// because a control that clears 48 dp at 100% can be pushed below it by a neighbour that
/// grew at 200%.
///
/// The negative tests at the end are load-bearing. A measurement that has never failed is
/// not known to measure anything, so each guideline is also run against a layout built to
/// violate it, and asserted to fail.
void main() {
  group('SF-10 — every interactive element is at least 44 pt / 48 dp', () {
    for (final double scale in kEvidenceTextScales) {
      for (final GallerySection section in ComponentGallery.sections()) {
        testWidgets('${section.name} at ${(scale * 100).round()}% font scale', (
          WidgetTester tester,
        ) async {
          final SemanticsHandle handle = tester.ensureSemantics();
          await pumpComponent(
            tester,
            Builder(builder: section.build),
            textScale: scale,
          );

          // Both platform floors, deliberately: 48 dp satisfies Android and 44 pt
          // satisfies iOS, and AppSizing.minTouchTarget is set to the larger so a
          // single number cannot pass one and fail the other.
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));

          handle.dispose();
        });
      }
    }
  });

  group('SF-11 — adjacent interactive elements are separated', () {
    for (final double scale in kEvidenceTextScales) {
      for (final GallerySection section in ComponentGallery.sections()) {
        testWidgets('${section.name} at ${(scale * 100).round()}% font scale', (
          WidgetTester tester,
        ) async {
          final SemanticsHandle handle = tester.ensureSemantics();
          await pumpComponent(
            tester,
            Builder(builder: section.build),
            textScale: scale,
          );

          await expectLater(
            tester,
            meetsGuideline(minimumNeighbourSpacingGuideline),
          );

          handle.dispose();
        });
      }
    }

    testWidgets('a destructive action keeps 16 dp of clear space around it', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        const QConfirmationDialog(
          title: 'Delete Authorization Letter?',
          consequence: 'This cannot be undone.',
          confirmLabel: 'Delete document',
          cancelLabel: 'Keep document',
        ),
      );

      await expectLater(
        tester,
        meetsGuideline(destructiveNeighbourSpacingGuideline),
      );

      handle.dispose();
    });
  });

  group('SF-30 — every interactive element is labelled', () {
    for (final GallerySection section in ComponentGallery.sections()) {
      testWidgets(section.name, (WidgetTester tester) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        await pumpComponent(tester, Builder(builder: section.build));

        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));

        handle.dispose();
      });
    }
  });

  group('SF-30 — focus order follows reading order', () {
    for (final GallerySection section in ComponentGallery.sections()) {
      testWidgets(section.name, (WidgetTester tester) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        await pumpComponent(tester, Builder(builder: section.build));

        await expectLater(tester, meetsGuideline(focusOrderGuideline));

        handle.dispose();
      });
    }

    testWidgets('the confirmation dialog reaches the safe option first', (
      WidgetTester tester,
    ) async {
      // The focus-order case that matters most: SF-24 requires the safe option first,
      // and "first" has to mean first for a screen-reader user too.
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        const QConfirmationDialog(
          title: 'Delete Authorization Letter?',
          consequence: 'This cannot be undone.',
          confirmLabel: 'Delete document',
          cancelLabel: 'Keep document',
        ),
      );

      final List<String> order = measureTapTargets(
        tester,
      ).map((MeasuredTarget t) => t.label).toList();
      expect(
        order.indexOf('Keep document'),
        lessThan(order.indexOf('Delete document')),
      );

      handle.dispose();
    });
  });

  group('DES-28 — at most one primary action per screen', () {
    testWidgets('a screen with one primary passes', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        Column(
          children: <Widget>[
            QButton.primary(label: 'Continue', onPressed: () {}),
            QButton.secondary(label: 'Go back', onPressed: () {}),
            const QButton.tertiary(
              label: 'Change email',
              onPressed: null,
              disabledReason: 'Not while your code is being sent.',
            ),
          ],
        ),
      );
      await expectLater(tester, meetsGuideline(singlePrimaryActionGuideline));
    });
  });

  group('SF-14 — every gesture exposes a simple-tap equivalent', () {
    testWidgets(
      'the signature control cannot be built without one, and it works',
      (WidgetTester tester) async {
        bool typedInstead = false;
        await pumpComponent(
          tester,
          QSignaturePad(
            controller: QSignatureController(),
            instruction: 'Sign inside the box using your finger.',
            clearLabel: 'Clear and start again',
            confirmLabel: 'Use this signature',
            emptyConfirmReason: 'Draw your signature in the box above first.',
            semanticLabel: 'Signature area',
            tapAlternative: QTapEquivalent(
              label: 'Type my signature instead',
              onTap: () => typedInstead = true,
            ),
            onConfirmed: (QSignature _) {},
          ),
        );

        // The equivalent is on the screen, not behind a menu or a long-press.
        expect(find.text('Type my signature instead'), findsOneWidget);

        await tester.tap(find.text('Type my signature instead'));
        await tester.pump();

        // And it does something. AC-A-12 requires a *demonstrated* equivalent.
        expect(typedInstead, isTrue);
      },
    );
  });

  // ── Negative proofs ───────────────────────────────────────────────────────
  //
  // Each guideline is run against a layout built to break it. Without these, a
  // measurement that silently returns "pass" for everything would look identical to a
  // measurement that works.
  group('the measurement actually measures', () {
    testWidgets('an undersized target fails the SF-10 guideline', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        Semantics(
          button: true,
          label: 'Too small',
          child: GestureDetector(
            onTap: () {},
            child: const SizedBox(width: 24, height: 24),
          ),
        ),
      );

      final Evaluation result = await androidTapTargetGuideline.evaluate(
        tester,
      );
      expect(result.passed, isFalse);

      handle.dispose();
    });

    testWidgets('two touching targets fail the SF-11 guideline', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        Column(
          children: <Widget>[
            QButton.primary(label: 'First', onPressed: () {}),
            // No spacer: the two buttons are flush, which is the SF-11 failure.
            QButton.secondary(label: 'Second', onPressed: () {}),
          ],
        ),
      );

      final Evaluation result = await minimumNeighbourSpacingGuideline.evaluate(
        tester,
      );
      expect(result.passed, isFalse);
      expect(result.reason, contains('SF-11'));

      handle.dispose();
    });

    testWidgets(
      'a 12 dp gap fails the destructive 16 dp guideline but passes the 8 dp one',
      (WidgetTester tester) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        await pumpComponent(
          tester,
          Column(
            children: <Widget>[
              QButton.secondary(label: 'Keep document', onPressed: () {}),
              const SizedBox(height: AppSpacing.sm),
              QButton.destructive(label: 'Delete document', onPressed: () {}),
            ],
          ),
        );

        expect(
          (await minimumNeighbourSpacingGuideline.evaluate(tester)).passed,
          isTrue,
        );
        expect(
          (await destructiveNeighbourSpacingGuideline.evaluate(tester)).passed,
          isFalse,
        );

        handle.dispose();
      },
    );

    testWidgets('two primary actions fail the DES-28 guideline', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        Column(
          children: <Widget>[
            QButton.primary(label: 'Continue', onPressed: () {}),
            const SizedBox(height: AppSpacing.md),
            QButton.primary(label: 'Skip', onPressed: () {}),
          ],
        ),
      );

      final Evaluation result = await singlePrimaryActionGuideline.evaluate(
        tester,
      );
      expect(result.passed, isFalse);
      expect(result.reason, contains('DES-28'));
    });

    testWidgets('a reversed reading order fails the focus-order guideline', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        Column(
          verticalDirection: VerticalDirection.up,
          children: <Widget>[
            QButton.primary(label: 'First', onPressed: () {}),
            const SizedBox(height: AppSpacing.md),
            QButton.secondary(label: 'Second', onPressed: () {}),
          ],
        ),
      );

      final Evaluation result = await focusOrderGuideline.evaluate(tester);
      expect(result.passed, isFalse);
      expect(result.reason, contains('SF-30'));

      handle.dispose();
    });

    testWidgets('an unlabelled control fails the SF-30 guideline', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        GestureDetector(
          onTap: () {},
          child: const SizedBox(
            width: AppSizing.minTouchTarget,
            height: AppSizing.minTouchTarget,
          ),
        ),
      );

      final Evaluation result = await labeledTapTargetGuideline.evaluate(
        tester,
      );
      expect(result.passed, isFalse);

      handle.dispose();
    });
  });
}
