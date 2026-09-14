import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

const Size _referenceViewport = Size(390, 844);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<void> verifyViewport(
    WidgetTester tester, {
    required String name,
    required WidgetBuilder builder,
  }) async {
    await SnapshotHarness.verify(
      tester,
      name: name,
      surfaceSize: _referenceViewport,
      chrome: PumpChrome.bare,
      builder: builder,
    );
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    await SnapshotHarness.verify(
      tester,
      name: name,
      scales: const <double>[SnapshotHarness.guardRailScale],
      surfaceSize: _referenceViewport,
      chrome: PumpChrome.bare,
      builder: builder,
      checkGuardRail: false,
      checkAccessibility: false,
    );
  }

  testWidgets('shell loading renders as a complete 390x844 page', (
    WidgetTester tester,
  ) async {
    await verifyViewport(
      tester,
      name: 'task-6/shell-loading',
      builder: (BuildContext context) => QLoadingView(
        label: context.l10n.shellLoadingLabel,
        body: context.l10n.shellLoadingBody,
      ),
    );
  });

  testWidgets('shell error renders as a complete 390x844 page', (
    WidgetTester tester,
  ) async {
    await verifyViewport(
      tester,
      name: 'task-6/shell-error',
      builder: (_) => SizedBox.expand(
        child: QErrorView(
          failure: FailureMapper.of(FailureKind.server),
          onRetry: () {},
        ),
      ),
    );
  });
}
