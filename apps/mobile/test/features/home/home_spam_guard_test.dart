import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// Every control on Home runs **once per press**, however fast the presses arrive.
///
/// **Why this is a Home test and not only a library one.** `QSingleTap` has guarded
/// `QButton` since it was written, and the guard is real — but it guards the controls that
/// go through it, and Home draws several that did not: a document row is an InkWell, and
/// the client home redesign added the Scan button and each ENP card's Book. An action behind an
/// unguarded control is run per tap, and on Home every one of them pushes a route or
/// starts a request.
///
/// The presses here land **in the same frame** — `tap` with no `pump` between — which is
/// what a real double-tap does on a frame that is already busy, and the only way a widget
/// test can hold a tap against an action that has not finished.
void main() {
  /// A document, so Home draws its populated state rather than the empty one.
  const HomeDocument doc = HomeDocument(
    id: 'd-1',
    title: 'Deed of Sale',
    status: HomeDocumentStatus.completed,
  );

  /// One ENP, so the directory row draws a Book button.
  const NotaryOption enp = NotaryOption(
    id: 'enp-1',
    firstName: 'Maria',
    lastName: 'Santos',
    city: 'Makati',
    province: 'Metro Manila',
    baseFeePhp: 500,
    kind: 'enp',
  );

  /// Counts presses, and stays in flight until released — an action that has returned is
  /// an action a second tap may legitimately start again.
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

  /// Three presses inside one frame.
  Future<void> spam(WidgetTester tester, Finder control) async {
    await tester.tap(control, warnIfMissed: false);
    await tester.tap(control, warnIfMissed: false);
    await tester.tap(control, warnIfMissed: false);
    await tester.pump();
  }

  Future<void> pumpHome(
    WidgetTester tester, {
    required HomeSummary summary,
    QAction? onScanQr,
    QAction? onConfirmEmail,
    FutureOr<void> Function(NotaryOption)? onBook,
    void Function(HomeDocument)? onOpenDocument,
  }) => pumpComponent(
    tester,
    HomeDashboard(
      summary: summary,
      now: DateTime(2026, 10, 15, 9),
      enps: const AsyncValue<List<NotaryOption>>.data(<NotaryOption>[enp]),
      onBook: onBook,
      onScanQr: onScanQr,
      onConfirmEmail: onConfirmEmail,
      onSeeAllDocuments: () {},
      onOpenDocument: onOpenDocument ?? (HomeDocument _) {},
    ),
    chrome: PumpChrome.page,
    surfaceSize: const Size(390, 2400),
  );

  testWidgets('the Scan button runs once', (WidgetTester tester) async {
    final spy = spied();
    await pumpHome(
      tester,
      summary: const HomeSummary(documents: <HomeDocument>[doc]),
      onScanQr: spy.action,
    );

    await spam(tester, find.byKey(const Key('home-scan-action')));
    expect(spy.calls(), 1);
    spy.release();
    await tester.pump();
  });

  testWidgets('the Confirm-email card runs once', (WidgetTester tester) async {
    final spy = spied();
    await pumpHome(
      tester,
      summary: const HomeSummary(documentsUnknown: true),
      onConfirmEmail: spy.action,
    );

    await spam(tester, find.byKey(const Key('home-confirm-email-action')));
    expect(spy.calls(), 1);
    spy.release();
    await tester.pump();
  });

  testWidgets('tapping an ENP card opens one sheet', (
    WidgetTester tester,
  ) async {
    final Completer<void> gate = Completer<void>();
    int calls = 0;
    await pumpHome(
      tester,
      summary: const HomeSummary(documents: <HomeDocument>[doc]),
      onBook: (NotaryOption _) async {
        calls++;
        await gate.future;
      },
    );

    // The whole carousel card is the tap target (carousel redesign).
    await spam(tester, find.byKey(const Key('home-enp-enp-1')));
    expect(calls, 1, reason: 'each tap would stack another Book sheet');
    gate.complete();
    await tester.pump();
  });

  testWidgets('a document row opens once', (WidgetTester tester) async {
    final Completer<void> gate = Completer<void>();
    int calls = 0;
    await pumpHome(
      tester,
      summary: const HomeSummary(documents: <HomeDocument>[doc]),
      onOpenDocument: (HomeDocument _) async {
        calls++;
        await gate.future;
      },
    );

    await spam(tester, find.text('Deed of Sale'));
    expect(calls, 1);
    gate.complete();
    await tester.pump();
  });
}
