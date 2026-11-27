import 'package:dio/dio.dart';

import 'package:flutter/foundation.dart';

/// What went wrong, in terms the app can reason about.
///
/// FR-GEN-05 bans raw codes and provider messages from reaching the user, which means
/// nothing downstream of the network layer may ever see one. A `DioException` carries a
/// status line, a provider body and a stack trace; a [QFailure] carries a *kind* and a
/// recovery. The mapping happens once, at the boundary, and the untyped original never
/// travels further.
enum FailureKind {
  /// The device has no usable connection (NFR-OFF-01).
  offline,

  /// The request was sent and nothing came back in time.
  timeout,

  /// The server answered, but with a fault of its own — 5xx.
  server,

  /// The session is no longer valid. AUTH-1 owns what happens next.
  unauthorized,

  /// Authenticated, but not permitted.
  forbidden,

  /// The account's email address has not been confirmed (PAL-111).
  ///
  /// A 403 like [forbidden], but with a remedy of the user's own: the server's
  /// `EmailVerifiedGuard` answers "Email verification required" to an account made on a
  /// phone that has not entered its code yet, and entering the code is the way out.
  /// Distinct from [forbidden] because [forbidden] sends the user to a human.
  emailUnconfirmed,

  /// The account has not accepted the Terms and the Privacy Policy (SHIP-13).
  ///
  /// A 403 like [forbidden], with a remedy of the user's own: the server's
  /// `PlatformEntryGuard` answers "Terms acceptance required" to every call outside a short
  /// exempt list until `users.termsAcceptedAt` is set, and accepting is the way out. The
  /// terms interceptor opens the acceptance step; distinct from [forbidden] because
  /// [forbidden] sends the user to a human.
  termsRequired,

  /// The server will not record a platform-entry step until identity is verified (SHIP-13).
  ///
  /// `POST /profile/me/accept-terms` answers a 403 with "Complete identity verification
  /// before entering the platform." The remedy is the app's own identity check, so it is a
  /// kind of its own rather than a [forbidden], which sends the user to a human.
  identityUnverified,

  /// A notarized document held back until the session fee, or the extra 30 minutes the
  /// notary added, is paid (FLOW-4; `meeting-payment-gates.ts`). A 403 with a remedy of
  /// the user's own, so a kind of its own rather than a [forbidden], which sends the user
  /// to a human.
  sessionFeeUnpaid,

  /// The thing being asked for is not there.
  notFound,

  /// The request conflicts with the current state — a duplicate submission, a stale
  /// version. Never auto-retried: a conflict retried is a duplicate created.
  conflict,

  /// The server rejected the input. The field-level detail belongs beside the field, not
  /// in a dialog.
  validation,

  /// The thing exists and is not ready yet (`425 Too Early`).
  ///
  /// **A wait, not a refusal.** DocOnChain publishes a sealed PDF a short while after the
  /// act finishes, and until it does the archive answers `425`. That landed in [unknown]
  /// — "we're not sure what went wrong", over a document that was perfectly fine and a
  /// notarisation that had succeeded. Its own kind, because the way out is to try again
  /// shortly rather than to contact anybody.
  notReady,

  /// Something the app does not recognise. Deliberately last, and deliberately rare —
  /// [QFailure] is exhaustive over the kinds above so a new one cannot silently land here.
  unknown,
}

/// How the user gets out of a failure.
///
/// **SF-26 — "dead-end screens are prohibited" — is enforced as a type.** Every [QFailure]
/// must carry one of these, so a failure state with no way forward cannot be constructed,
/// let alone rendered. This is the same shape FND-3 used for image classification: the
/// requirement is met by the code not compiling otherwise, rather than by a review
/// noticing.
enum FailureRecovery {
  /// The same operation can safely be tried again — a read, or a write the user
  /// explicitly re-confirms.
  retry,

  /// Retrying will not help; the user must do something else first (reconnect, sign in,
  /// pick a different file).
  alternative,

  /// The app cannot resolve this. FND-4's affordance is already on every screen, so the
  /// forward path exists without this ticket drawing a second one.
  contactSupport,
}

/// A failure, in a form the presentation layer can render without knowing any protocol.
/// The [QFailure] behind whatever [error] is, or `null` if there is none.
///
/// **The one correct way to read a failure from a caught error.** FND-6's `ShellInterceptor`
/// maps every protocol error to a `QFailure` and then puts it in `DioException.error` — Dio
/// requires an exception to reject with, so the typed failure travels *inside* one rather
/// than replacing it. A caller writing `on QFailure catch` therefore never matches, and
/// falls silently through to its generic branch.
///
/// That is not hypothetical: AUTH-3's `HttpRecoveryClient` was written that way, so its
/// throttling branch — the one that distinguishes "we are busy, wait" from "we are broken" —
/// had never once executed. Found at WIR-5 (`WN-071`).
QFailure? failureOf(Object? error) {
  if (error is QFailure) return error;
  if (error is DioException) {
    final Object? inner = error.error;
    if (inner is QFailure) return inner;
  }
  return null;
}

@immutable
class QFailure {
  const QFailure({
    required this.kind,
    required this.recovery,
    required this.supportCode,
    this.fieldErrors = const <String, String>{},
    this.retryAfter,
    this.serverCode,
    this.serverMessage,
  }) : assert(
         supportCode != '',
         'FR-GEN-05 allows a support-referenceable code beneath the message. A blank one '
         'gives the user nothing to quote and support nothing to search.',
       );

  final FailureKind kind;

  /// The way out. Required — see [FailureRecovery].
  final FailureRecovery recovery;

  /// A short, stable, non-identifying code the user can quote to support (FR-GEN-05).
  ///
  /// Deliberately *not* the HTTP status or the provider's error id: those change when the
  /// backend changes, and a support agent who has learned that "E-503" means the upload
  /// service is down should not have to relearn it. Deliberately not PII either — it is
  /// generated from the kind, so it carries nothing about the user or the request.
  final String supportCode;

  /// Field-level messages for [FailureKind.validation], keyed by field name.
  ///
  /// Kept separate from the main message because SF-08 and FR-GEN-05 want the explanation
  /// beside the control that caused it, not in a dialog the user has to memorise and
  /// dismiss before they can act on it.
  final Map<String, String> fieldErrors;

  /// How long the server asked us to wait, when it said so.
  final Duration? retryAfter;

  /// A short machine-readable code the **server** sent, when it sent one.
  ///
  /// Distinct from [supportCode], which is ours and is generated from [kind]. This is the
  /// server's own vocabulary — `mfa_required`, and whatever else the API adds — and exists
  /// so a caller can branch on *why* without parsing English prose.
  ///
  /// **For branching, never for display.** It is not localised and it is not the Copy
  /// Deck's. `QErrorView` renders [kind] and [supportCode]; nothing renders this.
  ///
  /// Only code-shaped values are accepted ([isCodeShaped]) so a provider's message — which
  /// may name a user, an email or a document — can never arrive here by accident. That
  /// filtering happens at the mapper, which is the one place a server body is read.
  ///
  /// Three tickets have needed this and worked around its absence: AUTH-2's four verify
  /// failures distinguishable only by English text (`WN-038`), DEL-1's `isValid` collapse
  /// (`WN-054`), and WIR-5's invalid-versus-expired link (`WN-070`). It is added once here
  /// rather than a fourth time in a feature.
  final String? serverCode;

  /// The server's own sentence, kept **only** for a password-policy refusal (MQA-1 F3).
  ///
  /// Everywhere else the server's prose is deliberately dropped (see [serverCode]: it may
  /// name a user or a document). A `PASSWORD_*` refusal is the exception because its
  /// sentence is the policy itself ("Password must include: at least one symbol ..."), is
  /// built from fixed labels and never from the caller's input, and is the only thing that
  /// tells the user which rule they broke. [FailureMapper] sets it for that code prefix
  /// alone, bounded in length; a screen that renders it owns showing it beside the field.
  final String? serverMessage;

  /// Whether [value] is safe to carry as a [serverCode].
  ///
  /// Snake-case, bounded, no spaces. A message is not a code, and the difference is what
  /// keeps PII out of a field that gets logged.
  ///
  /// **Either case.** This was lower-case only, and Better Auth answers in upper —
  /// `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`, `INVALID_EMAIL_OR_PASSWORD` — so every code it
  /// sent was rejected, and `WN-100` reached for a second, unfiltered field rather than
  /// noticing why this one was empty (`WN-123`). Case was never what kept a message out:
  /// **no spaces, bounded length, and no `@` or `.`** is what does, and an email or a
  /// sentence fails all three whatever its case.
  static bool isCodeShaped(String? value) {
    if (value == null) return false;
    final String trimmed = value.trim();
    return trimmed.isNotEmpty &&
        trimmed.length <= 64 &&
        RegExp(r'^[A-Za-z][A-Za-z0-9_]*$').hasMatch(trimmed);
  }

  /// Whether the app may repeat the request on the user's behalf.
  ///
  /// Distinct from [recovery]: `retry` means *the user* may try again from a button.
  /// This is about the app doing it silently, which NFR-OFF-07 restricts and which
  /// `network_policy.dart` decides per request method.
  bool get isAutomaticallyRetryable =>
      kind == FailureKind.timeout || kind == FailureKind.server;

  /// A vocabulary token for OBS-1, so a retry reports *why* without carrying a message.
  String get analyticsReason => switch (kind) {
    FailureKind.offline => 'network_unavailable',
    FailureKind.timeout => 'request_timeout',
    FailureKind.server => 'server_error',
    FailureKind.unauthorized => 'session_expired',
    FailureKind.forbidden => 'not_permitted',
    FailureKind.emailUnconfirmed => 'email_unconfirmed',
    FailureKind.termsRequired => 'terms_required',
    FailureKind.identityUnverified => 'identity_unverified',
    FailureKind.sessionFeeUnpaid => 'session_fee_unpaid',
    FailureKind.notFound => 'not_found',
    FailureKind.conflict => 'duplicate_or_stale',
    FailureKind.validation => 'invalid_input',
    FailureKind.notReady => 'not_ready_yet',
    FailureKind.unknown => 'unrecognised_failure',
  };

  @override
  String toString() => 'QFailure(${kind.name}, $supportCode)';

  @override
  bool operator ==(Object other) =>
      other is QFailure &&
      other.kind == kind &&
      other.recovery == recovery &&
      other.supportCode == supportCode &&
      mapEquals(other.fieldErrors, fieldErrors) &&
      other.retryAfter == retryAfter;

  @override
  int get hashCode =>
      Object.hash(kind, recovery, supportCode, retryAfter, fieldErrors.length);
}
