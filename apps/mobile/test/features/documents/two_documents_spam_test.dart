import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// Two different rows on My requests open one preview.
///
/// Reported from staging with the proof in the log — two `document_preview` step_viewed
/// events, 2.5 seconds apart, both still on the stack:
///
/// ```
/// {event: step_viewed, flow: documents, step: document_preview, …}
/// {event: step_viewed, flow: documents, step: document_preview, …}
/// {event: step_abandoned, … duration_millis: 1822}
/// {event: step_abandoned, … duration_millis: 4306}
/// ```
///
/// Mounted the way `QPage.branch` mounts the tab, because the screen gate is installed
/// there and a test without it is testing a different app.
void main() {
  DocumentList twoRows() => DocumentList(
    documents: <DocumentSummary>[
      DocumentSummary(
        id: 'd-1',
        title: 'Document One',
        status: PlainStatus.waitingForNotary,
        updatedAt: DateTime.utc(2026, 10, 15, 4),
      ),
      DocumentSummary(
        id: 'd-2',
        title: 'Document Two',
        status: PlainStatus.waitingForNotary,
        updatedAt: DateTime.utc(2026, 10, 15, 5),
      ),
    ],
  );

  testWidgets('pressing one document, then another, opens one', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(402, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    final List<String> opened = <String>[];
    final Completer<void> preview = Completer<void>();

    await pumpComponent(
      tester,
      // Exactly what `QPage.branch` wraps the tab in.
      QTapScopeHost(
        child: DocumentListScreen(
          list: twoRows(),
          onGetHelp: (DocumentSummary _) {},
          // The route's shape: async, and it stays in flight while the preview is open,
          // because `Navigator.push` answers a future that completes on pop.
          onOpen: (DocumentSummary document) async {
            opened.add(document.title);
            await preview.future;
          },
        ),
      ),
      chrome: PumpChrome.page,
      surfaceSize: const Size(402, 1600),
    );

    await tester.ensureVisible(find.text('Document One'));
    await tester.pump();
    await tester.tap(find.text('Document One'));
    await tester.pump();
    expect(opened, <String>['Document One']);

    // The second row, pressed while the first preview is still open.
    await tester.ensureVisible(find.text('Document Two'));
    await tester.pump();
    await tester.tap(find.text('Document Two'));
    await tester.pump();

    expect(
      opened,
      <String>['Document One'],
      reason: 'the log shows two previews stacked; one press must open one',
    );

    preview.complete();
    await tester.pump();
  });
}
