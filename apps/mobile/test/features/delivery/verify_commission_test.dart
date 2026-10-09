import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/data/enp_commission_verifier.dart';
import 'package:mobile/features/delivery/domain/document_code_scan.dart';
import 'package:mobile/features/delivery/domain/enp_commission_status.dart';
import 'package:mobile/features/delivery/presentation/screens/verify_commission_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Checking the notary's commission from the QR in a document's seal.
///
/// **The seal carries two checks and the app read one.**
/// `build-doconchain-document-stamp.ts` stamps
/// `<public app url>/verify/enp-commission?commission=<no>&roll=<no>` into every seal as
/// `quanby_url`, and web answers it at `/verify/enp-commission`. Mobile had no destination
/// for it, and worse: `documentCodeFromScan` found none of `code`/`qrCode`/`qr_code`, fell
/// through to "the last path segment is the reference", and returned the literal string
/// `enp-commission` — which went to `POST /verify/document` as a vault code and told the
/// holder of a genuine instrument it could not be verified. The first group below is that
/// regression.
void main() {
  group('the seal\'s commission QR is recognised, not mistaken for a document', () {
    const String stamped =
        'https://merged-notarioph.quanbyit.com/verify/enp-commission'
        '?commission=C-2024-0199&roll=74213';

    test('it is never read as a document code', () {
      expect(
        documentCodeFromScan(stamped),
        isNull,
        reason:
            'it used to return "enp-commission" — the last path segment — and a failed '
            'document verification is a far worse thing to show someone than "that QR '
            'checks the notary"',
      );
    });

    test('it yields the commission and roll numbers', () {
      expect(
        enpCommissionFromScan(stamped),
        const EnpCommissionRef(commissionNo: 'C-2024-0199', rollNo: '74213'),
      );
    });

    test('any host is accepted, because any deployment may have sealed it', () {
      // The stamp's base is `DOCONCHAIN_COMMISSION_QR_PUBLIC_URL` or `PUBLIC_APP_URL`, so
      // it differs per environment. A build that only knew production would call a
      // staging-sealed document unreadable.
      expect(
        enpCommissionFromScan(
          'https://stg-qlegal.quanbyit.com/verify/enp-commission?commission=A&roll=B',
        ),
        const EnpCommissionRef(commissionNo: 'A', rollNo: 'B'),
      );
    });

    test('one number alone is not a commission reference', () {
      // The endpoint refuses either alone, so this is the bare verification page: let the
      // user type the pair rather than spend a rate-limited request proving it.
      expect(
        enpCommissionFromScan(
          'https://example.ph/verify/enp-commission?commission=C-1',
        ),
        isNull,
      );
      expect(
        enpCommissionFromScan('https://example.ph/verify/enp-commission'),
        isNull,
      );
    });

    test('a document QR is still a document QR', () {
      expect(
        documentCodeFromScan('https://example.ph/verify/document?code=ABC123'),
        'ABC123',
      );
      expect(documentCodeFromScan('ABC123'), 'ABC123');
      expect(
        enpCommissionFromScan('https://example.ph/verify/document?code=ABC123'),
        isNull,
      );
    });
  });

  group('the registry lookup', () {
    ({Dio dio, List<RequestOptions> sent}) client(
      Future<Response<Object?>> Function(RequestOptions options) answer,
    ) {
      final List<RequestOptions> sent = <RequestOptions>[];
      final Dio dio = Dio();
      dio.httpClientAdapter = _Adapter(answer, sent);
      return (dio: dio, sent: sent);
    }

    Future<Response<Object?>> ok(Map<String, Object?> body) async =>
        Response<Object?>(
          requestOptions: RequestOptions(path: ''),
          statusCode: 200,
          data: body,
        );

    test('asks with the parameter names the controller reads', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) => ok(<String, Object?>{'found': false}),
      );
      await HttpEnpCommissionVerifier(
        c.dio,
      ).lookup(const EnpCommissionRef(commissionNo: ' C-1 ', rollNo: ' 99 '));

      expect(c.sent.single.path, HttpEnpCommissionVerifier.endpoint);
      expect(c.sent.single.path, contains(ApiConstants.versionedUrl));
      expect(c.sent.single.method, 'GET');
      expect(
        c.sent.single.queryParameters,
        <String, String>{'commission': 'C-1', 'roll': '99'},
        reason:
            '`@Query("commission")` and `@Query("roll")` — not the commissionNo/rollNo '
            'names the response uses, and trimmed because a trailing space is not part '
            'of a commission number',
      );
    });

    test('reads a found commission into every field web renders', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) => ok(<String, Object?>{
          'found': true,
          'enpName': 'Atty. Maria Santos',
          'commissionNo': 'C-2024-0199',
          'rollNo': '74213',
          'commissionValidUntil': '2026-12-31',
          'scCommissionStatus': 'in good standing',
          'commissionRecordStatus': 'active',
          'headline': 'Commission is active',
          'message': 'This notary may perform notarial acts.',
        }),
      );
      final EnpCommissionStatus status = await HttpEnpCommissionVerifier(c.dio)
          .lookup(
            const EnpCommissionRef(
              commissionNo: 'C-2024-0199',
              rollNo: '74213',
            ),
          );

      expect(status.outcome, EnpCommissionOutcome.found);
      expect(status.enpName, 'Atty. Maria Santos');
      expect(status.recordStatus, EnpCommissionRecordStatus.active);
      expect(status.commissionValidUntil, '2026-12-31');
      expect(status.scCommissionStatus, 'in good standing');
      expect(status.headline, 'Commission is active');
    });

    test('an unknown record status is no status, never a guessed one', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) => ok(<String, Object?>{
          'found': true,
          'commissionRecordStatus': 'under_review',
        }),
      );
      final EnpCommissionStatus status = await HttpEnpCommissionVerifier(
        c.dio,
      ).lookup(const EnpCommissionRef(commissionNo: 'C', rollNo: 'R'));

      expect(status.outcome, EnpCommissionOutcome.found);
      expect(
        status.recordStatus,
        isNull,
        reason:
            'a vocabulary this build has not seen is a gap in the build, and guessing '
            '"suspended" about a working notary is the costliest guess available',
      );
    });

    test('the rate limit is couldNotCheck, never notFound', () async {
      // The route shares `VERIFY_DOCUMENT_RATE_LIMIT_PER_IP` and answers 429 — which
      // `FailureMapper` reads as `server`. A client who checked twice must not be told
      // that the notary standing in front of them holds no commission.
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) async => Response<Object?>(
          requestOptions: RequestOptions(path: ''),
          statusCode: 429,
          data: <String, Object?>{'message': 'Too many verification requests'},
        ),
      );
      final EnpCommissionStatus status = await HttpEnpCommissionVerifier(
        c.dio,
      ).lookup(const EnpCommissionRef(commissionNo: 'C', rollNo: 'R'));

      expect(status.outcome, EnpCommissionOutcome.couldNotCheck);
      expect(status.isFound, isFalse);
    });

    test('a connection that dropped is couldNotCheck too', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) async => throw FailureMapper.of(FailureKind.offline),
      );
      final EnpCommissionStatus status = await HttpEnpCommissionVerifier(
        c.dio,
      ).lookup(const EnpCommissionRef(commissionNo: 'C', rollNo: 'R'));

      expect(status.outcome, EnpCommissionOutcome.couldNotCheck);
    });

    test(
      'a body that is not a map says nothing about the commission',
      () async {
        final ({Dio dio, List<RequestOptions> sent}) c = client(
          (RequestOptions _) async => Response<Object?>(
            requestOptions: RequestOptions(path: ''),
            statusCode: 200,
            data: 'not json',
          ),
        );
        final EnpCommissionStatus status = await HttpEnpCommissionVerifier(
          c.dio,
        ).lookup(const EnpCommissionRef(commissionNo: 'C', rollNo: 'R'));

        expect(status.outcome, EnpCommissionOutcome.couldNotCheck);
      },
    );

    test('a missing half is refused here rather than at the registry', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) => ok(<String, Object?>{'found': true}),
      );
      final EnpCommissionStatus status = await HttpEnpCommissionVerifier(
        c.dio,
      ).lookup(const EnpCommissionRef(commissionNo: 'C-1', rollNo: '   '));

      expect(status.outcome, EnpCommissionOutcome.couldNotCheck);
      expect(
        c.sent,
        isEmpty,
        reason:
            'the server answers 400 for this, and the allowance of requests is per IP '
            'and small',
      );
    });
  });

  group('the verdict on screen', () {
    late AnalyticsService analytics;

    setUp(() {
      analytics = AnalyticsService(
        sink: RecordingAnalyticsSink(),
        consent: AnalyticsConsent.unknown,
        releaseTag: const ReleaseTag(
          version: '1.0.0',
          build: '1',
          environment: 'test',
        ),
      );
    });

    Widget wrap(Widget child) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: AnalyticsScope(
        service: analytics,
        child: Scaffold(body: child),
      ),
    );

    Widget screen({
      EnpCommissionRef? initial,
      EnpCommissionStatus? status,
      bool isChecking = false,
      bool wasScanned = false,
      ValueChanged<EnpCommissionRef>? onCheck,
    }) => VerifyCommissionScreen(
      initial: initial,
      status: status,
      isChecking: isChecking,
      wasScanned: wasScanned,
      onCheck: onCheck ?? (EnpCommissionRef _) {},
      onBack: () {},
    );

    testWidgets(
      'a scanned pair arrives prefilled and says where it came from',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          wrap(
            screen(
              initial: const EnpCommissionRef(
                commissionNo: 'C-2024-0199',
                rollNo: '74213',
              ),
              wasScanned: true,
            ),
          ),
        );
        await tester.pump();

        expect(find.text('C-2024-0199'), findsOneWidget);
        expect(find.text('74213'), findsOneWidget);
        expect(
          find.byKey(const Key('verify-commission-scanned-notice')),
          findsOneWidget,
        );
      },
    );

    testWidgets('the check needs both numbers, and says so', (
      WidgetTester tester,
    ) async {
      final List<EnpCommissionRef> asked = <EnpCommissionRef>[];
      await tester.pumpWidget(wrap(screen(onCheck: asked.add)));
      await tester.pump();

      expect(
        find.text('Enter both the commission number and the roll number'),
        findsOneWidget,
      );
      await tester.tap(
        find.byKey(const Key('verify-commission-action')),
        warnIfMissed: false,
      );
      await tester.pump();
      expect(asked, isEmpty);

      await tester.enterText(
        find.byKey(const Key('verify-commission-number')),
        'C-1',
      );
      await tester.enterText(
        find.byKey(const Key('verify-commission-roll')),
        '99',
      );
      await tester.pump();
      await tester.tap(find.byKey(const Key('verify-commission-action')));
      await tester.pump();

      expect(asked, <EnpCommissionRef>[
        const EnpCommissionRef(commissionNo: 'C-1', rollNo: '99'),
      ]);
    });

    testWidgets('a found commission names the notary and its standing', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          screen(
            status: const EnpCommissionStatus(
              outcome: EnpCommissionOutcome.found,
              enpName: 'Atty. Maria Santos',
              commissionNo: 'C-2024-0199',
              rollNo: '74213',
              commissionValidUntil: '2026-12-31',
              scCommissionStatus: 'in good standing',
              recordStatus: EnpCommissionRecordStatus.active,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(
        find.byKey(const Key('verify-commission-verdict')),
        findsOneWidget,
      );
      expect(find.text('Commission on record'), findsOneWidget);
      expect(find.text('Active'), findsOneWidget);
      expect(find.text('Atty. Maria Santos'), findsOneWidget);
      expect(find.text('2026-12-31'), findsOneWidget);
      expect(find.text('in good standing'), findsOneWidget);
    });

    testWidgets("the server's own sentences win over ours", (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          screen(
            status: const EnpCommissionStatus(
              outcome: EnpCommissionOutcome.found,
              headline: 'Commission suspended as of 1 March',
              message: 'This notary may not perform notarial acts.',
              recordStatus: EnpCommissionRecordStatus.suspended,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Commission suspended as of 1 March'), findsOneWidget);
      expect(find.text('Suspended'), findsOneWidget);
      expect(
        find.text('Commission on record'),
        findsNothing,
        reason: 'the registry is entitled to explain its own answer',
      );
    });

    testWidgets('a failed request never reads as an uncommissioned notary', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(screen(status: const EnpCommissionStatus.couldNotCheck())),
      );
      await tester.pump();

      expect(find.text("Couldn't check right now"), findsOneWidget);
      expect(
        find.text(
          "The registry didn't answer. This says nothing about the notary or the document — try again in a moment.",
        ),
        findsOneWidget,
      );
      expect(find.text('No matching commission'), findsNothing);
      expect(
        find.byType(QStatusBadge),
        findsNothing,
        reason: 'there is no standing to badge: the registry never answered',
      );
    });

    testWidgets('a commission the registry does not hold is said plainly', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          screen(
            status: const EnpCommissionStatus(
              outcome: EnpCommissionOutcome.notFound,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('No matching commission'), findsOneWidget);
      expect(
        find.text(
          'No Electronic Notary Public matches that commission and roll number. Check both against the document.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('while checking, the action says so and the fields are held', (
      WidgetTester tester,
    ) async {
      final List<EnpCommissionRef> asked = <EnpCommissionRef>[];
      await tester.pumpWidget(
        wrap(
          screen(
            initial: const EnpCommissionRef(commissionNo: 'C-1', rollNo: '99'),
            isChecking: true,
            onCheck: asked.add,
          ),
        ),
      );
      await tester.pump();

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      await tester.tap(
        find.byKey(const Key('verify-commission-action')),
        warnIfMissed: false,
      );
      await tester.pump();
      expect(
        asked,
        isEmpty,
        reason: 'one lookup per press, on a rate-limited route',
      );
    });
  });
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this.answer, this.sent);

  final Future<Response<Object?>> Function(RequestOptions options) answer;
  final List<RequestOptions> sent;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    final Response<Object?> response = await answer(options);
    final Object? data = response.data;
    if (data is Map<String, Object?>) {
      return ResponseBody.fromString(
        jsonEncode(data),
        response.statusCode ?? 200,
        headers: <String, List<String>>{
          Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        },
      );
    }
    return ResponseBody.fromString('$data', response.statusCode ?? 200);
  }
}
