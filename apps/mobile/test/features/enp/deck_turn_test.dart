import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/generated/app_localizations.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/deck_turn_countdown.dart';

Map<String, dynamic> review([Map<String, dynamic> extra = const {}]) => {
  'id': 'review-1',
  'title': 'Affidavit',
  'clientId': 'client-1',
  'clientName': 'Maria Santos',
  'status': 'open',
  'sessionMode': 'remote',
  'createdAt': '2026-10-01T08:00:00Z',
  'files': <dynamic>[],
  ...extra,
};

void main() {
  test('poolOpenUntil prefers offersOpenUntil then createdAt + 24h', () {
    final withUntil = EnpRecord(
      review({'offersOpenUntil': '2026-10-24T08:02:00Z'}),
    );
    expect(withUntil.poolOpenUntil, isNotNull);
    expect(
      withUntil.poolOpenUntil!.toUtc().toIso8601String(),
      '2026-10-24T08:02:00.000Z',
    );

    final fromCreated = EnpRecord(review());
    expect(
      fromCreated.poolOpenUntil,
      DateTime.parse('2026-10-01T08:00:00Z').toLocal().add(
        const Duration(hours: 24),
      ),
    );
  });

  test('poolOpenVisible is true only while ≤24h remains', () {
    final open = EnpRecord(
      review({
        'offersOpenUntil': '2026-10-24T08:02:00Z',
      }),
    );
    final before = DateTime.parse('2026-10-23T08:02:01Z');
    final justInside = DateTime.parse('2026-10-23T08:02:00Z');
    final after = DateTime.parse('2026-10-24T08:02:01Z');
    expect(open.poolOpenVisible(justInside), isTrue);
    expect(open.poolOpenVisible(before), isFalse);
    expect(open.poolOpenVisible(after), isFalse);
    expect(EnpRecord(review({'offersOpenUntil': null})).poolOpenVisible(before), isFalse);
  });

  test('clientShortName is first name + last initial', () {
    expect(EnpRecord(review()).clientShortName, 'Maria S.');
    expect(
      EnpRecord(review({'clientName': 'Only'})).clientShortName,
      'Only',
    );
  });

  test('open uploads stay claimable without deck fields', () {
    expect(EnpRecord(review()).canClaim, isTrue);
  });

  test('formatRemaining uses hour/minute labels', () {
    expect(
      DeckTurnCountdown.formatRemaining(const Duration(hours: 23, minutes: 40)),
      '23 h 40 m',
    );
    expect(
      DeckTurnCountdown.formatRemaining(const Duration(minutes: 40)),
      '40 m',
    );
    expect(
      DeckTurnCountdown.formatRemaining(const Duration(hours: 2)),
      '2 h',
    );
  });

  testWidgets('pool countdown shows Open for and hides when expired', (
    tester,
  ) async {
    Widget host(DateTime expiresAt) => MaterialApp(
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppL10n.supportedLocales,
      home: Scaffold(body: DeckTurnCountdown(expiresAt: expiresAt)),
    );

    await tester.pumpWidget(
      host(DateTime.now().add(const Duration(hours: 1, minutes: 5))),
    );
    await tester.pump();
    expect(find.textContaining('Open for'), findsOneWidget);
    expect(find.textContaining('h'), findsOneWidget);

    await tester.pumpWidget(
      host(DateTime.now().subtract(const Duration(seconds: 5))),
    );
    await tester.pump();
    expect(find.textContaining('Open for'), findsNothing);

    await tester.pumpWidget(const SizedBox.shrink());
  });
}
