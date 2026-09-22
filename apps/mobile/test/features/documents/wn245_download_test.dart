import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

/// `WN-245` — a control that keeps the document, on both surfaces that offer it.
///
/// **Download is not Share, and DEL-1 said so first**: `delDownloadUnavailableTitle` reads
/// "We can't save it to your phone yet". Opening hands the file to another app and leaves
/// nothing behind; downloading keeps it, which is what NFR-OFF-04 asks for. Both controls
/// were wired `false` with no-op callbacks on the delivery screen and existed nowhere else.
void main() {
  Widget preview({
    Future<String?> Function()? onOpen,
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
      onRename: (String _) {},
      onDelete: () async {},
      onGetHelp: () {},
      onOpen: onOpen,
      onDownload: onDownload,
    ),
  );

  Widget session({
    VoidCallback? onViewDocument,
    VoidCallback? onDownloadDocument,
    bool downloaded = false,
  }) => MaterialApp(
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
        body: NotarialSessionScreen(
          state: const NotarialSessionState(),
          notaryName: 'Atty. Vega',
          onToggle: (SessionControl _) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
          onViewDocument: onViewDocument,
          onDownloadDocument: onDownloadDocument,
          documentDownloaded: downloaded,
        ),
      ),
    ),
  );

  group('the document preview', () {
    testWidgets('keeps the file without opening the sheet', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      bool opened = false;
      bool downloaded = false;
      await tester.pumpWidget(
        preview(
          onOpen: () async {
            opened = true;
            return null;
          },
          onDownload: () async {
            downloaded = true;
            return null;
          },
        ),
      );

      await tester.ensureVisible(find.text(l10n.delDownload));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.delDownload));
      await tester.pumpAndSettle();

      expect(downloaded, isTrue);
      // The whole point of the second control: it did not hand the file to another app.
      expect(opened, isFalse);
      expect(find.text(l10n.docPreviewDownloaded), findsOneWidget);
    });

    testWidgets('a download reveals the password too', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        preview(onOpen: () async => null, onDownload: () async => 'hunter2'),
      );

      await tester.ensureVisible(find.text(l10n.delDownload));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.delDownload));
      await tester.pumpAndSettle();

      expect(find.text(l10n.docPreviewPasswordHeading), findsOneWidget);
      expect(find.text('hunter2'), findsOneWidget);
    });

    testWidgets('no control on a row whose file cannot be resolved', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(preview(onOpen: () async => null));

      expect(find.text(l10n.delDownload), findsNothing);
    });
  });

  group('the session', () {
    testWidgets('offers download beside view', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      bool downloaded = false;
      await tester.pumpWidget(
        session(
          onViewDocument: () {},
          onDownloadDocument: () => downloaded = true,
        ),
      );

      expect(find.text(l10n.delViewDocument), findsOneWidget);
      await tester.ensureVisible(find.text(l10n.delDownload));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.delDownload));
      await tester.pumpAndSettle();

      expect(downloaded, isTrue);
    });

    testWidgets('it says so once the copy is kept', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        session(
          onViewDocument: () {},
          onDownloadDocument: () {},
          downloaded: true,
        ),
      );

      expect(find.text(l10n.docPreviewDownloaded), findsOneWidget);
    });

    testWidgets('nothing to download before the sealed PDF exists', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(session());

      expect(find.text(l10n.delDownload), findsNothing);
      expect(find.text(l10n.delViewDocument), findsNothing);
    });
  });
}
