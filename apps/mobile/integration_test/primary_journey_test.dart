import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/app.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// NFR-REL-04 — the integration test of the primary end-to-end journey.
///
/// **This grows with the flow.** Today the journey is: cold launch → Annex A screen 1 →
/// the one primary action. That is genuinely all of it, because ONB-2 onwards are blocked
/// on the Qee asset pack (open item #13, `WN-025`). Each onboarding ticket extends the
/// walk below rather than adding a parallel test, so the journey is always driven end to
/// end by one test rather than by ten that each know a fragment.
///
/// What it proves that a widget test cannot: the **real** app tree — the router, the
/// providers, the shell, the support wrapper and the analytics scope all mounted as
/// `main.dart` mounts them — reaches the welcome screen from a cold start and moves off it.
void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('a first launch reaches Welcome and can start onboarding', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final RecordingAnalyticsSink sink = RecordingAnalyticsSink();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          analyticsSinkProvider.overrideWithValue(sink),
          // No network in an integration run: the connectivity monitor would otherwise
          // resolve a real host and the banner would depend on the CI machine's DNS.
          connectivityProbeProvider.overrideWithValue(_AlwaysReachable()),
          // ONB-11 resumes from the Keychain, which **outlives the app on iOS** — so on a
          // simulator that has ever run this app by hand, "a first launch" is not what
          // this test would get. An in-memory vault is what makes the name of the test
          // true; without it the assertion passes or fails depending on who last opened
          // the app on the machine running CI.
          onboardingProgressStorageProvider.overrideWithValue(_EmptyVault()),
          draftSecureStorageProvider.overrideWithValue(_EmptyVault()),
        ],
        child: const App(),
      ),
    );
    await tester.pumpAndSettle();

    // FR-ON-01 — the user lands on Annex A screen 1, with the supplied lockup.
    expect(find.byType(QBrandLockup), findsOneWidget);
    expect(find.text('Your Electronic Notarization Guide'), findsOneWidget);
    expect(find.text("Let's get started"), findsOneWidget);

    // SF-27 — the support affordance is inherited here as on every route.
    expect(find.text('Get help'), findsOneWidget);

    // NFR-REL-06 — the OBJ-03 funnel is recording from the first screen.
    expect(sink.names, contains('step_viewed'));

    // FR-AU-01 — no session, so onboarding is *not* bypassed. The negative branch of the
    // criterion ONB-2 onwards will exercise positively.
    expect(find.text('Welcome'), findsOneWidget);

    await tester.tap(find.text("Let's get started"));
    await tester.pumpAndSettle();

    // The journey continues here as ONB-2 lands.
    expect(find.text("Let's get started"), findsNothing);
  });
}

class _EmptyVault implements SecureKeyValueStore {
  final Map<String, String> _values = <String, String>{};

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<void> write(String key, String value) async => _values[key] = value;

  @override
  Future<void> delete(String key) async => _values.remove(key);

  @override
  Future<Map<String, String>> readAll() async =>
      Map<String, String>.of(_values);
}

class _AlwaysReachable implements ConnectivityProbe {
  @override
  Future<bool> isReachable() async => true;

  /// These doubles stand in for a device-level probe, which cannot see service health —
  /// so they answer with the two states such a probe can genuinely distinguish (WIR-2).
  @override
  Future<Reachability> probe() async =>
      await isReachable() ? Reachability.reachable : Reachability.deviceOffline;
}
