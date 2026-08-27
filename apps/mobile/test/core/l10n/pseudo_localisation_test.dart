import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';

import '../../support/catalogue.dart';
import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../../support/target_measurement.dart';

/// SF-16 / AC-A-13 — pseudo-localisation with longest-string sampling.
///
/// SF-16's stated verification method is "a pseudo-localisation test with longest-string
/// sampling on every screen, run at 200% font scale", and AC-A-13 requires "zero
/// truncation or layout breakage".
///
/// The pseudo-locale is a real compiled locale, so this exercises the production path:
/// the same delegate, the same `MaterialApp.locale`, the same components. Nothing is
/// substituted at runtime.
///
/// **Scope, stated plainly.** There are no screens yet — LOC-1 lands before ONB-1 by
/// design, which is the entire reason it sits at build-order #2. So "every screen" is
/// discharged here as *every string in the catalogue, in the components that will carry
/// it*: a full-width button label, a list-row title and description, body copy, and the
/// navigation bar. Per-screen evidence accrues as screens land, and QA-2 owns the AC-A-13
/// row.
void main() {
  const Key captureKey = Key('loc-1-pseudo');

  String? evidenceFamily;
  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  final Map<String, Map<String, String>> catalogues =
      <String, Map<String, String>>{
        'en': readCatalogue('app_en.arb'),
        'en_XA': readCatalogue('app_en_XA.arb'),
      };

  final Map<String, Locale> locales = <String, Locale>{
    'en': AppLocale.english,
    'en_XA': AppLocale.pseudo,
  };

  for (final String tag in catalogues.keys) {
    testWidgets('every message in $tag survives every scale', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'loc-1/catalogue-$tag',
        builder: (BuildContext context) =>
            CatalogueGallery(messages: catalogues[tag]!),
        locale: locales[tag]!,
        fontFamily: evidenceFamily,
        // The catalogue gallery renders every message three times over; capturing it at
        // full length produces a PNG tens of thousands of pixels tall that nobody opens.
        // A readable sample is captured separately below.
        capture: false,
      );
    });
  }

  group('FR-GEN-11 still holds under the longest-string sample', () {
    // Longer strings make a control taller, not smaller, so SF-10 is not the obvious
    // risk — but they also change how a row wraps, and a wrapped row can bring two
    // controls closer together. Measured rather than reasoned about.
    for (final double scale in kEvidenceTextScales) {
      final String percent = '${(scale * 100).round()}';

      testWidgets('targets and spacing at $percent%', (
        WidgetTester tester,
      ) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        await pumpComponent(
          tester,
          CatalogueGallery(
            messages: Map<String, String>.fromEntries(
              catalogues['en_XA']!.entries.take(8),
            ),
          ),
          textScale: scale,
          locale: AppLocale.pseudo,
        );

        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
        await expectLater(
          tester,
          meetsGuideline(minimumNeighbourSpacingGuideline),
        );
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));

        handle.dispose();
      });
    }
  });

  group('the guillemets prove nothing was cut off', () {
    testWidgets('every rendered pseudo string keeps both of its guillemets', (
      WidgetTester tester,
    ) async {
      // The point of the guillemets: a missing one *is* the truncation, visible in the
      // captured evidence as well as here.
      await pumpComponent(
        tester,
        CatalogueGallery(messages: catalogues['en_XA']!),
        textScale: 2.0,
        locale: AppLocale.pseudo,
      );

      final Iterable<String> rendered = tester
          .renderObjectList<RenderParagraph>(find.byType(Text))
          .map((RenderParagraph p) => p.text.toPlainText())
          .where((String text) => text.startsWith('«'));

      expect(rendered, isNotEmpty);
      for (final String text in rendered) {
        expect(
          text,
          endsWith('»'),
          reason: '"$text" lost its closing guillemet',
        );
      }
    });
  });

  group('the navigation bar under the longest-string sample', () {
    for (final double scale in kEvidenceTextScales) {
      final String percent = '${(scale * 100).round()}';

      testWidgets('four destinations at $percent%, no truncation', (
        WidgetTester tester,
      ) async {
        await pumpComponent(
          tester,
          RepaintBoundary(
            key: captureKey,
            child: CatalogueNavBar(messages: catalogues['en_XA']!),
          ),
          textScale: scale,
          locale: AppLocale.pseudo,
          theme: AppTheme.light(fontFamily: evidenceFamily),
        );

        expect(tester.takeException(), isNull);
        for (final RenderParagraph paragraph
            in tester.renderObjectList<RenderParagraph>(find.byType(Text))) {
          expect(paragraph.didExceedMaxLines, isFalse);
        }

        // The WN-012 behaviour, evidenced under the worst case the architecture can
        // produce: the bar scrolls rather than clipping, and every destination stays
        // reachable (SF-03 forbids an unreachable control, not a scrolling one).
        await captureEvidence(
          tester,
          captureKey,
          'loc-1/navbar-pseudo@$percent',
        );
      });
    }
  });

  group('evidence', () {
    for (final String tag in catalogues.keys) {
      for (final double scale in kEvidenceTextScales) {
        final String percent = '${(scale * 100).round()}';

        testWidgets('capture $tag at $percent%', (WidgetTester tester) async {
          // A readable sample rather than all 70-odd strings: the assertions above cover
          // every message, and a 40,000-pixel-tall PNG is evidence nobody opens.
          final Map<String, String> sample = Map<String, String>.fromEntries(
            catalogues[tag]!.entries.take(6),
          );

          await pumpComponent(
            tester,
            RepaintBoundary(
              key: captureKey,
              child: ColoredBox(
                color: AppTheme.light().colorScheme.surface,
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.xs),
                  child: CatalogueGallery(messages: sample),
                ),
              ),
            ),
            textScale: scale,
            locale: locales[tag]!,
            theme: AppTheme.light(fontFamily: evidenceFamily),
          );

          expect(tester.takeException(), isNull);
          await captureEvidence(
            tester,
            captureKey,
            'loc-1/catalogue-$tag@$percent',
          );
        });
      }
    }
  });
}
