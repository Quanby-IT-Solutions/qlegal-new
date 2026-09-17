import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/features/request/data/booking_invite.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_screen.dart';

import '../../support/snapshot_harness.dart';

/// Replies with a stated status. Statuses are converted to `QFailure` by the interceptor
/// below, which is the production path: FND-6's shell is the one place a protocol error is
/// mapped, and a test that threw `DioException` straight at the client would exercise a
/// path that cannot happen in the app.
class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{}', this.status = 200});
  final String body;
  final int status;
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
    if (status >= 400) {
      throw DioException(
        requestOptions: options,
        response: Response<Object?>(
          requestOptions: options,
          statusCode: status,
        ),
        type: DioExceptionType.badResponse,
      );
    }
    return ResponseBody.fromString(
      body,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// WIR-5 — FR-REQ-03, FR-NAV-05.
void main() {
  const String token = 'abcdefghijklmnopqrstuvwx';
  const String okBody =
      '{"enpId":"enp-1","firstName":"Maria","lastName":"Reyes",'
      '"city":"Quezon City","province":"Metro Manila","email":"m@example.ph"}';

  HttpBookingInviteClient clientWith(_Adapter a) => HttpBookingInviteClient(
    Dio()
      ..httpClientAdapter = a
      // The mapping the app's `ShellInterceptor` performs, in miniature: a status becomes
      // the `QFailure` the client is written against.
      ..interceptors.add(
        InterceptorsWrapper(
          onResponse: (Response<Object?> r, ResponseInterceptorHandler h) {
            final int code = r.statusCode ?? 0;
            if (code >= 400) {
              h.reject(
                DioException(
                  requestOptions: r.requestOptions,
                  error: FailureMapper.fromStatus(code),
                ),
              );
              return;
            }
            h.next(r);
          },
          onError: (DioException e, ErrorInterceptorHandler h) {
            final Object? mapped = e.error;
            h.reject(
              mapped is QFailure
                  ? e
                  : DioException(
                      requestOptions: e.requestOptions,
                      error: FailureMapper.map(e),
                    ),
            );
          },
        ),
      ),
  );

  Widget screen(ResolvedBookingInvite invite, {bool resolving = false}) =>
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          key: ValueKey<String>('${invite.outcome}-$resolving'),
          body: BookingInviteScreen(
            invite: invite,
            isResolving: resolving,
            onContinue: (ResolvedBookingInvite _) {},
            onFindNotary: () {},
            onRetry: () {},
          ),
        ),
      );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — a valid link resolves to its notary.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR5-T01 — FR-REQ-03: the link names a notary', () {
    test('the route is the anonymous one with an optional session', () {
      expect(
        HttpBookingInviteClient.endpoint,
        endsWith('/appointments/booking-invite/resolve'),
      );
      expect(HttpBookingInviteClient.endpoint, startsWith('http'));
    });

    test(
      'a valid token resolves, and the token is sent as a query parameter',
      () async {
        final _Adapter a = _Adapter(body: okBody);
        final ResolvedBookingInvite r = await clientWith(a).resolve(token);
        expect(r.isReady, isTrue);
        expect(r.fullName, 'Maria Reyes');
        expect(r.place, 'Quezon City, Metro Manila');
        expect(a.sent.single.queryParameters['token'], token);
      },
    );

    test('a response with no enpId is not ready, whatever else it holds', () {
      // A screen offering to book with nobody is worse than one saying the link is dead.
      final ResolvedBookingInvite r = ResolvedBookingInvite.fromJson(
        <String, Object?>{'firstName': 'Maria', 'lastName': 'Reyes'},
      );
      expect(r.isReady, isFalse);
      expect(r.outcome, BookingInviteOutcome.notFoundOrExpired);
    });

    testWidgets('the screen names who shared the link and where they practise', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          const ResolvedBookingInvite(
            outcome: BookingInviteOutcome.ready,
            enpId: 'enp-1',
            firstName: 'Maria',
            lastName: 'Reyes',
            city: 'Quezon City',
            province: 'Metro Manila',
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(BookingInviteScreen)),
      );
      expect(find.text(l10n.bookInviteTitle), findsOneWidget);
      // The reference gives the notary a card of their own: the name and the place are
      // set apart rather than folded into one sentence, so the card still has to carry
      // both — and the spoken label keeps them together for anyone who cannot see it.
      expect(find.text('Maria Reyes'), findsOneWidget);
      expect(find.text('Quezon City, Metro Manila'), findsOneWidget);
      expect(
        find.bySemanticsLabel(RegExp('Maria Reyes. Quezon City, Metro Manila')),
        findsOneWidget,
      );
      expect(find.text(l10n.bookInviteContinue), findsOneWidget);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — a dead link says so and offers a way forward.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR5-T02 — SF-26: a dead link is never a dead end', () {
    test('404 is the only status that is a verdict on the link', () async {
      expect(
        (await clientWith(_Adapter(status: 404)).resolve(token)).outcome,
        BookingInviteOutcome.notFoundOrExpired,
      );
      // Everything else is our problem. Reporting a 500 as a dead link tells a user their
      // perfectly good link is broken.
      for (final int status in <int>[500, 503, 429]) {
        expect(
          (await clientWith(_Adapter(status: status)).resolve(token)).outcome,
          BookingInviteOutcome.couldNotCheck,
          reason: '$status is ours, not the link\'s',
        );
      }
    });

    test('an obviously malformed token never becomes a request', () async {
      final _Adapter a = _Adapter(body: okBody);
      final ResolvedBookingInvite r = await clientWith(a).resolve('short');
      expect(r.outcome, BookingInviteOutcome.notFoundOrExpired);
      // …and never becomes a rate-limit strike either.
      expect(a.sent, isEmpty);
      expect(HttpBookingInviteClient.minimumTokenLength, 16);
    });

    testWidgets(
      'the copy states both possibilities, because the server cannot say which',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          screen(
            const ResolvedBookingInvite(
              outcome: BookingInviteOutcome.notFoundOrExpired,
            ),
          ),
        );
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(BookingInviteScreen)),
        );
        expect(find.text(l10n.bookInviteExpiredTitle), findsOneWidget);
        // The server returns one `NOT_FOUND` for "unknown" and "expired" alike, so the copy
        // covers both rather than guessing (`WN-070`).
        expect(l10n.bookInviteExpiredBody.toLowerCase(), contains('run out'));
        expect(
          l10n.bookInviteExpiredBody.toLowerCase(),
          contains('never have been right'),
        );
        // Two ways forward, and no retry — retrying a link the registry rejected produces
        // the same answer more slowly.
        expect(find.text(l10n.bookInviteFindNotary), findsOneWidget);
        expect(find.text(l10n.commonContinue), findsNothing);
      },
    );

    testWidgets('"could not check" is distinct, and offers a retry', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          const ResolvedBookingInvite(
            outcome: BookingInviteOutcome.couldNotCheck,
          ),
        ),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(BookingInviteScreen)),
      );
      expect(find.text(l10n.bookInviteCheckingTitle), findsOneWidget);
      // Denies the wrong conclusion explicitly, the same shape as DEL-1's verifier.
      expect(
        l10n.bookInviteCheckingBody.toLowerCase(),
        contains("doesn't mean the link is wrong"),
      );
      // The reference names the action for what it does rather than "Continue".
      expect(find.text(l10n.shellRetryAction), findsOneWidget);
      expect(find.text(l10n.bookInviteFindNotary), findsOneWidget);
      // SF-26 again, and the sentence that stops a second tap booking twice.
      expect(
        find.textContaining('No action has been taken on your behalf'),
        findsOneWidget,
      );
    });

    test(
      'the shipped fallback reports could-not-check, never a verdict',
      () async {
        // With no client wired, "we could not check" is the honest answer;
        // `notFoundOrExpired` would be a verdict nobody reached.
        expect(
          (await const UnavailableBookingInviteClient().resolve(token)).outcome,
          BookingInviteOutcome.couldNotCheck,
        );
      },
    );
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // The defect WIR-5 uncovered in shipped code.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR5-T06 — a typed catch never sees the shell\'s failure (WN-071)', () {
    test('the shell delivers a DioException wrapping the QFailure', () {
      // This is why `on QFailure catch` never fires. Asserting the shape, so the day the
      // shell starts throwing bare failures this test says so rather than silently
      // reversing the reasoning behind `failureOf`.
      final QFailure inner = FailureMapper.of(FailureKind.notFound);
      final DioException wrapped = DioException(
        requestOptions: RequestOptions(),
        error: inner,
      );
      expect(wrapped is QFailure, isFalse);
      expect(failureOf(wrapped), same(inner));
    });

    test('failureOf reads a bare failure too, and refuses anything else', () {
      final QFailure bare = FailureMapper.of(FailureKind.offline);
      expect(failureOf(bare), same(bare));
      expect(failureOf(StateError('boom')), isNull);
      expect(failureOf(null), isNull);
      expect(
        failureOf(
          DioException(requestOptions: RequestOptions(), error: 'text'),
        ),
        isNull,
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 — a link from the network is treated as untrusted input.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR5-T03 — only the two shapes a notary can share', () {
    test('the app\'s own link shapes parse; nothing else does', () {
      expect(BookingInviteLink.tokenOf('https://qlegal.ph/book/$token'), token);
      expect(BookingInviteLink.tokenOf('qlegal://book/$token'), token);
      // A token taken from an arbitrary URL is a token an attacker chose the surrounding
      // page for.
      for (final String hostile in <String>[
        'https://evil.example.com/book/$token',
        'https://qlegal.ph.evil.com/book/$token',
        'https://qlegal.ph/invite/$token',
        'javascript:alert(1)',
        '',
      ]) {
        expect(BookingInviteLink.tokenOf(hostile), isNull, reason: hostile);
      }
      expect(BookingInviteLink.tokenOf(null), isNull);
    });

    test('a query string is stripped from the token', () {
      expect(
        BookingInviteLink.tokenOf('https://qlegal.ph/book/$token?utm=x'),
        token,
      );
    });

    test('this is NOT INV-1\'s signer invitation (WN-048)', () {
      // Similar names, opposite directions: INV-1 resolves a link asking someone to *sign
      // a document*; this resolves a link asking someone to *book a notary*. Sharing a
      // type would be the first step to sharing a screen.
      expect(
        InvitationLink.tokenOf(Uri.parse('https://qlegal.ph/book/\$token')),
        isNull,
      );
      expect(
        BookingInviteLink.tokenOf('https://qlegal.ph/invite/$token'),
        isNull,
      );
      // And the outcome vocabularies are deliberately different.
      expect(BookingInviteOutcome.values, hasLength(3));
      expect(InvitationOutcome.values.length, greaterThan(3));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // The route is published, open, and full-screen.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR5-T04 — FR-NAV-07: the route is published', () {
    test('the deep link is registered and reachable without an account', () {
      final AppRoute? route = RouteRegistry.byName('bookingInvite');
      expect(route, isNotNull);
      expect(route!.path, AppRoutes.bookingInvite);
      // Open: someone following a notary's link may not have an account yet, and requiring
      // one before they can see whose link it is makes the link useless as an introduction.
      expect(route.gate, RouteGate.open);
      expect(route.helpTopic, 'notarization_request');
      expect(route.isFullScreen, isTrue);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR5-T05 — layout: SF-03, DES-20, NFR-LOC-01', () {
    testWidgets('every outcome survives 100/150/200% and the guard rail', (
      WidgetTester tester,
    ) async {
      for (final BookingInviteOutcome outcome in BookingInviteOutcome.values) {
        await SnapshotHarness.verify(
          tester,
          name: 'wir-5/booking-invite-${outcome.name}',
          builder: (BuildContext context) => BookingInviteScreen(
            invite: ResolvedBookingInvite(
              outcome: outcome,
              enpId: outcome == BookingInviteOutcome.ready ? 'enp-1' : null,
              firstName: 'Maria',
              lastName: 'Reyes',
              city: 'Quezon City',
              province: 'Metro Manila',
            ),
            onContinue: (ResolvedBookingInvite _) {},
            onFindNotary: () {},
            onRetry: () {},
          ),
        );
      }
    });
  });
}
