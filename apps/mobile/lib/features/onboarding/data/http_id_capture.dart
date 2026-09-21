import 'package:dio/dio.dart';
import 'package:hyperkyc_flutter/hyperkyc_config.dart';
import 'package:hyperkyc_flutter/hyperkyc_flutter.dart';
import 'package:hyperkyc_flutter/hyperkyc_result.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/data/id_capture_sdk.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';

/// The provider codes that mean *the camera would not open*, not *your ID was refused*
/// (`WN-131`).
///
/// Observed on a device as `code=107, message="Error setting up camera"`. It reached the
/// user as `QL90` — "something went wrong on our side" — which is wrong twice over: it is
/// not our side, and unlike every other `unknown` it is usually the user's to fix. A denied
/// camera permission is the common real-device case and produces exactly this.
///
/// Only the code actually observed is listed. A guessed list would silently reclassify
/// failures nobody has seen, and the diagnostic line names any new one.
abstract final class IdCaptureCameraTrouble {
  static const Set<int> providerCodes = <int>{107};

  static String codeFor(int code) => 'hyperkyc_$code';

  /// Whether [failure] is the camera refusing rather than the check failing.
  static bool matches(QFailure? failure) =>
      failure != null &&
      providerCodes.any((int code) => failure.serverCode == codeFor(code));
}

/// Launches the provider's own flow. A seam, so the status mapping is testable.
typedef HyperKycLaunch = Future<HyperKycResult> Function(HyperKycConfig config);

/// Identity verification, end to end (WIR-10, FR-ON-07..09, INT-03).
///
/// `POST /onboarding/hyperverge/start` and `POST /onboarding/hyperverge/sdk-callback` were
/// already implemented and already mint real credentials — verified against the running
/// backend, which returns a signed transaction-scoped token today.
///
/// **`R-04` was mis-recorded, and that is the finding worth keeping** (`WN-127`). It read as
/// a missing KYC *licence*, and this file's own comment repeated it as "the native SDK
/// licence and keys". Neither was outstanding. What was missing was a client package to
/// consume tokens the server was already issuing: `hyperkyc_flutter` is HyperVerge's own,
/// its artefacts sit on Maven Central and CocoaPods with no private credentials, and its
/// `fromAccessToken` constructor takes exactly the three fields `startAttempt` returns. A
/// blocker nobody re-examined outlived the thing blocking it.
///
/// **No web-view fallback**: it would change the accessibility profile the SF-* criteria are
/// tested against, and the ticket forbids it without written Client approval.
class HttpIdCaptureSdk implements IdCaptureSdk {
  HttpIdCaptureSdk(this._dio, {HyperKycLaunch? launch})
    : _launch = launch ?? _launchNatively;

  final Dio _dio;

  /// Injected so the status mapping can be tested without a platform channel.
  ///
  /// The mapping is the part with judgement in it — which provider outcomes let a user
  /// through identity verification — and a rule that can only be exercised on a device is a
  /// rule nobody exercises.
  final HyperKycLaunch _launch;

  static Future<HyperKycResult> _launchNatively(HyperKycConfig config) =>
      HyperKyc.launch(hyperKycConfig: config);

  /// Launches, and makes a throw as legible as a returned error.
  ///
  /// A `PlatformException` from the channel maps to the same `FailureKind.unknown` as a
  /// returned `error` status, so without this the two are indistinguishable on the one
  /// screen where knowing which is everything (`WN-129`).
  Future<HyperKycResult> _launchOrReport(HyperKycConfig config) async {
    try {
      return await _launch(config);
    } on Object catch (error) {
      QDiagnostics.debugPrint('[kyc] launch threw before any verdict: $error');
      rethrow;
    }
  }

  static String get capabilitiesEndpoint =>
      '${ApiConstants.versionedUrl}/onboarding/hyperverge/capabilities';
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
  /// is present to consume them. The second is now true. The first is only knowable after
  /// an attempt, so this reads "yes unless the server has told us otherwise" — and the one
  /// thing it must never do is draw a shutter that cannot take a photo, which is why a
  /// `start` returning no credentials latches it false.
  @override
  bool get isAvailable => _providerConfigured ?? true;

  @override
  Future<bool> probeAvailability() async {
    // A cached answer is kept. Configuration is a property of the deployment, not of the
    // attempt, so re-asking on every visit would spend a round trip to learn what a failed
    // `startAttempt` may already have latched.
    final bool? known = _providerConfigured;
    if (known != null) return known;

    try {
      final Response<Object?> response = await _dio.get<Object?>(
        capabilitiesEndpoint,
      );
      final Object? body = response.data;
      if (body is Map<String, Object?> && body['configured'] is bool) {
        _providerConfigured = body['configured'] as bool;
        return _providerConfigured!;
      }
    } on Object {
      // **Unreachable is not unconfigured.** A server we could not ask has told us nothing,
      // and latching false here would render "identity checks are not set up" for what is
      // actually a dropped connection — a wrong and unrecoverable message, since nothing
      // would ask again. Left null so the next visit re-asks.
      return isAvailable;
    }
    return isAvailable;
  }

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
  Future<IdCaptureOutcome> capture(IdCaptureSession session) async {
    if (!session.isUsable) {
      // The server has no provider credentials. Latching this stops the screen offering a
      // shutter on the next build, and the honest "we can't open the ID check yet" returns.
      _providerConfigured = false;
      throw FailureMapper.of(FailureKind.server);
    }

    // The provider runs its **own** full-screen flow — document and selfie both, which is
    // what the `onboarding` workflow means. Annex A screens 8 and 9 are the explanation
    // either side of it, not the camera.
    final HyperKycResult result = await _launchOrReport(
      HyperKycConfig.fromAccessToken(
        // Passed exactly as the server gave it. HyperVerge's own `/v2/auth/token` returns
        // `authToken` already carrying its `Bearer ` prefix and the backend forwards it
        // verbatim, so trimming here would be this client second-guessing the provider's
        // format. If capture ever fails with an auth error, this is the first line to
        // suspect (`WN-127`).
        accessToken: session.sdkToken!,
        workflowId: session.workflowId,
        transactionId: session.transactionId,
      ),
    );

    final HyperKycStatus? status = result.status;
    if (status == null || status == HyperKycStatus.error) {
      // **The provider's own diagnosis, or this is unfixable** (`WN-129`).
      //
      // `HyperKycResult` carries `errorCode`, `errorMessage` and `latestModule`, and the
      // first version of this method dropped all three — so a failed verification reached
      // the user as "something went wrong, reference QL90" and reached the developer as
      // exactly the same thing. There was nothing to act on. An integration whose failures
      // are indistinguishable from one another cannot be debugged, only guessed at.
      QDiagnostics.debugPrint(
        '[kyc] no verdict: status=${status?.value ?? 'none'} '
        'code=${result.errorCode} module=${result.latestModule} '
        'message=${result.errorMessage}',
      );

      // Reported as a failure rather than a rejection: the user did nothing wrong, and
      // telling them their ID was refused when the SDK broke is both untrue and unfixable
      // by them.
      //
      // The provider's numeric code travels in `serverCode` — code-shaped, so it survives
      // the PII filter that field exists for, and branchable if a particular failure ever
      // deserves its own recovery.
      throw FailureMapper.of(
        FailureKind.unknown,
        serverCode: result.errorCode == null
            ? null
            : IdCaptureCameraTrouble.codeFor(result.errorCode!),
      );
    }

    // Recorded **before** the outcome is returned, so the server's copy exists even if the
    // screen is closed on the next frame. Best-effort by design: the provider has already
    // decided, and losing our note of it must not turn a completed check into a failed one.
    await reportOutcome(
      transactionId: session.transactionId,
      status: status.value,
    );

    return switch (status) {
      // Approved by machine or by a human reviewer — both are approvals.
      HyperKycStatus.autoApproved ||
      HyperKycStatus.manuallyApproved => const IdCaptureOutcome.accepted(),

      // **Declined is `unclear`, not a guessed reason.** The callback carries only a
      // collapsed status, so the *why* never reaches this client (`R-22`). Inventing
      // "too blurry" for a wrong-document decline sends the user to retake a photo that
      // will fail the same way.
      HyperKycStatus.autoDeclined || HyperKycStatus.manuallyDeclined =>
        const IdCaptureOutcome.rejected(IdRejectionReason.unclear),

      // A human will look. Not a pass, and deliberately not a fail.
      HyperKycStatus.needsReview => const IdCaptureOutcome.needsReview(),

      // **`ongoing` is not an approval.** The workflow was left unfinished, and reading
      // "not yet decided" as "verified" is the one mistake in this file that would put an
      // unverified person through identity verification.
      HyperKycStatus.ongoing => const IdCaptureOutcome.needsReview(),

      // Cancelling is a decision, not an attempt (see `IdCaptureOutcome.cancelled`).
      HyperKycStatus.userCancelled => const IdCaptureOutcome.cancelled(),

      // Handled above; listed so a new provider status cannot land here silently.
      HyperKycStatus.error => throw FailureMapper.of(FailureKind.unknown),
    };
  }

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
