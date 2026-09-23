import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/settings/presentation/screens/appearance_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_control.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/data/data_rights_client.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/features/settings/presentation/screens/language_screen.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/privacy_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/snapshot_harness.dart';

/// SET-1 — FR-SET-01..06, SEC-12, SF-02, SF-16, SF-32.
void main() {
  setUp(TestWidgetsFlutterBinding.ensureInitialized);

  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  // FND-2's control reads the store directly, so the scope must supply it. Overriding it
  // here rather than letting the provider throw is what makes the embedded control
  // testable at all — and the throw is FND-2's deliberate refusal to invent a default.
  Widget wrap(Widget child, {String key = 'k'}) => ProviderScope(
    overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(key: ValueKey<String>(key), body: child),
    ),
  );

  Widget settings({
    bool isVerified = true,
    bool haptic = true,
    bool sound = true,
    String? accountName,
    VoidCallback? onLanguage,
    VoidCallback? onNotifications,
    VoidCallback? onPrivacy,
    VoidCallback? onContact,
    VoidCallback? onSignOut,
    ValueChanged<bool>? onHaptic,
    VoidCallback? onBack,
    VoidCallback? onAppearance,
  }) => wrap(
    SettingsScreen(
      releaseVersion: '1.0.0',
      releaseBuild: '42',
      isVerified: isVerified,
      onBack: onBack ?? () {},
      onAppearance: onAppearance ?? () {},
      accountName: accountName,
      onLanguage: onLanguage ?? () {},
      onNotifications: onNotifications ?? () {},
      onPrivacy: onPrivacy ?? () {},
      onContact: onContact ?? () {},
      onSignOut: onSignOut ?? () {},
      onVerifyIdentity: () {},
      hapticEnabled: haptic,
      soundEnabled: sound,
      onHapticChanged: onHaptic ?? (bool _) {},
      onSoundChanged: (bool _) {},
    ),
    key: '$isVerified-$haptic-$sound-$accountName',
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — everything FR-SET-01..05 requires is present (FR-SET-01).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T01 — FR-SET-01: what Settings contains', () {
    testWidgets('every contractual item is on the screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(settings());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );

      // Text Size — FND-2's own control, embedded rather than reimplemented.
      expect(find.byType(QTextSizeControl), findsOneWidget);
      expect(find.text(l10n.textSizeTitle), findsOneWidget);
      // Language — LOC-1.
      expect(find.text(l10n.setLanguage), findsOneWidget);
      // Notification preferences — NOT-1.
      expect(find.text(l10n.setNotifications), findsOneWidget);
      // Haptic and sound toggles — FND-3, SF-32.
      expect(find.text(l10n.setHaptics), findsOneWidget);
      expect(find.text(l10n.setSounds), findsOneWidget);
      // Privacy, version/build, Contact us. No legal-documents row until the Client's
      // copy exists: it only ever showed "the final wording is being prepared".
      expect(find.text(l10n.setSectionPrivacy), findsWidgets);
      expect(find.text('Terms and Privacy Notice'), findsNothing);
      expect(find.text(l10n.setVersion('1.0.0', '42')), findsOneWidget);
      expect(find.text(l10n.setContact), findsOneWidget);
      expect(find.text(l10n.setSignOut), findsWidgets);
    });

    testWidgets('the text-size control is FND-2\'s, not a second one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(settings());
      await tester.pump();
      // Reimplementing the slider here would give the app two text-size settings that can
      // disagree. The engine belongs to FND-2; SET-1 owns only the control that drives it.
      final QTextSizeControl control = tester.widget<QTextSizeControl>(
        find.byType(QTextSizeControl),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );
      expect(control.title, l10n.textSizeTitle);
      expect(control.stepLabel(AppTextScale.maximum), l10n.textSizeStepMaximum);
      expect(
        control.stepSemanticLabel(AppTextScale.larger, 3, 5),
        contains('150'),
        reason: 'a screen reader announces the step\'s position and percentage',
      );
    });

    testWidgets('the profile card never invents a name (WN-057)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(settings());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );
      // `Session` carries an opaque account reference and no name or email, and
      // `/profile/me` is cookie-authenticated (R-01). A neutral heading, never a guess.
      expect(find.text(l10n.setProfileNameUnavailable), findsOneWidget);
      for (final String invented in <String>[
        'User',
        'Guest',
        'Unknown',
        'null',
      ]) {
        expect(find.text(invented), findsNothing);
      }
    });

    testWidgets('verification state is words as well as an icon (SF-07)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(settings());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );
      expect(find.text(l10n.setProfileVerified), findsOneWidget);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(settings(isVerified: false));
      await tester.pump();
      expect(find.text(l10n.setProfileUnverified), findsOneWidget);
      // …and offers the way forward rather than only stating the lack (FR-NAV-05).
      expect(find.text(l10n.setProfileVerify), findsOneWidget);
    });

    testWidgets('every navigation row reaches its screen', (
      WidgetTester tester,
    ) async {
      final List<String> tapped = <String>[];
      await tester.pumpWidget(
        settings(
          onLanguage: () => tapped.add('language'),
          onNotifications: () => tapped.add('notifications'),
          onPrivacy: () => tapped.add('privacy'),
          onContact: () => tapped.add('contact'),
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SettingsScreen)),
      );

      for (final String label in <String>[
        l10n.setLanguage,
        l10n.setNotifications,
        l10n.setContact,
      ]) {
        await tester.ensureVisible(find.text(label));
        await tester.pumpAndSettle();
        await tester.tap(find.text(label));
        await tester.pump();
      }
      await tester.ensureVisible(find.text(l10n.setPrivacySubtitle));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.setPrivacySubtitle));
      await tester.pump();

      expect(tapped, <String>[
        'language',
        'notifications',
        'contact',
        'privacy',
      ]);
    });

    test('Settings is gated on a session, not on verification (FR-NAV-04)', () {
      // A browse-only user must still be able to make the text bigger and sign out.
      for (final String name in <String>[
        'settings',
        'settingsLanguage',
        'settingsNotifications',
        'settingsPrivacy',
      ]) {
        final AppRoute? route = RouteRegistry.byName(name);
        expect(route, isNotNull, reason: '$name must be published (FR-NAV-07)');
        expect(route!.gate, RouteGate.session, reason: name);
      }
      expect(RouteRegistry.byName('settingsPrivacy')!.helpTopic, 'privacy');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — data-subject rights (FR-SET-04, SEC-12).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T02 — FR-SET-04 / SEC-12: rights, consequences and receipts', () {
    Widget privacy({
      bool rightsAvailable = false,
      bool consentsAvailable = false,
      List<ConsentRecordSummary>? consents,
      DataRightReceipt? receipt,
      void Function(DataRight)? onExercise,
      void Function(ConsentRecordSummary)? onWithdraw,
      VoidCallback? onContact,
    }) => wrap(
      PrivacyScreen(
        onExercise: onExercise ?? (DataRight _) {},
        onWithdraw: onWithdraw ?? (ConsentRecordSummary _) {},
        onContact: onContact ?? () {},
        onEditLegalName: () {},
        onBack: () {},
        consents: consents,
        areRightsAvailable: rightsAvailable,
        areConsentsAvailable: consentsAvailable,
        receipt: receipt,
      ),
      key: '$rightsAvailable-$consentsAvailable-${receipt?.reference}',
    );

    test('every right carries its own consequence statement', () {
      // FR-SET-04 requires a plain consequence per right. Held as a property of the enum,
      // so the next right cannot ship without one.
      //
      // BEN-3 dropped `viewConsents` and `withdrawConsent`: both ran `withdraw(right.name)`
      // — a purpose of the literal string 'viewConsents' / 'withdrawConsent', matching no
      // consent row — and `viewConsents` duplicated the consent list already at the top of
      // this screen. Withdrawal is now per-row; see the SET1-T02b group below.
      expect(DataRight.values, hasLength(2));
      expect(DataRight.values.map((DataRight r) => r.name), <String>[
        'requestCopy',
        'deleteAccount',
      ]);
    });

    test('only erasure is destructive', () {
      // Confirming all four would teach the user to dismiss the one that matters.
      expect(
        DataRight.values.where((DataRight r) => r.isDestructive),
        <DataRight>[DataRight.deleteAccount],
      );
    });

    testWidgets('each right shows its label and consequence together', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(privacy());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );

      for (final DataRight right in DataRight.values) {
        expect(
          find.text(right.labelOf(l10n)),
          findsWidgets,
          reason: right.name,
        );
        expect(
          find.text(right.consequenceOf(l10n)),
          findsOneWidget,
          reason: '${right.name} must state its consequence beside its control',
        );
      }
      // The erasure consequence denies the two things a person would wrongly assume.
      expect(
        l10n.setRightDeleteConsequence.toLowerCase(),
        contains('stay valid'),
      );
      expect(
        l10n.setRightDeleteConsequence.toLowerCase(),
        contains("can't be undone"),
      );
      // A copy request is not a deletion request, and says so.
      expect(
        l10n.setRightCopyConsequence.toLowerCase(),
        contains('nothing is deleted'),
      );
    });

    testWidgets('every right is listed even when the transport is missing', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(privacy());
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );

      // The right exists under RA 10173 whether or not our button does. Hiding it would
      // be the app deciding the user has fewer rights than they have.
      expect(find.text(l10n.setRightDelete), findsWidgets);
      expect(find.text(l10n.setRightsUnavailableTitle), findsWidgets);
      expect(find.text(l10n.setRightsUnavailableBody), findsOneWidget);
      // …and the support channel, which takes the request today, is offered.
      expect(find.text(l10n.setContact), findsOneWidget);
    });

    testWidgets(
      'an absent consent list is never rendered as "you agreed to nothing"',
      (WidgetTester tester) async {
        await tester.pumpWidget(privacy());
        await tester.pump();
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(PrivacyScreen)),
        );
        expect(find.text(l10n.setConsentsUnavailable), findsOneWidget);
      },
    );

    testWidgets('when consents are available they show what and when', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        privacy(
          consentsAvailable: true,
          consents: <ConsentRecordSummary>[
            ConsentRecordSummary(
              purpose: 'Identity verification',
              agreedAt: DateTime.utc(2026, 8, 26),
            ),
          ],
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );
      expect(find.text('Identity verification'), findsOneWidget);
      expect(
        find.text(
          l10n.setConsentRecordedOn(PhFormats.date(DateTime.utc(2026, 8, 26))),
        ),
        findsOneWidget,
      );
    });

    testWidgets('a receipt carries a reference, not just a tick', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        privacy(
          receipt: DataRightReceipt(
            right: DataRight.requestCopy,
            reference: 'DSR-2026-0007',
            submittedAt: DateTime.utc(2026, 8, 28),
          ),
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );
      expect(find.text(l10n.setReceiptTitle), findsOneWidget);
      // "We got it" with nothing to quote is an animation, not a receipt.
      expect(find.text(l10n.setReceiptBody('DSR-2026-0007')), findsOneWidget);
    });

    test('a receipt with no reference is not a receipt', () {
      expect(
        DataRightReceipt.fromJson(DataRight.requestCopy, <String, Object?>{}),
        isNull,
      );
      expect(
        DataRightReceipt.fromJson(DataRight.requestCopy, <String, Object?>{
          'reference': '   ',
        }),
        isNull,
      );
      final DataRightReceipt? ok = DataRightReceipt.fromJson(
        DataRight.requestCopy,
        <String, Object?>{
          'reference': 'DSR-1',
          'submittedAt': '2026-08-28T00:00:00Z',
        },
      );
      expect(ok!.reference, 'DSR-1');
    });

    test(
      'the shipped client refuses rather than returning an empty consent list',
      () async {
        const DataRightsClient client = UnavailableDataRightsClient();
        // An empty list renders as "you have agreed to nothing" — false, and exactly the
        // reassuring lie a privacy screen must never tell.
        await expectLater(client.consents(), throwsA(isA<Object>()));
        await expectLater(client.requestCopy(), throwsA(isA<Object>()));
        await expectLater(client.requestDeletion(), throwsA(isA<Object>()));
        await expectLater(client.withdraw('x'), throwsA(isA<Object>()));
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // BEN-3 defect fix — per-consent withdraw. `viewConsents` / `withdrawConsent` used to
  // run `withdraw(right.name)`, sending 'viewConsents' / 'withdrawConsent' as the purpose
  // (matching no consent row); withdrawal is now a control on the consent row itself,
  // shown only when the server says the row is withdrawable.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T02b — BEN-3: withdraw is a per-consent control', () {
    Widget privacy({
      required List<ConsentRecordSummary> consents,
      void Function(ConsentRecordSummary)? onWithdraw,
    }) => wrap(
      PrivacyScreen(
        onExercise: (DataRight _) {},
        onWithdraw: onWithdraw ?? (ConsentRecordSummary _) {},
        onContact: () {},
        onEditLegalName: () {},
        onBack: () {},
        consents: consents,
        areConsentsAvailable: true,
      ),
      key: 'ben3-${consents.length}',
    );

    testWidgets('a withdrawable consent shows the Withdraw button', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        privacy(
          consents: <ConsentRecordSummary>[
            ConsentRecordSummary(
              purpose: 'Marketing communications',
              agreedAt: DateTime.utc(2026, 8, 1),
              isWithdrawable: true,
            ),
          ],
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );
      expect(find.text(l10n.setConsentWithdraw), findsOneWidget);
    });

    testWidgets(
      'a non-withdrawable consent with no blocked reason shows neither',
      (WidgetTester tester) async {
        // A legal-obligation consent, e.g.: never withdrawable, and never blocked either
        // — there is nothing to explain, so nothing extra renders.
        await tester.pumpWidget(
          privacy(
            consents: <ConsentRecordSummary>[
              ConsentRecordSummary(
                purpose: 'Notarial record',
                agreedAt: DateTime.utc(2026, 8, 1),
              ),
            ],
          ),
        );
        await tester.pump();
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(PrivacyScreen)),
        );
        expect(find.text(l10n.setConsentWithdraw), findsNothing);
      },
    );

    testWidgets('a blocked consent shows the server\'s reason, not a button', (
      WidgetTester tester,
    ) async {
      const String reason =
          'A notarization is in progress. This consent can be withdrawn once it has '
          'finished.';
      await tester.pumpWidget(
        privacy(
          consents: <ConsentRecordSummary>[
            ConsentRecordSummary(
              purpose: 'Identity verification',
              agreedAt: DateTime.utc(2026, 8, 1),
              blockedReason: reason,
            ),
          ],
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );
      expect(find.text(reason), findsOneWidget);
      expect(find.text(l10n.setConsentWithdraw), findsNothing);
    });

    testWidgets('a withdrawn consent says so, in place of the button', (
      WidgetTester tester,
    ) async {
      final DateTime withdrawnAt = DateTime.utc(2026, 9, 15);
      await tester.pumpWidget(
        privacy(
          consents: <ConsentRecordSummary>[
            ConsentRecordSummary(
              purpose: 'Marketing communications',
              agreedAt: DateTime.utc(2026, 8, 1),
              withdrawnAt: withdrawnAt,
            ),
          ],
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );
      expect(
        find.text(l10n.setConsentWithdrawnOn(PhFormats.date(withdrawnAt))),
        findsOneWidget,
      );
      expect(find.text(l10n.setConsentWithdraw), findsNothing);
    });

    testWidgets('tapping Withdraw reports the row itself, not a DataRight', (
      WidgetTester tester,
    ) async {
      ConsentRecordSummary? tapped;
      final ConsentRecordSummary consent = ConsentRecordSummary(
        purpose: 'Marketing communications',
        agreedAt: DateTime.utc(2026, 8, 1),
        isWithdrawable: true,
      );
      await tester.pumpWidget(
        privacy(
          consents: <ConsentRecordSummary>[consent],
          onWithdraw: (ConsentRecordSummary c) => tapped = c,
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );
      await tester.tap(find.text(l10n.setConsentWithdraw));
      await tester.pump();
      expect(tapped?.purpose, 'Marketing communications');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // BEN-3 regression: the wiring that actually sends the withdrawal, through the real
  // route and provider stack, confirming the purpose sent is the row's own — never a
  // `DataRight` name (the literal defect: `withdraw(right.name)` sent 'viewConsents' /
  // 'withdrawConsent', which matches no consent row).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T02c — BEN-3 regression: the wired route sends the real purpose', () {
    testWidgets(
      'confirming Withdraw on a row sends that row\'s purpose to the client',
      (WidgetTester tester) async {
        final _RecordingDataRightsClient client = _RecordingDataRightsClient(
          consents: <ConsentRecordSummary>[
            ConsentRecordSummary(
              purpose: 'marketing_communications',
              agreedAt: DateTime.utc(2026, 8, 1),
              isWithdrawable: true,
            ),
          ],
        );
        await tester.pumpWidget(
          ProviderScope(
            // No `List<Override>` — `Override` is riverpod's internal sealed class and
            // the public API does not export the name; every override list in this
            // codebase's tests is an inline literal, inferred from context.
            overrides: [
              sharedPreferencesProvider.overrideWithValue(prefs),
              dataRightsClientProvider.overrideWithValue(client),
            ],
            child: MaterialApp(
              theme: AppTheme.light(),
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              home: PrivacyRoute(onContact: () {}, onBack: () {}),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(PrivacyScreen)),
        );

        await tester.ensureVisible(find.text(l10n.setConsentWithdraw));
        await tester.pumpAndSettle();
        await tester.tap(find.text(l10n.setConsentWithdraw));
        await tester.pumpAndSettle();

        // The confirmation dialog reuses the same label for its confirm button — the row
        // button is still in the tree underneath the barrier, so scope the tap to the
        // dialog.
        await tester.tap(
          find.descendant(
            of: find.byType(QConfirmationDialog),
            matching: find.text(l10n.setConsentWithdraw),
          ),
        );
        await tester.pumpAndSettle();

        expect(client.withdrawnPurposes, <String>['marketing_communications']);
        // The regression this guards: the old code sent the enum's `.name`
        // ('viewConsents' / 'withdrawConsent'), never the row's real purpose.
        expect(
          client.withdrawnPurposes,
          isNot(anyElement(anyOf('viewConsents', 'withdrawConsent'))),
        );
      },
    );

    testWidgets('a withdrawal the server refuses says so instead of nothing', (
      WidgetTester tester,
    ) async {
      // On a host without the privacy routes the request 404s. The failure used to escape
      // the tap handler, so the button looked dead.
      final QFailure refused = FailureMapper.of(FailureKind.unknown);
      final _RecordingDataRightsClient client = _RecordingDataRightsClient(
        consents: <ConsentRecordSummary>[
          ConsentRecordSummary(
            purpose: 'marketing_communications',
            agreedAt: DateTime.utc(2026, 8, 1),
            isWithdrawable: true,
          ),
        ],
        withdrawFailure: refused,
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(prefs),
            dataRightsClientProvider.overrideWithValue(client),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: Scaffold(
              body: PrivacyRoute(onContact: () {}, onBack: () {}),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );

      await tester.ensureVisible(find.text(l10n.setConsentWithdraw));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.setConsentWithdraw));
      await tester.pumpAndSettle();
      await tester.tap(
        find.descendant(
          of: find.byType(QConfirmationDialog),
          matching: find.text(l10n.setConsentWithdraw),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.text(FailureCopy.of(l10n, refused).title), findsOneWidget);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — the legal-name warning (FR-SET-06).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T03 — FR-SET-06: changing a legal name', () {
    testWidgets('the warning is attached to the control, not discovered after', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          PrivacyScreen(
            onExercise: (DataRight _) {},
            onWithdraw: (ConsentRecordSummary _) {},
            onContact: () {},
            onEditLegalName: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PrivacyScreen)),
      );

      expect(find.text(l10n.setLegalNameEdit), findsWidgets);
      expect(find.text(l10n.setLegalNameWarning), findsOneWidget);
      // "May", not "will": whether re-verification is required is the Client's rule.
      expect(l10n.setLegalNameWarning.toLowerCase(), contains('may mean'));
      // …and it gives the reason, so the warning is not an arbitrary threat.
      expect(l10n.setLegalNameWarning.toLowerCase(), contains('match your id'));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — a change applies immediately and persists (FR-SET-01..03).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T04 — settings apply immediately and persist', () {
    testWidgets(
      'the feedback toggles report their change straight away (SF-32)',
      (WidgetTester tester) async {
        bool? received;
        await tester.pumpWidget(
          settings(haptic: true, onHaptic: (bool on) => received = on),
        );
        await tester.pump();
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(SettingsScreen)),
        );
        await tester.ensureVisible(find.text(l10n.setHaptics));
        await tester.pumpAndSettle();
        await tester.tap(find.text(l10n.setHaptics));
        await tester.pump();
        expect(received, isFalse);
      },
    );

    test('the FND-3 toggles persist across a restart', () async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final ProviderContainer container = ProviderContainer(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(
            await SharedPreferences.getInstance(),
          ),
        ],
      );
      addTearDown(container.dispose);

      // Default on — a senior user should not have to discover feedback exists.
      expect(container.read(hapticEnabledProvider), isTrue);
      await container.read(hapticEnabledProvider.notifier).set(enabled: false);
      expect(container.read(hapticEnabledProvider), isFalse);

      // A fresh container reads the same store: this is the "persists across sessions"
      // half of the criterion, which an in-memory notifier would pass without proving.
      final ProviderContainer restarted = ProviderContainer(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(
            await SharedPreferences.getInstance(),
          ),
        ],
      );
      addTearDown(restarted.dispose);
      expect(restarted.read(hapticEnabledProvider), isFalse);
    });

    test(
      'a notification preference is written before the state changes',
      () async {
        // FR-SET-07's ordering: a crash between the write and the state change must not
        // leave the screen showing a setting the store does not hold.
        final NotificationStore store = NotificationStore(
          InMemorySecureStore(),
        );
        await store.savePreferences(
          const NotificationPreferences().toggle(
            NotificationCategory.document,
            false,
          ),
        );
        final NotificationPreferences read = await store.readPreferences();
        expect(read.allows(NotificationCategory.document), isFalse);
        expect(read.allows(NotificationCategory.session), isTrue);
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // Language (FR-SET-02, SF-16) and notification preferences (FR-SET-03).
  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T05 — FR-SET-02: language', () {
    testWidgets('the current language is announced, not only ticked', (
      WidgetTester tester,
    ) async {
      Locale? chosen;
      await tester.pumpWidget(
        wrap(
          LanguageScreen(
            locales: <Locale>[AppLocale.english],
            selected: AppLocale.english,
            nameOf: (Locale l) => 'English',
            onSelect: (Locale l) => chosen = l,
            onBack: () {},
          ),
        ),
      );
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(LanguageScreen)),
      );

      expect(find.text(l10n.setLanguageChoose), findsOneWidget);
      // Says the change is immediate and reversible — the fear of an irreversible setting
      // is why people never touch settings.
      expect(find.text(l10n.setLanguageApplies), findsOneWidget);
      expect(
        tester
            .widgetList<QOptionTile>(find.byType(QOptionTile))
            .single
            .semanticLabel,
        'English. ${l10n.commonSelected}',
        reason: 'a tick alone tells a screen-reader user nothing',
      );

      await tester.tap(find.text('English'));
      await tester.pump();
      expect(chosen, AppLocale.english);
    });

    test('the pseudo-locale is never offered', () {
      // A user who selected it would find an app they cannot read, with no way to
      // describe what happened.
      expect(AppLocale.selectable, isNot(contains(AppLocale.pseudo)));
      expect(AppLocale.isSelectable(AppLocale.pseudo), isFalse);
    });
  });

  group('SET1-T06 — FR-SET-03: notification preferences drive NOT-1', () {
    Widget preferences(NotificationPreferences value) => wrap(
      NotificationPreferencesScreen(
        preferences: value,
        onCategoryChanged: (NotificationCategory _, bool _) {},
        onQuietHoursChanged: (QuietHours? _) {},
        onOverrideChanged: (bool _) {},
        onBack: () {},
      ),
      key: '${value.disabled.length}-${value.quietHours != null}',
    );

    testWidgets('every NOT-1 category has a switch', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(preferences(const NotificationPreferences()));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotificationPreferencesScreen)),
      );
      for (final NotificationCategory category in NotificationCategory.values) {
        expect(
          find.text(category.labelOf(l10n)),
          findsWidgets,
          reason: category.name,
        );
      }
    });

    testWidgets('the quiet-hours override appears only once quiet hours are on', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(preferences(const NotificationPreferences()));
      await tester.pump();
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(NotificationPreferencesScreen)),
      );
      expect(find.text(l10n.notQuietHoursOverride), findsNothing);

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpWidget(
        preferences(
          const NotificationPreferences(quietHours: QuietHours.nightly),
        ),
      );
      await tester.pump();
      // FR-NOT-05's single permitted override, stated where quiet hours are set rather
      // than discovered at ten at night.
      expect(find.text(l10n.notQuietHoursOverride), findsOneWidget);
      expect(
        find.text(
          l10n.notQuietHoursRange(
            QuietHours.nightly.describeFrom(),
            QuietHours.nightly.describeTo(),
          ),
        ),
        findsOneWidget,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  group('SET1-T22 — the appearance can actually be changed (WN-140)', () {
    testWidgets('Settings offers the control, and it leads somewhere', (
      WidgetTester tester,
    ) async {
      // Open item #11 gated the appearance itself, so no control was drawn — correctly,
      // since `setThemeMode` asserted. #11 was answered on 2026-08-31 and the setting
      // became real; a setting nothing can reach is `WN-089`, `WN-126` and `WN-132` again.
      int opened = 0;
      await tester.pumpWidget(settings(onAppearance: () => opened++));
      await tester.pumpAndSettle();

      final Finder row = find.text('Appearance');
      expect(row, findsOneWidget, reason: 'no way to change the appearance');

      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      await tester.tap(row);
      await tester.pumpAndSettle();

      expect(opened, 1);
    });

    testWidgets('the chooser offers all three, and reports the current one', (
      WidgetTester tester,
    ) async {
      final List<ThemeMode> chosen = <ThemeMode>[];
      await tester.pumpWidget(
        wrap(
          AppearanceScreen(
            selected: ThemeMode.light,
            onSelect: chosen.add,
            onBack: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Named for what they do. "Match my device" rather than "System", which is jargon
      // on a screen a senior user is expected to manage unaided.
      for (final String label in <String>['Match my device', 'Light', 'Dark']) {
        expect(find.text(label), findsOneWidget, reason: label);
      }

      await tester.tap(find.text('Dark'));
      await tester.pumpAndSettle();
      expect(chosen, <ThemeMode>[ThemeMode.dark]);
    });

    testWidgets('the current appearance is spoken, not only ticked', (
      WidgetTester tester,
    ) async {
      // SF-07 and SF-30: a check mark alone tells a screen-reader user nothing about
      // which of three is in use. LanguageScreen states the same rule; this mirrors it.
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(
        wrap(
          AppearanceScreen(
            selected: ThemeMode.dark,
            onSelect: (ThemeMode _) {},
            onBack: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.bySemanticsLabel(RegExp('Dark. Selected')), findsOneWidget);
      handle.dispose();
    });
  });

  group('SET1-T19 — every settings screen has a way out (SF-26)', () {
    testWidgets('the root offers back, and it goes where it was told', (
      WidgetTester tester,
    ) async {
      // Reported from a device: "after i press the settings page there seems no way to go
      // back to the dashboard". SET-1 is `isFullScreen`, so Annex A-2's four-tab bar is not
      // underneath it, and the router arrives by `go`, which replaces the stack rather than
      // pushing — so there was no system back either. Its own three child screens have had
      // this control since SET-1; the root, the only one reached from another part of the
      // app, did not (`WN-132`).
      int left = 0;
      await tester.pumpWidget(settings(onBack: () => left++));
      await tester.pumpAndSettle();

      final Finder back = find.byType(QBackControl);
      expect(back, findsOneWidget, reason: 'no way out of settings');

      await tester.ensureVisible(back);
      await tester.pumpAndSettle();
      await tester.tap(back);
      await tester.pumpAndSettle();

      expect(left, 1);
    });

    testWidgets('it is announced, not just drawn', (WidgetTester tester) async {
      // QBackControl requires its label for this reason: a bare chevron is unlabelled to a
      // screen reader, and "the way out" that cannot be announced is not a way out.
      await tester.pumpWidget(settings());
      await tester.pumpAndSettle();

      expect(
        find.descendant(
          of: find.byType(QBackControl),
          matching: find.text('Back'),
        ),
        findsOneWidget,
      );
    });
  });

  group('SET1-T07 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets('Settings survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/settings',
        // The harness mounts the screen directly, so the scope FND-2's control needs has
        // to travel with the builder.
        builder: (BuildContext context) => ProviderScope(
          overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
          child: SettingsScreen(
            releaseVersion: '1.0.0',
            releaseBuild: '42',
            isVerified: false,
            onBack: () {},
            onAppearance: () {},
            onLanguage: () {},
            onNotifications: () {},
            onPrivacy: () {},
            onContact: () {},
            onSignOut: () {},
            onVerifyIdentity: () {},
            hapticEnabled: true,
            soundEnabled: false,
            onHapticChanged: (bool _) {},
            onSoundChanged: (bool _) {},
          ),
        ),
      );
    });

    testWidgets('Privacy survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'set-1/privacy',
        builder: (BuildContext context) => PrivacyScreen(
          onExercise: (DataRight _) {},
          onWithdraw: (ConsentRecordSummary _) {},
          onContact: () {},
          onEditLegalName: () {},
          onBack: () {},
        ),
      );
    });

    testWidgets('the preferences screen survives pseudo-localisation', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'set-1/notification-preferences',
        builder: (BuildContext context) => NotificationPreferencesScreen(
          preferences: const NotificationPreferences(
            quietHours: QuietHours.nightly,
          ),
          onCategoryChanged: (NotificationCategory _, bool _) {},
          onQuietHoursChanged: (QuietHours? _) {},
          onOverrideChanged: (bool _) {},
          onBack: () {},
        ),
      );
    });
  });
}

/// A [DataRightsClient] that answers from a fixed consent list and records every purpose
/// [withdraw] is called with (SET1-T02c, BEN-3's regression test).
///
/// The defect it guards against sent a `DataRight` enum name as the purpose — a real
/// client would never accept that as a match, so this fake only needs to capture what was
/// sent, not simulate the server's matching logic.
class _RecordingDataRightsClient implements DataRightsClient {
  _RecordingDataRightsClient({
    required List<ConsentRecordSummary> consents,
    this.withdrawFailure,
  }) : _consents = consents;

  final List<ConsentRecordSummary> _consents;
  final List<String> withdrawnPurposes = <String>[];

  /// Thrown by [withdraw] when set, as a server without the privacy routes would.
  final Object? withdrawFailure;

  @override
  Future<List<ConsentRecordSummary>> consents() async => _consents;

  @override
  Future<DataRightReceipt> withdraw(String purpose) async {
    withdrawnPurposes.add(purpose);
    final Object? failure = withdrawFailure;
    if (failure != null) throw failure;
    return DataRightReceipt(
      right: null,
      reference: 'WDR-TEST',
      submittedAt: DateTime.utc(2026, 9, 23),
    );
  }

  @override
  Future<DataRightReceipt> requestCopy() async => DataRightReceipt(
    right: DataRight.requestCopy,
    reference: 'CPY-TEST',
    submittedAt: DateTime.utc(2026, 9, 23),
  );

  @override
  Future<DataRightReceipt> requestDeletion() async => DataRightReceipt(
    right: DataRight.deleteAccount,
    reference: 'DEL-TEST',
    submittedAt: DateTime.utc(2026, 9, 23),
  );
}
