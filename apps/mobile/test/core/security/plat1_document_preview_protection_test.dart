import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_document_screen.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';

/// PLAT-1 — SEC-06: the matrix has to be true of the app, not only of itself.
///
/// `HRD1-T03` asserts the matrix *lists* `document_preview` and that its Android value is
/// `blocked`. Nothing asserted that any screen applies it, and for the whole of M2 none
/// did: a notarial instrument was capturable on Android while the published matrix and the
/// hardening gate both reported it protected. A declaration with no call site is the one
/// failure this control cannot survive, because every artefact above it reads as green.
void main() {
  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(body: child),
    ),
  );

  /// The surfaceId actually in the tree, or null if the screen is unprotected.
  String? protectedSurfaceId(WidgetTester tester) {
    final Iterable<QProtectedSurface> found = tester
        .widgetList<QProtectedSurface>(find.byType(QProtectedSurface));
    return found.isEmpty ? null : found.first.surfaceId;
  }

  group(
    'PLAT1-T01 — every surface in the matrix is applied by a screen (SEC-06)',
    () {
      testWidgets('document preview is wrapped in its matrix surface', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(
          wrap(
            DocumentPreviewScreen(
              document: const PreviewDocument(
                id: '1',
                title: 'Deed of Sale.pdf',
                pageCount: 3,
                pagePaths: <String>[
                  '/tmp/p1.jpg',
                  '/tmp/p2.jpg',
                  '/tmp/p3.jpg',
                ],
              ),
              onBack: () {},
              onRename: (String _) {},
              onDelete: () {},
              onGetHelp: () {},
            ),
          ),
        );
        await tester.pump();

        expect(
          protectedSurfaceId(tester),
          'document_preview',
          reason:
              'the matrix says DOC-3 preview is blocked on Android; if no screen applies it '
              'the matrix is describing an app that does not exist',
        );
      });

      testWidgets('the notarized document is wrapped in its matrix surface', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(
          wrap(
            NotarizedDocumentScreen(
              document: NotarizedDocument(
                id: 'doc-1',
                title: 'Deed of Sale',
                notaryName: 'Atty. Reyes',
                notarizedAt: DateTime.utc(2026, 9, 18, 3),
                actNumber: 'ACT-2026-0142',
                verificationCode: 'QL-4F2A-9C31',
                register: const NotarialRegisterEntry(
                  documentNumber: '142',
                  pageNumber: '29',
                  bookNumber: 'IV',
                  seriesOf: '2026',
                ),
              ),
              isOffline: false,
              isChecking: false,
              justCopied: false,
              isDownloadAvailable: false,
              isShareAvailable: false,
              showSigningNotice: false,
              onCopyCode: () {},
              onCheckNow: () {},
              onDownload: () {},
              onShare: () {},
              onBack: () {},
            ),
          ),
        );
        await tester.pump();

        expect(
          protectedSurfaceId(tester),
          'document_preview',
          reason:
              'DEL-1 is the notarized copy, the row the matrix names first in its rationale',
        );
      });
    },
  );

  // The iOS half of PAL-25 F2 is asserted where it belongs, in `HRD1-T03`
  // (`test/core/security/hardening_test.dart`), rather than a second time here.
}
