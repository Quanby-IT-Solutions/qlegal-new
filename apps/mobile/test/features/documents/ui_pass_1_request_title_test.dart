import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';

/// UI pass 2026-10-14, finding 1: the Requests tab listed a request under
/// "2727e59c-9ec8-4586-aff7-23668eb7545f573666531948336809", shrunk to about 8 px.
const String _rawId = '2727e59c-9ec8-4586-aff7-23668eb7545f573666531948336809';

void main() {
  test('UIP1-T01 — an id or file hash is not a title; a name is', () {
    expect(looksLikeRawId(_rawId), isTrue);
    expect(looksLikeRawId('$_rawId.pdf'), isTrue);
    expect(looksLikeRawId('9f86d081884c7d659a2feaa0c55ad015'), isTrue);
    expect(looksLikeRawId('Affidavit of Loss'), isFalse);
    expect(looksLikeRawId('Affidavit-of-Loss-SAMPLE.pdf'), isFalse);
    expect(looksLikeRawId('deed'), isFalse);
    expect(displayRequestTitle(_rawId, 'Document upload'), 'Document upload');
    expect(displayRequestTitle('  ', 'Document upload'), 'Document upload');
    expect(displayRequestTitle(' Lease ', 'Document upload'), 'Lease');
  });

  test(
    'UIP1-T02 — a cached row holding an id title reads as the filing name',
    () {
      final DocumentSummary? row = DocumentSummary.fromJson(<String, Object?>{
        'id': 'a-1',
        'title': _rawId,
        'status': 'waitingForNotary',
      });
      expect(row!.title, unnamedDocumentRequestTitle);
    },
  );

  for (final double scale in <double>[1.0, 2.0]) {
    testWidgets('UIP1-T03 — a long unbroken title is never scaled down '
        '(text scale $scale)', (WidgetTester tester) async {
      tester.view.physicalSize = const Size(375, 667) * 2;
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.reset);
      const String longWord =
          'Supercalifragilisticexpialidocious_Deed_Of_Sale_Final';
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: Scaffold(
            body: DocumentListScreen(
              list: const DocumentList(
                documents: <DocumentSummary>[
                  DocumentSummary(
                    id: 'r-1',
                    title: longWord,
                    status: PlainStatus.waitingForNotary,
                  ),
                ],
                isStale: false,
              ),
              now: DateTime.utc(2026, 10, 14),
              onOpen: (_) {},
              onGetHelp: (_) {},
            ),
          ),
        ),
      );
      await tester.pump();
      final Text title = tester.widget<Text>(
        find.text(longWord, findRichText: false).first,
      );
      expect(
        title.textScaler,
        isNull,
        reason: 'scaled by the user, not shrunk',
      );
      expect(title.style?.fontSize, isNot(lessThan(14)));
      expect(title.maxLines, 3);
    });
  }
}
