// MQA-3 (PAL-178), 2026-10-28: offline, the Requests tab said so twice.
//
// The app-wide "No connection right now" banner sat above the list's own "You're
// offline." card, each with its own Try again. When the app-wide banner is up, the list
// keeps only its sentence about cached information; the card stays for a list that went
// stale while the connection was fine (a failed refresh), where nothing else says so.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';

void main() {
  const DocumentList stale = DocumentList(
    documents: <DocumentSummary>[
      DocumentSummary(
        id: 'a1',
        title: 'Affidavit of Loss',
        status: PlainStatus.notarized,
      ),
    ],
    isStale: true,
  );

  Future<AppL10n> pump(
    WidgetTester tester, {
    required bool connectionNoticeShown,
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: DocumentListScreen(
            list: stale,
            onOpen: (_) {},
            onGetHelp: (_) {},
            onRefresh: () async {},
            connectionNoticeShown: connectionNoticeShown,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return AppL10n.delegate.load(AppLocale.english);
  }

  testWidgets('with the app-wide banner up: one notice, no second Try again', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await pump(tester, connectionNoticeShown: true);
    expect(find.text(l10n.docListOfflineTitle), findsNothing);
    expect(find.byKey(const Key('document-list-retry')), findsNothing);
    expect(find.text(l10n.docListOfflineBody), findsOneWidget);
  });

  testWidgets('stale while connected: the list says so itself', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await pump(tester, connectionNoticeShown: false);
    expect(find.text(l10n.docListOfflineTitle), findsOneWidget);
    expect(find.byKey(const Key('document-list-retry')), findsOneWidget);
  });
}
