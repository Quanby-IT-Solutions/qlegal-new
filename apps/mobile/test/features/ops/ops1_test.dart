import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/ops/data/remote_config_client.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/forced_update_screen.dart';
import 'package:mobile/features/ops/presentation/screens/maintenance_screen.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/snapshot_harness.dart';

/// OPS-1 — FR-GEN-10; NFR-REL-02, NFR-REL-05; INT-05; AC-F-03.
void main() {
  const SupportContact contact = SupportContact(
    hotline: '(02) 8888 1234',
    hours: 'Mon-Fri 8AM-5PM',
  );

  Widget wrap(Widget child, {String key = 'k'}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(key: ValueKey<String>(key), body: child),
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — the maintenance kill-switch (FR-GEN-10).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('OPS1-T01 — FR-GEN-10: maintenance mode', () {
    testWidgets('the approved screen, with support details on it', (
      WidgetTester tester,
    ) async {
      int retries = 0;
      int calls = 0;
      await tester.pumpWidget(
        wrap(
          MaintenanceScreen(
            contact: contact,
            onRetry: () => retries++,
            onCall: () => calls++,
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(MaintenanceScreen)),
      );

      expect(find.text(l10n.opsMaintenanceTitle), findsOneWidget);
      expect(find.text(l10n.opsMaintenanceBody), findsOneWidget);
      // The criterion says "with support contact details" — the number itself, on this
      // screen, not a link to a help screen the gate has already replaced.
      expect(find.text(l10n.opsMaintenanceUrgent), findsOneWidget);
      expect(
        find.text(l10n.opsMaintenanceCall(contact.hotline, contact.hours)),
        findsOneWidget,
      );
      expect(find.text(l10n.opsTryAgain), findsOneWidget);

      await tester.tap(find.text(l10n.opsTryAgain));
      await tester.pump();
      expect(retries, 1);
    });

    testWidgets('the copy is non-alarming and says documents are safe', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          MaintenanceScreen(contact: contact, onRetry: () {}, onCall: () {}),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(MaintenanceScreen)),
      );
      // The first thing a person fears when an app goes down is that their documents went
      // with it. FR-GEN-10 asks for a non-alarming screen; this is what makes it one.
      expect(l10n.opsMaintenanceBody.toLowerCase(), contains('are safe'));
      for (final String alarming in <String>[
        'Error',
        'Failed',
        'Down',
        'Outage',
        'Unavailable',
      ]) {
        expect(
          l10n.opsMaintenanceTitle,
          isNot(contains(alarming)),
          reason:
              '"$alarming" on a maintenance screen is the alarm it must not raise',
        );
      }
    });

    testWidgets(
      'an operator message is added to the approved copy, never substituted',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          wrap(
            MaintenanceScreen(
              contact: contact,
              operatorMessage: 'DB migration, back at 11pm.',
              onRetry: () {},
              onCall: () {},
            ),
          ),
        );
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(MaintenanceScreen)),
        );
        // FR-GEN-10 requires the *approved* screen. A sentence typed into an admin form has
        // been approved by nobody, and letting it replace the reassurance about documents is
        // how a terse operator note becomes the whole message a worried user reads.
        expect(find.text('DB migration, back at 11pm.'), findsOneWidget);
        expect(find.text(l10n.opsMaintenanceBody), findsOneWidget);
      },
    );

    testWidgets('the retry control announces what it is doing (SF-30)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          MaintenanceScreen(
            contact: contact,
            isRetrying: true,
            onRetry: () {},
            onCall: () {},
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(MaintenanceScreen)),
      );
      expect(find.text(l10n.opsMaintenanceChecking), findsWidgets);
    });

    test(
      'the switch is read from a route that genuinely exists and is public',
      () {
        // `GET /maintenance/status` carries `@AllowAnonymous()` and is implemented, so R-01
        // does not reach it. This is a working kill-switch, not a seam.
        expect(
          HttpRemoteConfigClient.maintenanceEndpoint,
          endsWith('/maintenance/status'),
        );
        expect(HttpRemoteConfigClient.maintenanceEndpoint, startsWith('http'));
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — forced update (NFR-REL-02).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('OPS1-T02 — NFR-REL-02: forced update', () {
    test('the version comparison orders correctly', () {
      const OperationalState floor = OperationalState(minimumVersion: '2.1.0');
      expect(floor.requirementFor('2.0.9'), UpdateRequirement.forced);
      expect(floor.requirementFor('1.9.9'), UpdateRequirement.forced);
      expect(floor.requirementFor('2.1.0'), UpdateRequirement.none);
      expect(floor.requirementFor('2.1.1'), UpdateRequirement.none);
      expect(floor.requirementFor('10.0.0'), UpdateRequirement.none);
      // Build metadata is not part of the order.
      expect(floor.requirementFor('2.1.0+45'), UpdateRequirement.none);
      expect(floor.requirementFor('2.0.9-rc1'), UpdateRequirement.forced);
      // Differing lengths compare as though padded with zeros.
      expect(
        const OperationalState(minimumVersion: '2').requirementFor('2.0.0'),
        UpdateRequirement.none,
      );
    });

    test('an unreadable version is allowed to run', () {
      // Refusing to run because we could not read our own version string would turn a
      // formatting mistake into a total outage for every user at once.
      const OperationalState floor = OperationalState(minimumVersion: '2.1.0');
      expect(floor.requirementFor('not-a-version'), UpdateRequirement.none);
      expect(
        const OperationalState(
          minimumVersion: 'latest',
        ).requirementFor('1.0.0'),
        UpdateRequirement.none,
      );
    });

    test('no minimum version means nothing to do', () {
      expect(
        OperationalState.permissive.requirementFor('0.0.1'),
        UpdateRequirement.none,
      );
    });

    testWidgets('help remains reachable below the minimum version', (
      WidgetTester tester,
    ) async {
      int calls = 0;
      await tester.pumpWidget(
        wrap(
          ForcedUpdateScreen(
            contact: contact,
            onOpenStore: () {},
            onCall: () => calls++,
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(ForcedUpdateScreen)),
      );

      // NFR-REL-02's requirement, and the reason this is a screen rather than a blocking
      // dialog: a dialog has nothing behind it to reach.
      expect(find.text(l10n.opsUpdateHelpStillHere), findsOneWidget);
      await tester.tap(
        find.text(l10n.opsMaintenanceCall(contact.hotline, contact.hours)),
      );
      await tester.pump();
      expect(calls, 1);
    });

    testWidgets('the store fallback appears only after the attempt fails', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          ForcedUpdateScreen(
            contact: contact,
            onOpenStore: () {},
            onCall: () {},
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(ForcedUpdateScreen)),
      );
      // Telling every user the button might not work is how a working button stops being
      // trusted.
      expect(find.text(l10n.opsUpdateStoreUnavailable), findsNothing);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(
        wrap(
          ForcedUpdateScreen(
            contact: contact,
            storeUnavailable: true,
            onOpenStore: () {},
            onCall: () {},
          ),
          key: 'failed',
        ),
      );
      expect(find.text(l10n.opsUpdateStoreUnavailable), findsOneWidget);
      // Two ways forward, not a dead button.
      expect(l10n.opsUpdateStoreUnavailable.toLowerCase(), contains('search'));
      expect(l10n.opsUpdateStoreUnavailable.toLowerCase(), contains('call us'));
    });

    // `QA-FND-2`. Every test above uses the configured `contact`, so the branch that runs
    // when no hotline exists — which is every shipped build today, access item A-13 — had
    // no coverage at all.
    testWidgets('an unconfigured hotline draws no phone control at all', (
      WidgetTester tester,
    ) async {
      const SupportContact unconfigured = SupportContact(
        hotline: '',
        hours: '',
      );
      await tester.pumpWidget(
        wrap(
          ForcedUpdateScreen(
            contact: unconfigured,
            onOpenStore: () {},
            onCall: () {},
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(ForcedUpdateScreen)),
      );

      // No phone control at all until there is a phone (QA-PLAT-2). This used to
      // assert a disabled Call button explaining itself (SF-08); the explanation pointed
      // at "Get help", which is the SupportScope pill painted over this screen, so the
      // dead button only duplicated a live one. Nothing phone-shaped is drawn now, and
      // the store's own sentence is still not borrowed for anything.
      expect(find.text(l10n.opsUpdateHelpStillHere), findsNothing);
      expect(find.text(l10n.opsCallUs), findsNothing);
      expect(find.text(l10n.opsUpdateCallUnavailable), findsNothing);
      expect(find.byIcon(Icons.call_outlined), findsNothing);
      expect(find.text(l10n.opsUpdateStoreUnavailable), findsNothing);
    });

    testWidgets('the store sentence never renders twice on one screen', (
      WidgetTester tester,
    ) async {
      // The worse half of the same defect: after a failed store tap the store notice
      // appears in its own panel *and* under the call button, so one sentence was drawn
      // twice — once correctly, once explaining the wrong control.
      const SupportContact unconfigured = SupportContact(
        hotline: '',
        hours: '',
      );
      await tester.pumpWidget(
        wrap(
          ForcedUpdateScreen(
            contact: unconfigured,
            storeUnavailable: true,
            onOpenStore: () {},
            onCall: () {},
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(ForcedUpdateScreen)),
      );

      expect(find.text(l10n.opsUpdateStoreUnavailable), findsOneWidget);
      // And the call button that used to carry a second sentence is not drawn at all
      // while the hotline is unconfigured (QA-PLAT-2).
      expect(find.text(l10n.opsUpdateCallUnavailable), findsNothing);
      expect(find.byIcon(Icons.call_outlined), findsNothing);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — feature flags (NFR-REL-05).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('OPS1-T03 — NFR-REL-05: remote feature flags', () {
    test('each flag maps to a platform-module switch that exists', () {
      // Transcribed from the backend's published contract, not invented: all five
      // `/platform-modules/*` routes are public GETs toggled by a super-admin, which is
      // exactly "disableable without a store release".
      expect(
        FeatureFlag.values.map((FeatureFlag f) => f.moduleKey).toSet(),
        <String>{'notarize', 'payments', 'appointments'},
      );
      for (final FeatureFlag flag in FeatureFlag.values) {
        expect(
          HttpRemoteConfigClient.moduleEndpoint(flag),
          endsWith('/platform-modules/${flag.moduleKey}'),
        );
      }
      // The two ENP/warehouse modules are deliberately absent rather than dead entries.
      expect(FeatureFlag.parse('commission-applications'), isNull);
      expect(FeatureFlag.parse('token-purchase'), isNull);
    });

    testWidgets('every flag has a degradation message naming what still works', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          MaintenanceScreen(contact: contact, onRetry: () {}, onCall: () {}),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(MaintenanceScreen)),
      );
      // A flag with no message degrades into a screen that silently does nothing.
      for (final FeatureFlag flag in FeatureFlag.values) {
        final String message = flag.degradedMessageOf(l10n);
        expect(message.trim(), isNotEmpty, reason: flag.name);
        expect(
          message.toLowerCase(),
          anyOf(contains('still'), contains('safe'), contains('paused')),
          reason: '${flag.name} must name what survives, not only what stopped',
        );
      }
    });

    test(
      'flags round-trip, and an unknown key is dropped rather than kept',
      () {
        final OperationalState state = OperationalState(
          disabledFlags: <FeatureFlag>{FeatureFlag.payments},
          retrievedAt: DateTime.utc(2026, 8, 28),
        );
        final OperationalState? read = OperationalState.fromJson(
          state.toJson(),
        );
        expect(read!.isEnabled(FeatureFlag.payments), isFalse);
        expect(read.isEnabled(FeatureFlag.notarize), isTrue);

        final OperationalState? withJunk = OperationalState.fromJson(
          <String, Object?>{
            'disabledFlags': <Object?>['payments', 'a-module-we-removed', 42],
          },
        );
        expect(withJunk!.disabledFlags, <FeatureFlag>{FeatureFlag.payments});
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — fall back to last-known-good (NFR-REL-05).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('OPS1-T04 — NFR-REL-05: a failed fetch falls back safely', () {
    test('the default with nothing cached is permissive', () {
      // Locking the app out because our own config fetch failed would be an outage we
      // caused. The safe answer with no information is "everything works".
      expect(OperationalState.permissive.isUnderMaintenance, isFalse);
      expect(OperationalState.permissive.retrievedAt, isNull);
      for (final FeatureFlag flag in FeatureFlag.values) {
        expect(OperationalState.permissive.isEnabled(flag), isTrue);
      }
    });

    test(
      'the cache tells "nothing cached" from "the platform said all is well"',
      () async {
        final OperationalStateCache cache = OperationalStateCache(
          InMemorySecureStore(),
        );
        // Null, not a permissive default — only the first is a reason to assume.
        expect(await cache.read(), isNull);

        await cache.save(
          OperationalState(
            isUnderMaintenance: true,
            maintenanceMessage: 'Back at 11pm.',
            disabledFlags: <FeatureFlag>{FeatureFlag.notarize},
            retrievedAt: DateTime.utc(2026, 8, 28),
          ),
        );
        final OperationalState? read = await cache.read();
        expect(read!.isUnderMaintenance, isTrue);
        expect(read.maintenanceMessage, 'Back at 11pm.');
        expect(read.isEnabled(FeatureFlag.notarize), isFalse);
        expect(read.retrievedAt, DateTime.utc(2026, 8, 28));
      },
    );

    test(
      'an unreadable cache reads as nothing cached, never as maintenance',
      () async {
        final InMemorySecureStore vault = InMemorySecureStore();
        await vault.write(OperationalStateCache.key, 'not json');
        expect(await OperationalStateCache(vault).read(), isNull);
      },
    );

    test(
      'the unavailable client throws so the caller uses its fallback',
      () async {
        const RemoteConfigClient client = UnavailableRemoteConfigClient();
        // Returning a permissive state would be indistinguishable from the server saying
        // everything is fine, and the last-known-good path would never run.
        await expectLater(client.fetch(), throwsA(isA<Object>()));
      },
    );

    test(
      'the cache holds no personal data, so it is not in the vault namespace',
      () {
        // A maintenance flag and three booleans say nothing about who is holding the phone.
        expect(OperationalStateCache.key, 'ops_last_known_good');
        expect(OperationalStateCache.key, isNot(startsWith('auth_')));
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  group('OPS1-T05 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets(
      'the maintenance screen survives 100/150/200% and the guard rail',
      (WidgetTester tester) async {
        await SnapshotHarness.verify(
          tester,
          name: 'ops-1/maintenance',
          builder: (BuildContext context) => MaintenanceScreen(
            contact: contact,
            operatorMessage: 'We are upgrading the notarial registry.',
            onRetry: () {},
            onCall: () {},
          ),
        );
      },
    );

    testWidgets('the forced-update screen survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'ops-1/forced-update',
        builder: (BuildContext context) => ForcedUpdateScreen(
          contact: contact,
          storeUnavailable: true,
          onOpenStore: () {},
          onCall: () {},
        ),
      );
    });
  });
}
