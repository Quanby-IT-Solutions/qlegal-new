import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// SEC-09 consent, and the state it is kept in between launches.
void main() {
  Future<ProviderContainer> makeContainer([
    Map<String, Object> initial = const <String, Object>{},
  ]) async {
    SharedPreferences.setMockInitialValues(initial);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(container.dispose);
    return container;
  }

  setUp(TestWidgetsFlutterBinding.ensureInitialized);

  group('OBS1-T18 — three states, because silence is not agreement', () {
    test('unknown allows the anonymous funnel but nothing attributable', () {
      expect(AnalyticsConsent.unknown.allowsEssential, isTrue);
      expect(AnalyticsConsent.unknown.allowsAttributable, isFalse);
    });

    test('granted allows both', () {
      expect(AnalyticsConsent.granted.allowsEssential, isTrue);
      expect(AnalyticsConsent.granted.allowsAttributable, isTrue);
    });

    test('denied allows neither — a no is a no', () {
      expect(AnalyticsConsent.denied.allowsEssential, isFalse);
      expect(AnalyticsConsent.denied.allowsAttributable, isFalse);
    });
  });

  group('OBS1-T19 — the decision survives a launch', () {
    test('a fresh install has not been asked', () async {
      final ProviderContainer container = await makeContainer();
      expect(
        container.read(analyticsConsentControllerProvider),
        AnalyticsConsent.unknown,
      );
    });

    test('a decision is persisted and read back on the next launch', () async {
      final ProviderContainer container = await makeContainer();
      await container
          .read(analyticsConsentControllerProvider.notifier)
          .set(AnalyticsConsent.granted);
      expect(
        container.read(analyticsConsentControllerProvider),
        AnalyticsConsent.granted,
      );

      // A second container over the same store is the next launch.
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      final ProviderContainer relaunched = ProviderContainer(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
      );
      addTearDown(relaunched.dispose);
      expect(
        relaunched.read(analyticsConsentControllerProvider),
        AnalyticsConsent.granted,
      );
    });

    test('a withdrawal is persisted too (FR-SET-05)', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'analytics_consent': 'granted',
      });
      expect(
        container.read(analyticsConsentControllerProvider),
        AnalyticsConsent.granted,
      );

      await container
          .read(analyticsConsentControllerProvider.notifier)
          .set(AnalyticsConsent.denied);

      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('analytics_consent'), 'denied');
    });

    test('the sign-out purge forgets it, back to unknown (SEC-05)', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'analytics_consent': 'granted',
      });
      await container.read(analyticsConsentControllerProvider.notifier).clear();

      expect(
        container.read(analyticsConsentControllerProvider),
        AnalyticsConsent.unknown,
      );
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('analytics_consent'), isNull);
    });

    test('a corrupted value reads as unknown, never as granted', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'analytics_consent': 'yes_please',
      });
      expect(
        container.read(analyticsConsentControllerProvider),
        AnalyticsConsent.unknown,
        reason:
            'failing open on a value the app does not recognise would turn a storage bug '
            'into a consent breach',
      );
    });
  });

  group('OBS1-T20 — the shipped wiring transmits nothing (open items #5, #14)', () {
    test('the default sink is the no-op one', () async {
      final ProviderContainer container = await makeContainer();
      expect(
        container.read(analyticsSinkProvider),
        anyOf(isA<NoOpAnalyticsSink>(), isA<DebugAnalyticsSink>()),
        reason:
            'INT-10 is unselected and data residency is unanswered, so there is nowhere '
            'a payload could legitimately be sent. Debug builds print; release builds '
            'discard; neither transmits — and `analytics-gate.mjs` proves the stronger '
            'claim, that nothing in this directory can reach the network at all.',
      );
    });

    test('the service is built from the persisted consent', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'analytics_consent': 'denied',
      });
      final AnalyticsService service = container.read(analyticsServiceProvider);
      expect(service.consent, AnalyticsConsent.denied);
      expect(service.permits(AnalyticsEvent.stepViewed), isFalse);
    });

    test(
      'a consent change rebuilds the service, so no call site caches a stale one',
      () async {
        final ProviderContainer container = await makeContainer();
        final AnalyticsService before = container.read(
          analyticsServiceProvider,
        );
        await container
            .read(analyticsConsentControllerProvider.notifier)
            .set(AnalyticsConsent.denied);
        final AnalyticsService after = container.read(analyticsServiceProvider);

        expect(before.consent, AnalyticsConsent.unknown);
        expect(after.consent, AnalyticsConsent.denied);
        expect(identical(before, after), isFalse);
      },
    );
  });
}
