import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

/// `WN-234` — a prompt's field controller outlives the prompt's exit animation.
///
/// Reported from a device as a red screen after backing out of Add Document:
///
///     A TextEditingController was used after being disposed.
///
/// followed by a cascade of "Looking up a deactivated widget's ancestor is unsafe" as the
/// half-built subtree came apart. The controller was created beside `showDialog` and
/// disposed on the line after the await — but the await returns when the route is
/// *popped*, not when it is gone, and the dialog rebuilds all the way through its fade.
///
/// **These settle rather than pump.** The bug lived entirely in the frames after the pop,
/// so a test that stopped at `pump()` passed against the broken code.
void main() {
  String? chosen;

  Widget screen() => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: AnalyticsService(
        sink: RecordingAnalyticsSink(),
        consent: AnalyticsConsent.unknown,
        releaseTag: const ReleaseTag(
          version: '1.0.0',
          build: '1',
          environment: 'test',
        ),
      ),
      child: Scaffold(
        body: RequestWizardScreen(
          step: RequestStep.document,
          // The instrument prompt is offered only once a file has been chosen —
          // labelling a document nobody picked is a question about nothing.
          draft: const RequestDraft(
            documents: <RequestDocument>[
              RequestDocument(
                fileObjectIds: <String>['doc-1'],
                title: '',
                purpose: 'Bank requirement',
              ),
            ],
          ),
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
          instrumentTypes: const <String>['Deed of Sale'],
          onDocumentTypeChosen: (String type) => chosen = type,
        ),
      ),
    ),
  );

  setUp(() => chosen = null);

  testWidgets('naming an instrument survives the dialog closing', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(screen());
    await tester.pumpAndSettle();

    // Scrolled to first: DES-22's column cap (`WN-242`) narrows the content, so on the
    // default 800x600 test surface the tile sits below the fold.
    await tester.ensureVisible(find.text(l10n.reqInstrumentOther));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.reqInstrumentOther));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).last, 'Affidavit of Loss');
    // Scoped to the dialog: the wizard's own Continue is on screen behind it.
    await tester.tap(
      find.descendant(
        of: find.byType(AlertDialog),
        matching: find.text(l10n.commonContinue),
      ),
    );
    // All the way through the exit transition — this is where it used to throw.
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(chosen, 'Affidavit of Loss');
  });

  testWidgets('cancelling the prompt is not an error either', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await tester.pumpWidget(screen());
    await tester.pumpAndSettle();

    // Scrolled to first: DES-22's column cap (`WN-242`) narrows the content, so on the
    // default 800x600 test surface the tile sits below the fold.
    await tester.ensureVisible(find.text(l10n.reqInstrumentOther));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.reqInstrumentOther));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).last, 'typed then abandoned');
    await tester.tap(
      find.descendant(
        of: find.byType(AlertDialog),
        matching: find.text(l10n.commonCancel),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    // Backing out chooses nothing, and an empty answer is not a document type.
    expect(chosen, isNull);
  });
}
