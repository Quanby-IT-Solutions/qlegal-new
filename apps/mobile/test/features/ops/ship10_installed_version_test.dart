import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:package_info_plus/package_info_plus.dart';

import 'package:mobile/core/analytics/analytics_record.dart';
import 'package:mobile/core/config/installed_build.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/ops/data/maintenance_windows.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/forced_update_screen.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';

/// SHIP-10: the forced-update check compares the version that is actually installed.
///
/// It used to compare `AppConfig.appVersion`, a compiled-in default of `1.0.1` while the
/// store build was `1.0.0+1`, so a server minimum of 1.0.1 let the 1.0.0 installs through.
void main() {
  tearDown(() => InstalledBuild.debugCurrent = InstalledBuild.unknown);

  test('load() reads the version and build the platform reports', () async {
    PackageInfo.setMockInitialValues(
      appName: 'NotarioPH',
      packageName: 'com.quanbyit.qlegal',
      version: '1.0.0',
      buildNumber: '9',
      buildSignature: '',
    );
    await InstalledBuild.load();
    expect(
      InstalledBuild.current,
      const InstalledBuild(version: '1.0.0', build: '9'),
    );
    expect(ReleaseTag.current().version, '1.0.0');
    expect(ReleaseTag.current().build, '9');
  });

  Future<void> pumpGate(WidgetTester tester, String minimum) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          operationalStateControllerProvider.overrideWith(
            () => _Fixed(OperationalState(minimumVersion: minimum)),
          ),
          maintenanceWindowsControllerProvider.overrideWith(_NoWindows.new),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          // No `currentVersion`: the gate must find the installed one itself.
          home: const OperationalGate(child: Text('the app')),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('a server minimum above the installed version walls the app', (
    WidgetTester tester,
  ) async {
    InstalledBuild.debugCurrent = const InstalledBuild(
      version: '1.0.0',
      build: '1',
    );
    // The case the old default let through: 1.0.0 installed, compared as 1.0.1.
    await pumpGate(tester, '1.0.1');
    expect(find.byType(ForcedUpdateScreen), findsOneWidget);
    expect(find.text('the app'), findsNothing);
  });

  testWidgets('a server minimum at or below the installed version does not', (
    WidgetTester tester,
  ) async {
    InstalledBuild.debugCurrent = const InstalledBuild(
      version: '1.0.1',
      build: '5',
    );
    await pumpGate(tester, '1.0.1');
    expect(find.byType(ForcedUpdateScreen), findsNothing);
    expect(find.text('the app'), findsOneWidget);
  });

  testWidgets('an unreadable installed version never walls the app alone', (
    WidgetTester tester,
  ) async {
    InstalledBuild.debugCurrent = InstalledBuild.unknown;
    await pumpGate(tester, '9.9.9');
    expect(find.byType(ForcedUpdateScreen), findsNothing);
  });
}

class _Fixed extends OperationalStateController {
  _Fixed(this.state_);
  final OperationalState state_;

  @override
  Future<OperationalState> build() async => state_;
}

class _NoWindows extends MaintenanceWindowsController {
  @override
  Future<List<MaintenanceWindow>> build() async => const <MaintenanceWindow>[];
}
