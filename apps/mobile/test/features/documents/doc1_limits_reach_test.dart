import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';

import 'package:mobile/core/theme/app_theme.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';

/// QA-DOC-1 AC1 — the limits have to **reach the user** before the picker opens.
///
/// `DOC1-T02` already asserts the notice is on the screen, and it is. Nothing asserted
/// *where*, and on the smallest screen the app supports the answer is 224 logical pixels
/// below the fold: the card is the last thing in the column, under all three source tiles.
/// A user taps "Take photos of paper pages", the OS picker opens, and the sentence naming
/// what the server will accept was never on screen.
///
/// The screen's own comment says the limits are stated "before anything is chosen", which
/// is the right intent — this asserts the geometry that makes it true.
void main() {
  Widget screen(BuildContext context) => AnalyticsScope(
    service: AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    ),
    child: const AddDocumentScreen(onChoose: _ignore, onBack: _ignoreVoid),
  );

  group('DOC1-T07 — the limits are read before a source is tapped (AC1)', () {
    testWidgets('the notice is above the first source, not under the last', (
      WidgetTester tester,
    ) async {
      // **The evidence fonts, not the test default.** `flutter_test` ships a font whose
      // glyphs are all identical boxes, so every line wraps somewhere a real phone does
      // not — a first measurement taken under it put the third source tile below the fold
      // when the rendered capture plainly shows it on screen. `SnapshotHarness` loads
      // Roboto for exactly this reason; a geometry assertion has to use the same metrics.
      await pumpComponent(
        tester,
        Builder(builder: screen),
        chrome: PumpChrome.bare,
        theme: AppTheme.light(fontFamily: await ensureEvidenceFonts(tester)),
      );

      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final String limits = AddDocumentScreen.limitsFor(
        l10n,
        const UploadConstraints.undecided(),
      );

      final double fold = tester.getSize(find.byType(Scaffold).first).height;
      final double limitsTop = tester.getTopLeft(find.text(limits)).dy;
      final double firstSource = tester
          .getTopLeft(
            find.text(
              AddDocumentScreen.titleFor(l10n, DocumentSource.values.first),
            ),
          )
          .dy;

      expect(
        limitsTop,
        lessThan(fold),
        reason:
            'the limits sit ${(limitsTop - fold).round()} logical pixels below the fold '
            'on a ${kSmallestSupportedScreen.width.round()}x'
            '${kSmallestSupportedScreen.height.round()} screen, so a user who taps a '
            'source without scrolling opens the picker having never read them — which is '
            'the one thing AC1 asks for',
      );

      expect(
        limitsTop,
        lessThan(firstSource),
        reason:
            'AC1 is "shown before the picker opens". Any source can be tapped first, so '
            'the only placement that holds for all three is above all three',
      );
    });

    /// **The reason the fold check is not enough on its own.** At 200% the column is three
    /// and a half screens tall whatever the order, so "above the fold" stops being
    /// achievable and "above the first source" is what still means something.
    testWidgets('and stays above the first source at 200%', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        Builder(builder: screen),
        chrome: PumpChrome.bare,
        textScale: 2.0,
        theme: AppTheme.light(fontFamily: await ensureEvidenceFonts(tester)),
      );

      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final String limits = AddDocumentScreen.limitsFor(
        l10n,
        const UploadConstraints.undecided(),
      );

      expect(
        tester.getTopLeft(find.text(limits)).dy,
        lessThan(
          tester
              .getTopLeft(
                find.text(
                  AddDocumentScreen.titleFor(l10n, DocumentSource.values.first),
                ),
              )
              .dy,
        ),
      );
    });
  });
}

void _ignore(DocumentSource _) {}
void _ignoreVoid() {}
