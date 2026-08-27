import 'package:flutter/foundation.dart';

import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';

/// What the backend hands the client to start a capture (INT-03).
///
/// Transcribed from `StartHypervergeAttemptResponseSchema`:
/// `{ transactionId, sdkToken, appId, workflowId, sdkVersion }`. The server side of this
/// integration exists and mints real tokens — what is missing is the **native** SDK that
/// consumes them.
@immutable
class IdCaptureSession {
  const IdCaptureSession({
    required this.transactionId,
    required this.workflowId,
    required this.sdkVersion,
    this.sdkToken,
    this.appId,
  }) : assert(
         transactionId != '',
         'A capture attempt needs a transaction to belong to.',
       );

  final String transactionId;
  final String workflowId;
  final String sdkVersion;

  /// Nullable in the contract, and nullable here for the same reason: the server returns
  /// null when the provider is not configured, which is a state the client must handle
  /// rather than crash on.
  final String? sdkToken;
  final String? appId;

  bool get isUsable => sdkToken != null && appId != null;
}

/// Invokes the KYC provider's **native** SDK (FR-ON-08, INT-03).
///
/// **This is the Sec. 3.5 gap, and it is the one that gates M2.** Risk `R-04` records it:
/// the existing HyperVerge integration is a *web* flow — the backend's own callback
/// endpoint is documented as "HyperVerge **Web** SDK callback" — while ONB-8 and ONB-9
/// need native invocation, a licence and keys.
///
/// **No substitute is provided, and that is deliberate.** ONB-8's technical note says "Do
/// NOT work around with insecure substitutes", and the obvious workarounds are both
/// prohibited: a plain camera capture posted to the server skips the provider's liveness
/// and document checks entirely, and a web view changes the accessibility and
/// senior-usability profile the SF-* criteria are tested against — which `R-04` already
/// says is not accepted without written Client approval.
///
/// So the shipped implementation refuses, everything around it is built and tested, and
/// wiring the real SDK is one class.
abstract interface class IdCaptureSdk {
  /// Whether the provider is configured on this build.
  bool get isAvailable;

  /// Starts an attempt, returning what the provider needs.
  Future<IdCaptureSession> startAttempt(IdCaptureSide side);

  /// Runs the provider's own capture experience and reports what it decided.
  ///
  /// The provider owns the camera, the framing overlay and the live guidance — which is
  /// why this app builds none of those. Rebuilding them would mean capturing outside the
  /// provider's checks, which is the substitute the technical note prohibits.
  Future<IdCaptureOutcome> capture(IdCaptureSession session);
}

/// The shipped implementation: refuses, and says it is unavailable.
class UnavailableIdCaptureSdk implements IdCaptureSdk {
  const UnavailableIdCaptureSdk();

  @override
  bool get isAvailable => false;

  @override
  Future<IdCaptureSession> startAttempt(IdCaptureSide side) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<IdCaptureOutcome> capture(IdCaptureSession session) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
