import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// ENP phase 4 (spec §4.8): the notary's Transactions rows use the shared entity row and
/// still open the document; a client's rows keep the card.
void main() {
  Widget wrap(List<DocumentSummary> docs, List<String> opened) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: DocumentListScreen(
        list: DocumentList(documents: docs),
        now: DateTime.utc(2026, 9, 7),
        onOpen: (DocumentSummary d) => opened.add(d.id),
        onGetHelp: (DocumentSummary _) {},
      ),
    ),
  );

  testWidgets('a notary row is an entity row that opens the request', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(390, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final List<String> opened = <String>[];
    await tester.pumpWidget(
      wrap(<DocumentSummary>[
        const DocumentSummary(
          id: 'req-1',
          title: 'Deed of Sale',
          status: PlainStatus.waitingForNotary,
          kind: DocumentRowKind.reviewRequest,
          notaryStatus: NotaryRowStatus.quoteSent,
        ),
      ], opened),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('document-row-req-1')), findsOneWidget);
    expect(find.byType(QEntityRow), findsOneWidget);
    expect(find.text('Quote sent'), findsWidgets);

    await tester.tap(find.byKey(const Key('document-row-req-1')));
    await tester.pumpAndSettle();
    expect(opened, <String>['req-1']);
  });

  testWidgets('a client row keeps the card', (WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      wrap(<DocumentSummary>[
        const DocumentSummary(
          id: 'req-2',
          title: 'Affidavit',
          status: PlainStatus.waitingForNotary,
          kind: DocumentRowKind.reviewRequest,
        ),
      ], <String>[]),
    );
    await tester.pumpAndSettle();
    expect(find.byType(QEntityRow), findsNothing);
    expect(find.text('Affidavit'), findsOneWidget);
  });
}
