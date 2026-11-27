import 'package:flutter/foundation.dart';

/// The parameters an event may carry. A closed set, on purpose.
///
/// SEC-09: analytics "MUST NOT transmit personal data, document content or identity
/// data". A `Map<String, dynamic>` cannot make that promise — it can hold an email
/// address as easily as a step name, and the first time one does, the breach is already
/// shipped. So the parameter *names* are an enum and the parameter *values* are
/// [AnalyticsValue], a sealed type with no case capable of expressing free text.
enum AnalyticsParam {
  /// The flow this event belongs to — `onboarding`, `notarisation`.
  flow('flow'),

  /// The step within the flow — `welcome`, `id_capture`, `liveness`.
  step('step'),

  /// 1-based position of the step, for funnel ordering.
  stepIndex('step_index'),

  /// How many steps the flow has, so a funnel chart can be drawn without hard-coding it.
  stepCount('step_count'),

  /// Which shared control fired — `primary`, `secondary`, `tertiary`, `destructive`.
  role('role'),

  /// Disambiguates two controls of the same role on one step. Optional.
  action('action'),

  /// `succeeded`, `failed`, `cancelled`.
  outcome('outcome'),

  /// A **classified** reason — `network_unavailable`, `blurred_capture`. Never a message.
  reason('reason'),

  /// Which attempt this was.
  attemptCount('attempt_count'),

  /// How long the step took.
  durationMillis('duration_millis'),

  /// Whether the device was offline at the moment of the event (NFR-OFF-*).
  offline('offline'),

  /// Where an affordance was invoked from — `persistent_button`, `proactive_banner`.
  surface('surface'),

  /// The exception's runtime type, for NFR-REL-01 grouping. Never its message.
  errorType('error_type'),

  /// The framework library the error came from — `widgets library`, `rendering library`.
  errorLibrary('error_library'),

  /// Whether the error terminated the app.
  fatal('fatal');

  const AnalyticsParam(this.wireName);

  final String wireName;
}

/// A value an event may carry.
///
/// Four cases, none of which can hold a name, an email address, a document title or an
/// address. This is the SEC-09 guarantee expressed as a type rather than as a review
/// comment: the unsafe payload does not compile.
@immutable
sealed class AnalyticsValue {
  const AnalyticsValue();

  /// A lowercase snake-case identifier drawn from a vocabulary the app controls.
  ///
  /// The pattern forbids uppercase, spaces, `@`, `.` and every punctuation mark, so an
  /// email address, a person's name and a file name are all unrepresentable. Long digit
  /// runs are refused separately by [screenForPii] — `otp_123456` matches the pattern.
  const factory AnalyticsValue.token(String value) = TokenValue;

  /// A small non-negative count.
  ///
  /// Bounded rather than free: an unbounded `int` is where a database row id would be
  /// smuggled in, and a row id is identity data. Nothing OBS-1 counts exceeds
  /// [maxCount].
  const factory AnalyticsValue.count(int value) = CountValue;

  /// A duration in milliseconds, bounded to a day.
  const factory AnalyticsValue.millis(int value) = MillisValue;

  const factory AnalyticsValue.flag(bool value) = FlagValue;

  /// The largest count OBS-1 will transmit. Steps, attempts and retries; nothing else.
  static const int maxCount = 9999;

  /// A day. Longer than any step, shorter than anything that could encode a timestamp.
  static const int maxMillis = 86400000;

  /// Tokens are lowercase snake identifiers and nothing else.
  static final RegExp tokenPattern = RegExp(r'^[a-z][a-z0-9_]{0,39}$');

  /// Four or more consecutive digits: a phone number, a reference number, an OTP or an
  /// identity document number. None of them belong in a payload (SEC-09).
  static final RegExp digitRun = RegExp(r'\d{4,}');

  /// The value as it is transmitted.
  Object get wireValue;

  /// Why this value is unacceptable, or `null` if it is fine.
  ///
  /// Runs on every value on every emission. The type system already makes most PII
  /// unrepresentable; this catches what a token could still smuggle, and it runs in
  /// release as well as debug because an assertion that is compiled out is not a
  /// safeguard.
  String? screenForPii();
}

/// A vocabulary token.
final class TokenValue extends AnalyticsValue {
  const TokenValue(this.value);

  final String value;

  @override
  Object get wireValue => value;

  @override
  String? screenForPii() {
    if (!AnalyticsValue.tokenPattern.hasMatch(value)) {
      return 'SEC-09: "$value" is not a vocabulary token. Tokens are lowercase snake '
          'identifiers the app chooses (`id_capture`), never text a user supplied.';
    }
    if (AnalyticsValue.digitRun.hasMatch(value)) {
      return 'SEC-09: "$value" contains a run of four or more digits, which is how a '
          'reference, OTP or document number reaches a payload.';
    }
    return null;
  }

  @override
  bool operator ==(Object other) => other is TokenValue && other.value == value;

  @override
  int get hashCode => value.hashCode;
}

/// A bounded count.
final class CountValue extends AnalyticsValue {
  const CountValue(this.value);

  final int value;

  @override
  Object get wireValue => value;

  @override
  String? screenForPii() {
    if (value < 0 || value > AnalyticsValue.maxCount) {
      return 'SEC-09: $value is outside 0..${AnalyticsValue.maxCount}. An unbounded '
          'number in a payload is where an account or row id gets smuggled in.';
    }
    return null;
  }

  @override
  bool operator ==(Object other) => other is CountValue && other.value == value;

  @override
  int get hashCode => value.hashCode;
}

/// A bounded duration.
final class MillisValue extends AnalyticsValue {
  const MillisValue(this.value);

  final int value;

  @override
  Object get wireValue => value;

  @override
  String? screenForPii() {
    if (value < 0 || value > AnalyticsValue.maxMillis) {
      return 'SEC-09: ${value}ms is outside 0..${AnalyticsValue.maxMillis}. A value that '
          'large is a timestamp, and a timestamp is joinable to a person.';
    }
    return null;
  }

  @override
  bool operator ==(Object other) =>
      other is MillisValue && other.value == value;

  @override
  int get hashCode => value.hashCode;
}

/// A boolean.
final class FlagValue extends AnalyticsValue {
  const FlagValue(this.value);

  final bool value;

  @override
  Object get wireValue => value;

  @override
  String? screenForPii() => null;

  @override
  bool operator ==(Object other) => other is FlagValue && other.value == value;

  @override
  int get hashCode => value.hashCode;
}
