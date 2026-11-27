import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/api/provider_call_options.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';

/// Where the client's ₱50 for another 30 minutes has got to (web's `meeting-payment-panel`).
///
/// * [choose] — nothing chosen yet: the client is offered online, the notary directly, or
///   cash;
/// * [cash] — the server recorded cash (`paymentProvider: cash`): the notary confirms
///   "₱50 received" and the block starts;
/// * [direct] — the server recorded a direct payment and the notary's account is attached
///   (`paymentProvider: external` with `externalPayment`): the receipt is uploaded and the
///   notary confirms or rejects it.
enum ExtensionChannel { choose, cash, direct }

/// A REN meeting's extension, read from the meeting payment (FLOW-4).
class MeetingExtension {
  const MeetingExtension({
    required this.owed,
    required this.amountPhp,
    required this.channel,
    this.direct,
    this.checkoutUrl,
  });

  /// Another block is ₱50 (`ren-meeting-extension.ts`), whatever the booking cost.
  static const int blockFeePhp = 50;

  /// `extensionPaymentPending`: the notary asked for another 30 minutes and the ₱50 is
  /// not paid yet. Absent on a server that predates FLOW-4, which reads as nothing owed.
  final bool owed;

  /// What the client pays now: `amountDuePhp` when the server sends it, else the block fee.
  final int amountPhp;

  final ExtensionChannel channel;

  /// The notary's account and where the receipt has got to, for a direct payment.
  final ExternalQuotePayment? direct;

  /// Where an online payment is completed, once the server has made one.
  final String? checkoutUrl;

  static MeetingExtension fromJson(Object? body) {
    final Map<Object?, Object?> json = body is Map
        ? body
        : const <Object?, Object?>{};
    final Object? amount = json['amountDuePhp'];
    final Object? checkout = json['checkoutUrl'];
    final ExternalQuotePayment? direct = ExternalQuotePayment.fromJson(
      json['externalPayment'],
    );
    return MeetingExtension(
      owed: json['extensionPaymentPending'] == true,
      amountPhp: amount is int && amount > 0 ? amount : blockFeePhp,
      channel: switch (json['paymentProvider']) {
        'cash' => ExtensionChannel.cash,
        'external' when direct != null => ExtensionChannel.direct,
        _ => ExtensionChannel.choose,
      },
      direct: direct,
      checkoutUrl: checkout is String && checkout.isNotEmpty ? checkout : null,
    );
  }
}

/// The extension's reads and writes (FLOW-4, PAL-191), from `appointments.contract.ts` and
/// `sessions.contract.ts` on `origin/staging`:
///
/// | Who | Route | Does |
/// |---|---|---|
/// | both | `GET /appointments/{id}/meeting-payment` | whether a block is owed, and how |
/// | client | `POST /appointments/{id}/meeting-payment` | the online checkout (web's "Pay online") |
/// | client | `POST …/meeting/extension-cash-payment` | will pay the ₱50 in cash |
/// | client | `POST …/meeting/extension-external-payment` | will pay the notary directly |
/// | client | `POST …/meeting/extension-external-payment/proof` | the receipt |
/// | notary | `POST /sessions/meeting-time-block/sync` `confirmExtension` | asks for a block |
/// | notary | the same, `confirmCashReceived` | cash in hand: the block starts |
/// | notary | `POST …/meeting/extension-external-payment/confirm` | receipt good: the block starts |
/// | notary | `POST …/meeting/extension-external-payment/reject` | receipt refused, with a reason |
///
/// **Every write is a POST and so never auto-retried** by the transport: a repeat is the
/// user's decision, as for every other payment write.
abstract interface class MeetingExtensionClient {
  Future<MeetingExtension> status(String appointmentId);

  /// Creates or refreshes the online checkout; the result carries its `checkoutUrl`.
  Future<MeetingExtension> startOnline(String appointmentId);

  Future<MeetingExtension> payCash(String appointmentId);

  Future<MeetingExtension> startDirect(String appointmentId);

  Future<MeetingExtension> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  });

  Future<void> requestBlock(String appointmentId);

  Future<void> confirmCashReceived(String appointmentId);

  Future<MeetingExtension> confirmDirect(String appointmentId);

  Future<MeetingExtension> rejectDirect(String appointmentId, String reason);
}

/// The room's extension transport; a provider so a test can stand in for it.
final Provider<MeetingExtensionClient> meetingExtensionClientProvider =
    Provider<MeetingExtensionClient>(
      (Ref ref) => HttpMeetingExtensionClient(ref.watch(dioProvider)),
    );

class HttpMeetingExtensionClient implements MeetingExtensionClient {
  const HttpMeetingExtensionClient(this._dio);

  final Dio _dio;

  static String _appointment(String id) =>
      '${ApiConstants.versionedUrl}/appointments/$id';

  static String _direct(String id) =>
      '${_appointment(id)}/meeting/extension-external-payment';

  static String get _sync =>
      '${ApiConstants.versionedUrl}/sessions/meeting-time-block/sync';

  Future<MeetingExtension> _post(
    String path, [
    Map<String, Object?> body = const <String, Object?>{},
  ]) async => MeetingExtension.fromJson(
    (await _dio.post<Object?>(
      path,
      data: body,
      options: providerCallOptions(),
    )).data,
  );

  @override
  Future<MeetingExtension> status(String appointmentId) async =>
      MeetingExtension.fromJson(
        (await _dio.get<Object?>(
          '${_appointment(appointmentId)}/meeting-payment',
        )).data,
      );

  @override
  Future<MeetingExtension> startOnline(String appointmentId) =>
      _post('${_appointment(appointmentId)}/meeting-payment');

  @override
  Future<MeetingExtension> payCash(String appointmentId) =>
      _post('${_appointment(appointmentId)}/meeting/extension-cash-payment');

  @override
  Future<MeetingExtension> startDirect(String appointmentId) =>
      _post(_direct(appointmentId));

  @override
  Future<MeetingExtension> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  }) => _post('${_direct(appointmentId)}/proof', <String, Object?>{
    'proofFileObjectId': proofFileObjectId,
    'referenceNo': referenceNo,
  });

  @override
  Future<void> requestBlock(String appointmentId) => _dio.post<Object?>(
    _sync,
    data: <String, Object?>{
      'appointmentId': appointmentId,
      'confirmExtension': true,
    },
  );

  @override
  Future<void> confirmCashReceived(String appointmentId) => _dio.post<Object?>(
    _sync,
    data: <String, Object?>{
      'appointmentId': appointmentId,
      'confirmCashReceived': true,
    },
  );

  @override
  Future<MeetingExtension> confirmDirect(String appointmentId) =>
      _post('${_direct(appointmentId)}/confirm');

  @override
  Future<MeetingExtension> rejectDirect(String appointmentId, String reason) =>
      _post('${_direct(appointmentId)}/reject', <String, Object?>{
        'reason': reason,
      });
}
