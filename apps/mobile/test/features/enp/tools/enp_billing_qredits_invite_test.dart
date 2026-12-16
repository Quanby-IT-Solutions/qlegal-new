import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/presentation/tools/enp_billing_account_detail_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_billing_accounts_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_invite_qr_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_qredits_screen.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_client.dart';

import 'enp_tools_test_support.dart';

/// ENP phase p6: Billing accounts (§4.11), Qredits and vouchers (§4.12), invite QR (§4.13).
void main() {
  const EnpBillingRetainer retainer = EnpBillingRetainer(
    monthlyAmountPhp: 5000,
    usedPhp: 1500,
    remainingPhp: 3500,
    coverage: 'Notarization of company contracts',
    status: 'active',
  );
  const EnpBillingAccount acme = EnpBillingAccount(
    id: 'acc-1',
    companyName: 'Acme Corp',
    status: 'active',
    unbilledPhp: 800,
    termsDays: 30,
    activeRetainer: retainer,
  );
  const EnpBillingAccount beta = EnpBillingAccount(
    id: 'acc-2',
    companyName: 'Beta Holdings',
    status: 'suspended',
    unbilledPhp: 2500,
    termsDays: 30,
  );

  group('billing list', () {
    FakeEnpTools tools() =>
        FakeEnpTools()..accounts = <EnpBillingAccount>[beta, acme];

    testWidgets('rows show company, unbilled fees and the retainer pill', (
      WidgetTester tester,
    ) async {
      await pumpTools(
        tester,
        tools: tools(),
        screen: const EnpBillingAccountsScreen(),
      );
      expect(find.text('Acme Corp'), findsOneWidget);
      expect(find.text('Unbilled fees: ₱800'), findsOneWidget);
      expect(find.text('₱3,500 remaining'), findsOneWidget);
      expect(find.text('No retainer'), findsOneWidget);
      // Sorted by name by default: Acme before Beta.
      expect(
        tester.getTopLeft(find.text('Acme Corp')).dy,
        lessThan(tester.getTopLeft(find.text('Beta Holdings')).dy),
      );
    });

    testWidgets('search and the retainer filter narrow the list', (
      WidgetTester tester,
    ) async {
      await pumpTools(
        tester,
        tools: tools(),
        screen: const EnpBillingAccountsScreen(),
      );
      await tester.enterText(find.byKey(const Key('q-search-field')), 'beta');
      await tester.pumpAndSettle();
      expect(find.text('Acme Corp'), findsNothing);
      expect(find.text('Beta Holdings'), findsOneWidget);

      await tester.enterText(find.byKey(const Key('q-search-field')), '');
      await tester.tap(find.byKey(const Key('q-filter-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('enp-bill-ret-with')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Apply'));
      await tester.pumpAndSettle();
      expect(find.text('Acme Corp'), findsOneWidget);
      expect(find.text('Beta Holdings'), findsNothing);
    });

    testWidgets('Grant company needs a name, then posts it', (
      WidgetTester tester,
    ) async {
      final FakeEnpTools t = tools();
      await pumpTools(
        tester,
        tools: t,
        screen: const EnpBillingAccountsScreen(),
      );
      await tester.tap(find.byKey(const Key('enp-bill-grant')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('enp-bill-grant-submit')));
      await tester.pumpAndSettle();
      expect(find.text('Enter the company name.'), findsOneWidget);
      expect(t.calls, isEmpty);

      await tester.enterText(
        find.byKey(const Key('enp-bill-company')),
        'Gamma Inc',
      );
      await tester.enterText(find.byKey(const Key('enp-bill-notes')), 'Net 30');
      await tester.tap(find.byKey(const Key('enp-bill-grant-submit')));
      await tester.pumpAndSettle();
      expect(t.calls, <String>['grant:Gamma Inc:Net 30']);
      expect(find.text('Company added'), findsOneWidget);
    });

    testWidgets('empty state offers Grant company', (
      WidgetTester tester,
    ) async {
      await pumpTools(
        tester,
        tools: FakeEnpTools(),
        screen: const EnpBillingAccountsScreen(),
      );
      expect(find.byKey(const Key('enp-bill-empty')), findsOneWidget);
    });

    testWidgets('a row opens the account detail route', (
      WidgetTester tester,
    ) async {
      tester.view.physicalSize = const Size(390, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final GoRouter router = GoRouter(
        routes: <RouteBase>[
          GoRoute(
            path: '/',
            builder: (BuildContext c, GoRouterState s) =>
                const EnpBillingAccountsScreen(),
          ),
          GoRoute(
            path: AppRoutes.enpBillingAccountDetail,
            builder: (BuildContext c, GoRouterState s) =>
                Text('detail ${s.pathParameters['accountId']}'),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [enpToolsClientProvider.overrideWithValue(tools())],
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('enp-bill-row-acc-1')));
      await tester.pumpAndSettle();
      expect(find.text('detail acc-1'), findsOneWidget);
    });
  });

  group('billing detail', () {
    FakeEnpTools tools({bool withRetainer = true}) =>
        FakeEnpTools()
          ..detail = EnpBillingAccountDetail(
            account: withRetainer ? acme : beta,
            retainerUsage: <EnpBillingLine>[
              EnpBillingLine(
                description: 'Deed of Sale fee',
                amountPhp: 1500,
                chargedAt: DateTime(2026, 12, 1),
                usedBy: 'Juan Dela Cruz',
              ),
            ],
            statements: <EnpBillingStatement>[
              EnpBillingStatement(
                id: 'st-1',
                periodLabel: 'November 2026',
                arrangementPhp: 4200,
                status: 'issued',
                issuedAt: DateTime(2026, 12, 1),
              ),
            ],
          );

    testWidgets('shows the retainer, usage and statements', (
      WidgetTester tester,
    ) async {
      await pumpTools(
        tester,
        tools: tools(),
        screen: const EnpBillingAccountDetailScreen(accountId: 'acc-1'),
      );
      expect(find.byKey(const Key('enp-bill-retainer')), findsOneWidget);
      expect(find.text('₱5,000'), findsOneWidget);
      expect(find.text('₱3,500'), findsOneWidget);
      expect(find.text('Deed of Sale fee'), findsOneWidget);
      expect(find.text('November 2026'), findsOneWidget);
      // Sticky footer only while editing.
      expect(find.byKey(const Key('q-sticky-footer')), findsNothing);
    });

    testWidgets('editing the coverage shows the footer and saves it', (
      WidgetTester tester,
    ) async {
      final FakeEnpTools t = tools();
      await pumpTools(
        tester,
        tools: t,
        screen: const EnpBillingAccountDetailScreen(accountId: 'acc-1'),
      );
      await tester.enterText(
        find.byKey(const Key('enp-bill-coverage')),
        'All contracts',
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('q-sticky-footer')), findsOneWidget);
      await tester.tap(find.byKey(const Key('enp-bill-coverage-save')));
      await tester.pumpAndSettle();
      expect(t.calls, <String>['coverage:acc-1:All contracts']);
    });

    testWidgets('End retainer confirms before calling the API', (
      WidgetTester tester,
    ) async {
      final FakeEnpTools t = tools();
      await pumpTools(
        tester,
        tools: t,
        screen: const EnpBillingAccountDetailScreen(accountId: 'acc-1'),
      );
      await tester.ensureVisible(find.byKey(const Key('enp-bill-end')));
      await tester.tap(find.byKey(const Key('enp-bill-end')));
      await tester.pumpAndSettle();
      expect(t.calls, isEmpty);
      await tester.tap(find.byKey(const Key('enp-bill-end-confirm')));
      await tester.pumpAndSettle();
      expect(t.calls, <String>['end:acc-1']);
    });

    testWidgets('an account without a retainer can set one', (
      WidgetTester tester,
    ) async {
      final FakeEnpTools t = tools(withRetainer: false);
      await pumpTools(
        tester,
        tools: t,
        screen: const EnpBillingAccountDetailScreen(accountId: 'acc-2'),
      );
      await tester.tap(find.byKey(const Key('enp-bill-set-retainer')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('enp-bill-retainer-submit')));
      await tester.pumpAndSettle();
      expect(find.text('Enter a whole amount above zero.'), findsOneWidget);
      expect(find.text('Describe what the retainer covers.'), findsOneWidget);
      await tester.enterText(find.byKey(const Key('enp-bill-amount')), '3000');
      await tester.enterText(
        find.byKey(const Key('enp-bill-new-coverage')),
        'Wills',
      );
      await tester.tap(find.byKey(const Key('enp-bill-retainer-submit')));
      await tester.pumpAndSettle();
      expect(t.calls, <String>['retainer:acc-2:3000:Wills']);
    });
  });

  group('qredits', () {
    FakeEnpTools tools() => FakeEnpTools()
      ..balance = const EnpQreditBalance(
        available: 12,
        pendingApproval: 5,
        debt: 2,
      );

    testWidgets('balance card, notes and Available soon', (
      WidgetTester tester,
    ) async {
      await pumpTools(tester, tools: tools(), screen: const EnpQreditsScreen());
      expect(find.byKey(const Key('enp-qredits-available')), findsOneWidget);
      expect(find.text('12'), findsOneWidget);
      expect(find.byKey(const Key('enp-qredits-pending')), findsOneWidget);
      expect(find.byKey(const Key('enp-qredits-debt')), findsOneWidget);
      expect(find.text('Available soon'), findsOneWidget);
    });

    testWidgets('pending and debt notes hide when there are none', (
      WidgetTester tester,
    ) async {
      final FakeEnpTools t = FakeEnpTools()
        ..balance = const EnpQreditBalance(
          available: 3,
          pendingApproval: 0,
          debt: 0,
        );
      await pumpTools(tester, tools: t, screen: const EnpQreditsScreen());
      expect(find.byKey(const Key('enp-qredits-pending')), findsNothing);
      expect(find.byKey(const Key('enp-qredits-debt')), findsNothing);
    });

    test('voucher codes are normalised and need 6 letters or numbers', () {
      expect(normaliseVoucherCode('ab c-12 3'), 'ABC123');
      expect(isValidVoucherCode('ABC123'), isTrue);
      expect(isValidVoucherCode('ABC12'), isFalse);
      expect(isValidVoucherCode('ABC12!'), isFalse);
    });

    testWidgets('Redeem rejects a short code, then sends the normalised one', (
      WidgetTester tester,
    ) async {
      final FakeEnpTools t = tools();
      await pumpTools(tester, tools: t, screen: const EnpQreditsScreen());
      await tester.tap(find.byKey(const Key('enp-qredits-redeem')));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('enp-qredits-code')), 'abc');
      await tester.tap(find.byKey(const Key('enp-qredits-redeem-submit')));
      await tester.pumpAndSettle();
      expect(
        find.text('Voucher codes are 6 letters and numbers.'),
        findsOneWidget,
      );
      expect(t.calls, isEmpty);

      await tester.enterText(
        find.byKey(const Key('enp-qredits-code')),
        'ab-c123',
      );
      await tester.tap(find.byKey(const Key('enp-qredits-redeem-submit')));
      await tester.pumpAndSettle();
      expect(t.calls, <String>['redeem:ABC123']);
      expect(find.text('10 Qredits added'), findsOneWidget);
    });

    testWidgets('a server refusal is shown in the sheet', (
      WidgetTester tester,
    ) async {
      await pumpTools(tester, tools: tools(), screen: const EnpQreditsScreen());
      await tester.tap(find.byKey(const Key('enp-qredits-redeem')));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const Key('enp-qredits-code')),
        'BADBAD',
      );
      await tester.tap(find.byKey(const Key('enp-qredits-redeem-submit')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('enp-qredits-redeem-sheet')), findsOneWidget);
      expect(find.textContaining('Voucher not found'), findsOneWidget);
    });
  });

  group('invite QR', () {
    testWidgets('renders the QR for the join link with a share action', (
      WidgetTester tester,
    ) async {
      final FakeEnpTools t = FakeEnpTools()
        ..link = const EnpClientInviteLink(
          inviteUrl: 'https://notario.ph/join/enp/abc123',
          displayName: 'Atty. Maria Santos',
        );
      await pumpTools(tester, tools: t, screen: const EnpInviteQrScreen());
      final EnpInviteQrCode qr = tester.widget<EnpInviteQrCode>(
        find.byKey(const Key('enp-invite-qr')),
      );
      expect(qr.data, 'https://notario.ph/join/enp/abc123');
      expect(find.text('Atty. Maria Santos'), findsOneWidget);
      expect(find.byKey(const Key('enp-invite-share')), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (Widget w) =>
              w is Semantics &&
              w.properties.label == 'Client upload QR for Atty. Maria Santos',
        ),
        findsOneWidget,
      );
    });

    testWidgets('an empty link shows a retry instead of a blank QR', (
      WidgetTester tester,
    ) async {
      await pumpTools(
        tester,
        tools: FakeEnpTools(),
        screen: const EnpInviteQrScreen(),
      );
      expect(find.byKey(const Key('enp-invite-empty')), findsOneWidget);
      expect(find.byKey(const Key('enp-invite-qr')), findsNothing);
    });

    testWidgets('a failed load shows the error', (WidgetTester tester) async {
      final FakeEnpTools t = FakeEnpTools()
        ..failWith = StateError('no network');
      await pumpTools(tester, tools: t, screen: const EnpInviteQrScreen());
      expect(find.byKey(const Key('enp-tools-retry')), findsOneWidget);
    });
  });
}
