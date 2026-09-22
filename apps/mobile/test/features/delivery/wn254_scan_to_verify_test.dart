import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/features/delivery/domain/document_code_scan.dart';
import 'package:mobile/features/delivery/presentation/screens/verify_document_screen.dart';

import '../../support/harness.dart';

/// `WN-254` — the QR on the sealed document is how it is meant to be checked.
///
/// The instrument carries a code *and* a QR encoding the same code, and
/// `POST /verify/document` accepts either — `qrCode` is a declared alias for `code`. The
/// screen offered only the typed field, which is the one thing this product's user is
/// least able to do accurately: a check that fails on a misread character says something
/// alarming about a document that is perfectly good.
void main() {
  group('reading a code out of whatever the QR holds', () {
    test('a bare code is the code', () {
      expect(documentCodeFromScan('QL-2026-0826-001'), 'QL-2026-0826-001');
      expect(documentCodeFromScan('  QL-2026-0826-001  '), 'QL-2026-0826-001');
    });

    test('a verification link gives up its code parameter', () {
      expect(
        documentCodeFromScan('https://qlegal.ph/verify/document?code=ABC123'),
        'ABC123',
      );
    });

    test('the server\'s own aliases are read, in the server\'s own order', () {
      // `verify.http.controller.ts` reads `code ?? qrCode ?? qr_code`.
      expect(documentCodeFromScan('https://q.ph/v?qrCode=FROM-QR'), 'FROM-QR');
      expect(
        documentCodeFromScan('https://q.ph/v?qr_code=FROM-SNAKE'),
        'FROM-SNAKE',
      );
      expect(
        documentCodeFromScan('https://q.ph/v?qrCode=SECOND&code=FIRST'),
        'FIRST',
        reason: 'the precedence is the one the server would apply',
      );
    });

    test('a link with the code in the path gives up its last segment', () {
      expect(
        documentCodeFromScan('https://qlegal.ph/verify/document/XYZ789'),
        'XYZ789',
      );
      expect(
        documentCodeFromScan('https://qlegal.ph/verify/document/XYZ789/'),
        'XYZ789',
        reason: 'a trailing slash is not a code',
      );
    });

    test('nothing usable is null, never the raw payload', () {
      expect(documentCodeFromScan(null), isNull);
      expect(documentCodeFromScan('   '), isNull);
      expect(
        documentCodeFromScan('https://example.com'),
        isNull,
        reason: 'a link with no code in it is not a document',
      );
      expect(
        documentCodeFromScan('x' * (kMaxDocumentCodeLength + 1)),
        isNull,
        reason:
            'sending it would spend a round trip to be told it is not a document',
      );
    });

    test('a non-web payload is taken as written', () {
      // A bare code parses as a relative URI with one path segment, so the scheme — not
      // the parse succeeding — is what decides whether to unpack it.
      expect(documentCodeFromScan('ABC/123'), 'ABC/123');
      expect(
        documentCodeFromScan('mailto:someone@example.com'),
        'mailto:someone@example.com',
      );
    });
  });

  group('the verification screen', () {
    Widget verify({
      Future<String?> Function()? onScan,
      ValueChanged<String>? onCheck,
    }) => AnalyticsScope(
      service: AnalyticsService(
        sink: RecordingAnalyticsSink(),
        consent: AnalyticsConsent.unknown,
        releaseTag: const ReleaseTag(
          version: '1.0.0',
          build: '1',
          environment: 'test',
        ),
      ),
      child: VerifyDocumentScreen(
        onCheck: onCheck ?? (String _) {},
        onBack: () {},
        onScan: onScan,
      ),
    );

    testWidgets('leads with the scan, and keeps the typed field beneath it', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        verify(onScan: () async => null),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      expect(find.text('Scan the QR code'), findsOneWidget);
      // SF-14 — aiming a phone at a square is a visual, two-handed act, and the keyboard
      // path stays an equal one rather than a fallback offered after a failure.
      expect(find.text('Verification reference'), findsOneWidget);
    });

    testWidgets('a scan checks without a second tap, and shows what it checked', (
      WidgetTester tester,
    ) async {
      final List<String> checked = <String>[];
      await pumpComponent(
        tester,
        verify(onScan: () async => 'SCANNED-1', onCheck: checked.add),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      await tester.tap(find.text('Scan the QR code'));
      await tester.pumpAndSettle();

      expect(checked, <String>['SCANNED-1']);
      // In the field as well as in the request: what was checked stays visible,
      // correctable, and readable aloud to somebody on the phone.
      expect(find.text('SCANNED-1'), findsOneWidget);
    });

    testWidgets('coming back without a code checks nothing', (
      WidgetTester tester,
    ) async {
      final List<String> checked = <String>[];
      await pumpComponent(
        tester,
        verify(onScan: () async => null, onCheck: checked.add),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      await tester.tap(find.text('Scan the QR code'));
      await tester.pumpAndSettle();

      expect(checked, isEmpty);
    });

    testWidgets(
      'no camera means no control, rather than one that cannot work',
      (WidgetTester tester) async {
        await pumpComponent(
          tester,
          verify(),
          chrome: PumpChrome.bare,
          surfaceSize: const Size(420, 1400),
        );

        expect(find.text('Scan the QR code'), findsNothing);
        expect(find.text('Verification reference'), findsOneWidget);
      },
    );
  });
}
