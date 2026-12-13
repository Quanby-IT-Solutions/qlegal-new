import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import '../../support/enp_quote_confirmations.dart';

/// REN parity on the send-quote sheet: payment channels and the signer editor.
void main() {
  Future<List<Map<String, dynamic>>> mount(
    WidgetTester tester, {
    int fee = 500,
    String act = 'acknowledgment',
    String sessionMode = 'remote',
    List<Map<String, dynamic>>? companies,
    Map<String, dynamic>? signing,
  }) async {
    await tester.binding.setSurfaceSize(const Size(402, 3200));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final sent = <Map<String, dynamic>>[];
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        home: EnpQuoteSheet(
          record: EnpRecord(<String, dynamic>{
            'id': 'review-1',
            'title': 'Affidavit',
            'clientName': 'Maria Santos',
            'clientEmail': 'maria@example.com',
            'status': 'pending',
            'sessionMode': sessionMode,
            'files': <Map<String, dynamic>>[
              <String, dynamic>{
                'fileObjectId': 'file-1',
                'displayName': 'deed.pdf',
                'documentType': 'Affidavit of Loss',
                'notarizationType': act,
                'feePhp': fee,
                'feeRemarks': 'Standard Rate',
                'edstCount': 1,
                'clientSigningDetails': ?signing,
              },
            ],
          }),
          loadBillingCompanies: companies == null
              ? null
              : () async => companies,
          onSend: (body) async => sent.add(body),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return sent;
  }

  Future<void> tap(WidgetTester tester, String key) async {
    final finder = find.byKey(Key(key));
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Future<void> send(WidgetTester tester) async {
    await tickQuoteConfirmations(tester);
    final amount = find.byKey(const ValueKey('enp-quote-edst-amount-file-1'));
    if (amount.evaluate().isNotEmpty) {
      await tester.enterText(amount, '30');
      await tester.enterText(
        find.byKey(const ValueKey('enp-quote-edst-atc-file-1')),
        'DS125',
      );
      await tester.pumpAndSettle();
    }
    await tap(tester, 'enp-quote-send');
  }

  bool canSend(WidgetTester tester) =>
      tester
          .widget<FilledButton>(find.byKey(const Key('enp-quote-send')))
          .onPressed !=
      null;

  testWidgets('every channel is offered on a remote quote', (tester) async {
    await mount(tester, companies: <Map<String, dynamic>>[]);
    for (final channel in [
      'altpaynet',
      'paymongo',
      'client',
      'external',
      'cash',
      'billing',
    ]) {
      expect(find.byKey(Key('enp-quote-channel-$channel')), findsOneWidget);
    }
  });

  testWidgets('PayMongo sends its channel', (tester) async {
    final sent = await mount(tester);
    await tap(tester, 'enp-quote-channel-paymongo');
    await send(tester);
    expect(sent.single['paymentChannel'], 'paymongo');
    expect(sent.single.containsKey('billingCompanyId'), isFalse);
  });

  testWidgets('client chooses omits the channel', (tester) async {
    final sent = await mount(tester);
    await tap(tester, 'enp-quote-channel-client');
    await send(tester);
    expect(sent.single.containsKey('paymentChannel'), isFalse);
    expect(sent.single.containsKey('externalPayment'), isFalse);
  });

  testWidgets('billing arrangement sends the company', (tester) async {
    final sent = await mount(
      tester,
      companies: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'company-1',
          'companyName': 'Acme',
          'activeRetainer': <String, dynamic>{'remainingPhp': 5000},
        },
      ],
    );
    await tap(tester, 'enp-quote-channel-billing');
    await send(tester);
    expect(sent.single['paymentChannel'], 'billing_arrangement');
    expect(sent.single['billingCompanyId'], 'company-1');
  });

  testWidgets('billing above the retainer holds Send', (tester) async {
    await mount(
      tester,
      companies: <Map<String, dynamic>>[
        <String, dynamic>{
          'id': 'company-1',
          'companyName': 'Acme',
          'activeRetainer': <String, dynamic>{'remainingPhp': 100},
        },
      ],
    );
    await tickQuoteConfirmations(tester);
    await tap(tester, 'enp-quote-channel-billing');
    expect(canSend(tester), isFalse);
  });

  testWidgets('copy certification must be replaced before sending', (
    tester,
  ) async {
    await mount(tester, act: 'copy_certification');
    await tickQuoteConfirmations(tester);
    expect(canSend(tester), isFalse);
    expect(find.text('Choose a notarial act.'), findsOneWidget);
  });

  testWidgets('an untouched signer list is not sent', (tester) async {
    final sent = await mount(tester);
    await send(tester);
    final line = (sent.single['lineItems'] as List).single as Map;
    expect(line.containsKey('signingParties'), isFalse);
    expect(sent.single['signerAdmissionMode'], 'shared_room');
  });

  testWidgets('an added witness is validated, seated and sent', (tester) async {
    final sent = await mount(tester);
    await tap(tester, 'enp-quote-file-1-signer-add');
    expect(canSend(tester), isFalse);
    await tester.enterText(
      find.byKey(const ValueKey('enp-quote-file-1-signer-name-1')),
      'Juan Dela Cruz',
    );
    await tester.enterText(
      find.byKey(const ValueKey('enp-quote-file-1-signer-email-1')),
      'juan@example.com',
    );
    await tester.pumpAndSettle();
    await send(tester);
    final line = (sent.single['lineItems'] as List).single as Map;
    expect(line['signingParties'], <Map<String, dynamic>>[
      {'sourcePartyIndex': null, 'name': 'Maria Santos'},
      {
        'sourcePartyIndex': null,
        'name': 'Juan Dela Cruz',
        'email': 'juan@example.com',
        'role': 'client',
      },
    ]);
    expect(line['sessionSignerRoles'], ['enp', 'principal', 'principal']);
    expect(line['expectedSessionSignerCount'], 3);
  });

  testWidgets('a client count alone opens blank rows the notary must fill', (
    tester,
  ) async {
    await mount(
      tester,
      signing: <String, dynamic>{
        'mode': 'live',
        'parties': <Map<String, dynamic>>[
          {'partyIndex': 0, 'name': 'Maria Santos'},
        ],
        'clientPartyCount': 2,
        'signersPendingNotary': true,
      },
    );
    await tickQuoteConfirmations(tester);
    expect(
      find.byKey(const ValueKey('enp-quote-file-1-signer-name-1')),
      findsOneWidget,
    );
    expect(canSend(tester), isFalse);
  });
}
