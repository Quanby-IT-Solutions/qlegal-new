import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';

/// The **server half** of identity verification (WIR-10, FR-ON-07..09, INT-03).
///
/// `POST /onboarding/hyperverge/start` and `POST /onboarding/hyperverge/sdk-callback` are
/// implemented and mint real credentials. `R-04` reads as though the whole integration is
/// missing; it is not — what is missing is the **native SDK licence and keys**, which is a
/// smaller ask than the risk entry implies.
///
/// So this class does everything except the capture itself, and `capture` still refuses.
/// **No web-view fallback**: it would change the accessibility profile the SF-* criteria are
/// tested against, and the ticket forbids it without written Client approval.
class HttpIdCaptureSdk implements IdCaptureSdk {
  HttpIdCaptureSdk(this._dio);

  final Dio _dio;

  static String get startEndpoint =>
      '${ApiConstants.versionedUrl}/onboarding/hyperverge/start';
  static String get callbackEndpoint =>
      '${ApiConstants.versionedUrl}/onboarding/hyperverge/sdk-callback';

  /// What the last `startAttempt` learned about the provider's configuration.
  ///
  /// **Not a constant.** ONB-8 had to hardcode `false` because it could not ask; now the
  /// server says whether it holds credentials, and the screen can tell "not configured"
  /// from "we have not looked yet". Null until the first attempt.
  bool? _providerConfigured;

  /// Whether a capture could actually run.
  ///
  /// Two things must be true: the server holds provider credentials, **and** a native SDK
  /// is present to consume them. The second is still false — no SDK is wired — so this is
  /// false, and the screen draws no shutter. A shutter that cannot take a photo has the
  /// user conclude the app is broken rather than unfinished.
  @override
  bool get isAvailable => false;

  /// Whether the *server* is configured, separately from whether we can capture.
  ///
  /// Kept distinct so the gap can be reported precisely: "the provider is not set up" and
  /// "this build has no camera integration" are different problems with different owners.
  bool? get isProviderConfigured => _providerConfigured;

  @override
  Future<IdCaptureSession> startAttempt(IdCaptureSide side) async {
    final Response<Object?> response = await _dio.post<Object?>(
      startEndpoint,
      // `onboarding` is full ID + selfie KYC; `liveness` is the selfie-only lobby check
      // VID-1 uses. This seam is onboarding's.
      data: <String, String>{'workflow': 'onboarding'},
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }

    final Object? transaction = body['transactionId'];
    final Object? workflow = body['workflowId'];
    final Object? version = body['sdkVersion'];
    if (transaction is! String || transaction.isEmpty) {
      // A capture attempt with no transaction has nothing to belong to, and a result posted
      // against a missing transaction is a result nobody can find.
      throw FailureMapper.of(FailureKind.server);
    }

    final IdCaptureSession session = IdCaptureSession(
      transactionId: transaction,
      workflowId: workflow is String ? workflow : '',
      sdkVersion: version is String ? version : '',
      // Null when the server has no provider credentials — a state the client must handle
      // rather than crash on, and the contract marks both nullable for exactly that.
      sdkToken: body['sdkToken'] as String?,
      appId: body['appId'] as String?,
    );
    _providerConfigured = session.isUsable;
    return session;
  }

  @override
  Future<IdCaptureOutcome> capture(IdCaptureSession session) async =>
      // **Still refuses**, and deliberately. The server mints the credentials; nothing on
      // the device consumes them. Returning a fabricated outcome here would let an
      // unverified user through identity verification, which is the one place in this app
      // where a convenient lie is a legal problem (`R-04`).
      throw FailureMapper.of(FailureKind.unknown);

  /// Reports a completed attempt to the server (FR-ON-08).
  ///
  /// Separate from [capture] because the two have different owners: the SDK decides, the
  /// server records. When the native SDK lands it calls this, and this is already tested.
  Future<bool> reportOutcome({
    required String transactionId,
    required String status,
  }) async {
    try {
      await _dio.post<Object?>(
        callbackEndpoint,
        // The server's own field names, from `HypervergeSdkCallbackInputSchema`. `status`
        // is the provider's raw string — `auto_approved`, `user_cancelled` — which the
        // server collapses; the client does not interpret it.
        data: <String, String>{
          'transactionId': transactionId,
          'status': status,
        },
      );
      return true;
    } on Object {
      return false;
    }
  }
}
