import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// `WN-179` — the ENP sent a quote and the client could not see it.
void main() {
  String read(String path) => File(path).readAsStringSync();

  Widget quoteScreen(BookingQuote quote, {bool isAccepted = false}) =>
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: BookingQuoteScreen(
            quote: quote,
            isAccepted: isAccepted,
            onAccept: (_) {},
            onCancel: () {},
            onBack: () {},
          ),
        ),
      );

  group('REQ2-T10 — a quoted request says so, and opens', () {
    test('quote_sent is not "waiting for a notary"', () {
      // `WN-176` mapped it alongside open and pending, following the appointment mapper's
      // rule that the server needs three words for waiting and the user needs one. A quote
      // hands the decision back, so the row was telling the user to wait for something that
      // was waiting for them.
      final String source = read(
        'lib/features/documents/data/http_document_source.dart',
      );
      expect(source, contains("'quote_sent' => PlainStatus.quoteReady"));
      expect(
        source,
        contains("'open' || 'pending' => PlainStatus.waitingForNotary"),
      );
    });

    test('the status is actionable, or the row cannot be tapped', () {
      expect(PlainStatus.quoteReady.isActionable, isTrue);
      expect(
        PlainStatus.quoteReady.isFinished,
        isFalse,
        reason: 'a quote is a decision still to be made, not a closed document',
      );
    });

    test('a quoted row opens the quote, not the preview', () {
      // Every other row opens DOC-3's viewer. A quoted row is asking about a price.
      final String route = read(
        'lib/features/documents/presentation/screens/document_list_route.dart',
      );
      expect(route, contains('PlainStatus.quoteReady'));
      expect(route, contains('AppRoutes.requestQuoteFor(document.id)'));
    });
  });

  group('REQ2-T11 — the quote is read from the request that carries it', () {
    test('the routes are the published ones', () {
      expect(
        HttpRequestClient.reviewRequestEndpoint('r1'),
        endsWith('/document-review-requests/r1'),
      );
      expect(
        HttpRequestClient.acceptReviewQuoteEndpoint('r1'),
        endsWith('/document-review-requests/r1/accept-quote'),
      );
      expect(
        HttpRequestClient.declineReviewQuoteEndpoint('r1'),
        endsWith('/document-review-requests/r1/decline-quote'),
      );
    });

    test('the appointment quote routes are still there, and separate', () {
      // An appointment's quote and a pooled request's quote are different routes on
      // different objects; approving a request creates the first from the second.
      expect(
        HttpRequestClient.quoteEndpoint('a1'),
        endsWith('/appointments/a1/booking-quote/payment'),
      );
      expect(
        HttpRequestClient.acceptReviewQuoteEndpoint('a1'),
        isNot(HttpRequestClient.acceptEndpoint('a1')),
      );
    });
  });

  group('REQ2-T13 — a quote that offers times cannot be accepted without one', () {
    BookingQuote quote({List<DateTime> slots = const <DateTime>[]}) =>
        BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: false,
          totalFeePhp: 1500,
          isPaid: false,
          offeredSlots: slots,
        );

    test('offered times make a choice required', () {
      // `resolveAcceptedQuoteSlot` refuses an acceptance whose selectedSlot is not one of
      // the offered times, so sending none is a BAD_REQUEST the user cannot act on
      // (`WN-180`). The web client refuses it client-side for the same reason.
      expect(quote().requiresSlot, isFalse);
      expect(
        quote(slots: <DateTime>[DateTime.utc(2026, 9, 2, 1)]).requiresSlot,
        isTrue,
      );
    });

    test('the accept call carries the chosen time', () {
      final String source = read(
        'lib/features/request/data/request_client.dart',
      );
      expect(
        source,
        contains("'selectedSlot': selectedSlot.toUtc().toIso8601String()"),
      );
      expect(
        source,
        contains("if (selectedSlot != null)"),
        reason:
            'omitted when none was offered — the server resolves the time itself, and an '
            'unexpected key is a validation error rather than a helpful hint',
      );
    });

    test('the screen refuses before the server does', () {
      final String screen = read(
        'lib/features/request/presentation/screens/booking_quote_screen.dart',
      );
      expect(screen, contains('slotMissing'));
      expect(
        screen,
        contains('l10n.reqQuoteSlotRequired'),
        reason:
            'SF-08 — a disabled control says why, and this one can be fixed on screen',
      );
    });

    testWidgets('accepted video quote explains the online next step', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        quoteScreen(
          const BookingQuote(
            appointmentId: 'video-appointment',
            isPaymentRequired: false,
            totalFeePhp: 0,
            isPaid: true,
            // `isVideoMeeting` is derived from the session mode now, not set directly.
            sessionMode: SessionMode.remote,
          ),
          isAccepted: true,
        ),
      );
      await tester.pump();

      expect(find.text(l10n.reqQuoteAcceptedVideo), findsOneWidget);
      expect(find.text(l10n.reqQuoteAcceptedInPerson), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('accepted in-person quote explains the visit next step', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        quoteScreen(
          const BookingQuote(
            appointmentId: 'office-appointment',
            isPaymentRequired: false,
            totalFeePhp: 0,
            isPaid: true,
          ),
          isAccepted: true,
        ),
      );
      await tester.pump();

      expect(find.text(l10n.reqQuoteAcceptedInPerson), findsOneWidget);
      expect(find.text(l10n.reqQuoteAcceptedVideo), findsNothing);
      expect(tester.takeException(), isNull);
    });
  });

  group('REQ2-T14 — a per-document quote is itemised on its own terms', () {
    BookingQuote quoted({
      int total = 500,
      List<QuotedDocument> lines = const <QuotedDocument>[
        QuotedDocument(label: 'Affidavit of Loss', feePhp: 500),
      ],
    }) => BookingQuote(
      appointmentId: 'r1',
      isPaymentRequired: false,
      totalFeePhp: total,
      isPaid: false,
      documentLines: lines,
    );

    test('lines that account for the price make it acceptable', () {
      // The third dead gate on this button (`WN-175`, `WN-078`): `isItemisable` required a
      // platform `FeeBreakdown`, and an ENP's quote has none — it prices each instrument.
      // Accept was disabled with "fee unavailable" on every real quote (`WN-181`).
      expect(quoted().isItemisable, isTrue);
    });

    test('lines that do not add up are not an itemisation', () {
      // An incomplete itemisation is worse than none: it invites the user to believe they
      // have seen everything.
      expect(quoted(total: 900).isItemisable, isFalse);
    });

    test('no lines and no breakdown is still refused', () {
      expect(
        BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: false,
          totalFeePhp: 500,
          isPaid: false,
        ).isItemisable,
        isFalse,
      );
    });

    test('nothing to pay is nothing to itemise', () {
      // Corrected (`WN-185`). This asserted that a zero price is not a quote, and the
      // server disagrees: it returns quoteTotalPhp null when the fees sum to nothing, and
      // acceptQuote takes exactly that case without payment. Requiring an itemisation of a
      // price that does not exist blocked the only quote this build can accept.
      expect(
        quoted(total: 0, lines: const <QuotedDocument>[]).isItemisable,
        isTrue,
      );
    });

    testWidgets('a PHP 0 quote heads its document list "What\'s included"', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        quoteScreen(
          quoted(
            total: 0,
            lines: const <QuotedDocument>[
              QuotedDocument(label: 'Affidavit of Loss', feePhp: 0),
            ],
          ),
        ),
      );
      await tester.pump();

      expect(find.text(l10n.reqQuoteIncludedTitle), findsOneWidget);
      expect(find.text(l10n.reqQuotePerDocumentTitle), findsNothing);
    });

    testWidgets('matching document lines render their localized itemisation', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final BookingQuote value = quoted(
        total: 1250,
        lines: const <QuotedDocument>[
          QuotedDocument(label: 'Affidavit of Loss', feePhp: 500),
          QuotedDocument(label: 'Special Power of Attorney', feePhp: 750),
        ],
      );
      expect(value.isItemisable, isTrue);

      await tester.pumpWidget(quoteScreen(value));
      await tester.pump();

      expect(find.text(l10n.reqQuotePerDocumentTitle), findsOneWidget);
      expect(find.text('Affidavit of Loss'), findsOneWidget);
      expect(find.text('Special Power of Attorney'), findsOneWidget);
      expect(find.text(PhFormats.currency(500)), findsOneWidget);
      expect(find.text(PhFormats.currency(750)), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('REQ2-T15 — nothing is drawn under the notch', () {
    test('the shared form layout takes the top inset', () {
      // A full-screen route has no Scaffold chrome above it, so the first child — usually
      // the Back control — rendered under the Dynamic Island and could not be tapped. It
      // was reported on the quote screen and was true of all 21 screens on this layout
      // (`WN-182`).
      final String layout = read('lib/shared/widgets/q_form_layout.dart');
      expect(layout, contains('SafeArea('));
      expect(
        layout,
        contains('bottom: false'),
        reason:
            'top only — the pinned action already handles the keyboard inset and its own '
            'spacing, and taking the bottom inset would shift every one of those screens '
            'for a problem nobody has',
      );
    });
  });

  group('REQ2-T12 — the screen is reachable', () {
    test('something navigates to the quote route', () {
      // `AppRoutes.requestQuoteFor` was defined and called from nowhere: the screen and its
      // route were built, and no row opened them. That is the fifth time in this flow that
      // two correct halves did not meet (`WN-170`, `WN-175`, `WN-176`, `WN-178`).
      final List<String> callers = <String>[];
      for (final FileSystemEntity e in Directory(
        'lib',
      ).listSync(recursive: true)) {
        if (e is! File || !e.path.endsWith('.dart')) continue;
        if (e.path.endsWith('.g.dart')) continue;
        if (e.path.endsWith('app_router.dart')) continue;
        if (e.readAsStringSync().contains('requestQuoteFor')) {
          callers.add(e.path);
        }
      }
      expect(
        callers,
        isNotEmpty,
        reason: 'a route nothing opens is a screen that does not exist',
      );
    });
  });
}
