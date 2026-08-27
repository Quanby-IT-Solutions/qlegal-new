import 'package:flutter/foundation.dart';

/// What the user was doing when they asked for help (FR-SUP-03).
///
/// FR-SUP-03: chat must open "with the user's context (screen, step, account reference)
/// attached automatically **so the user is not asked to explain where they are**". That
/// last clause is the requirement: a senior user who is stuck and then asked "which screen
/// are you on?" is a user who gives up.
///
/// **No personal data.** SEC-09 forbids personal data in telemetry, and the same reasoning
/// applies to a payload leaving for a third-party chat vendor whose selection is still open
/// item #5. The account reference is an opaque identifier the support agent can look up —
/// never a name, an email or a document.
@immutable
class SupportContext {
  const SupportContext({
    required this.routeName,
    this.stepLabel,
    this.accountReference,
    this.failedStepId,
    this.failureCount = 0,
  });

  /// The NAV-1 route the user is on (FR-NAV-07). The agent's "where are you".
  final String routeName;

  /// The step within a multi-step flow, if any — "Step 6 of 10".
  final String? stepLabel;

  /// An opaque account reference the agent can resolve. Never a name or an email.
  final String? accountReference;

  /// The step the user has been failing, if any (SF-29).
  final String? failedStepId;

  /// How many times they have failed it.
  final int failureCount;

  /// Whether the user has failed the same step twice or more (SF-29).
  bool get warrantsProactiveHelp => failureCount >= 2;

  SupportContext copyWith({
    String? routeName,
    String? stepLabel,
    String? accountReference,
    String? failedStepId,
    int? failureCount,
  }) {
    return SupportContext(
      routeName: routeName ?? this.routeName,
      stepLabel: stepLabel ?? this.stepLabel,
      accountReference: accountReference ?? this.accountReference,
      failedStepId: failedStepId ?? this.failedStepId,
      failureCount: failureCount ?? this.failureCount,
    );
  }

  /// The payload handed to the chat vendor.
  ///
  /// A plain map rather than a vendor type: INT-09's vendor is open item #5, and OBS-1's
  /// abstraction precedent applies — selection must not force re-instrumentation.
  Map<String, Object?> toPayload() => <String, Object?>{
    'route': routeName,
    if (stepLabel != null) 'step': stepLabel,
    if (accountReference != null) 'accountRef': accountReference,
    if (failedStepId != null) 'failedStep': failedStepId,
    if (failureCount > 0) 'failureCount': failureCount,
  };

  @override
  bool operator ==(Object other) =>
      other is SupportContext &&
      other.routeName == routeName &&
      other.stepLabel == stepLabel &&
      other.accountReference == accountReference &&
      other.failedStepId == failedStepId &&
      other.failureCount == failureCount;

  @override
  int get hashCode => Object.hash(
    routeName,
    stepLabel,
    accountReference,
    failedStepId,
    failureCount,
  );
}
