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

/// `WN-241` — opening a document from the list.
///
/// **Every document reported itself unshowable.** `isAvailable` is `pagePaths.isNotEmpty`,
/// the screen renders those with `Image.file`, and the one caller passes none — so tapping
/// any row produced "We can't show this document yet" and an offer to contact support. The
/// pages are still not rendered; what changed is that the file is no longer withheld while
/// the app apologises for the preview.
void main() {
  Widget screen({Future<String?> Function()? onOpen}) => MaterialApp(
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
      onRename: (String _) {},
      onDelete: () async {},
      onGetHelp: () {},
      onOpen: onOpen,
    ),
  );

  testWidgets('offers the file when there is one to fetch', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    bool asked = false;

    await tester.pumpWidget(
      screen(
        onOpen: () async {
          asked = true;
          // No password on this row; the fetch answering null is the ordinary case.
          return null;
        },
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text(l10n.docPreviewNoInline), findsOneWidget);
    await tester.tap(find.text(l10n.docPreviewOpen));
    await tester.pumpAndSettle();
    expect(asked, isTrue);
  });

  testWidgets('keeps the honest panel when the file cannot be resolved', (
    WidgetTester tester,
  ) async {
    // Review requests and quicksign projects share the list with appointments and their
    // ids are not interchangeable. Offering a control that would fail is worse than
    // saying so.
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(screen());
    await tester.pumpAndSettle();

    expect(find.text(l10n.docPreviewUnavailable), findsOneWidget);
    expect(find.text(l10n.docPreviewOpen), findsNothing);
  });

  testWidgets('a failure is said out loud, not swallowed', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    await tester.pumpWidget(
      screen(onOpen: () async => throw Exception('no file')),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text(l10n.docPreviewOpen));
    await tester.pumpAndSettle();

    // Whatever the shell made of it — never the raw exception (FND-6).
    expect(find.textContaining('no file'), findsNothing);
    final QButton open = tester.widget<QButton>(
      find.widgetWithText(QButton, l10n.docPreviewOpen),
    );
    expect(open.onPressed, isNotNull, reason: 'it can be tried again');
  });

  test('rows say what their id identifies', () {
    // The list is three lists, and only an appointment's document is reachable through
    // its attachments.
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
