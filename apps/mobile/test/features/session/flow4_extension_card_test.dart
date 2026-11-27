import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/session/data/meeting_extension_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_extension_card.dart';

import '../../support/harness.dart';

/// FLOW-4 (PAL-191): the "Add 30 minutes" card in the room's dock (Miguel's call: a card
/// above the call controls, the video stays visible). The states follow web's
/// `meeting-payment-panel`: the client chooses online, the notary directly, or cash; cash
/// waits for the notary's "₱50 received"; a direct payment waits for the receipt and the
/// notary's confirm or reject.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  ExternalQuotePayment account(String proof, {String? reason, String? ref}) =>
      ExternalQuotePayment.fromJson(<String, Object?>{
        'details': <String, Object?>{
          'method': 'gcash',
          'accountName': 'Enp Testing',
          'accountNumber': '09170000000',
        },
        'proofStatus': proof,
        'referenceNo': ref,
        'proofSubmittedAt': null,
        'rejectionReason': reason,
        'hasProof': proof != 'awaiting_proof',
      })!;

  MeetingExtension owed(
    ExtensionChannel channel, {
    ExternalQuotePayment? direct,
  }) => MeetingExtension(
    owed: true,
    amountPhp: 50,
    channel: channel,
    direct: direct,
  );

  Future<List<String>> mount(
    WidgetTester tester,
    MeetingExtension extension, {
    required bool isNotary,
  }) async {
    final List<String> taps = <String>[];
    await pumpComponent(
      tester,
      SessionExtensionCard(
        extension: extension,
        isNotary: isNotary,
        onPayOnline: () => taps.add('online'),
        onPayDirect: () => taps.add('direct'),
        onPayCash: () => taps.add('cash'),
        onSendReceipt: () => taps.add('receipt'),
        onCashReceived: () => taps.add('cash-received'),
        onConfirmReceipt: () => taps.add('confirm'),
        onRejectReceipt: () => taps.add('reject'),
      ),
    );
    return taps;
  }

  testWidgets(
    'FLOW4-C01 the client chooses how to pay, by each channel web offers',
    (WidgetTester tester) async {
      final List<String> taps = await mount(
        tester,
        owed(ExtensionChannel.choose),
        isNotary: false,
      );
      expect(find.text(l10n.vidExtTitle(50)), findsOneWidget);
      expect(find.text(l10n.vidExtBody(50)), findsOneWidget);
      for (final String label in <String>[
        l10n.vidExtPayOnline,
        l10n.vidExtPayDirect,
        l10n.vidExtPayCash,
      ]) {
        await tester.ensureVisible(find.text(label));
        await tester.tap(find.text(label));
        await tester.pump();
      }
      expect(taps, <String>['online', 'direct', 'cash']);
    },
  );

  testWidgets(
    'FLOW4-C02 cash: the client waits, the notary confirms ₱50 received',
    (WidgetTester tester) async {
      await mount(tester, owed(ExtensionChannel.cash), isNotary: false);
      expect(find.text(l10n.vidExtCashClient(50)), findsOneWidget);
      expect(find.text(l10n.vidExtCashReceived(50)), findsNothing);

      final List<String> taps = await mount(
        tester,
        owed(ExtensionChannel.cash),
        isNotary: true,
      );
      await tester.tap(find.text(l10n.vidExtCashReceived(50)));
      expect(taps, <String>['cash-received']);
    },
  );

  testWidgets(
    'FLOW4-C03 direct: receipt to send, sent, or sent again after a rejection',
    (WidgetTester tester) async {
      List<String> taps = await mount(
        tester,
        owed(ExtensionChannel.direct, direct: account('awaiting_proof')),
        isNotary: false,
      );
      await tester.tap(find.text(l10n.vidExtSendReceipt));
      expect(taps, <String>['receipt']);

      await mount(
        tester,
        owed(ExtensionChannel.direct, direct: account('submitted', ref: 'R-1')),
        isNotary: false,
      );
      expect(find.text(l10n.vidExtDirectSent), findsOneWidget);
      expect(find.text(l10n.vidExtSendReceipt), findsNothing);

      taps = await mount(
        tester,
        owed(
          ExtensionChannel.direct,
          direct: account('rejected', reason: 'Amount does not match'),
        ),
        isNotary: false,
      );
      expect(find.textContaining('Amount does not match'), findsOneWidget);
      await tester.tap(find.text(l10n.vidExtSendAnother));
      expect(taps, <String>['receipt']);
    },
  );

  testWidgets(
    'FLOW4-C04 the notary waits, then confirms or rejects a receipt',
    (WidgetTester tester) async {
      await mount(tester, owed(ExtensionChannel.choose), isNotary: true);
      expect(find.text(l10n.vidExtNotaryWaiting(50)), findsOneWidget);
      expect(find.text(l10n.vidExtPayOnline), findsNothing);

      await mount(
        tester,
        owed(ExtensionChannel.direct, direct: account('awaiting_proof')),
        isNotary: true,
      );
      expect(find.text(l10n.vidExtNotaryAwaitingReceipt), findsOneWidget);
      expect(find.text(l10n.vidExtConfirmReceipt(50)), findsNothing);

      final List<String> taps = await mount(
        tester,
        owed(ExtensionChannel.direct, direct: account('submitted', ref: 'R-1')),
        isNotary: true,
      );
      expect(find.text(l10n.vidExtNotaryReceipt('R-1')), findsOneWidget);
      await tester.ensureVisible(find.text(l10n.vidExtConfirmReceipt(50)));
      await tester.tap(find.text(l10n.vidExtConfirmReceipt(50)));
      await tester.ensureVisible(find.text(l10n.vidExtRejectReceipt));
      await tester.tap(find.text(l10n.vidExtRejectReceipt));
      expect(taps, <String>['confirm', 'reject']);
    },
  );

  testWidgets('FLOW4-C05 nothing owed draws nothing', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      SessionExtensionCard(
        extension: const MeetingExtension(
          owed: false,
          amountPhp: 50,
          channel: ExtensionChannel.choose,
        ),
        isNotary: false,
      ),
    );
    expect(find.byType(Text), findsNothing);
  });

  testWidgets('FLOW4-C06 the card fits a 375x667 phone at 200%', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      SessionExtensionCard(
        extension: owed(ExtensionChannel.choose),
        isNotary: false,
        onPayOnline: () {},
        onPayDirect: () {},
        onPayCash: () {},
      ),
      textScale: 2,
    );
    expect(tester.takeException(), isNull);
  });
}
