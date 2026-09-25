import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_file_reader.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `WN-241` — getting at a document from the list.
///
/// **Every document reported itself unshowable.** `isAvailable` is `pagePaths.isNotEmpty`,
/// the screen renders those with `Image.file`, and the one caller passes none — so tapping
/// any row produced "We can't show this document yet" and an offer to contact support. The
/// carousel is still unfed; what changed is that the file is no longer withheld while the
/// app apologises for the preview.
void main() {
  Widget screen({
    Future<String?> Function()? onView,
    Future<String?> Function()? onDownload,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: DocumentPreviewScreen(
      document: const PreviewDocument(
        id: 'apt-1',
        title: 'Deed of Sale',
        pageCount: 1,
      ),
      onBack: () {},
      onDelete: () async {},
      onGetHelp: () {},
      onView: onView,
      onDownload: onDownload,
    ),
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // `WN-265` — reading it here, rather than handing it to another app.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WN-265 — the document is readable in the app', () {
    testWidgets('Read asks for the file', (WidgetTester tester) async {
      bool asked = false;

      await tester.pumpWidget(
        screen(
          onView: () async {
            asked = true;
            return null;
          },
        ),
      );
      await tester.pumpAndSettle();

      final Finder view = find.byKey(const Key('document-preview-view-action'));
      expect(view, findsOneWidget);
      await tester.ensureVisible(view);
      await tester.pumpAndSettle();
      await tester.tap(view);
      await tester.pumpAndSettle();
      expect(asked, isTrue);
    });

    testWidgets('and it is the only way to read it', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await tester.pumpWidget(screen(onView: () async => null));
      await tester.pumpAndSettle();

      // **The regression this guards.** A second control sat here labelled "Open
      // document", which handed the sealed PDF to whatever PDF app the phone had. Beside
      // "Read here", under a heading saying the document could be read here, the two read
      // as the same button named twice — and the external one took a notarial instrument
      // outside the `document_preview` screenshot protection and in front of a password
      // prompt the client had to paste into. One reader, and a Download that is honestly
      // a different errand.
      expect(find.text(l10n.delView), findsOneWidget);
      expect(
        find.byType(QButton),
        findsOneWidget,
        reason: 'reading is one control, not a choice between two',
      );
    });

    testWidgets('Download is offered beside it, and is not the same thing', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await tester.pumpWidget(
        screen(onView: () async => null, onDownload: () async => null),
      );
      await tester.pumpAndSettle();

      expect(find.text(l10n.delView), findsOneWidget);
      expect(find.text(l10n.delDownload), findsOneWidget);
      // And the panel says so, rather than leaving the second button unexplained.
      expect(find.text(l10n.docPreviewInlineAlso), findsOneWidget);
    });

    testWidgets('the panel stops apologising once it can render', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(onView: () async => null));
      await tester.pumpAndSettle();

      expect(find.text(l10n.docPreviewInlineTitle), findsOneWidget);
      // "Preview unavailable" and "You can still proceed with your notarization" both
      // describe a problem that no longer exists on this row.
      expect(find.text(l10n.docPreviewUnavailableTitle), findsNothing);
      expect(find.text(l10n.docPreviewUnavailableReassurance), findsNothing);
    });

    testWidgets('and still apologises honestly where it cannot', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();

      expect(find.text(l10n.docPreviewUnavailableTitle), findsOneWidget);
      expect(
        find.byKey(const Key('document-preview-view-action')),
        findsNothing,
      );
    });
  });

  testWidgets('keeps the honest panel when the file cannot be resolved', (
    WidgetTester tester,
  ) async {
    // A review request shares the list with appointments and its id is not
    // interchangeable with theirs — and it is pre-notarisation, so there is no sealed PDF
    // to fetch at all. Offering a control that would fail is worse than saying so.
    // (A quicksign project *is* reachable now — see `WN-263` — so it is no longer an
    // example of this.)
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(screen());
    await tester.pumpAndSettle();

    expect(find.text(l10n.docPreviewUnavailable), findsOneWidget);
    expect(find.text(l10n.delView), findsNothing);
  });

  testWidgets('a failure is said out loud, not swallowed', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(
      screen(onView: () async => throw Exception('no file')),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('document-preview-view-action')));
    await tester.pumpAndSettle();

    // Whatever the shell made of it — never the raw exception (FND-6).
    expect(find.textContaining('no file'), findsNothing);
    final QButton view = tester.widget<QButton>(
      find.widgetWithText(QButton, l10n.delView),
    );
    expect(view.onPressed, isNotNull, reason: 'it can be tried again');
  });

  test('rows say what their id identifies', () {
    // The list is three lists. An appointment's document is reachable through its
    // attachments; a quicksign project's through the notarized route keyed by that same
    // id (`WN-263`); a review request's is not reachable because it does not exist yet.
    expect(
      const DocumentSummary(
        id: 'x',
        title: 't',
        status: PlainStatus.unknown,
      ).kind,
      DocumentRowKind.unknown,
      reason: 'a caller that did not say offers nothing',
    );
  });

  test('the file comes from the same route the delivery downloader uses', () {
    expect(DocumentFileReader.endpoint('f-1'), endsWith('/files/f-1'));
  });
}
