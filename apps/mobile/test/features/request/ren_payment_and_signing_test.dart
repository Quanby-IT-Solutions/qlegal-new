import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/request_draft.dart';

/// REN client payment (audit 1.4, 1.5) and the upload's signer answers.
void main() {
  QuotePayment charge({String? url, String? provider, bool invoiced = true}) =>
      QuotePayment(
        appointmentId: 'a',
        isPaid: false,
        totalFeePhp: 500,
        checkoutUrl: url,
        provider: provider,
        einvoiceEnabled: invoiced,
      );

  test('a checkout wins over the e-invoice flag', () {
    final paymongo = charge(url: 'https://pay.example', provider: 'paymongo');
    expect(paymongo.isInvoiced, isFalse);
    expect(paymongo.isReadyToPay, isTrue);
    expect(charge(url: 'https://pay.example').isReadyToPay, isTrue);
    expect(charge(provider: 'paymongo').isInvoiced, isFalse);
    expect(charge().isInvoiced, isTrue);
    expect(charge().isReadyToPay, isFalse);
  });

  test('billing arrangement and waived quotes ask for no payment', () {
    BookingQuote quote(String? channel) => BookingQuote(
      appointmentId: 'a',
      isPaymentRequired: true,
      totalFeePhp: 500,
      isPaid: false,
      paymentChannel: channel,
    );
    expect(quote('billing_arrangement').isPaymentRequired, isFalse);
    expect(quote('waived').isPaymentRequired, isFalse);
    expect(quote('paymongo').isPaymentRequired, isTrue);
    expect(quote(null).isPaymentRequired, isTrue);
  });

  test('signer answers survive a saved draft', () {
    const draft = RequestDraft(
      signerCount: 3,
      requesterNotSigner: true,
      sessionMinutes: 120,
    );
    final restored = RequestDraft.fromDraftValues(draft.toDraftValues());
    expect(restored.signerCount, 3);
    expect(restored.requesterNotSigner, isTrue);
    expect(restored.sessionMinutes, 120);
    expect(restored.copyWith(note: 'x').signerCount, 3);
    expect(const RequestDraft().needsSigningDetails, isFalse);
  });
}
