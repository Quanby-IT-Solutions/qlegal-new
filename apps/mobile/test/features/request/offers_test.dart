import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/domain/recent_home_documents.dart';
import 'package:mobile/features/request/domain/marketplace_offer.dart';
import 'package:mobile/features/request/presentation/screens/offers_screen.dart';

import '../../support/harness.dart';

/// A request the user sent to the open pool, as the server shapes it.
Map<String, Object?> _request({
  String status = 'open',
  List<Map<String, Object?>> offers = const <Map<String, Object?>>[],
  String? offersOpenUntil = '2026-09-28T00:00:00.000Z',
}) => <String, Object?>{
  'id': 'req-1',
  'title': 'Affidavit of Loss',
  'status': status,
  'offersOpenUntil': offersOpenUntil,
  'offers': offers,
  'createdAt': '2026-09-21T02:00:00.000Z',
  'updatedAt': '2026-09-21T03:00:00.000Z',
};

Map<String, Object?> _offer({
  String id = 'offer-1',
  String enpName = 'Gener Delute',
  String status = 'active',
  int total = 30,
  List<String> slots = const <String>['2026-09-21T04:00:00.000Z'],
  String? notes = 'note note',
  int? duration = 30,
}) => <String, Object?>{
  'id': id,
  'reviewRequestId': 'req-1',
  'enpId': 'enp-$id',
  'enpName': enpName,
  'status': status,
  'quoteNotes': notes,
  'quoteProposedSlots': slots,
  'quoteDurationMinutes': duration,
  'quoteTotalPhp': total,
  'enpRecordingRequested': false,
  'createdAt': '2026-09-21T03:00:00.000Z',
  'updatedAt': '2026-09-21T03:00:00.000Z',
};

void main() {
  group('an open request with offers is not "waiting for notary"', () {
    test('OFF-T01 — two standing offers become offersReady, counted', () {
      final Object? offers = _request(
        offers: <Map<String, Object?>>[
          _offer(),
          _offer(id: 'offer-2', enpName: 'Maria Santos', total: 45),
        ],
      )['offers'];

      expect(MarketplaceOffer.activeCount(offers), 2);
    });

    test('OFF-T02 — no offers is still waiting, and counts zero', () {
      expect(MarketplaceOffer.activeCount(_request()['offers']), 0);
    });

    test(
      'OFF-T03 — a withdrawn offer is not a choice, so it does not count',
      () {
        // The whole point of counting `active` rather than the array's length: a request
        // whose only bidder pulled out is waiting again, and saying "1 notary has quoted"
        // would send the user to a screen with nothing on it.
        final Object? offers = _request(
          offers: <Map<String, Object?>>[
            _offer(status: 'withdrawn'),
            _offer(id: 'offer-2', status: 'accepted'),
          ],
        )['offers'];

        expect(MarketplaceOffer.activeCount(offers), 0);
      },
    );
  });

  group('a malformed offer is dropped, not drawn', () {
    test('OFF-T04 — no id, no notary, or a status this build does not know', () {
      final List<MarketplaceOffer> parsed = MarketplaceOffer.listFrom(
        <Map<String, Object?>>[
          _offer(),
          <String, Object?>{..._offer(id: 'offer-2'), 'id': ''},
          <String, Object?>{..._offer(id: 'offer-3'), 'enpId': null},
          <String, Object?>{..._offer(id: 'offer-4'), 'status': 'haggling'},
        ],
      );

      // Only the well-formed one survives: an offer that cannot be sent to `select-offer`
      // is a control that cannot work (`WN-089`).
      expect(parsed.map((MarketplaceOffer o) => o.id), <String>['offer-1']);
    });

    test('OFF-T05 — an unnamed notary falls back to the id, never to empty', () {
      final MarketplaceOffer? offer = MarketplaceOffer.fromJson(
        <String, Object?>{..._offer(), 'enpName': '   '},
      );

      expect(offer?.enpName, 'enp-offer-1');
    });
  });

  group('the board carries the window', () {
    test('OFF-T06 — offersOpenUntil is read, and a null one is not an error', () {
      final MarketplaceOfferBoard withWindow =
          MarketplaceOfferBoard.fromRequestJson(
            _request(offers: <Map<String, Object?>>[_offer()]),
          );
      final MarketplaceOfferBoard without =
          MarketplaceOfferBoard.fromRequestJson(
            _request(
              offers: <Map<String, Object?>>[_offer()],
              offersOpenUntil: null,
            ),
          );

      expect(withWindow.closesAt, isNotNull);
      expect(withWindow.choosable, hasLength(1));
      // A request with no window is invisible to every notary, which is a real state on
      // staging today — and it must not take the screen down with it.
      expect(without.closesAt, isNull);
      expect(without.choosable, hasLength(1));
    });
  });

  group('the row says how many', () {
    test('OFF-T07 — the count is in the label, and absent without one', () async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      expect(
        PlainStatus.offersReady.labelOf(l10n, offerCount: 3),
        '3 notaries have quoted',
      );
      expect(
        PlainStatus.offersReady.labelOf(l10n, offerCount: 1),
        '1 notary has quoted',
      );
      // What a filter chip gets: the status over many documents, so no one document's
      // count belongs in it.
      expect(
        PlainStatus.offersReady.labelOf(l10n),
        'Notaries have quoted',
      );
    });
  });

  group('Home and Documents agree about one document', () {
    test('OFF-T08 — Home no longer says "waiting" over a priced request', () async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final List<HomeDocument> home = recentHomeDocuments(
        const <DocumentSummary>[
          DocumentSummary(
            id: 'req-1',
            title: 'Affidavit of Loss',
            status: PlainStatus.offersReady,
            offerCount: 2,
          ),
        ],
      );

      // The defect this replaces: Home hardcoded `statusWaitingForNotary` for everything
      // in progress, so the list and the dashboard described the same request two
      // contradictory ways in the same second.
      expect(home.single.detailOf(l10n), PlainStatus.offersReady.detailOf(l10n));
      expect(home.single.detailOf(l10n), isNot(l10n.statusWaitingForNotary));
    });

    test('OFF-T09 — a row with no opinion still falls back to waiting', () async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      const HomeDocument bare = HomeDocument(
        id: 'r',
        title: 'Deed',
        status: HomeDocumentStatus.inProgress,
      );

      expect(bare.detailOf(l10n), l10n.statusWaitingForNotary);
    });
  });

  group('the offers screen', () {
    testWidgets('OFF-T10 — one card per standing offer, priced and timed', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        OffersScreen(
          board: MarketplaceOfferBoard.fromRequestJson(
            _request(
              offers: <Map<String, Object?>>[
                _offer(),
                _offer(id: 'offer-2', enpName: 'Maria Santos', total: 45),
              ],
            ),
          ),
          onChoose: (_) {},
          onBack: () {},
        ),
        chrome: PumpChrome.page,
      );

      expect(find.text('Gener Delute'), findsOneWidget);
      expect(find.text('Maria Santos'), findsOneWidget);
      expect(find.text('2 notaries have quoted your request.'), findsOneWidget);
      expect(find.text('Choose this notary'), findsNWidgets(2));
    });

    testWidgets('OFF-T11 — choosing hands back the offer that was tapped', (
      WidgetTester tester,
    ) async {
      MarketplaceOffer? chosen;

      await pumpComponent(
        tester,
        OffersScreen(
          board: MarketplaceOfferBoard.fromRequestJson(
            _request(
              offers: <Map<String, Object?>>[
                _offer(),
                _offer(id: 'offer-2', enpName: 'Maria Santos', total: 45),
              ],
            ),
          ),
          onChoose: (MarketplaceOffer offer) => chosen = offer,
          onBack: () {},
        ),
        chrome: PumpChrome.page,
      );

      // **Scrolled to first.** The second card's control sits below a 667-point viewport,
      // and a tap at a coordinate outside the tree silently hits nothing — the same trap
      // that produced two wrong evidence captures on QA-REQ-2.
      final Finder second = find.text('Choose this notary').last;
      await tester.ensureVisible(second);
      await tester.pump();

      await tester.tap(second);
      // `pump`, not `pumpAndSettle`: `QRefreshable`'s `RefreshIndicator` keeps an
      // animation controller alive, so settling never completes. The same reason every
      // DOC-2 list test pumps once.
      await tester.pump();

      // The second card's offer, not the first: a screen that always returns the head of
      // the list would assign the wrong notary and look correct in a one-offer test.
      expect(chosen?.id, 'offer-2');
      expect(chosen?.enpName, 'Maria Santos');
    });

    testWidgets('OFF-T12 — while one is in flight, no second can start', (
      WidgetTester tester,
    ) async {
      int taps = 0;

      await pumpComponent(
        tester,
        OffersScreen(
          board: MarketplaceOfferBoard.fromRequestJson(
            _request(
              offers: <Map<String, Object?>>[
                _offer(),
                _offer(id: 'offer-2', enpName: 'Maria Santos', total: 45),
              ],
            ),
          ),
          choosingOfferId: 'offer-1',
          onChoose: (_) => taps++,
          onBack: () {},
        ),
        chrome: PumpChrome.page,
      );

      await tester.tap(find.text('Choose this notary').last, warnIfMissed: false);
      await tester.pump();

      // Two assignments racing is the one thing this screen must not allow.
      expect(taps, 0);
    });

    testWidgets('OFF-T13 — a refusal is shown and the list stays put', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await pumpComponent(
        tester,
        OffersScreen(
          board: MarketplaceOfferBoard.fromRequestJson(
            _request(offers: <Map<String, Object?>>[_offer()]),
          ),
          errorMessage: l10n.reqOffersChooseFailed,
          onChoose: (_) {},
          onBack: () {},
        ),
        chrome: PumpChrome.page,
      );

      expect(find.text(l10n.reqOffersChooseFailed), findsOneWidget);
      // Still choosable: the likeliest cause is a race the user can resolve by refreshing,
      // so throwing them off the screen would be the wrong answer.
      expect(find.text('Choose this notary'), findsOneWidget);
    });

    testWidgets('OFF-T14 — every offer withdrawn is a state, not an error', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await pumpComponent(
        tester,
        OffersScreen(
          board: MarketplaceOfferBoard.fromRequestJson(
            _request(
              offers: <Map<String, Object?>>[_offer(status: 'withdrawn')],
            ),
          ),
          onChoose: (_) {},
          onBack: () {},
        ),
        chrome: PumpChrome.page,
      );

      expect(find.text(l10n.reqOffersEmptyTitle), findsOneWidget);
      expect(find.text('Choose this notary'), findsNothing);
    });

    testWidgets('OFF-T15 — an offer with no times says who will fix one', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await pumpComponent(
        tester,
        OffersScreen(
          board: MarketplaceOfferBoard.fromRequestJson(
            _request(
              offers: <Map<String, Object?>>[_offer(slots: <String>[])],
            ),
          ),
          onChoose: (_) {},
          onBack: () {},
        ),
        chrome: PumpChrome.page,
      );

      // Not a missing line the user has to notice beside a card that has three.
      expect(find.text(l10n.reqOffersTimeToBeConfirmed), findsOneWidget);
    });
  });
}
