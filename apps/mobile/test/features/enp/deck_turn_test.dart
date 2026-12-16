import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/generated/app_localizations.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/deck_turn_countdown.dart';

Map<String, dynamic> review([Map<String, dynamic> extra = const {}]) => {
  'id': 'review-1',
  'title': 'Affidavit',
  'clientId': 'client-1',
  'clientName': 'Maria',
  'status': 'open',
  'sessionMode': 'remote',
  'createdAt': '2026-10-01T08:00:00Z',
  'files': <dynamic>[],
  ...extra,
};

void main() {
  test('deck fields parse from the contract shape', () {
    final offered = EnpRecord(
      review({
        'deckOfferedToViewer': true,
        'deckOfferExpiresAt': '2026-10-24T08:02:00Z',
      }),
    );
    expect(offered.deckOfferedToViewer, isTrue);
    expect(offered.deckOfferExpiresAt, isNotNull);

    // Absent fields (old backend, directed uploads) read as not-offered —
    // the screen must not invent a reservation.
    final plain = EnpRecord(review());
    expect(plain.deckOfferedToViewer, isFalse);
    expect(plain.deckOfferExpiresAt, isNull);
  });

  test('deckTurnActive is false once the window has lapsed', () {
    final offered = EnpRecord(
      review({
        'deckOfferedToViewer': true,
        'deckOfferExpiresAt': '2026-10-24T08:02:00Z',
      }),
    );
    final before = DateTime.parse('2026-10-24T08:01:59Z');
    final after = DateTime.parse('2026-10-24T08:02:01Z');
    expect(offered.deckTurnActive(before), isTrue);
    // The server still says "offered" until the sweep advances, but the UI must
    // drop the badge, countdown, and Pass at 0:00 — not on the next refresh.
    expect(offered.deckTurnActive(after), isFalse);
    expect(EnpRecord(review()).deckTurnActive(before), isFalse);
  });

  test('a reservation for the viewer never blocks claiming', () {
    final offered = EnpRecord(
      review({
        'deckOfferedToViewer': true,
        'deckOfferExpiresAt': '2026-10-24T08:02:00Z',
      }),
    );
    expect(offered.canClaim, isTrue);
  });

  testWidgets('countdown renders m:ss and clamps an expired window to 0:00', (
    tester,
  ) async {
    Widget host(DateTime expiresAt) => MaterialApp(
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppL10n.supportedLocales,
      home: Scaffold(body: DeckTurnCountdown(expiresAt: expiresAt)),
    );

    await tester.pumpWidget(
      host(DateTime.now().add(const Duration(seconds: 95))),
    );
    await tester.pump();
    expect(find.textContaining('1:3'), findsOneWidget);

    await tester.pumpWidget(
      host(DateTime.now().subtract(const Duration(seconds: 5))),
    );
    await tester.pump();
    expect(find.textContaining('0:00'), findsOneWidget);

    // Let the ticker dispose cleanly.
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
