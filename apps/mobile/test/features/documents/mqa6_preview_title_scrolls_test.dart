import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';

/// MQA-6 (PAL-181), walked 10/29 at 200% text: the document's title was pinned beside
/// Back, wrapped to four lines, and held a third of a 375x667 screen while the page
/// scrolled under it. The title now scrolls with the page; only Back stays pinned.
void main() {
  const String title = 'DocuSign mobile check 1026-1539';

  Future<void> pump(WidgetTester tester, {required double textScale}) async {
    tester.view.physicalSize = const Size(375, 667);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        builder: (BuildContext context, Widget? child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(textScale)),
          child: child!,
        ),
        home: DocumentPreviewScreen(
          document: const PreviewDocument(
            id: 'apt-1',
            title: title,
            pageCount: 1,
            status: PlainStatus.notarized,
          ),
          onBack: () {},
          onDelete: null,
          onGetHelp: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  for (final double scale in <double>[1, 2]) {
    testWidgets(
      'MQA6-T01 at ${scale}x the title scrolls and only Back is pinned',
      (WidgetTester tester) async {
        await pump(tester, textScale: scale);

        final Finder body = find.byType(SingleChildScrollView).first;
        expect(
          find.descendant(of: body, matching: find.text(title)),
          findsOneWidget,
        );
        // Everything above the scroll view is pinned. At 200% it used to be the four-line
        // title; Back alone is well under a fifth of the screen.
        expect(tester.getTopLeft(body).dy, lessThan(667 / 5));
      },
    );
  }

  testWidgets('MQA6-T02 the title is still the screen\'s heading', (
    WidgetTester tester,
  ) async {
    await pump(tester, textScale: 1);
    final SemanticsHandle handle = tester.ensureSemantics();
    expect(
      tester.getSemantics(find.text(title)),
      matchesSemantics(label: title, isHeader: true),
    );
    handle.dispose();
  });
}
