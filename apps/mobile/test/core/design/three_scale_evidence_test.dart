import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';

import '../../support/component_gallery.dart';
import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SF-03 / AC-A-01 — the component library at 100%, 150% and 200% font scale.
///
/// The Standard Definition of Done requires "screenshots at 100% / 150% / 200% font scale
/// … zero layout defects", and SF-03 requires that at 200% there be "no truncation,
/// clipping, overlap, or unreachable control" and that layouts "reflow and scroll rather
/// than shrink text".
///
/// **Runs on the FND-2 snapshot harness.** FND-1 shipped a stopgap capture loop because it
/// owed three-scale evidence before FND-2 existed; that loop is gone and this file now
/// makes the same one-line call every screen ticket makes. DOMAIN-MODEL's "one capture
/// path, no second harness" is a property of the code, not a note in a comment.
///
/// The greyscale pass below stays here: it is a different render (SF-07, AC-A-03), not a
/// different scale, and it belongs to FND-1's contrast work rather than to FND-2's rig.
void main() {
  const Key captureKey = Key('fnd-1-evidence');

  /// The family the evidence is rendered in.
  ///
  /// The shipped theme names no family (DES-16 is open item #12, so the app uses the
  /// platform default). Roboto *is* one of the two platform defaults, and naming it here
  /// is what makes the captured images legible instead of rows of filled boxes.
  String? evidenceFamily;

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  for (final GallerySection section in ComponentGallery.sections()) {
    testWidgets('${section.name} survives every scale', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'fnd-1/${section.name}',
        builder: section.build,
        fontFamily: evidenceFamily,
        // PAL-84 (Miguel, 2026-10-07): the bar is four equal cells so all four tabs stay
        // on screen. Its labels reach their cell width by 200%, so they cannot keep
        // growing to 310% without scrolling or splitting a word; DES-20's growth check is
        // exempted for this section only. Overflow, clipping and lost targets still run.
        checkTextGrowth: section.name != 'navigation',
      );
    });
  }

  // ── SF-07 / AC-A-03 — greyscale ───────────────────────────────────────────
  //
  // "Greyscale render of every screen demonstrates that no information depends on colour
  // alone." Rendering through a zero-saturation filter is the render; the components make
  // it pass by pairing every colour with a mark — a distinct icon per status tone, a
  // distinct icon per checkmark state, a filled-versus-outline nav icon, an error icon
  // beside the error message.
  for (final GallerySection section in ComponentGallery.sections()) {
    testWidgets('${section.name} in greyscale (SF-07)', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        // The filter sits *inside* the boundary: `toImage` captures the boundary's own
        // subtree, so a filter applied above it would never reach the file.
        RepaintBoundary(
          key: captureKey,
          child: ColorFiltered(
            colorFilter: const ColorFilter.matrix(<double>[
              0.2126, 0.7152, 0.0722, 0, 0, //
              0.2126, 0.7152, 0.0722, 0, 0, //
              0.2126, 0.7152, 0.0722, 0, 0, //
              0, 0, 0, 1, 0, //
            ]),
            child: ColoredBox(
              color: AppTheme.light().colorScheme.surface,
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.xs),
                child: Builder(builder: section.build),
              ),
            ),
          ),
        ),
        theme: AppTheme.light(fontFamily: evidenceFamily),
      );

      expect(tester.takeException(), isNull);
      await captureEvidence(
        tester,
        captureKey,
        'fnd-1/${section.name}@greyscale',
      );
    });
  }
}
