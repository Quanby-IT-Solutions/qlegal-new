import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/app.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/completion_source.dart';
import 'package:mobile/features/onboarding/data/onboarding_progress_store.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// ONB-11 — FR-ON-RES-01, FR-ON-RES-02, FR-ON-RES-05, AC-F-04.
///
/// The device-switch and invitation-survival demonstrations the Definition of Done asks
/// to be recorded. Driven through the **real** app tree — router, providers, shell — so
/// what is proven is the launch a user actually gets, not a resolver in isolation.
void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  /// One "install": its own vaults and preferences.
  ///
  /// A relaunch reuses them; a **reinstall** keeps the vault and drops the preferences
  /// (iOS Keychain outlives the app); a **second device** starts with neither.
  Future<void> launch(
    WidgetTester tester, {
    required SecureKeyValueStore vault,
    required SecureKeyValueStore drafts,
    Map<String, Object> prefs = const <String, Object>{},
    ServerOnboardingStage? serverStage,
  }) async {
    SharedPreferences.setMockInitialValues(prefs);
    final SharedPreferences preferences = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          analyticsSinkProvider.overrideWithValue(const NoOpAnalyticsSink()),
          connectivityProbeProvider.overrideWithValue(_AlwaysReachable()),
          onboardingProgressStorageProvider.overrideWithValue(vault),
          draftSecureStorageProvider.overrideWithValue(drafts),
          onboardingProgressSourceProvider.overrideWithValue(
            serverStage == null
                ? const UnavailableOnboardingProgressSource()
                : _FixedProgressSource(serverStage),
          ),
        ],
        child: const App(),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'a relaunch lands on the screen the user stopped on (FR-ON-RES-01)',
    (WidgetTester tester) async {
      final SecureKeyValueStore vault = _MemoryStore();
      final SecureKeyValueStore drafts = _MemoryStore();

      await launch(tester, vault: vault, drafts: drafts);
      expect(find.text("Let's get started"), findsOneWidget);

      // Walk to screen 3 the way a user does.
      await tester.tap(find.text("Let's get started"));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(find.text('What would you like to do today?'), findsOneWidget);

      // The battery dies. Same device, same everything.
      await launch(tester, vault: vault, drafts: drafts);

      expect(
        find.text('What would you like to do today?'),
        findsOneWidget,
        reason: 'FR-ON-RES-01: reopening must not mean restarting',
      );
      expect(find.text("Let's get started"), findsNothing);
    },
  );

  testWidgets('what was typed is still there after Back (FR-ON-RES-02, SF-25)', (
    WidgetTester tester,
  ) async {
    final SecureKeyValueStore vault = _MemoryStore();
    final SecureKeyValueStore drafts = _MemoryStore();

    await launch(tester, vault: vault, drafts: drafts);
    await tester.tap(find.text("Let's get started"));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Notarize a document'));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).first, 'Maria');
    await tester.enterText(find.byType(TextField).last, 'Santos');
    await tester.pumpAndSettle();

    // Back, then forward again.
    await tester.tap(find.text('Back'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Notarize a document'));
    await tester.pumpAndSettle();

    expect(find.text('Maria'), findsOneWidget);
    expect(
      find.text('Santos'),
      findsOneWidget,
      reason:
          'SF-25: a senior user who checks the previous screen must not be made to retype',
    );

    // And after the process dies — the draft was written on edit, not on leaving.
    final Map<String, String> stored = await drafts.readAll();
    expect(
      stored[DraftStore.keyFor(YourNameRoute.draftId)],
      contains('Maria'),
      reason: 'backgrounding and being killed is not a deliberate exit',
    );
  });

  testWidgets(
    'a second device with no local state still resumes mid-flow (AC-F-04)',
    (WidgetTester tester) async {
      // Nothing carried over: new vault, new drafts, no preferences. Only the server
      // knows this user has done anything.
      await launch(
        tester,
        vault: _MemoryStore(),
        drafts: _MemoryStore(),
        serverStage: ServerOnboardingStage.identityVerification,
      );

      expect(
        find.text("Let's verify your identity"),
        findsOneWidget,
        reason:
            'the server-derived step is the single source of truth across devices — a '
            'device-local design restarts this user from zero',
      );
    },
  );

  testWidgets('a reinstall keeps the vault and still resumes (FR-ON-RES-01)', (
    WidgetTester tester,
  ) async {
    final SecureKeyValueStore vault = _MemoryStore();
    final SecureKeyValueStore drafts = _MemoryStore();

    await launch(tester, vault: vault, drafts: drafts);
    await tester.tap(find.text("Let's get started"));
    await tester.pumpAndSettle();

    // Delete and reinstall: preferences are gone, the Keychain is not.
    await launch(tester, vault: vault, drafts: drafts);

    expect(
      find.text("Here's how QLegal works"),
      findsOneWidget,
      reason: 'the vault is what makes "across reinstall" work at all on iOS',
    );
  });

  testWidgets(
    'the invitation outlives the whole sequence, including a reinstall (FR-ON-RES-05)',
    (WidgetTester tester) async {
      final SecureKeyValueStore vault = _MemoryStore();
      final OnboardingProgressStore store = OnboardingProgressStore(vault);

      // Captured at the deep link, before any screen.
      final InvitationContext invitation = InvitationContext(
        reference: 'inv-integration',
        receivedAt: DateTime.now(),
        source: 'deep_link',
      );
      await store.saveInvitation(invitation);

      await launch(tester, vault: vault, drafts: _MemoryStore());
      await tester.tap(find.text("Let's get started"));
      await tester.pumpAndSettle();

      // Reinstall mid-flow — preferences dropped, vault kept.
      await launch(tester, vault: vault, drafts: _MemoryStore());

      expect(
        await OnboardingProgressStore(vault).readInvitation(),
        invitation,
        reason:
            'the context is captured before verification and needed after it — surviving '
            'the middle is the half that gets lost',
      );
    },
  );

  testWidgets('signing out leaves nothing behind for the next person', (
    WidgetTester tester,
  ) async {
    final SecureKeyValueStore vault = _MemoryStore();
    final OnboardingProgressStore store = OnboardingProgressStore(vault);
    await store.recordStep(OnboardingStep.liveness);
    await store.saveInvitation(
      InvitationContext(reference: 'inv-1', receivedAt: DateTime.now()),
    );

    await store.clearAll();

    expect(await store.readFurthestStep(), isNull);
    expect(await store.readInvitation(), isNull);
    expect(
      (await vault.readAll()).keys.where(
        (String k) => k.startsWith(OnboardingProgressStore.prefix),
      ),
      isEmpty,
      reason:
          'the invitation reference is a capability to somebody else\'s document '
          '(SEC-05, FR-AU-05)',
    );
  });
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

class _FixedProgressSource implements OnboardingProgressSource {
  const _FixedProgressSource(this._stage);

  final ServerOnboardingStage _stage;

  @override
  Future<ServerOnboardingStage> stage() async => _stage;

  @override
  Future<bool> isComplete() async => _stage.isFinished;
}

class _MemoryStore implements SecureKeyValueStore {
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
