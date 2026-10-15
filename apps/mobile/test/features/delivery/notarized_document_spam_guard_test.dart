import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_document_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// Every control on the notarized document runs **once per press**.
///
/// Reported as spamming "Read here". The three delivery controls share one fetch of the
/// sealed PDF — a `425` wait that can run to tens of seconds — so a press that looks like
/// it did nothing is exactly the press a user repeats, and each repeat would be another
/// fetch, another save, another share sheet.
///
/// The presses land inside one frame, which is what a double-tap does on a busy frame and
/// the only way to hold a tap against work that has not finished.
void main() {
  const NotarizedDocument document = NotarizedDocument(
    id: 'nd-1',
    title: 'Deed of Sale',
    verificationCode: 'ABC123',
  );

  ({QAction action, int Function() calls, void Function() release}) spied() {
    final Completer<void> gate = Completer<void>();
    int calls = 0;
    return (
      action: () async {
        calls++;
        await gate.future;
      },
      calls: () => calls,
      release: () {
        if (!gate.isCompleted) gate.complete();
      },
    );
  }

  Future<void> spam(WidgetTester tester, Finder control) async {
    await tester.ensureVisible(control);
    await tester.pump();
    await tester.tap(control, warnIfMissed: false);
    await tester.tap(control, warnIfMissed: false);
    await tester.tap(control, warnIfMissed: false);
    await tester.pump();
  }

  Future<void> pumpDocument(
    WidgetTester tester, {
    QAction? onView,
    QAction? onDownload,
    QAction? onShare,
    QAction? onCheckNow,
  }) => pumpComponent(
    tester,
    NotarizedDocumentScreen(
      document: document,
      onView: onView,
      onDownload: onDownload ?? () {},
      onShare: onShare ?? () {},
      onCheckNow: onCheckNow ?? () {},
      onCopyCode: () {},
      onBack: () {},
    ),
    chrome: PumpChrome.page,
    surfaceSize: const Size(390, 2400),
  );

  testWidgets('Read here fetches once, however many times it is pressed', (
    WidgetTester tester,
  ) async {
    final spy = spied();
    await pumpDocument(tester, onView: spy.action);

    await spam(tester, find.byKey(const Key('document-view-action')));
    expect(
      spy.calls(),
      1,
      reason: 'each press would be another fetch of the sealed PDF',
    );
    spy.release();
    await tester.pump();
  });

  testWidgets('Download saves once', (WidgetTester tester) async {
    final spy = spied();
    await pumpDocument(tester, onDownload: spy.action);

    await spam(tester, find.byKey(const Key('document-download-action')));
    expect(spy.calls(), 1);
    spy.release();
    await tester.pump();
  });

  testWidgets('Share opens one sheet', (WidgetTester tester) async {
    final spy = spied();
    await pumpDocument(tester, onShare: spy.action);

    await spam(tester, find.byKey(const Key('document-share-action')));
    expect(
      spy.calls(),
      1,
      reason: 'Share has no loading state of its own — the guard is all there is',
    );
    spy.release();
    await tester.pump();
  });

  testWidgets('Check now verifies once', (WidgetTester tester) async {
    final spy = spied();
    await pumpDocument(tester, onCheckNow: spy.action);

    await spam(tester, find.byKey(const Key('document-check-action')));
    expect(spy.calls(), 1);
    spy.release();
    await tester.pump();
  });
}
