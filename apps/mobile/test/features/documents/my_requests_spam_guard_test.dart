import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';

import '../../support/harness.dart';

/// Tapping a row on **My requests** opens one screen.
///
/// Reported from a device: "i clicked many times the documents". The rows are `QCard`s,
/// which run their tap through `QSingleTap` — but the guard releases on the action's
/// `Future`, and the route's handler was a **block body that discarded every one of
/// them**: two `context.push` calls whose result was dropped and an
/// `unawaited(_openDocument(...))`. A block body returns void, so the guard had nothing to
/// hold the row with and every tap pushed another screen.
///
/// The two tests below are the same screen and the same taps, differing only in the shape
/// of the handler — which is the whole lesson: the widget was never the problem.
void main() {
  DocumentList oneRow() => DocumentList(
    documents: <DocumentSummary>[
      DocumentSummary(
        id: 'd-1',
        title: 'Authorization Letter',
        reference: 'QL-2026-0826-001',
        status: PlainStatus.waitingForNotary,
        updatedAt: DateTime.utc(2026, 8, 26, 4),
      ),
    ],
  );

  Future<void> pumpList(
    WidgetTester tester,
    void Function(DocumentSummary) onOpen,
  ) async {
    await tester.binding.setSurfaceSize(const Size(402, 1400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await pumpComponentRaw(
      tester,
      DocumentListScreen(
        list: oneRow(),
        onOpen: onOpen,
        onGetHelp: (DocumentSummary _) {},
      ),
    );
  }

  Future<void> spamTheRow(WidgetTester tester) async {
    final Finder row = find.text('Authorization Letter');
    await tester.ensureVisible(row);
    await tester.pump();
    await tester.tap(row, warnIfMissed: false);
    await tester.tap(row, warnIfMissed: false);
    await tester.tap(row, warnIfMissed: false);
    await tester.pump();
  }

  testWidgets('a handler that drops its future runs on every tap', (
    WidgetTester tester,
  ) async {
    int opens = 0;
    final Completer<void> gate = Completer<void>();

    // The shape the route shipped: a block body, the work started and discarded. This is
    // the reported bug, reproduced — and it is a statement about the *wiring*, so it
    // belongs in a test rather than only in a commit message.
    await pumpList(tester, (DocumentSummary _) {
      unawaited(() async {
        opens++;
        await gate.future;
      }());
    });

    await spamTheRow(tester);
    expect(
      opens,
      3,
      reason: 'a void block body gives QSingleTap nothing to wait on',
    );
    gate.complete();
    await tester.pump();
  });

  testWidgets('the same row, handed the future, opens once', (
    WidgetTester tester,
  ) async {
    int opens = 0;
    final Completer<void> gate = Completer<void>();

    await pumpList(tester, (DocumentSummary _) async {
      opens++;
      await gate.future;
    });

    await spamTheRow(tester);
    expect(
      opens,
      1,
      reason: 'three taps on a document must not push three screens',
    );
    gate.complete();
    await tester.pump();
  });
}
