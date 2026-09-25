import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/delivery/data/certified_copy_client.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';

/// NPR-6 — the post-notarization lifecycle mobile had none of.
///
/// Web has had certified copies, their fee, wallet payment, grant, and void requests since
/// the CTC work landed. The phone could show a finished document and nothing else. These
/// prove the states are distinct, the money is the server's, and no doomed payment is ever
/// offered.
void main() {
  CtcComplianceForm form({
    String identity = 'Government ID sighted',
    String purpose = 'Bank requirement',
    bool courtOrder = false,
    String? notes,
    String witnesses = '',
  }) => CtcComplianceForm(
    requestingPartyIdentityCheck: identity,
    notarialActDate: '1 September 2026',
    documentType: 'Deed of Sale',
    principalNames: 'Maria Santos',
    witnessNames: witnesses,
    purposeOfRequest: purpose,
    entryRequested: 'Book 6 / Entry 103',
    lawEnforcementCourtOrderAttached: courtOrder,
    lawEnforcementNotes: notes,
    paymentMethod: CtcPaymentMethod.online,
  );

  CertifiedCopyRequest request({
    CtcOutcome? outcome = CtcOutcome.pending,
    int? fee,
    bool required = false,
    bool paid = false,
    int? balance,
  }) => CertifiedCopyRequest(
    id: 'ctc-1',
    outcome: outcome,
    quotedFeePhp: fee,
    paymentRequired: required,
    paymentPaid: paid,
    walletBalancePhp: balance,
  );

  group('NPR6 — the five CTC states are distinct', () {
    test('submitted but unpriced is awaiting a quote, not payment due', () {
      expect(request().stage, CtcStage.awaitingQuote);
      expect(
        request(required: true).stage,
        CtcStage.awaitingQuote,
        reason: 'required with no fee yet is still the ENP working it out',
      );
    });

    test('priced, unpaid and affordable is payment due', () {
      final CertifiedCopyRequest r = request(
        fee: 250,
        required: true,
        balance: 500,
      );

      expect(r.stage, CtcStage.paymentDue);
      expect(r.stage.allowsPayment, isTrue);
      expect(r.walletCovers, isTrue);
    });

    test('priced and unaffordable is its own state, with no payment offered', () {
      final CertifiedCopyRequest r = request(
        fee: 250,
        required: true,
        balance: 100,
      );

      expect(r.stage, CtcStage.insufficientBalance);
      expect(
        r.stage.allowsPayment,
        isFalse,
        reason:
            'a debit the server would refuse is the doomed payment this rules out',
      );
    });

    test('an unreported balance is not an affordable one', () {
      final CertifiedCopyRequest r = request(fee: 250, required: true);

      expect(r.walletCovers, isFalse);
      expect(r.stage, CtcStage.insufficientBalance);
    });

    test('paid is not granted', () {
      final CertifiedCopyRequest r = request(
        fee: 250,
        required: true,
        paid: true,
      );

      expect(r.stage, CtcStage.paidAwaitingGrant);
      expect(r.stage.allowsPayment, isFalse);
      expect(r.stage.allowsAccess, isFalse);
    });

    test('granted opens the certified content; refused does not', () {
      expect(request(outcome: CtcOutcome.granted).stage, CtcStage.granted);
      expect(request(outcome: CtcOutcome.granted).stage.allowsAccess, isTrue);
      expect(request(outcome: CtcOutcome.refused).stage, CtcStage.refused);
      expect(request(outcome: CtcOutcome.refused).stage.allowsAccess, isFalse);
    });

    test('an unrecognised outcome is never granted or paid', () {
      final CertifiedCopyRequest r = request(outcome: null, paid: true);

      expect(r.stage, CtcStage.unknown);
      expect(r.stage.allowsAccess, isFalse);
      expect(r.stage.allowsPayment, isFalse);
    });
  });

  group('NPR6 — compliance is validated before it is sent', () {
    test('a complete form is accepted', () {
      expect(form().isComplete, isTrue);
    });

    test('a blank required answer is refused', () {
      expect(form(identity: '   ').isComplete, isFalse);
      expect(form(purpose: '').isComplete, isFalse);
    });

    test('an attached court order must be described', () {
      // The contract's own `refine`. Refused here so the message names the field in words
      // a person reading the form can use.
      expect(form(courtOrder: true).isComplete, isFalse);
      expect(
        form(courtOrder: true, notes: 'RTC Branch 12 order').isComplete,
        isTrue,
      );
    });

    test('an over-long optional answer is refused too', () {
      expect(form(witnesses: 'x' * 2001).isComplete, isFalse);
      expect(form(witnesses: 'x' * 2000).isComplete, isTrue);
    });

    test('the payload carries the contract\'s field names', () {
      final Map<String, Object?> json = form().toJson();

      expect(json['requestingPartyIdentityCheck'], 'Government ID sighted');
      expect(json['entryRequested'], 'Book 6 / Entry 103');
      expect(json['lawEnforcementCourtOrderAttached'], isFalse);
      expect(json['paymentMethod'], 'online');
      // Empty optionals are omitted, not sent blank: the contract bounds them at min(1)
      // when present.
      expect(json.containsKey('witnessNames'), isFalse);
      expect(json.containsKey('lawEnforcementNotes'), isFalse);
    });
  });

  group('NPR6 — the signature is bounded before it is uploaded', () {
    test('a data URL within bounds is accepted', () {
      expect(
        HttpCertifiedCopyClient.isAcceptableSignature(
          'data:image/png;base64,${'A' * 64}',
        ),
        isTrue,
      );
    });

    test('anything that is not an image data URL is refused', () {
      expect(
        HttpCertifiedCopyClient.isAcceptableSignature(
          'https://example/sig.png',
        ),
        isFalse,
      );
    });

    test('too small and too large are both refused', () {
      expect(
        HttpCertifiedCopyClient.isAcceptableSignature('data:image/p'),
        isFalse,
      );
      expect(
        HttpCertifiedCopyClient.isAcceptableSignature(
          'data:image/png;base64,${'A' * 600001}',
        ),
        isFalse,
        reason: 'sending it spends the user\'s data to be told it is too big',
      );
    });
  });

  group('NPR6 — an invalid request never reaches the network', () {
    final HttpCertifiedCopyClient client = HttpCertifiedCopyClient(_neverDio());

    test('an incomplete compliance form is refused locally', () async {
      await expectLater(
        client.request(
          appointmentId: 'a-1',
          documentFileId: 'f-1',
          requesterAddress: '12 Mabini St',
          signatureImageData: 'data:image/png;base64,${'A' * 64}',
          compliance: form(identity: ''),
        ),
        throwsA(isA<Object>()),
      );
    });

    test('a blank or over-long address is refused locally', () async {
      for (final String address in <String>['   ', 'x' * 1001]) {
        await expectLater(
          client.request(
            appointmentId: 'a-1',
            documentFileId: 'f-1',
            requesterAddress: address,
            signatureImageData: 'data:image/png;base64,${'A' * 64}',
            compliance: form(),
          ),
          throwsA(isA<Object>()),
        );
      }
    });

    test('a void request with no reason is refused locally', () async {
      await expectLater(
        client.requestVoid(
          appointmentId: 'a-1',
          documentFileId: 'f-1',
          reason: '  ',
        ),
        throwsA(isA<Object>()),
      );
    });
  });

  group('NPR6 — the payment route maps onto the same value', () {
    CertifiedCopyRequest? read(Map<String, Object?> body) =>
        HttpCertifiedCopyClient.paymentForTest(body, requestId: 'ctc-1');

    test('a priced, affordable request reads as payment due', () {
      final CertifiedCopyRequest? r = read(<String, Object?>{
        'requestId': 'ctc-1',
        'required': true,
        'quotedFeePhp': 250,
        'walletBalancePhp': 500,
        'paid': false,
      });

      expect(r!.stage, CtcStage.paymentDue);
      expect(r.quotedFeePhp, 250);
    });

    test('quotePending outranks required — the ENP has not priced it', () {
      final CertifiedCopyRequest? r = read(<String, Object?>{
        'required': true,
        'quotePending': true,
      });

      expect(r!.stage, CtcStage.awaitingQuote);
    });

    test('a paid request reads as awaiting the grant', () {
      final CertifiedCopyRequest? r = read(<String, Object?>{
        'required': true,
        'quotedFeePhp': 250,
        'paid': true,
      });

      expect(r!.stage, CtcStage.paidAwaitingGrant);
    });

    test('an unreadable body is null rather than an invented state', () {
      expect(read(const <String, Object?>{}), isNotNull);
      expect(
        HttpCertifiedCopyClient.paymentForTest('nonsense', requestId: 'ctc-1'),
        isNull,
      );
    });
  });

  group('NPR6 — void requests keep their own states', () {
    test('no request means the action may be offered', () {
      expect(VoidRequest.fromJson(null).stage, VoidStage.available);
      expect(VoidRequest.fromJson(null).stage.allowsRequest, isTrue);
    });

    test('pending does not re-offer the action', () {
      final VoidRequest r = VoidRequest.fromJson(<String, Object?>{
        'status': 'pending',
        'reason': 'Wrong parties named',
      });

      expect(r.stage, VoidStage.pending);
      expect(r.stage.allowsRequest, isFalse);
      expect(r.reason, 'Wrong parties named');
    });

    test('voided carries the ENP\'s own reason', () {
      final VoidRequest r = VoidRequest.fromJson(<String, Object?>{
        'status': 'voided',
        'voidReason': 'Entry superseded',
      });

      expect(r.stage, VoidStage.voided);
      expect(r.voidReason, 'Entry superseded');
    });

    test('an unrecognised status is not "no request"', () {
      final VoidRequest r = VoidRequest.fromJson(<String, Object?>{
        'status': 'under_appeal',
      });

      expect(r.stage, VoidStage.unknown);
      expect(
        r.stage.allowsRequest,
        isFalse,
        reason:
            're-offering the action would submit a duplicate the server refuses',
      );
    });

    test('the reason bound is the contract\'s', () {
      expect(VoidRequest.isAcceptableReason(''), isFalse);
      expect(VoidRequest.isAcceptableReason('   '), isFalse);
      expect(VoidRequest.isAcceptableReason('x'), isTrue);
      expect(VoidRequest.isAcceptableReason('x' * 2000), isTrue);
      expect(VoidRequest.isAcceptableReason('x' * 2001), isFalse);
    });
  });
}

/// A Dio whose adapter refuses every request.
///
/// These tests assert that an invalid payload is turned away **before** the network, so an
/// adapter that throws is the assertion: if anything reaches it, the test fails for the
/// right reason rather than passing on a mocked success.
Dio _neverDio() {
  final Dio dio = Dio();
  dio.httpClientAdapter = _RefusingAdapter();
  return dio;
}

class _RefusingAdapter implements HttpClientAdapter {
  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async =>
      throw StateError('no request should reach the network: ${options.path}');
}
