import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/session/data/meeting_extension_client.dart';

/// FLOW-4 (PAL-191): the paid 30-minute extension of a REN session. The phone called none
/// of the server's extension routes; these are the reads and writes behind the client's
/// "Add 30 minutes" card and the notary's confirm and reject.
void main() {
  final String base = ApiConstants.versionedUrl;

  ({Dio dio, List<RequestOptions> calls}) backend(Object? answer) {
    final List<RequestOptions> calls = <RequestOptions>[];
    final Dio dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) {
            calls.add(o);
            h.resolve(
              Response<Object?>(
                requestOptions: o,
                data: answer,
                statusCode: 200,
              ),
            );
          },
        ),
      );
    return (dio: dio, calls: calls);
  }

  final Map<String, Object?> owedDirect = <String, Object?>{
    'appointmentId': 'a1',
    'required': true,
    'totalFeePhp': 300,
    'paid': false,
    'paymentProvider': 'external',
    'extensionPaymentPending': true,
    'amountDuePhp': 50,
    'externalPayment': <String, Object?>{
      'details': <String, Object?>{
        'method': 'gcash',
        'accountName': 'Enp Testing',
        'accountNumber': '09170000000',
      },
      'proofStatus': 'awaiting_proof',
      'referenceNo': null,
      'proofSubmittedAt': null,
      'rejectionReason': null,
      'hasProof': false,
    },
  };

  group('FLOW4-X01 the status is read from the meeting payment', () {
    test('an owed block: amount, channel and the notary\'s account', () async {
      final b = backend(owedDirect);
      final MeetingExtension status = await HttpMeetingExtensionClient(
        b.dio,
      ).status('a1');

      expect(b.calls.single.method, 'GET');
      expect(b.calls.single.path, '$base/appointments/a1/meeting-payment');
      expect(status.owed, isTrue);
      expect(status.amountPhp, 50);
      expect(status.channel, ExtensionChannel.direct);
      expect(status.direct?.accountName, 'Enp Testing');
      expect(status.direct?.proofStatus, ExternalProofStatus.awaitingProof);
    });

    test('nothing owed when the flag is absent or false', () async {
      for (final Object? flag in <Object?>[null, false]) {
        final b = backend(<String, Object?>{
          ...owedDirect,
          'extensionPaymentPending': flag,
        });
        final MeetingExtension status = await HttpMeetingExtensionClient(
          b.dio,
        ).status('a1');
        expect(status.owed, isFalse, reason: '$flag');
      }
    });

    test('₱50 when an owed block carries no amount', () async {
      final b = backend(<String, Object?>{...owedDirect, 'amountDuePhp': null});
      final MeetingExtension status = await HttpMeetingExtensionClient(
        b.dio,
      ).status('a1');
      expect(status.amountPhp, MeetingExtension.blockFeePhp);
    });

    test('the client chooses until the server records a channel', () async {
      // Web's panel: cash once the provider is cash; direct once the provider is external
      // AND the notary's account is attached; otherwise the three choices.
      final ExternalQuotePayment? account = ExternalQuotePayment.fromJson(
        owedDirect['externalPayment'],
      );
      for (final (String? provider, bool withAccount, ExtensionChannel channel)
          in <(String?, bool, ExtensionChannel)>[
            ('cash', false, ExtensionChannel.cash),
            ('external', true, ExtensionChannel.direct),
            ('external', false, ExtensionChannel.choose),
            ('tlpe', false, ExtensionChannel.choose),
            (null, false, ExtensionChannel.choose),
          ]) {
        final b = backend(<String, Object?>{
          ...owedDirect,
          'paymentProvider': provider,
          'externalPayment': withAccount ? owedDirect['externalPayment'] : null,
        });
        final MeetingExtension status = await HttpMeetingExtensionClient(
          b.dio,
        ).status('a1');
        expect(status.channel, channel, reason: '$provider $withAccount');
      }
      expect(account, isNotNull);
    });
  });

  group('FLOW4-X02 the client\'s writes', () {
    test(
      'online, cash, direct start and the receipt go to their routes',
      () async {
        final b = backend(owedDirect);
        final HttpMeetingExtensionClient client = HttpMeetingExtensionClient(
          b.dio,
        );
        await client.startOnline('a1');
        await client.payCash('a1');
        await client.startDirect('a1');
        await client.submitProof(
          'a1',
          proofFileObjectId: 'f1',
          referenceNo: 'R-1',
        );

        expect(b.calls.map((RequestOptions c) => '${c.method} ${c.path}'), <
          String
        >[
          'POST $base/appointments/a1/meeting-payment',
          'POST $base/appointments/a1/meeting/extension-cash-payment',
          'POST $base/appointments/a1/meeting/extension-external-payment',
          'POST $base/appointments/a1/meeting/extension-external-payment/proof',
        ]);
        expect(b.calls[3].data, <String, Object?>{
          'proofFileObjectId': 'f1',
          'referenceNo': 'R-1',
        });
      },
    );
  });

  group('FLOW4-X03 the notary\'s writes', () {
    test('ask for a block, confirm cash, confirm or reject a receipt', () async {
      final b = backend(owedDirect);
      final HttpMeetingExtensionClient client = HttpMeetingExtensionClient(
        b.dio,
      );
      await client.requestBlock('a1');
      await client.confirmCashReceived('a1');
      await client.confirmDirect('a1');
      await client.rejectDirect('a1', 'Amount does not match');

      expect(b.calls.map((RequestOptions c) => '${c.method} ${c.path}'), <
        String
      >[
        'POST $base/sessions/meeting-time-block/sync',
        'POST $base/sessions/meeting-time-block/sync',
        'POST $base/appointments/a1/meeting/extension-external-payment/confirm',
        'POST $base/appointments/a1/meeting/extension-external-payment/reject',
      ]);
      expect(b.calls[0].data, <String, Object?>{
        'appointmentId': 'a1',
        'confirmExtension': true,
      });
      expect(b.calls[1].data, <String, Object?>{
        'appointmentId': 'a1',
        'confirmCashReceived': true,
      });
      expect(b.calls[3].data, <String, Object?>{
        'reason': 'Amount does not match',
      });
    });
  });
}
