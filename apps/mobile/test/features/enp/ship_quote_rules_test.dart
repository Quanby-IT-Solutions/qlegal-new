import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import '../../support/consultation_acknowledgment.dart';
import '../../support/enp_quote_confirmations.dart';
import 'package:mobile/features/enp/presentation/enp_quote_fee_remarks.dart';

/// The rules the server added to the lawyer's quote between 10/15 and 10/19, one group
/// per ticket (SHIP-14 to SHIP-17): each is a sentence the server would otherwise answer
/// with after the lawyer had filled the whole form in.
void main() {
  Map<String, dynamic> file(String id, {int fee = 500}) => <String, dynamic>{
    'fileObjectId': id,
    'displayName': '$id.pdf',
    'documentType': 'Affidavit of Loss',
    'feePhp': fee,
    // An act that needs no eDST stamp, so the line can carry none (FLOW-8).
    'notarizationType': 'oath_affirmation',
    'edstCount': 0,
  };

  /// Mounts the sheet on a phone surface and returns what it sends.
  Future<List<Map<String, dynamic>>> mount(
    WidgetTester tester, {
    List<Map<String, dynamic>>? files,
    Map<String, dynamic> extra = const <String, dynamic>{},
    bool booking = false,
    double textScale = 1,
    Size size = const Size(402, 874),
  }) async {
    await tester.binding.setSurfaceSize(size);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final List<Map<String, dynamic>> sent = <Map<String, dynamic>>[];
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        builder: (BuildContext context, Widget? child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(textScale)),
          child: child!,
        ),
        home: EnpQuoteSheet(
          bookingQuote: booking,
          record: EnpRecord(<String, dynamic>{
            'id': 'review-1',
            'title': 'Affidavit',
            'clientName': 'Maria',
            'status': 'pending',
            'sessionMode': 'remote',
            'files': files ?? <Map<String, dynamic>>[file('file-1')],
            ...extra,
          }),
          onSend: (Map<String, dynamic> body) async => sent.add(body),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return sent;
  }

  Finder sendButton() => find.byKey(const Key('enp-quote-send'));

  bool canSend(WidgetTester tester) =>
      tester.widget<FilledButton>(sendButton()).onPressed != null;

  Future<void> tick(WidgetTester tester, String key) async {
    final Finder box = find.byKey(ValueKey<String>(key));
    await tester.ensureVisible(box);
    await tester.pumpAndSettle();
    await tester.tap(box.hitTestable());
    await tester.pumpAndSettle();
  }

  Future<void> send(WidgetTester tester) async {
    await tickConsultationAcknowledgment(tester);
    await tester.ensureVisible(sendButton());
    await tester.pumpAndSettle();
    await tester.tap(sendButton());
    await tester.pumpAndSettle();
  }

  group('SHIP-14: per-line confirmations', () {
    testWidgets('Send stays off until every line has both ticks', (
      WidgetTester tester,
    ) async {
      await mount(
        tester,
        files: <Map<String, dynamic>>[file('file-1'), file('file-2')],
      );
      expect(canSend(tester), isFalse);
      expect(
        find.text('Confirm the document type before sending the quote.'),
        findsOneWidget,
      );

      await tick(tester, 'enp-quote-confirm-type-file-1');
      await tick(tester, 'enp-quote-confirm-signing-file-1');
      await tick(tester, 'enp-quote-confirm-type-file-2');
      // The second line's signing status is still open.
      expect(canSend(tester), isFalse);
      expect(
        find.text('Confirm the signing status before sending the quote.'),
        findsOneWidget,
      );

      await tick(tester, 'enp-quote-confirm-signing-file-2');
      expect(canSend(tester), isTrue);
      expect(find.byKey(const Key('enp-quote-confirm-hint')), findsNothing);
    });

    testWidgets('the body carries both confirmations as true on every line', (
      WidgetTester tester,
    ) async {
      final sent = await mount(
        tester,
        files: <Map<String, dynamic>>[file('file-1'), file('file-2')],
      );
      await tickQuoteConfirmations(tester);
      await send(tester);
      expect(sent, hasLength(1));
      for (final Object? line in sent.single['lineItems'] as List) {
        final Map<String, dynamic> item = line! as Map<String, dynamic>;
        expect(item['documentTypeConfirmed'], isTrue);
        expect(item['signingStatusConfirmed'], isTrue);
      }
    });

    testWidgets('changing the signing mode asks for the tick again', (
      WidgetTester tester,
    ) async {
      await mount(tester);
      await tickQuoteConfirmations(tester);
      expect(canSend(tester), isTrue);
      final Finder mode = find.widgetWithText(
        DropdownButtonFormField<String>,
        'Signing mode',
      );
      await tester.ensureVisible(mode);
      await tester.pumpAndSettle();
      await tester.tap(mode);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Pre-signed').last);
      await tester.pumpAndSettle();
      expect(canSend(tester), isFalse);
    });

    testWidgets(
      'a consultation asks only for the type and sends signing true',
      (WidgetTester tester) async {
        final DateTime proposed = DateTime.now().add(const Duration(days: 2));
        final sent = await mount(
          tester,
          extra: <String, dynamic>{
            'appointmentPurpose': 'consultation',
            'quoteFeePhp': 50,
            'proposedSlots': <String>[proposed.toUtc().toIso8601String()],
          },
        );
        expect(
          find.byKey(
            const ValueKey<String>('enp-quote-confirm-signing-file-1'),
          ),
          findsNothing,
        );
        expect(canSend(tester), isFalse);
        await tick(tester, 'enp-quote-confirm-type-file-1');
        await send(tester);
        final Map<String, dynamic> line =
            (sent.single['lineItems'] as List).single as Map<String, dynamic>;
        expect(line['documentTypeConfirmed'], isTrue);
        expect(line['signingStatusConfirmed'], isTrue);
        // The picker opened on the client's time and was left alone.
        expect(sent.single['clientTimeDecision'], 'accept_client_time');
        expect(sent.single.containsKey('reviewerProposedSlot'), isFalse);
      },
    );

    testWidgets('a consultation moved off the client time proposes another', (
      WidgetTester tester,
    ) async {
      final DateTime proposed = DateTime.now().add(const Duration(days: 2));
      final sent = await mount(
        tester,
        // The time picker lays itself out wider than a phone in the test harness, which
        // puts its OK button off the surface; the rule under test is the sheet's.
        size: const Size(900, 1200),
        extra: <String, dynamic>{
          'appointmentPurpose': 'consultation',
          'quoteFeePhp': 50,
          'proposedSlots': <String>[proposed.toUtc().toIso8601String()],
        },
      );
      await tickQuoteConfirmations(tester);
      final Finder time = find.byKey(const Key('enp-quote-consultation-time'));
      await tester.ensureVisible(time);
      await tester.pumpAndSettle();
      await tester.tap(time);
      await tester.pumpAndSettle();
      // The pickers open on today, two days before the client's time: accept both.
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      await send(tester);
      expect(sent.single['clientTimeDecision'], 'propose_another_time');
      expect(sent.single['reviewerProposedSlot'], isA<String>());
    });

    testWidgets('a booking quote shows no ticks and sends none', (
      WidgetTester tester,
    ) async {
      final sent = await mount(tester, booking: true);
      expect(find.byType(CheckboxListTile), findsNothing);
      expect(canSend(tester), isTrue);
      await send(tester);
      final Map<String, dynamic> line =
          (sent.single['lineItems'] as List).single as Map<String, dynamic>;
      expect(line.containsKey('documentTypeConfirmed'), isFalse);
      expect(line.containsKey('signingStatusConfirmed'), isFalse);
    });

    testWidgets('at 200% text the ticks wrap and nothing overflows', (
      WidgetTester tester,
    ) async {
      await mount(tester, textScale: 2);
      await tickQuoteConfirmations(tester);
      expect(canSend(tester), isTrue);
      expect(tester.takeException(), isNull);
    });
  });
  group('SHIP-15: in-person meeting address', () {
    Finder field() => find.byKey(const Key('enp-quote-meeting-address'));

    Future<void> type(WidgetTester tester, String text) async {
      await tester.ensureVisible(field());
      await tester.pumpAndSettle();
      await tester.enterText(field(), text);
      await tester.pumpAndSettle();
    }

    testWidgets('an in-person quote cannot be sent under 5 characters', (
      WidgetTester tester,
    ) async {
      await mount(tester, extra: <String, dynamic>{'sessionMode': 'in_person'});
      await tickQuoteConfirmations(tester);
      expect(field(), findsOneWidget);
      expect(canSend(tester), isFalse);
      expect(find.text('Enter the full meeting address'), findsWidgets);

      await type(tester, 'abcd');
      expect(canSend(tester), isFalse);
      // Spaces do not count: the server trims before it measures.
      await type(tester, '  ab   ');
      expect(canSend(tester), isFalse);

      await type(tester, 'Unit 4, 12 Taft Ave');
      expect(canSend(tester), isTrue);
    });

    testWidgets('the body carries the trimmed address', (
      WidgetTester tester,
    ) async {
      final sent = await mount(
        tester,
        extra: <String, dynamic>{'sessionMode': 'in_person'},
      );
      await tickQuoteConfirmations(tester);
      await type(tester, '  123 Ayala Ave, Makati City  ');
      await send(tester);
      expect(sent.single['meetingAddress'], '123 Ayala Ave, Makati City');
    });

    testWidgets('a remote quote has no address field and sends none', (
      WidgetTester tester,
    ) async {
      final sent = await mount(tester);
      await tickQuoteConfirmations(tester);
      expect(field(), findsNothing);
      await send(tester);
      expect(sent.single.containsKey('meetingAddress'), isFalse);
    });

    testWidgets('a consultation and a booking quote never ask', (
      WidgetTester tester,
    ) async {
      await mount(
        tester,
        extra: <String, dynamic>{
          'sessionMode': 'in_person',
          'appointmentPurpose': 'consultation',
        },
      );
      expect(field(), findsNothing);
      await mount(
        tester,
        booking: true,
        extra: <String, dynamic>{'sessionMode': 'in_person'},
      );
      expect(field(), findsNothing);
    });

    testWidgets(
      'at 200% text the address field and its helper do not overflow',
      (WidgetTester tester) async {
        await mount(
          tester,
          textScale: 2,
          extra: <String, dynamic>{'sessionMode': 'in_person'},
        );
        await tickQuoteConfirmations(tester);
        await type(tester, '123 Ayala Ave, Makati City');
        expect(canSend(tester), isTrue);
        expect(tester.takeException(), isNull);
      },
    );
  });
  group('SHIP-16: remarks on a ₱0 fee', () {
    Finder remarks() => find.byType(EnpQuoteFeeRemarks);

    Future<void> setFee(WidgetTester tester, Finder field, String v) async {
      await tester.ensureVisible(field);
      await tester.pumpAndSettle();
      await tester.enterText(field, v);
      await tester.pumpAndSettle();
    }

    testWidgets('a line at 0 shows the field, holds Send, and sends the text', (
      WidgetTester tester,
    ) async {
      final sent = await mount(
        tester,
        files: <Map<String, dynamic>>[file('file-1', fee: 0)],
      );
      await tickQuoteConfirmations(tester);
      expect(remarks(), findsOneWidget);
      expect(canSend(tester), isFalse);
      expect(find.text('Enter remarks when the fee is ₱0.'), findsWidgets);
      await fillQuoteFeeRemarks(tester);
      expect(canSend(tester), isTrue);
      await send(tester);
      final line = (sent.single['lineItems'] as List).single as Map;
      expect(line['feeRemarks'], 'Pro bono or legal aid');
    });

    testWidgets('a priced line shows no field and sends no remarks', (
      WidgetTester tester,
    ) async {
      final sent = await mount(tester);
      await tickQuoteConfirmations(tester);
      expect(remarks(), findsNothing);
      await send(tester);
      final line = (sent.single['lineItems'] as List).single as Map;
      expect(line.containsKey('feeRemarks'), isFalse);
    });

    testWidgets('typing a fee hides the field again', (
      WidgetTester tester,
    ) async {
      await mount(
        tester,
        files: <Map<String, dynamic>>[file('file-1', fee: 0)],
      );
      expect(remarks(), findsOneWidget);
      await setFee(
        tester,
        find.widgetWithText(TextFormField, 'Document fee (PHP)'),
        '300',
      );
      expect(remarks(), findsNothing);
    });

    testWidgets('a ₱0 consultation needs remarks and sends quoteFeeRemarks', (
      WidgetTester tester,
    ) async {
      final sent = await mount(
        tester,
        files: <Map<String, dynamic>>[],
        extra: <String, dynamic>{
          'appointmentPurpose': 'consultation',
          'quoteFeePhp': 0,
        },
      );
      expect(remarks(), findsOneWidget);
      expect(canSend(tester), isFalse);
      await fillQuoteFeeRemarks(tester);
      await send(tester);
      expect(sent.single['consultationFeePhp'], 0);
      expect(sent.single['quoteFeeRemarks'], 'Pro bono or legal aid');
    });

    testWidgets(
      'a priced consultation shows no field; extra documents are told '
      'their fee is included',
      (WidgetTester tester) async {
        final sent = await mount(
          tester,
          files: <Map<String, dynamic>>[file('file-1'), file('file-2')],
          extra: <String, dynamic>{
            'appointmentPurpose': 'consultation',
            'quoteFeePhp': 50,
          },
        );
        expect(remarks(), findsNothing);
        await tickQuoteConfirmations(tester);
        await send(tester);
        final lines = sent.single['lineItems'] as List;
        expect((lines[0] as Map).containsKey('feeRemarks'), isFalse);
        expect((lines[1] as Map)['feeRemarks'], consultationIncludedRemark);
        expect(sent.single.containsKey('quoteFeeRemarks'), isFalse);
      },
    );

    testWidgets('remarks stop at the server maximum', (
      WidgetTester tester,
    ) async {
      await mount(
        tester,
        files: <Map<String, dynamic>>[file('file-1', fee: 0)],
      );
      final field = find.descendant(
        of: remarks(),
        matching: find.byType(TextField),
      );
      await tester.ensureVisible(field);
      await tester.enterText(field, 'x' * 600);
      await tester.pumpAndSettle();
      expect(
        tester.widget<TextField>(field).controller!.text.length,
        feeRemarksMaxLength,
      );
    });

    testWidgets('at 200% text the remarks field and chips do not overflow', (
      WidgetTester tester,
    ) async {
      await mount(
        tester,
        textScale: 2,
        files: <Map<String, dynamic>>[file('file-1', fee: 0)],
      );
      await tickQuoteConfirmations(tester);
      await fillQuoteFeeRemarks(tester);
      expect(canSend(tester), isTrue);
      expect(tester.takeException(), isNull);
    });
  });
  group('SHIP-17: hybrid needs three signers', () {
    Future<void> setSigners(WidgetTester tester, int count) async {
      final Finder count0 = find.widgetWithText(
        DropdownButtonFormField<int>,
        'Number of signers',
      );
      await tester.ensureVisible(count0);
      await tester.pumpAndSettle();
      await tester.tap(count0);
      await tester.pumpAndSettle();
      await tester.tap(find.text('$count signers').last);
      await tester.pumpAndSettle();
    }

    const String sentence =
        'Hybrid sessions need at least 3 signers (the notary, the client, and at least '
        'one more). Add a witness or another principal, or use a remote or in-person '
        'session.';

    testWidgets('two signers cannot be sent, three can', (
      WidgetTester tester,
    ) async {
      final sent = await mount(
        tester,
        extra: <String, dynamic>{'sessionMode': 'hybrid'},
      );
      await tickQuoteConfirmations(tester);
      await fillQuoteFeeRemarks(tester);
      expect(canSend(tester), isFalse);
      expect(find.text(sentence), findsOneWidget);

      await setSigners(tester, 3);
      expect(canSend(tester), isTrue);
      await send(tester);
      final line = (sent.single['lineItems'] as List).single as Map;
      expect(line['expectedSessionSignerCount'], 3);
    });

    testWidgets('saved participants seat the session, as the server counts', (
      WidgetTester tester,
    ) async {
      await mount(
        tester,
        extra: <String, dynamic>{
          'sessionMode': 'hybrid',
          'hybridParticipants': <Map<String, dynamic>>[
            <String, dynamic>{
              'role': 'witness',
              'email': 'wit@example.com',
              'appearanceMode': 'remote',
            },
          ],
        },
      );
      await tickQuoteConfirmations(tester);
      expect(canSend(tester), isTrue);
    });

    testWidgets('a remote quote and a hybrid consultation are unchanged', (
      WidgetTester tester,
    ) async {
      await mount(tester);
      await tickQuoteConfirmations(tester);
      expect(canSend(tester), isTrue);
      await mount(
        tester,
        extra: <String, dynamic>{
          'sessionMode': 'hybrid',
          'appointmentPurpose': 'consultation',
          'quoteFeePhp': 50,
        },
      );
      await tickQuoteConfirmations(tester);
      expect(find.text(sentence), findsNothing);
      // The consultation's own acknowledgment still holds Send; nothing else does.
      expect(find.byKey(const Key('enp-quote-confirm-hint')), findsNothing);
    });
  });
}
