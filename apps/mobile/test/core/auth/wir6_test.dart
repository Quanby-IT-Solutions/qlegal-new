import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// Replies with a stated body, status and headers, recording what was sent.
class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{}', this.status = 200, this.token, this.signInBody});
  final String body;
  final int status;
  final String? token;

  /// The sign-in response, when it differs from [body] — which it does on the real server:
  /// sign-in carries a token and no session, `get-session` carries the expiry (`WN-110`).
  ///
  /// Applied to **every** `/sign-in/*` route, not just `/sign-in/email`. Narrowing it to one
  /// route let `/sign-in/social` be answered with a body carrying an expiry no real server
  /// sends, so the Google path could be tested green while failing on every device — which
  /// is `WN-110`'s own lesson, repeated one route along (`WN-168`).
  final String? signInBody;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    final String payload =
        signInBody != null && options.path.contains('/sign-in/')
        ? signInBody!
        : body;
    return ResponseBody.fromString(
      payload,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        if (token != null) HttpAuthClient.tokenHeader: <String>[token!],
      },
    );
  }
}

/// WIR-6 — FR-AU-01..05, SEC-02, INT-02.
void main() {
  const String issued = 'sess_tok_abcdef123456';

  /// What `GET /auth/get-session` answers — the shape that carries an expiry.
  final String okBody =
      '{"user":{"id":"user-1"},"session":{"expiresAt":"2026-09-30T00:00:00Z"}}';

  /// What `POST /auth/sign-in/email` **actually** answers: a token and a user, and no
  /// session at all.
  ///
  /// This used to be `okBody` too, and that is why `WIR6-T01` passed for months while
  /// sign-in could not produce a session: the fake server was more generous than the real
  /// one, so `_expiry` never had to face a body without an expiry (`WN-110`). Transcribed
  /// from the running backend.
  final String signInBody =
      '{"redirect":false,"token":"issued-token","user":{"id":"user-1"}}';

  /// A sign-in answer carrying **no credential in any form** — no `set-auth-token`, no
  /// `set-cookie`, and no `token` in the body.
  ///
  /// `WN-301` made the body `token` a fallback, because the deployed backend sends no
  /// header and the app must still sign in. That is a narrower guard than "no header
  /// means refuse", so the refusal is asserted against a body that genuinely offers
  /// nothing rather than one that merely withholds the header.
  final String credentiallessSignInBody =
      '{"redirect":false,"user":{"id":"user-1"}}';

  HttpAuthClient clientWith(_Adapter a) =>
      HttpAuthClient(Dio()..httpClientAdapter = a);

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — a token is issued and is the thing the vault stores.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR6-T01 — FR-AU-01: sign-in issues a session', () {
    test('the token comes from the header the bearer plugin sets', () async {
      // From the **header**, not the body: a client reading the body would pass in tests
      // and silently fail against the real server.
      // Two calls, not one: sign-in issues a token and `get-session` is where the expiry
      // lives (`WN-110`). FR-AU-04 and SF-23 warn before a session ends, and a warning
      // timed from a guessed expiry is worse than none.
      final _Adapter a = _Adapter(
        body: okBody,
        signInBody: signInBody,
        token: issued,
      );
      final Session s = await clientWith(
        a,
      ).issue(email: 'maria@example.ph', password: 'secret');
      expect(s.accessToken, issued);
      expect(HttpAuthClient.tokenHeader, 'set-auth-token');
      expect(a.sent.first.path, ApiConstants.signIn);
      expect(a.sent.last.path, ApiConstants.getSession);
    });

    test('a signed set-auth-token is stored and resent as issued', () async {
      // requireSignature: true means the header is `token.signature`. The client must
      // keep and resend that exact value — trimming at the first dot would 401.
      const String signed = 'sess_rawToken.hmacSignature';
      final _Adapter a = _Adapter(
        body: okBody,
        signInBody: signInBody,
        token: signed,
      );
      final Session s = await clientWith(
        a,
      ).issue(email: 'maria@example.ph', password: 'secret');
      expect(s.accessToken, signed);
      expect(a.sent.last.path, ApiConstants.getSession);
      expect(a.sent.last.headers['Authorization'], 'Bearer $signed');
    });

    test('a 2xx with no credential at all is not a session', () async {
      // Reporting it as one leaves the app believing it is signed in and every subsequent
      // request failing with no explanation.
      await expectLater(
        clientWith(
          _Adapter(body: okBody, signInBody: credentiallessSignInBody),
        ).issue(email: 'maria@example.ph', password: 'secret'),
        throwsA(isA<Object>()),
      );
    });

    test('the body token carries the session when no header does', () async {
      // `WN-301`. The deployed backend answers sign-in with `{redirect, token, user}` and
      // no `set-auth-token`; refusing that is what put `QL20` on the sign-in form.
      final _Adapter adapter = _Adapter(body: okBody, signInBody: signInBody);

      final Session s = await clientWith(
        adapter,
      ).issue(email: 'maria@example.ph', password: 'secret');

      expect(s.accessToken, 'issued-token');
      expect(
        adapter.sent.last.headers['Authorization'],
        'Bearer issued-token',
        reason: 'get-session must be asked with the credential just issued',
      );
    });

    test('the expiry is the server\'s, never invented', () async {
      final Session s = await clientWith(
        _Adapter(body: okBody, token: issued),
      ).issue(email: 'maria@example.ph', password: 'secret');
      expect(s.expiresAt, DateTime.utc(2026, 9, 30));

      // FR-AU-04 and SF-23 warn *before* expiry. A guessed expiry makes that warning
      // arrive at the wrong time — early is a nuisance, late is a user losing work.
      await expectLater(
        clientWith(
          _Adapter(body: '{"user":{"id":"u"}}', token: issued),
        ).issue(email: 'a@example.ph', password: 'p'),
        throwsA(isA<Object>()),
      );
    });

    test('the account reference is the opaque id, never the email', () async {
      // `Session` carries no email by AUTH-1's design (`WN-048`); widening it would put a
      // name in the token store.
      final Session s = await clientWith(
        _Adapter(
          body:
              '{"user":{"id":"user-1","email":"maria@example.ph"},'
              '"session":{"expiresAt":"2026-09-30T00:00:00Z"}}',
          token: issued,
        ),
      ).issue(email: 'maria@example.ph', password: 'secret');
      expect(s.accountReference, 'user-1');
      expect(s.accountReference, isNot(contains('@')));
    });

    test('the password is a parameter, never a field', () async {
      // FR-AU-08 forbids raw credentials on the device, and "keep it so we can
      // re-authenticate silently" is exactly the substitute Sec. 3.5 prohibits. Proven by
      // what is *sent*: the password appears in the sign-in body and nowhere afterwards.
      final _Adapter a = _Adapter(body: okBody, token: issued);
      final HttpAuthClient client = clientWith(a);
      await client.issue(email: 'maria@example.ph', password: 'secret');
      await client.revoke(issued);

      expect(a.sent.first.data.toString(), contains('secret'));
      expect(
        a.sent.last.data.toString(),
        isNot(contains('secret')),
        reason: 'a credential the client kept would resurface on a later call',
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — revoke reaches the server, and is allowed to fail loudly.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR6-T02 — FR-AU-05: sign-out revokes server-side', () {
    test('the token is presented as a bearer credential', () async {
      final _Adapter a = _Adapter();
      await clientWith(a).revoke(issued);
      expect(a.sent.single.path, ApiConstants.signOut);
      expect(a.sent.single.headers['Authorization'], 'Bearer $issued');
    });

    test('a failed revoke throws rather than passing silently', () async {
      // Clearing only the device leaves a live token on the server. A session the user
      // believes is closed and is not is worse than an error message — `SignOutPurge`
      // catches this, clears everything else anyway, and reports afterwards.
      await expectLater(
        clientWith(_Adapter(status: 500)).revoke(issued),
        throwsA(isA<Object>()),
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 4 — a 401 and an MFA 403 are told apart.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR6-T03 — WN-038: sign in again is not the same as verify your code', () {
    test('the mapper carries the server\'s own code', () {
      final QFailure mfa = FailureMapper.fromStatus(
        403,
        body: <String, Object?>{'code': 'mfa_required'},
      );
      expect(mfa.kind, FailureKind.forbidden);
      expect(mfa.serverCode, 'mfa_required');
      expect(isMfaRequired(mfa), isTrue);
    });

    test('an ordinary 403 is not an MFA prompt', () {
      expect(isMfaRequired(FailureMapper.fromStatus(403)), isFalse);
      expect(
        isMfaRequired(
          FailureMapper.fromStatus(
            403,
            body: <String, Object?>{'code': 'forbidden'},
          ),
        ),
        isFalse,
      );
    });

    test('a 401 is never an MFA prompt — it means sign in again', () {
      final QFailure unauthorized = FailureMapper.fromStatus(401);
      expect(unauthorized.kind, FailureKind.unauthorized);
      expect(isMfaRequired(unauthorized), isFalse);
    });

    test('prose never reaches serverCode, only code-shaped tokens', () {
      // A provider message may name a user, an email or a document. `isCodeShaped` is what
      // keeps that out of a field that gets logged.
      // `'Forbidden'` is deliberately **not** here. A single capitalised word is
      // shape-identical to a code and carries nothing about anyone, so no filter can tell
      // the two apart and none needs to: what this guards is a *message*, and a message has
      // spaces, an address, or a length. Pretending otherwise cost the real codes (`WN-123`).
      for (final String prose in <String>[
        'MFA required for maria@example.ph',
        'mfa required',
        'User already exists. Use another email.',
        'maria@example.ph',
        '',
      ]) {
        expect(QFailure.isCodeShaped(prose), isFalse, reason: prose);
        expect(
          FailureMapper.fromStatus(
            403,
            body: <String, Object?>{'code': prose},
          ).serverCode,
          isNull,
          reason: prose,
        );
      }
      expect(QFailure.isCodeShaped('mfa_required'), isTrue);
      expect(QFailure.isCodeShaped('a' * 65), isFalse);

      // Upper case is a code, not prose. It sat in the list above, which is why every code
      // the real backend sent was discarded (`WN-123`). An email still fails, which is the
      // property this filter exists for.
      expect(QFailure.isCodeShaped('MFA_REQUIRED'), isTrue);
      expect(
        QFailure.isCodeShaped('USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'),
        isTrue,
      );
      expect(QFailure.isCodeShaped('maria@example.ph'), isFalse);
      expect(QFailure.isCodeShaped('Maria Dela Cruz'), isFalse);
      expect(
        isMfaRequired(
          FailureMapper.fromStatus(
            403,
            body: <String, Object?>{'code': 'MFA_REQUIRED'},
          ),
        ),
        isTrue,
        reason:
            'the backend answers in upper case; the predicate must still match',
      );
    });

    test('the code is read through the wrapper the shell actually throws', () {
      // The shell puts the failure inside a DioException (`WN-071`), so the predicate must
      // unwrap — a typed catch would never see it.
      final QFailure inner = FailureMapper.fromStatus(
        403,
        body: <String, Object?>{'code': 'mfa_required'},
      );
      expect(
        isMfaRequired(
          DioException(requestOptions: RequestOptions(), error: inner),
        ),
        isTrue,
      );
      expect(isMfaRequired(StateError('boom')), isFalse);
      expect(isMfaRequired(null), isFalse);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — refresh presents the token and takes the new one.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR6-T04 — FR-AU-04: refresh', () {
    test(
      'refresh presents the token and adopts the one it is given back',
      () async {
        const String rotated = 'sess_tok_rotated_98765';
        final _Adapter a = _Adapter(body: okBody, token: rotated);
        final Session s = await clientWith(a).refresh(issued);
        expect(a.sent.single.headers['Authorization'], 'Bearer $issued');
        expect(s.accessToken, rotated);
      },
    );

    test('a refresh that returns no new token keeps the presented one', () async {
      // Better Auth does not always rotate. Treating "no new token" as a failure would sign
      // out a user whose session is perfectly valid.
      final Session s = await clientWith(
        _Adapter(body: okBody),
      ).refresh(issued);
      expect(s.accessToken, issued);
    });

    test('email verification is exchangeable for a session (ONB-6)', () async {
      final _Adapter a = _Adapter(body: okBody, token: issued);
      final Session s = await clientWith(
        a,
      ).exchangeEmailVerification('verify-tok');
      expect(a.sent.single.headers['Authorization'], 'Bearer verify-tok');
      expect(s.accessToken, issued);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // WIR-26 — the Google exchange answers in the same shape, and had the same defect.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR26-T05 — the Google exchange issues a session', () {
    test('a token in the header becomes a session with the server\'s expiry', () async {
      // The defect this pins: `/sign-in/social` answers `{redirect, token, user}` with no
      // `session.expiresAt`, and handing that body to `_expiry` threw `FailureKind.server`
      // on a sign-in that had entirely succeeded — reported to the user as a server fault,
      // and leaving nothing in the server's log, because nothing had failed there
      // (`WN-168`).
      final _Adapter a = _Adapter(
        body: okBody,
        signInBody: signInBody,
        token: issued,
      );
      final Session s = await clientWith(
        a,
      ).exchangeGoogleIdToken('google-id-token');
      expect(s.accessToken, issued);
      expect(
        s.expiresAt,
        DateTime.utc(2026, 9, 30),
        reason:
            'the expiry is the server\'s, fetched from get-session, never invented',
      );
      expect(a.sent.first.path, ApiConstants.signInSocial);
      expect(
        a.sent.last.path,
        ApiConstants.getSession,
        reason:
            'two calls, exactly as sign-in makes: the exchange issues a token and '
            'get-session is the only place the expiry exists',
      );
    });

    test('a 2xx with no credential at all is not a session', () async {
      await expectLater(
        clientWith(
          _Adapter(body: okBody, signInBody: credentiallessSignInBody),
        ).exchangeGoogleIdToken('google-id-token'),
        throwsA(isA<QFailure>()),
      );
    });
  });
}
