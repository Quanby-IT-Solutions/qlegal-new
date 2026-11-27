import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

import 'wir14_test.dart' show shellLike;

/// SHIP-17 (PAL-171): a hybrid quote's signing setup is shown to the client, who confirms
/// it before accepting or paying. The server refuses both until `confirmHybridSetup` is
/// sent ("Confirm your signing setup before accepting or paying the quote.") whenever a
/// hybrid request has saved participants and no confirmation yet.
void main() {
  Future<BookingQuote> read(Map<String, Object?> extra) async {
    final BookingQuote? quote = await HttpRequestClient(
      shellLike(
        _Recorder(<String, Object?>{
          'id': 'r1',
          'status': 'quote_sent',
          'quoteSentAt': '2026-10-09T03:00:00.000Z',
          'quoteTotalPhp': 0,
          'sessionMode': 'hybrid',
          'files': <Object?>[],
          ...extra,
        }),
      ),
    ).reviewQuote('r1');
    return quote!;
  }

  const Object participant = <String, Object?>{
    'role': 'witness',
    'email': 'wit@example.com',
    'appearanceMode': 'remote',
    'modeEdited': false,
  };

  test('SHIP17-T01: the setup needs confirming only while it is unconfirmed, '
      'unlocked, hybrid and has participants', () async {
    final BookingQuote open = await read(<String, Object?>{
      'hybridParticipants': <Object>[participant],
    });
    expect(open.hybridSetupNeedsConfirmation, isTrue);
    expect(open.hybridParticipants.single.email, 'wit@example.com');
    expect(open.hybridParticipants.single.appearsInPerson, isFalse);

    expect(
      (await read(<String, Object?>{
        'hybridParticipants': <Object>[participant],
        'hybridSetupConfirmedAt': '2026-10-10T03:00:00.000Z',
      })).hybridSetupNeedsConfirmation,
      isFalse,
    );
    expect(
      (await read(<String, Object?>{
        'hybridParticipants': <Object>[participant],
        'hybridSetupLockedAt': '2026-10-10T03:00:00.000Z',
      })).hybridSetupNeedsConfirmation,
      isFalse,
    );
    expect(
      (await read(<String, Object?>{})).hybridSetupNeedsConfirmation,
      isFalse,
      reason: 'no participants, nothing to confirm',
    );
    expect(
      (await read(<String, Object?>{
        'sessionMode': 'remote',
        'hybridParticipants': <Object>[participant],
      })).hybridSetupNeedsConfirmation,
      isFalse,
    );
  });

  testWidgets('SHIP17-T02: the setup is shown read-only and accepting waits '
      'for the tick', (WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    int accepted = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: BookingQuoteScreen(
            quote: BookingQuote(
              appointmentId: 'r1',
              isPaymentRequired: false,
              totalFeePhp: 0,
              isPaid: false,
              hybridParticipants: const <HybridParticipant>[
                HybridParticipant(
                  role: 'witness',
                  email: 'wit@example.com',
                  appearsInPerson: false,
                ),
              ],
              hybridSetupNeedsConfirmation: true,
            ),
            isAccepted: false,
            onAccept: (_) => accepted++,
            onCancel: () {},
            onBack: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final Finder tick = find.byKey(const Key('booking-quote-hybrid-confirm'));
    await tester.ensureVisible(tick);
    await tester.pumpAndSettle();
    expect(find.text('Signing setup'), findsOneWidget);
    expect(find.text('Witness · wit@example.com'), findsOneWidget);
    expect(find.text('Appears on video'), findsOneWidget);
    // The primary is drawn but dead, with the server's sentence as its reason.
    await tester.tap(find.byKey(const Key('booking-quote-action')));
    await tester.pumpAndSettle();
    expect(accepted, 0);
    expect(
      find.text(
        'Confirm your signing setup before accepting or paying the quote.',
      ),
      findsWidgets,
    );

    await tester.tap(tick);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('booking-quote-action')));
    await tester.pumpAndSettle();
    expect(accepted, 1);
  });

  test('SHIP17-T03: accept sends confirmHybridSetup only when given', () async {
    final _Recorder plain = _Recorder(<String, Object?>{});
    await HttpRequestClient(shellLike(plain)).acceptReviewQuote('r1');
    expect(plain.bodies.single.containsKey('confirmHybridSetup'), isFalse);

    final _Recorder confirmed = _Recorder(<String, Object?>{});
    await HttpRequestClient(
      shellLike(confirmed),
    ).acceptReviewQuote('r1', confirmHybridSetup: true);
    expect(confirmed.bodies.single['confirmHybridSetup'], isTrue);
  });

  test(
    'SHIP17-T04: the payment step carries it to quote-appointment',
    () async {
      final _Recorder r = _Recorder(<String, Object?>{
        'appointmentId': 'a1',
        'paid': true,
        'required': true,
      });
      await HttpRequestClient(
        shellLike(r),
      ).startQuotePayment('r1', confirmHybridSetup: true);
      expect(
        r.paths.first,
        endsWith('/document-review-requests/r1/quote-appointment'),
      );
      expect(r.bodies.first['confirmHybridSetup'], isTrue);
    },
  );
}

class _Recorder implements HttpClientAdapter {
  _Recorder(this.answer);
  final Map<String, Object?> answer;
  final List<Map<String, Object?>> bodies = <Map<String, Object?>>[];
  final List<String> paths = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    paths.add(options.path);
    final Object? data = options.data;
    if (data is Map) {
      bodies.add(Map<String, Object?>.from(data));
    }
    return ResponseBody.fromString(
      jsonEncode(answer),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
