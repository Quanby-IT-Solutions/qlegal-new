import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/request_void_screen.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';

import '../../support/harness.dart';

/// MQA-13 (iOS walk, 2026-11-09, `1109-03`, `04`, `09`): from the document page to the
/// reader to the void form, Back moved between three places (measured at 375x667 under a
/// 20pt status bar: x 20 / 143.5 / 32, y 32 / 56 / 56). It now holds still.
void main() {
  Future<Rect> backOn(WidgetTester tester, Widget screen) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: MediaQuery(
          data: const MediaQueryData(
            size: kSmallestSupportedScreen,
            padding: EdgeInsets.only(top: 20),
          ),
          child: Scaffold(body: screen),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 100));
    tester.takeException(); // the reader has no PDF engine in a unit test
    return tester.getRect(find.byIcon(Icons.arrow_back).first);
  }

  testWidgets('MQA13-Back the document page, the reader and the void form '
      'put Back in the same place', (WidgetTester tester) async {
    final Rect page = await backOn(
      tester,
      DocumentPreviewScreen(
        onGetHelp: () {},
        document: const PreviewDocument(
          id: 'p',
          title: 'Deed.pdf',
          pageCount: 1,
          pagePaths: <String>[],
        ),
        onBack: () {},
        onDelete: () {},
      ),
    );
    final Rect reader = await backOn(
      tester,
      NotarizedPdfViewerScreen(
        path: '/nonexistent.pdf',
        title: 'Deed',
        onBack: () {},
      ),
    );
    final Rect voidForm = await backOn(
      tester,
      RequestVoidScreen(documentTitle: 'Deed', onSubmit: (_) {}, onBack: () {}),
    );
    expect(page.topLeft, voidForm.topLeft);
    expect(reader.topLeft, voidForm.topLeft);
  });
}
