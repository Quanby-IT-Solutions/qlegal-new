import 'dart:async';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/payment/data/payment_client.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/services/api/provider_call_options.dart';

/// One way to pay, as the gateway describes it.
///
/// Transcribed from `TlpePaymentBrandSchema`. The steps are the **gateway's own** words for
/// what the user is about to be taken through; they are shown rather than summarised,
/// because a paraphrase of a payment flow that has since changed is worse than none.
class PaymentBrand {
  const PaymentBrand({
    required this.code,
    required this.label,
    this.imageUrl,
    this.processSummary,
    this.clientSteps = const <String>[],
  });

  final String code;
  final String label;
  final String? imageUrl;
  final String? processSummary;
  final List<String> clientSteps;

  static PaymentBrand? fromJson(Map<String, Object?> json) {
    final Object? code = json['code'];
    if (code is! String || code.isEmpty) return null;
    final Object? label = json['label'];
    return PaymentBrand(
      code: code,
      // A brand with no label is still a way to pay; hiding it would remove the user's
      // only option on a gateway that happened to omit one.
      label: label is String && label.trim().isNotEmpty ? label.trim() : code,
      imageUrl: json['image'] as String?,
      processSummary: json['processSummary'] as String?,
      clientSteps: <String>[
        for (final Object? step
            in (json['clientSteps'] as List<Object?>?) ?? const <Object?>[])
          if (step is String && step.trim().isNotEmpty) step.trim(),
      ],
    );
  }
}

/// The shipped payment transport (WIR-15, FR-REQ-05, FR-REQ-08, FR-REQ-09).
///
/// The **booking-quote** payment, not the in-meeting one: WIR-14 accepts a quote, and this
/// pays for it. `/appointments/{id}/meeting-payment` is the parallel set for fees added
/// during a session, which WIR-17 owns.
class HttpPaymentClient implements PaymentClient {
  const HttpPaymentClient(this._dio);

  final Dio _dio;

  static String endpoint(String appointmentId) =>
      '${ApiConstants.versionedUrl}/appointments/$appointmentId'
      '/booking-quote/payment';

  static String brandsEndpoint(String appointmentId) =>
      '${endpoint(appointmentId)}/brands';

  /// How long the app waits for a gateway to settle before it stops guessing.
  ///
  /// The number is a client decision, not a server one — there is no `timeout` status and
  /// there could not be (`WN-046`). Two minutes is longer than a QR Ph confirmation and
  /// shorter than a user's patience.
  static const Duration resolutionTimeout = Duration(minutes: 2);

  static const Duration pollInterval = Duration(seconds: 3);

  /// Creates or refreshes the payment.
  ///
  /// **A repeat call is a refresh, not a second charge** — the server keys the intent to
  /// the appointment. That is the property the criterion needs, and it is proven by the
  /// intent id coming back unchanged rather than assumed from the summary.
  @override
  Future<PaymentAttempt> start(
    String appointmentId, {
    String? optionCode,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      endpoint(appointmentId),
      data: <String, Object?>{'paymentOptionCode': ?optionCode},
      options: providerCallOptions(),
    );
    return _attemptFrom(response.data);
  }

  /// Asks where the payment has got to.
  ///
  /// `syncFromRemote` is sent because the app asks precisely when the user has come back
  /// from the gateway's page, which is the moment the server's own throttle would
  /// otherwise answer with a stale status — and a stale "pending" after a completed
  /// payment is the ambiguity FR-REQ-09 exists to remove.
  @override
  Future<PaymentAttempt> status(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      endpoint(appointmentId),
      queryParameters: <String, Object?>{'syncFromRemote': true},
    );
    return _attemptFrom(response.data);
  }

  /// The ways this appointment can be paid.
  Future<List<PaymentBrand>> brands(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      brandsEndpoint(appointmentId),
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['brands'] : body;
    if (rows is! List) return const <PaymentBrand>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(PaymentBrand.fromJson)
        .nonNulls
        .toList();
  }

  /// Polls until the gateway settles, or until the app stops waiting.
  ///
  /// **The timeout is a state, not an error.** Returning a failure here would tell the user
  /// their payment did not go through, which is the one thing nobody knows at that moment.
  /// The returned attempt keeps its intent id and amount so the timeout screen can say what
  /// to quote when checking.
  Future<PaymentAttempt> awaitResolution(
    String appointmentId, {
    Duration timeout = resolutionTimeout,
    Duration interval = pollInterval,
    Future<void> Function(Duration)? sleep,
    DateTime Function()? clock,
  }) async {
    final DateTime Function() now = clock ?? DateTime.now;
    final Future<void> Function(Duration) wait = sleep ?? Future<void>.delayed;
    final DateTime deadline = now().add(timeout);

    PaymentAttempt attempt = await status(appointmentId);
    while (attempt.outcome.resolvesByPolling) {
      if (!now().isBefore(deadline)) {
        return attempt.copyWith(outcome: PaymentOutcome.timedOut);
      }
      await wait(interval);
      attempt = await status(appointmentId);
    }
    return attempt;
  }

  /// Reads an attempt from a payment body.
  ///
  /// A `paid` payment whose status field is absent is **succeeded**, not unreadable: the
  /// booking-quote status schema makes `status` nullable, and a settled payment that the
  /// app reports as unknown sends the user to check something that is already done.
  static PaymentAttempt _attemptFrom(Object? body) {
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    final PaymentAttempt? attempt = PaymentAttempt.fromJson(body);
    if (attempt != null) return attempt;

    final Object? id = body['paymentIntentId'] ?? body['id'];
    if (body['paid'] == true && id is String && id.isNotEmpty) {
      final Object? amount = body['totalFeePhp'];
      return PaymentAttempt(
        intentId: id,
        outcome: PaymentOutcome.succeeded,
        amountPhp: amount is int
            ? amount
            : (amount is num ? amount.toInt() : 0),
        referenceNumber: body['referenceNumber'] as String?,
        checkoutUrl: body['checkoutUrl'] as String?,
      );
    }
    // Anything else is a payment the app cannot describe, and a payment screen must never
    // guess in either direction.
    throw FailureMapper.of(FailureKind.server);
  }
}
