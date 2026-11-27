import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';

import 'package:mobile/core/shell/failure.dart';

/// Turns anything the network layer can throw into a [QFailure].
///
/// **The single boundary FR-GEN-05 depends on.** Above this function the app deals in
/// statuses, sockets and provider bodies; below it, nothing does. A screen that wanted to
/// show a raw code would have to reach past the mapper to get one, which is visible in a
/// diff in a way that a forgotten `catch (e) => e.toString()` is not.
class FailureMapper {
  const FailureMapper._();

  /// Support codes. Short, stable, and derived from the *kind* rather than the protocol.
  ///
  /// A backend that changes its status codes must not change what the user quotes to
  /// support. Two letters and two digits: long enough to be unambiguous over a phone line
  /// with a poor connection, short enough to read out.
  static const Map<FailureKind, String> supportCodes = <FailureKind, String>{
    FailureKind.offline: 'QL10',
    FailureKind.timeout: 'QL11',
    FailureKind.server: 'QL20',
    FailureKind.unauthorized: 'QL30',
    FailureKind.forbidden: 'QL31',
    FailureKind.emailUnconfirmed: 'QL32',
    FailureKind.termsRequired: 'QL33',
    FailureKind.identityUnverified: 'QL34',
    FailureKind.sessionFeeUnpaid: 'QL35',
    FailureKind.notFound: 'QL40',
    FailureKind.conflict: 'QL41',
    FailureKind.validation: 'QL42',
    FailureKind.notReady: 'QL43',
    FailureKind.unknown: 'QL90',
  };

  /// The way out of each kind.
  ///
  /// Two of these are worth stating rather than deriving. **Conflict is never `retry`** —
  /// a duplicate submission retried is a second duplicate, which is exactly what
  /// NFR-OFF-07 exists to prevent. **Unauthorized is `alternative`**, not support: the
  /// user has to sign in again, and telling them to phone a human about their own expired
  /// session wastes everybody's time.
  static const Map<FailureKind, FailureRecovery>
  recoveries = <FailureKind, FailureRecovery>{
    FailureKind.offline: FailureRecovery.alternative,
    FailureKind.timeout: FailureRecovery.retry,
    FailureKind.server: FailureRecovery.retry,
    FailureKind.unauthorized: FailureRecovery.alternative,
    FailureKind.forbidden: FailureRecovery.contactSupport,
    // The way out is the app's own code step, which the email interceptor opens, so no
    // screen has to supply an alternative (`QErrorView` asserts one for
    // `alternative`). `contactSupport` is the kind that needs no handler.
    FailureKind.emailUnconfirmed: FailureRecovery.contactSupport,
    // Same reasoning: the terms interceptor opens the acceptance step, so no screen has to
    // supply an alternative.
    FailureKind.termsRequired: FailureRecovery.contactSupport,
    // The acceptance step sends the user to the identity check, so no screen supplies an
    // alternative here either.
    FailureKind.identityUnverified: FailureRecovery.contactSupport,
    // The words say what to pay; no screen has to supply an alternative.
    FailureKind.sessionFeeUnpaid: FailureRecovery.contactSupport,
    FailureKind.notFound: FailureRecovery.alternative,
    FailureKind.conflict: FailureRecovery.alternative,
    FailureKind.validation: FailureRecovery.alternative,
    // Try again shortly — the only thing anyone can do, and the only thing worth
    // offering: nothing has failed, so there is nobody to contact about it.
    FailureKind.notReady: FailureRecovery.retry,
    FailureKind.unknown: FailureRecovery.contactSupport,
  };

  /// Maps [error] to a failure. Never throws, and never returns null.
  ///
  /// An error handler that can itself fail is an error handler that turns a recoverable
  /// problem into a crash, so every path here ends at a [QFailure] — `unknown` included.
  static QFailure map(Object error) {
    if (error is QFailure) return error;
    if (error is DioException) return _fromDio(error);
    if (error is SocketException) return of(FailureKind.offline);
    if (error is HttpException) return of(FailureKind.server);
    return of(FailureKind.unknown);
  }

  /// Builds the canonical failure for [kind].
  static QFailure of(
    FailureKind kind, {
    Duration? retryAfter,
    String? serverCode,
  }) => QFailure(
    kind: kind,
    recovery: recoveries[kind]!,
    supportCode: supportCodes[kind]!,
    retryAfter: retryAfter,
    serverCode: serverCode,
  );

  /// The server's own reason code, if it sent a code-shaped one.
  ///
  /// Reads the field names an API conventionally uses, and accepts a value **only** if it
  /// passes `QFailure.isCodeShaped`. A message like "MFA required for this user's account"
  /// is rejected: it is prose, it may name someone, and it is not something to branch on.
  static String? readServerCode(Object? rawBody) {
    final Object? body = _decodedBody(rawBody);
    if (body is! Map<String, Object?>) return null;
    // **The oRPC envelope first** (`SET-2`): `{code, message, data}`, where `code` is the
    // transport's word for the status — `UNAUTHORIZED` — and a route's own reason, when it
    // sends one, sits in `data.code`. Read ahead of the flat loop so the reason wins over
    // the status word: a 401 meaning "the platform context is missing" is not a 401
    // meaning "your session is dead", and the app ends the session for one of them.
    final Object? orpcData = body['data'];
    if (orpcData is Map<String, Object?>) {
      final Object? orpcCode = orpcData['code'];
      if (orpcCode is String && QFailure.isCodeShaped(orpcCode)) {
        return orpcCode.trim();
      }
    }
    for (final String key in <String>['code', 'errorCode', 'error']) {
      final Object? value = body[key];
      if (value is String && QFailure.isCodeShaped(value)) return value.trim();
    }
    // The Nest envelope (`QA-AUTH-2` F2): `{success, error: {code, message, details}}`.
    // Better Auth answers flat, which the loop above reads; every Nest route nests, and
    // until this branch existed no server code from one ever reached the app. The reason
    // code, when a route sends one, sits at `error.details.code` (the exception filter's
    // own convention, and the one key it keeps in production); `error.code` is only the
    // exception class name, read last so a real reason always wins.
    final Object? nested = body['error'];
    if (nested is! Map<String, Object?>) return null;
    final Object? details = nested['details'];
    final Object? reason = details is Map<String, Object?>
        ? details['code']
        : null;
    if (reason is String && QFailure.isCodeShaped(reason)) return reason.trim();
    final Object? className = nested['code'];
    if (className is String && QFailure.isCodeShaped(className)) {
      return className.trim();
    }
    return null;
  }

  /// The words `EmailVerifiedGuard` throws with (`email-verified.guard.ts`).
  static const String emailVerificationRequiredMessage =
      'Email verification required';

  /// Whether a 403 body is the guard's "Email verification required" (PAL-111).
  ///
  /// **The message, not a code, because the server sends no code.** The guard throws a bare
  /// `ForbiddenException("Email verification required")`, so the only thing that tells it
  /// from a permission refusal is its sentence, and [readServerCode] rightly refuses a
  /// sentence. The text is compared and never displayed: the user sees the app's own copy
  /// for [FailureKind.emailUnconfirmed] (FR-GEN-05). Read at the nested Nest envelope's
  /// `error.message` and at the flat `message` Nest and Better Auth use.
  static bool isEmailUnconfirmedBody(Object? rawBody) =>
      _messageIs(rawBody, emailVerificationRequiredMessage);

  /// The words `PlatformEntryGuard` throws with (`platform-entry.guard.ts`).
  // l10n-exempt-start: a server sentence compared against and never shown (FR-GEN-05)
  static const String termsRequiredMessage = 'Terms acceptance required';
  // l10n-exempt-end

  /// Whether a 403 body is the guard's "Terms acceptance required" (SHIP-13).
  ///
  /// Compared by sentence for the reason [isEmailUnconfirmedBody] gives: the guard throws a
  /// bare `ForbiddenException`, so there is no code to read. Never displayed.
  static bool isTermsRequiredBody(Object? rawBody) =>
      _messageIs(rawBody, termsRequiredMessage);

  /// The sentence `acceptTerms` is refused with until identity is verified
  /// (`assert-profile-kyc-verified.ts`, platform entry).
  // l10n-exempt-start: a server sentence compared against and never shown (FR-GEN-05)
  static const String platformEntryIdentityMessage =
      'Complete identity verification before entering the platform.';
  // l10n-exempt-end

  /// Whether a 403 body is the platform-entry identity refusal (SHIP-13).
  ///
  /// `POST /profile/me/accept-terms` answers it before it records anything, so the app sends
  /// the user to identity verification and back rather than showing a refusal
  /// ([FailureKind.identityUnverified]).
  static bool isPlatformEntryIdentityBody(Object? rawBody) =>
      _messageIs(rawBody, platformEntryIdentityMessage);

  /// The sentences `meeting-payment-gates.ts` refuses a notarized document with while the
  /// session fee, or the extra meeting time, is unpaid (FLOW-4).
  // l10n-exempt-start: server sentences compared against and never shown (FR-GEN-05)
  static const List<String> sessionFeeUnpaidMessages = <String>[
    'Pay the extra meeting time on your session fee before viewing or downloading notarized documents',
    'Complete session fee payment before viewing or downloading notarized documents',
  ];
  // l10n-exempt-end

  /// Whether a 403 body is one of the session-fee gates (FLOW-4 AC 4). Compared by
  /// sentence, as [isTermsRequiredBody]: the gate throws without a code. Never displayed.
  static bool isSessionFeeUnpaidBody(Object? rawBody) =>
      sessionFeeUnpaidMessages.any((String m) => _messageIs(rawBody, m));

  /// Whether [rawBody] carries exactly [expected] as its message, in either of the two
  /// places the server puts one: the nested Nest envelope's `error.message` and the flat
  /// `message` Nest and Better Auth use. Case and surrounding space are ignored.
  static bool _messageIs(Object? rawBody, String expected) {
    final Object? body = _decodedBody(rawBody);
    if (body is! Map) return false;
    final Object? nested = body['error'];
    final List<Object?> candidates = <Object?>[
      body['message'],
      if (nested is Map) nested['message'],
      if (nested is String) nested,
    ];
    return candidates.any(
      (Object? m) =>
          m is String && m.trim().toLowerCase() == expected.toLowerCase(),
    );
  }

  /// The code prefix Better Auth and the password policy answer a refused password with.
  static const String passwordCodePrefix = 'PASSWORD_';

  /// The longest server sentence kept (MQA-1 F3). The policy's own sentence is under 150.
  static const int _maxPolicyMessageLength = 200;

  /// The server's sentence for a refused password, or `null` for any other failure.
  ///
  /// **Only when the code starts with [passwordCodePrefix].** The mapper drops every other
  /// server sentence so a provider message naming a user cannot travel (FR-GEN-05); the
  /// password-policy sentence is built from fixed rule labels, never from input, and is the
  /// one thing that says which rule failed. Read from the flat `message` Better Auth sends
  /// and from the nested Nest envelope's `error.message`, trimmed and bounded.
  static String? _passwordPolicyMessage(String? code, Object? rawBody) {
    if (code == null || !code.toUpperCase().startsWith(passwordCodePrefix)) {
      return null;
    }
    final Object? body = _decodedBody(rawBody);
    if (body is! Map) return null;
    final Object? nested = body['error'];
    for (final Object? candidate in <Object?>[
      body['message'],
      if (nested is Map) nested['message'],
    ]) {
      if (candidate is! String) continue;
      final String text = candidate.trim();
      if (text.isNotEmpty && text.length <= _maxPolicyMessageLength) {
        return text;
      }
    }
    return null;
  }

  /// The body as structure, when it is JSON that arrived in another container (`WN-232`).
  ///
  /// A request made with `ResponseType.bytes` — the notarised-PDF fetch — gets its *error*
  /// body as bytes too, so the refusal's code reached here as a `List<int>` and read as
  /// "no code": the one refusal with a remedy rendered as a generic no-access. Decoded,
  /// bounded, and swallowed on failure — a body that is not JSON is simply a body with no
  /// code in it, which is already the answer for every other unrecognised shape.
  static Object? _decodedBody(Object? body) {
    if (body is Map<String, Object?>) return body;
    try {
      if (body is List<int> && body.isNotEmpty && body.length <= 4096) {
        return jsonDecode(utf8.decode(body));
      }
      if (body is String && body.isNotEmpty && body.length <= 4096) {
        return jsonDecode(body);
      }
    } on Object {
      // Not JSON. The status already carries the failure; there is no code to add.
    }
    return null;
  }

  static QFailure _fromDio(DioException error) {
    switch (error.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.transformTimeout:
        return of(FailureKind.timeout);
      case DioExceptionType.connectionError:
        return of(FailureKind.offline);
      case DioExceptionType.cancel:
        // A cancellation is the user's own doing, not a fault. It is still typed, so a
        // caller cannot mistake it for success, but it points at the ordinary way out.
        return of(FailureKind.unknown);
      case DioExceptionType.badCertificate:
        // SEC-01: TLS 1.2+ only, no cleartext. A certificate the device refuses is not
        // something to retry past — the whole point is that we stop.
        return of(FailureKind.forbidden);
      case DioExceptionType.badResponse:
      case DioExceptionType.unknown:
        break;
    }

    final Response<dynamic>? response = error.response;
    if (response == null) {
      return of(
        error.error is SocketException
            ? FailureKind.offline
            : FailureKind.unknown,
      );
    }
    return fromStatus(
      response.statusCode,
      body: response.data,
      headers: response.headers,
    );
  }

  /// Maps an HTTP status to a failure, reading the contract error body when there is one.
  static QFailure fromStatus(int? status, {Object? body, Headers? headers}) {
    final Duration? retryAfter = _retryAfter(headers);
    if (status == null) return of(FailureKind.unknown);

    // The server's own reason, when it sent a code-shaped one. Read **here**, because this
    // is the single place a response body is inspected (FR-GEN-05), and filtered to
    // code-shaped values so a provider message naming a user can never travel in it.
    final String? code = readServerCode(body);

    if (status == 401) return of(FailureKind.unauthorized, serverCode: code);
    if (status == 403) {
      if (isEmailUnconfirmedBody(body)) {
        return of(FailureKind.emailUnconfirmed, serverCode: code);
      }
      if (isTermsRequiredBody(body)) {
        return of(FailureKind.termsRequired, serverCode: code);
      }
      if (isPlatformEntryIdentityBody(body)) {
        return of(FailureKind.identityUnverified, serverCode: code);
      }
      if (isSessionFeeUnpaidBody(body)) {
        return of(FailureKind.sessionFeeUnpaid, serverCode: code);
      }
      return of(FailureKind.forbidden, serverCode: code);
    }
    if (status == 404) return of(FailureKind.notFound);
    if (status == 409) return of(FailureKind.conflict);
    if (status == 422 || status == 400) {
      return QFailure(
        kind: FailureKind.validation,
        recovery: recoveries[FailureKind.validation]!,
        supportCode: supportCodes[FailureKind.validation]!,
        fieldErrors: readFieldErrors(body),
        // `WN-100`'s duplicate detection: a 422 is both "already registered" and "that
        // address is malformed", and only the code tells them apart.
        serverCode: code,
        serverMessage: _passwordPolicyMessage(code, body),
      );
    }
    if (status == 429) {
      return of(FailureKind.server, retryAfter: retryAfter, serverCode: code);
    }
    if (status >= 500) {
      return of(FailureKind.server, retryAfter: retryAfter, serverCode: code);
    }
    // **`425 Too Early` is a wait.** The archive answers it while DocOnChain is still
    // publishing a seal, and it fell through to `unknown` below — so a freshly notarised
    // document reported "we're not sure what went wrong" the moment someone opened it.
    if (status == 425) return of(FailureKind.notReady, serverCode: code);
    if (status >= 400) return of(FailureKind.unknown);
    return of(FailureKind.unknown);
  }

  /// Reason tokens the app knows how to render. Anything else becomes [genericReason].
  static const Set<String> knownReasons = <String>{
    'required',
    'invalid',
    'too_short',
    'too_long',
    'already_taken',
    'not_matching',
  };

  static const String genericReason = 'invalid';

  /// Reads *which fields* failed and *why*, as tokens — never as sentences.
  ///
  /// **The server names the field and the reason; the catalogue supplies the words.** A
  /// server-supplied message rendered beside an input would be untranslated (NFR-LOC-01),
  /// unreviewed by the Copy Deck (DES-31), and is exactly the "provider message" FR-GEN-05
  /// forbids reaching the user. So a reason the app does not recognise degrades to
  /// [genericReason] rather than being passed through — the unrecognised shape is
  /// precisely when a raw string would otherwise slip out.
  static Map<String, String> readFieldErrors(Object? body) {
    if (body is! Map) return const <String, String>{};
    final Object? details =
        body['details'] ?? body['errors'] ?? body['fieldErrors'];
    if (details is! Map) return const <String, String>{};

    final Map<String, String> result = <String, String>{};
    details.forEach((Object? key, Object? value) {
      if (key is! String || key.isEmpty) return;
      final String reason = value is String ? value.trim().toLowerCase() : '';
      result[key] = knownReasons.contains(reason) ? reason : genericReason;
    });
    return result;
  }

  /// How long the server asked us to wait, under **either** spelling.
  ///
  /// **Better Auth sends `x-retry-after`, and no `Retry-After` at all** (`QA-AUTH-1`).
  /// Verified against the running backend: `/sign-in/email` rate-limits on the fourth
  /// attempt in a window and answers `429` with `x-retry-after: 10`. Reading only the RFC
  /// name left [QFailure.retryAfter] null on every throttle the app can actually be sent —
  /// and that field is the *only* thing separating "we are busy" from "we are broken", so
  /// a rate-limited sign-in rendered FND-6's outage copy and its support code, telling the
  /// user something had broken on our side and inviting a retry that would fail again.
  /// `recovery_client.dart` made the same test, and `NetworkPolicy` fell back to its own
  /// backoff rather than the delay the server had named.
  ///
  /// The RFC name is read first, so a server that later grows a standard header is
  /// believed over the vendor one.
  static Duration? _retryAfter(Headers? headers) {
    final String? raw =
        headers?.value('retry-after') ?? headers?.value('x-retry-after');
    if (raw == null) return null;
    final int? seconds = int.tryParse(raw.trim());
    if (seconds == null || seconds < 0) return null;
    return Duration(seconds: seconds);
  }
}
