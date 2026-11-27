import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// DOC-3 — FR-DOC-07, SF-14, SF-24.
///
/// FR-DOC-08's rename is gone: the control wrote a new title into the list and the cache
/// and told no server, so the name reverted on the next refresh. DOC3-T04 went with it.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;
  late PreviewDocument threePages;

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
    final String raster = File(
      'assets/illustrations/sample-government-id.png',
    ).absolute.path;
    threePages = PreviewDocument(
      id: '1',
      title: 'Deed of Sale.pdf',
      pageCount: 3,
      pagePaths: <String>[raster, raster, raster],
    );
  });

  Widget wrap(
    PreviewDocument document, {
    VoidCallback? onDelete,
    VoidCallback? onHelp,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        body: DocumentPreviewScreen(
          document: document,
          onBack: () {},
          onDelete: onDelete ?? () {},
          onGetHelp: onHelp ?? () {},
        ),
      ),
    ),
  );

  group('DOC3-T01 — pinch-zoom, with a tap equivalent (AC 1, SF-14)', () {
    testWidgets('pinch is available, and so are labelled buttons', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(threePages));
      await tester.pump();

      expect(
        find.byType(InteractiveViewer),
        findsOneWidget,
        reason: 'pinch is what most people reach for and is kept',
      );
      for (final String label in <String>[
        'Zoom in',
        'Zoom out',
        'Fit to screen',
      ]) {
        expect(
          find.byTooltip(label),
          findsOneWidget,
          reason:
              '$label: pinch is a two-finger gesture and is exactly what an arthritic '
              'hand cannot do (SF-14)',
        );
      }
    });

    test('zoom steps multiplicatively and stays in range', () {
      const PreviewZoom fitted = PreviewZoom.fitted();
      expect(fitted.scale, PreviewZoom.minimum);
      expect(fitted.canZoomOut, isFalse);
      expect(fitted.isFitted, isTrue);

      final PreviewZoom once = fitted.zoomIn();
      expect(once.scale, PreviewZoom.step);
      expect(
        once.zoomIn().scale,
        PreviewZoom.step * PreviewZoom.step,
        reason:
            'multiplicative, so each tap makes the same visible difference — a fixed +0.5 '
            'is a jump at 1x and barely noticeable at 3.5x',
      );

      PreviewZoom far = fitted;
      for (int i = 0; i < 10; i++) {
        far = far.zoomIn();
      }
      expect(far.scale, PreviewZoom.maximum);
      expect(far.canZoomIn, isFalse);
    });

    test('zooming out never goes below fitting', () {
      expect(
        const PreviewZoom.fitted().zoomOut().scale,
        PreviewZoom.minimum,
        reason:
            'a page smaller than the screen is unreadable, which for this product is the '
            'whole problem',
      );
      expect(const PreviewZoom(0.2).scale, 0.2);
      expect(const PreviewZoom.fitted().to(0.1).scale, PreviewZoom.minimum);
    });

    testWidgets('a zoom change is announced', (WidgetTester tester) async {
      final List<String> announced = <String>[];
      tester.binding.defaultBinaryMessenger
          .setMockDecodedMessageHandler<dynamic>(SystemChannels.accessibility, (
            dynamic message,
          ) async {
            if (message is Map && message['type'] == 'announce') {
              announced.add((message['data'] as Map)['message'] as String);
            }
            return null;
          });
      addTearDown(
        () => tester.binding.defaultBinaryMessenger
            .setMockDecodedMessageHandler<dynamic>(
              SystemChannels.accessibility,
              null,
            ),
      );

      await tester.pumpWidget(wrap(threePages));
      await tester.pump();
      await tester.tap(find.byTooltip('Zoom in'));
      await tester.pumpAndSettle();

      expect(
        announced.any((String m) => m.startsWith('Zoom ')),
        isTrue,
        reason: 'a magnification change is otherwise silent to a screen reader',
      );
    });
  });

  group('DOC3-T02 — page navigation by tap (AC 1, SF-14)', () {
    testWidgets('the indicator, and both directions', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(threePages));
      await tester.pump();

      expect(find.text('Page 1 of 3'), findsOneWidget);
      expect(find.byTooltip('Previous page'), findsOneWidget);
      expect(
        find.byTooltip('Next page'),
        findsOneWidget,
        reason:
            'the mock draws only a forward chevron; both directions are needed and both '
            'are named rather than left as bare arrows (SF-07)',
      );

      await tester.tap(find.byTooltip('Next page'));
      await tester.pump();
      expect(find.text('Page 2 of 3'), findsOneWidget);

      await tester.tap(find.byTooltip('Previous page'));
      await tester.pump();
      expect(find.text('Page 1 of 3'), findsOneWidget);
    });

    test('paging never wraps', () {
      const PreviewPosition first = PreviewPosition(pageIndex: 0, pageCount: 3);
      expect(first.canGoBack, isFalse);
      expect(
        first.back().pageIndex,
        0,
        reason:
            'reaching the last page and being returned to the first would look like the '
            'document restarting',
      );

      const PreviewPosition last = PreviewPosition(pageIndex: 2, pageCount: 3);
      expect(last.canGoForward, isFalse);
      expect(last.forward().pageIndex, 2);
      expect(last.position, 3);
    });

    test('a document with no pages cannot be positioned', () {
      expect(
        () => PreviewPosition(pageIndex: 0, pageCount: 0),
        throwsA(isA<AssertionError>()),
      );
    });

    testWidgets('the page indicator is announced when it changes', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(threePages));
      await tester.pump();

      final Semantics live = tester.widget<Semantics>(
        find
            .ancestor(
              of: find.text('Page 1 of 3'),
              matching: find.byType(Semantics),
            )
            .first,
      );
      expect(
        live.properties.liveRegion,
        isTrue,
        reason:
            'paging is silent otherwise, and the indicator is the only thing telling a '
            'screen-reader user the tap did anything',
      );
    });
  });

  group('DOC3-T03 — delete is confirmed the way SF-24 requires (AC 2)', () {
    testWidgets(
      'names the document, states irreversibility, safe option first',
      (WidgetTester tester) async {
        int deleted = 0;
        await tester.pumpWidget(wrap(threePages, onDelete: () => deleted++));
        await tester.pump();

        await tester.ensureVisible(find.text('Delete'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Delete'));
        await tester.pumpAndSettle();

        expect(find.text('Delete this document?'), findsOneWidget);
        expect(
          find.textContaining('"Deed of Sale.pdf" will be removed'),
          findsOneWidget,
          reason: 'SF-24: the confirmation names the specific document',
        );
        expect(find.textContaining('This cannot be undone'), findsOneWidget);

        // Safe first, in reading and in traversal order.
        expect(
          tester.getTopLeft(find.text('Keep it')).dy,
          lessThan(tester.getTopLeft(find.text('Delete document')).dy),
        );

        expect(
          find.text('Delete document'),
          findsOneWidget,
          reason: 'the destructive verb is labelled — never OK, never Yes',
        );
        for (final String generic in <String>['OK', 'Yes', 'Confirm']) {
          expect(find.text(generic), findsNothing, reason: generic);
        }
        expect(deleted, 0, reason: 'nothing has happened yet');
      },
    );

    testWidgets('keeping it deletes nothing', (WidgetTester tester) async {
      int deleted = 0;
      await tester.pumpWidget(wrap(threePages, onDelete: () => deleted++));
      await tester.pump();

      await tester.ensureVisible(find.text('Delete'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Keep it'));
      await tester.pumpAndSettle();

      expect(deleted, 0);
      expect(find.text('Delete this document?'), findsNothing);
    });

    testWidgets('confirming deletes exactly once', (WidgetTester tester) async {
      int deleted = 0;
      await tester.pumpWidget(wrap(threePages, onDelete: () => deleted++));
      await tester.pump();

      await tester.ensureVisible(find.text('Delete'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete document'));
      await tester.pumpAndSettle();

      expect(deleted, 1);
    });

    testWidgets('it is FND-1\'s component, not a hand-rolled dialog', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(threePages));
      await tester.pump();
      await tester.ensureVisible(find.text('Delete'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete'));
      await tester.pumpAndSettle();

      expect(
        find.byType(QConfirmationDialog),
        findsOneWidget,
        reason:
            "the technical note says so, and it is what enforces SF-24's four clauses "
            'rather than leaving them to this screen',
      );
    });

    testWidgets('the destructive control is separated from its neighbour', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(threePages));
      await tester.pump();

      // Tiles now, as the reference draws them — a mark over its name rather than a bar.
      // Its neighbour used to be Rename; with that control gone it is Get help, and the
      // separation the rule is about is the one on the side a mis-tap comes from.
      final double gap =
          tester
              .getTopLeft(find.widgetWithText(InkWell, 'Get help with this'))
              .dx -
          tester.getBottomRight(find.widgetWithText(InkWell, 'Delete')).dx;
      expect(
        gap,
        greaterThanOrEqualTo(AppSizing.destructiveNeighbourSpacing),
        reason: 'a mis-tap here is unrecoverable (SF-11)',
      );
    });
  });

  group('DOC3-T04 — the title is the notary\'s record, not the client\'s label', () {
    testWidgets('there is no way to rename a document', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(threePages));
      await tester.pump();

      // **What this group used to prove, and why it is inverted.** A Rename tile opened a
      // form whose Save wrote the new title into the list and the cache — and told no
      // server. The name held until the next refresh and then reverted, which reads as the
      // app having lost the edit; the same shape as the local-only delete QA-DOC-2 F4
      // caught. A document's title is what the notary recorded as notarised, so there is
      // nothing here for a client to edit.
      expect(find.text('Rename'), findsNothing);
      expect(find.text('Save name'), findsNothing);
      expect(
        find.byType(TextField),
        findsNothing,
        reason: 'the preview has no field to type into at all',
      );
    });

    testWidgets('and the tiles that remain are Delete and Get help', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(threePages));
      await tester.pump();

      expect(find.widgetWithText(InkWell, 'Delete'), findsOneWidget);
      expect(
        find.widgetWithText(InkWell, 'Get help with this'),
        findsOneWidget,
      );
    });
  });

  group('DOC3-T05 — an unfetchable document says so (SF-26)', () {
    testWidgets(
      'non-empty missing raster paths show recovery, not fake page controls',
      (WidgetTester tester) async {
        await tester.binding.setSurfaceSize(const Size(390, 844));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        await tester.pumpWidget(
          wrap(
            const PreviewDocument(
              id: 'missing-raster',
              title: 'Missing scan.pdf',
              pageCount: 2,
              pagePaths: <String>[
                '/definitely/missing/page-1.png',
                '/definitely/missing/page-2.png',
              ],
            ),
          ),
        );
        await tester.pump();

        expect(
          find.byKey(const Key('document-preview-unavailable')),
          findsOneWidget,
        );
        expect(find.text("We can't show this document yet"), findsOneWidget);
        expect(find.byType(InteractiveViewer), findsNothing);
        expect(find.byTooltip('Next page'), findsNothing);
        expect(find.byTooltip('Zoom in'), findsNothing);
        // The panel and the tiles beneath it, with no page-sized void between. Measured
        // from Delete since Rename, which used to be the first tile, is gone.
        final Rect panel = tester.getRect(
          find.byKey(const Key('document-preview-unavailable')),
        );
        final Rect firstTile = tester.getRect(
          find.ancestor(
            of: find.text('Delete'),
            matching: find.byType(InkWell),
          ),
        );
        expect(
          firstTile.top - panel.bottom,
          lessThanOrEqualTo(AppSpacing.huge),
          reason:
              'an unavailable preview must not reserve a fake page-height void',
        );
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('no page controls, and a way to a human', (
      WidgetTester tester,
    ) async {
      int helped = 0;
      await tester.pumpWidget(
        wrap(
          const PreviewDocument(id: '1', title: 'Deed.pdf', pageCount: 3),
          onHelp: () => helped++,
        ),
      );
      await tester.pump();

      expect(find.text("We can't show this document yet"), findsOneWidget);
      expect(
        find.byTooltip('Next page'),
        findsNothing,
        reason:
            'controls for a document that is not there are taps that do nothing',
      );

      // Help is one of the three tiles beneath the panel now, not a button inside it.
      await tester.ensureVisible(find.text('Get help with this'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Get help with this'));
      await tester.pumpAndSettle();
      expect(helped, 1);
    });
  });

  group('DOC3-T06 — the funnel, and every scale', () {
    testWidgets('preview reports itself', (WidgetTester tester) async {
      await tester.pumpWidget(wrap(threePages));
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'document_preview'),
      );
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'doc-3/document-preview',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        capture: false,
        builder: (BuildContext context) => DocumentPreviewScreen(
          document: threePages,
          onBack: () {},
          onDelete: () {},
          onGetHelp: () {},
        ),
      );
    });

    testWidgets('missing raster recovery at exactly 390 by 844', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'doc-3/document-preview-missing-raster',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        builder: (BuildContext context) => DocumentPreviewScreen(
          document: const PreviewDocument(
            id: 'missing-raster',
            title: 'Missing scan.pdf',
            pageCount: 2,
            pagePaths: <String>[
              '/definitely/missing/page-1.png',
              '/definitely/missing/page-2.png',
            ],
          ),
          onBack: () {},
          onDelete: () {},
          onGetHelp: () {},
        ),
      );
      expect(
        find.byKey(const Key('document-preview-unavailable')),
        findsOneWidget,
      );
      expect(find.byType(InteractiveViewer), findsNothing);
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'doc-3/document-preview-pseudo',
        chrome: PumpChrome.page,
        surfaceSize: const Size(390, 844),
        capture: false,
        builder: (BuildContext context) => DocumentPreviewScreen(
          document: threePages,
          onBack: () {},
          onDelete: () {},
          onGetHelp: () {},
        ),
      );
    });
  });
}
