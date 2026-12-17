import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/settings/data/account_deletion_client.dart';
import 'package:mobile/features/settings/presentation/account_deletion_flow.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import 'notarioph_settings_test_support.dart';

/// SHIP-5: "Delete my account" in Settings (App Store guideline 5.1.1(v)).
///
/// Confirm, then file the request, then show the receipt. The user stays signed in either
/// way: the server records a request and does not erase anything itself (SHIP-21).
void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  Widget host(_FakeDeletion client) => ProviderScope(
    overrides: [accountDeletionClientProvider.overrideWithValue(client)],
    child: MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(
        body: Consumer(
          builder: (BuildContext context, WidgetRef ref, _) => TextButton(
            onPressed: () => confirmAndRequestDeletion(context, ref),
            child: const Text('open'),
          ),
        ),
      ),
    ),
  );

  Future<void> openConfirmation(WidgetTester tester) async {
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text(l10n.setDeleteConfirmTitle), findsOneWidget);
    expect(find.text(l10n.setRightDeleteConsequence), findsOneWidget);
  }

  testWidgets('cancel sends nothing', (WidgetTester tester) async {
    final _FakeDeletion client = _FakeDeletion();
    await tester.pumpWidget(host(client));
    await openConfirmation(tester);

    await tester.tap(find.text(l10n.commonCancel));
    await tester.pumpAndSettle();

    expect(client.calls, 0);
    expect(find.byKey(const Key('deletion-receipt')), findsNothing);
  });

  testWidgets('confirm files the request once and shows the receipt', (
    WidgetTester tester,
  ) async {
    final _FakeDeletion client = _FakeDeletion();
    await tester.pumpWidget(host(client));
    await openConfirmation(tester);

    // The confirm button carries the same words as the row.
    await tester.tap(find.text(l10n.setRightDelete).last);
    await tester.pumpAndSettle();

    expect(client.calls, 1);
    expect(find.byKey(const Key('deletion-receipt')), findsOneWidget);
    expect(find.text(l10n.setReceiptTitle), findsOneWidget);
    expect(find.text(l10n.setReceiptBody('DEL-7F3A9C2E')), findsOneWidget);
    expect(find.text(_FakeDeletion.notice), findsOneWidget);

    await tester.tap(find.text(l10n.setReceiptDone));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('deletion-receipt')), findsNothing);
    // Still on the same screen: nothing signed the user out.
    expect(find.text('open'), findsOneWidget);
  });

  testWidgets('a failed request says so and changes nothing', (
    WidgetTester tester,
  ) async {
    final _FakeDeletion client = _FakeDeletion(fails: true);
    await tester.pumpWidget(host(client));
    await openConfirmation(tester);

    await tester.tap(find.text(l10n.setRightDelete).last);
    await tester.pumpAndSettle();

    expect(client.calls, 1);
    expect(find.text(l10n.setDeleteFailed), findsOneWidget);
    expect(find.byKey(const Key('deletion-receipt')), findsNothing);
    expect(find.text('open'), findsOneWidget);
  });

  // MQA-9: Settings has no Scaffold of its own, and a snackbar raised there was drawn on
  // the hidden screen underneath. Hosted the way Settings is, the refusal must still show.
  testWidgets('a failed request is shown where Settings has no Scaffold', (
    WidgetTester tester,
  ) async {
    final _FakeDeletion client = _FakeDeletion(fails: true);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [accountDeletionClientProvider.overrideWithValue(client)],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: ColoredBox(
            color: Colors.white,
            child: Consumer(
              builder: (BuildContext context, WidgetRef ref, _) => Center(
                child: TextButton(
                  onPressed: () => confirmAndRequestDeletion(context, ref),
                  child: const Text('open'),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    await openConfirmation(tester);
    await tester.tap(find.text(l10n.setRightDelete).last);
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('deletion-failed')), findsOneWidget);
    expect(find.text(l10n.setDeleteFailed), findsOneWidget);
  });

  test('a body with no reference is not a receipt', () {
    expect(
      DeletionReceipt.fromJson(<String, Object?>{'reference': ' '}),
      isNull,
    );
    final DeletionReceipt? receipt = DeletionReceipt.fromJson(<String, Object?>{
      'reference': 'DEL-1',
      'submittedAt': '2026-10-20T00:00:00.000Z',
      'retentionNotice': null,
    });
    expect(receipt?.reference, 'DEL-1');
    expect(receipt?.retentionNotice, isNull);
  });

  group('the Settings row', () {
    Future<SharedPreferences> prefs() => prepareSettingsPreferences();

    Widget settings(SharedPreferences preferences, VoidCallback? onDelete) =>
        ProviderScope(
          overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
          child: SettingsScreen(
            onOpenProfile: () {},
            releaseVersion: '1.0.0',
            releaseBuild: '42',
            isVerified: true,
            onBack: () {},
            onAppearance: () {},
            onLanguage: () {},
            onNotifications: () {},
            onLegal: () {},
            onContact: () {},
            onSignOut: () {},
            onVerifyIdentity: () {},
            hapticEnabled: true,
            soundEnabled: true,
            onHapticChanged: (_) {},
            onSoundChanged: (_) {},
            onDeleteAccount: onDelete,
          ),
        );

    testWidgets('is one tap from Settings and opens the flow', (
      WidgetTester tester,
    ) async {
      int taps = 0;
      await pumpSettingsSurface(tester, settings(await prefs(), () => taps++));
      final Finder row = find.byKey(const Key('settings-row-delete-account'));
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      expect(find.text(l10n.setRightDelete), findsOneWidget);
      await tester.tap(row);
      await tester.pump();
      expect(taps, 1);
    });

    testWidgets('is not drawn without a deletion path', (
      WidgetTester tester,
    ) async {
      await pumpSettingsSurface(tester, settings(await prefs(), null));
      expect(
        find.byKey(const Key('settings-row-delete-account')),
        findsNothing,
      );
    });

    testWidgets('lays out at 200% text', (WidgetTester tester) async {
      await pumpSettingsSurface(
        tester,
        settings(await prefs(), () {}),
        surfaceSize: shortPhoneViewport,
        textScale: 2,
      );
      final Finder row = find.byKey(const Key('settings-row-delete-account'));
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  });

  testWidgets('the confirmation and receipt lay out at 200% text', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(shortPhoneViewport);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    await tester.pumpWidget(host(_FakeDeletion()));
    await openConfirmation(tester);
    expect(tester.takeException(), isNull);
    // The action sheet scrolls its actions at 200% text on a short phone.
    await tester.ensureVisible(find.text(l10n.setRightDelete).last);
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.setRightDelete).last);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('deletion-receipt')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}

class _FakeDeletion implements AccountDeletionClient {
  _FakeDeletion({this.fails = false});

  static const String notice =
      'Notarized documents already issued stay valid, and the notarial record is kept because the law requires it. Everything else is removed.';

  final bool fails;
  int calls = 0;

  @override
  Future<DeletionReceipt> requestDeletion() async {
    calls++;
    if (fails) throw Exception('offline');
    return DeletionReceipt(
      reference: 'DEL-7F3A9C2E',
      submittedAt: DateTime.utc(2026, 10, 20),
      retentionNotice: notice,
    );
  }
}
