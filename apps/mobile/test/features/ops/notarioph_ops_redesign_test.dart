import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/feature_gate.dart';
import 'package:mobile/features/ops/presentation/screens/forced_update_screen.dart';
import 'package:mobile/features/ops/presentation/screens/maintenance_screen.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

const Size _referenceViewport = Size(390, 844);
const SupportContact _contact = SupportContact(
  hotline: '(02) 8888 1234',
  hours: 'Mon-Fri 8AM-5PM',
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<void> pumpScreen(WidgetTester tester, Widget screen) async {
    await pumpComponent(
      tester,
      screen,
      chrome: PumpChrome.bare,
      surfaceSize: _referenceViewport,
      theme: AppTheme.light(),
    );
  }

  Future<void> verifyViewport(
    WidgetTester tester, {
    required String name,
    required WidgetBuilder builder,
    bool pseudo = false,
  }) async {
    if (pseudo) {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: name,
        surfaceSize: _referenceViewport,
        chrome: PumpChrome.page,
        builder: builder,
        capture: false,
      );
    } else {
      await SnapshotHarness.verify(
        tester,
        name: name,
        surfaceSize: _referenceViewport,
        chrome: PumpChrome.page,
        builder: builder,
        capture: false,
      );
    }
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    await SnapshotHarness.verify(
      tester,
      name: pseudo ? '$name-pseudo' : name,
      surfaceSize: _referenceViewport,
      chrome: PumpChrome.page,
      builder: builder,
      locale: pseudo ? AppLocale.pseudo : AppLocale.english,
      checkGuardRail: false,
      checkAccessibility: false,
    );
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
    await SnapshotHarness.verify(
      tester,
      name: pseudo ? '$name-pseudo' : name,
      scales: const <double>[SnapshotHarness.guardRailScale],
      surfaceSize: _referenceViewport,
      chrome: PumpChrome.page,
      builder: builder,
      locale: pseudo ? AppLocale.pseudo : AppLocale.english,
      checkGuardRail: false,
      checkAccessibility: false,
    );
  }

  Widget featureGate() => ProviderScope(
    overrides: [
      isFeatureEnabledProvider(FeatureFlag.payments).overrideWithValue(false),
    ],
    child: FeatureGate(
      flag: FeatureFlag.payments,
      onGetHelp: () {},
      child: const Text('Payment'),
    ),
  );

  List<Widget> states() => <Widget>[
    featureGate(),
    ForcedUpdateScreen(contact: _contact, onOpenStore: () {}, onCall: () {}),
    MaintenanceScreen(contact: _contact, onRetry: () {}, onCall: () {}),
  ];

  testWidgets(
    'every operational state is a centered full-viewport composition',
    (WidgetTester tester) async {
      for (final Widget state in states()) {
        await pumpScreen(tester, state);

        final Rect viewport = tester.getRect(
          find.byKey(const Key('ops-state-viewport')),
        );
        final Rect composition = tester.getRect(
          find.byKey(const Key('ops-state-composition')),
        );
        expect(viewport.size, _referenceViewport);
        expect(composition.left, greaterThanOrEqualTo(24));
        expect(composition.right, lessThanOrEqualTo(366));
        expect(
          (composition.center.dy - viewport.center.dy).abs(),
          lessThanOrEqualTo(80),
        );

        final Rect title = tester.getRect(
          find.byKey(const Key('ops-state-title')),
        );
        final Rect body = tester.getRect(
          find.byKey(const Key('ops-state-body')),
        );
        final Rect action = tester.getRect(
          find.byKey(const Key('ops-primary-action')),
        );
        expect(title.bottom, lessThanOrEqualTo(body.top));
        expect(body.bottom, lessThan(action.top));
        expect(action.height, greaterThanOrEqualTo(48));
        expect(tester.takeException(), isNull);
      }
    },
  );

  group('Task 6 operational viewport evidence', () {
    testWidgets('feature gate survives 100/150/200/310%', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/feature-gate',
        builder: (_) => featureGate(),
      );
    });

    testWidgets('maintenance normal state is a complete viewport', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/maintenance-normal',
        builder: (_) =>
            MaintenanceScreen(contact: _contact, onRetry: () {}, onCall: () {}),
      );
    });

    testWidgets('maintenance loading state is a fresh complete viewport', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/maintenance-loading',
        builder: (_) => MaintenanceScreen(
          contact: _contact,
          isRetrying: true,
          onRetry: () {},
          onCall: () {},
        ),
      );
    });

    testWidgets('forced-update error state survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await verifyViewport(
        tester,
        name: 'task-6/forced-update-error',
        pseudo: true,
        builder: (_) => ForcedUpdateScreen(
          contact: _contact,
          storeUnavailable: true,
          onOpenStore: () {},
          onCall: () {},
        ),
      );
    });
  });
}
