import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dio/dio.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/cancel_reason.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/features/request/presentation/widgets/appointment_cancel_sheet.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// Records what the client posted, and answers like the server would.
class _Con3Captured implements HttpClientAdapter {
  final List<RequestOptions> options = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    this.options.add(options);
    return ResponseBody.fromString(
      '{"id":"a9","referenceNumber":"APT-9"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// Records what the client posted, and answers like the server would.
class _Con4Captured implements HttpClientAdapter {
  final List<RequestOptions> options = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    this.options.add(options);
    return ResponseBody.fromString(
      '{"id":"a9","referenceNumber":"APT-9"}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// Answers the quote-payment sequence the way the server would for a consultation.
class _Con7Scripted implements HttpClientAdapter {
  final List<RequestOptions> posts = <RequestOptions>[];
  int _statusReads = 0;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.method == 'POST') posts.add(options);
    final String path = options.path;
    final Map<String, Object?> breakdown = <String, Object?>{
      'notarialFeePhp': 100,
      'qreditsConsumed': 2,
      'qreditsFeePhp': 100,
      'convenienceFeePhp': 0,
      'processingFeePhp': 15,
      'vatPhp': 26,
      'totalPhp': 241,
    };
    Map<String, Object?> reply;
    if (options.method == 'GET' && path.endsWith('/booking-quote/payment')) {
      // First read: unpaid (startQuotePayment checks before asking for a checkout).
      // Second read: paid, after the provider settled.
      final bool paid = _statusReads++ > 0;
      reply = <String, Object?>{
        'appointmentId': 'apt-1',
        'paid': paid,
        'totalFeePhp': 241,
        'breakdown': breakdown,
        if (paid) 'paymentIntentId': 'pi_123',
        if (paid) 'paymentProvider': 'altpaynet',
      };
    } else if (path.endsWith('/booking-quote/payment')) {
      reply = <String, Object?>{
        'appointmentId': 'apt-1',
        'paid': false,
        'totalFeePhp': 241,
        'checkoutUrl': 'https://pay.example/checkout',
        'breakdown': breakdown,
      };
    } else if (path.contains('accept')) {
      reply = <String, Object?>{'ok': true};
    } else {
      // The quote-appointment staging call.
      reply = <String, Object?>{'appointmentId': 'apt-1'};
    }
    return ResponseBody.fromString(
      jsonEncode(reply),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// Consultation money: price, recording, upload cap, fee card, payment path, cancellation (CON-20, PAL-71).
///
/// One file per area of the consultation flow, as CON-20 lays it out. Each group below is
/// one ticket's tests, opened by that ticket's own note: what was wrong, the server rule it
/// follows, and the file that rule or arithmetic was transcribed from. The `CONn-Tnn` ids
/// are the audit's, unchanged.
void main() {
  // CON-2 (PAL-53) — the consultation figure is the lawyer's fee, and says so.
  //
  // Product rule (2026-10-06): the client pays the lawyer's fee plus payment processing
  // and VAT; Qredits are the ENP's. So the review step may show the lawyer's fee before a
  // quote exists, but never under a word that reads as the amount charged, and the card
  // itself names what is added. These assert the English copy itself, because the defect
  // was the wording, not the arithmetic. The figures (₱50 per 30 minutes, ₱300 for three
  // hours) are the contract's own: `CONSULTATION_RATE_PHP_PER_STEP = 50` and
  // `consultationFeePhpForDuration` in
  // `packages/contracts/src/modules/v1/document-review-requests/consultation-duration.ts`.
  // They are asserted as literals the user reads, not computed by the test.
  //
  // **CON2-T01 is not built, on purpose.** It tested a client-side "platform Qredits"
  // estimate; the product rule above makes Qredits the ENP's, so no estimate is shown to the
  // client. The server still bills them to the client, which is PAL-73 (CON-BE-1).
  group(
    "CON-2 (PAL-53) — the consultation figure is the lawyer's fee, and says so.",
    () {
      TestWidgetsFlutterBinding.ensureInitialized();

      Widget step(RequestStep step, RequestDraft draft) => RequestWizardScreen(
        step: step,
        draft: draft,
        onBack: () {},
        onDraftChanged: (RequestDraft _) {},
        onAdvance: () {},
      );

      RequestDraft consultation(int minutes) => RequestDraft(
        purpose: AppointmentPurpose.consultation,
        consultationDurationMinutes: minutes,
        mode: SessionMode.remote,
      );

      Finder inFeeCard(Finder matching) => find.descendant(
        of: find.byKey(const Key('request-review-consultation-fee')),
        matching: matching,
      );

      testWidgets('CON2-T02: a 30-minute consultation shows the lawyer\'s fee, '
          'labelled as such, with what is added in the same card', (
        WidgetTester tester,
      ) async {
        await pumpComponent(
          tester,
          step(RequestStep.review, consultation(30)),
          chrome: PumpChrome.page,
          theme: AppTheme.light(),
        );

        expect(inFeeCard(find.text("Lawyer's fee")), findsOneWidget);
        expect(inFeeCard(find.text(PhFormats.currency(50))), findsOneWidget);
        expect(
          inFeeCard(
            find.text(
              'Payment processing and VAT are added at checkout. '
              'You pay only after the lawyer accepts.',
            ),
          ),
          findsOneWidget,
        );
        expect(
          find.text('Consultation fee'),
          findsNothing,
          reason: 'the old label read as the amount charged',
        );
      });

      testWidgets(
        'CON2-T03: a 3-hour consultation shows a ₱300 lawyer\'s fee',
        (WidgetTester tester) async {
          await pumpComponent(
            tester,
            step(RequestStep.review, consultation(180)),
            chrome: PumpChrome.page,
            theme: AppTheme.light(),
          );
          expect(inFeeCard(find.text(PhFormats.currency(300))), findsOneWidget);
          expect(inFeeCard(find.text("Lawyer's fee")), findsOneWidget);
        },
      );

      testWidgets(
        'CON2-T04: the length picker says its rate is the lawyer\'s fee',
        (WidgetTester tester) async {
          await pumpComponent(
            tester,
            step(RequestStep.mode, consultation(30)),
            chrome: PumpChrome.page,
            theme: AppTheme.light(),
          );
          expect(
            find.text(
              "The lawyer's fee is ${PhFormats.currency(50)} per 30 minutes. "
              'You can book up to 3 hours.',
            ),
            findsOneWidget,
          );
        },
      );
    },
  );

  // CON-3 (PAL-54) — a consultation is never asked about recording.
  //
  // The server refuses to record a consultation (`sessions.service.ts`, "Server recording is
  // not used for consultation sessions") and still adds a Qredit for the opt-in
  // (`estimateConsultationSessionTokenCharge`). So the question on the phone could only ever
  // buy nothing. These pin the client half: the question is not drawn, the draft does not
  // wait for an answer to it, and `true` never leaves the phone for a consultation.
  group('CON-3 (PAL-54) — a consultation is never asked about recording.', () {
    TestWidgetsFlutterBinding.ensureInitialized();

    Widget modeStep(RequestDraft draft) => RequestWizardScreen(
      step: RequestStep.mode,
      draft: draft,
      onBack: () {},
      onDraftChanged: (RequestDraft _) {},
      onAdvance: () {},
    );

    testWidgets(
      'CON3-T01: the mode step asks about recording for a remote notarisation only',
      (WidgetTester tester) async {
        await pumpComponent(
          tester,
          modeStep(
            const RequestDraft(
              purpose: AppointmentPurpose.consultation,
              consultationDurationMinutes: 30,
              mode: SessionMode.remote,
            ),
          ),
          chrome: PumpChrome.page,
          theme: AppTheme.light(),
        );
        expect(
          find.byKey(const Key('request-mode-recording')),
          findsNothing,
          reason: 'the server never records a consultation',
        );

        await pumpComponent(
          tester,
          modeStep(
            const RequestDraft(
              purpose: AppointmentPurpose.notarization,
              mode: SessionMode.remote,
            ),
          ),
          chrome: PumpChrome.page,
          theme: AppTheme.light(),
        );
        expect(find.byKey(const Key('request-mode-recording')), findsOneWidget);
      },
    );

    test('CON3-T02: a remote consultation is complete at the mode step with no '
        'recording answer', () {
      final RequestDraft draft = RequestDraft(
        purpose: AppointmentPurpose.consultation,
        consultationDurationMinutes: 30,
        mode: SessionMode.remote,
        // `WN-288` — the step also asks when, since the create contract refuses a
        // consultation without exactly one future requested time.
        scheduledAt: DateTime.now().add(const Duration(days: 1)),
      );
      expect(draft.clientRecordingRequested, isNull);
      expect(draft.isComplete(RequestStep.mode), isTrue);

      // A remote notarisation still waits for the answer.
      expect(
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
          mode: SessionMode.remote,
        ).isComplete(RequestStep.mode),
        isFalse,
      );
    });

    test(
      'CON3-T03: switching a recording opt-in to a consultation drops it',
      () {
        const RequestDraft notarisation = RequestDraft(
          purpose: AppointmentPurpose.notarization,
          mode: SessionMode.remote,
          clientRecordingRequested: true,
        );
        final RequestDraft consultation = notarisation.withPurpose(
          AppointmentPurpose.consultation,
        );
        expect(consultation.clientRecordingRequested, isNull);
        expect(consultation.recordingPreferenceToSend, isFalse);
      },
    );

    test(
      'CON3-T04: a consultation submit never carries clientRecordingRequested: true',
      () async {
        final _Con3Captured captured = _Con3Captured();
        // A draft restored from before this change can still hold `true`.
        await HttpRequestClient(shellLike(captured)).submit(
          const RequestDraft(
            purpose: AppointmentPurpose.consultation,
            consultationDurationMinutes: 30,
            mode: SessionMode.remote,
            clientRecordingRequested: true,
          ),
        );
        final Map<String, Object?> body =
            jsonDecode(jsonEncode(captured.options.single.data))
                as Map<String, Object?>;
        expect(body.containsKey('clientRecordingRequested'), isTrue);
        expect(body['clientRecordingRequested'], isFalse);
      },
    );
  });

  // CON-4 (PAL-55) — a consultation carries no upload cap.
  //
  // The 25 and 50 MB tiers are `DOCUMENT_UPLOAD_LIMIT_BASE_MB` / `_MAX_MB`
  // (`packages/contracts/src/modules/v1/document-review-requests/document-upload-limit.ts`).
  // A consultation is created with `skipTotalSizeLimit: true`, so a cap on it limits
  // nothing, yet `estimateConsultationSessionTokenCharge` adds a Qredit when the cap is 50.
  // Web omits the key for a consultation (`principal-upload-document-form.tsx`); these pin
  // the phone to the same, including for a 50 MB choice carried over from a notarisation.
  group('CON-4 (PAL-55) — a consultation carries no upload cap.', () {
    Future<Map<String, Object?>> submitted(RequestDraft draft) async {
      final _Con4Captured captured = _Con4Captured();
      await HttpRequestClient(shellLike(captured)).submit(draft);
      return jsonDecode(jsonEncode(captured.options.single.data))
          as Map<String, Object?>;
    }

    test(
      'CON4-T01: a consultation create body has no uploadLimitMb key',
      () async {
        final Map<String, Object?> body = await submitted(
          const RequestDraft(
            purpose: AppointmentPurpose.consultation,
            consultationDurationMinutes: 30,
            mode: SessionMode.remote,
            uploadLimitMb: uploadLimitMaxMb,
          ),
        );
        expect(body.containsKey('uploadLimitMb'), isFalse);
      },
    );

    test('CON4-T02: a notarisation at 50 MB still sends it', () async {
      final Map<String, Object?> body = await submitted(
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
          mode: SessionMode.remote,
          clientRecordingRequested: false,
          uploadLimitMb: uploadLimitMaxMb,
          documents: <RequestDocument>[
            RequestDocument(fileObjectIds: <String>['f1'], title: ''),
          ],
        ),
      );
      expect(body['uploadLimitMb'], uploadLimitMaxMb);
    });

    test(
      'CON4-T03: switching a 50 MB draft to a consultation resets the cap',
      () {
        const RequestDraft notarisation = RequestDraft(
          purpose: AppointmentPurpose.notarization,
          uploadLimitMb: uploadLimitMaxMb,
        );
        expect(
          notarisation
              .withPurpose(AppointmentPurpose.consultation)
              .uploadLimitMb,
          uploadLimitBaseMb,
        );
      },
    );
  });

  // CON-5 (PAL-56) — the fee card draws every part its own consistency check counts.
  //
  // `FeeBreakdown.isConsistent` sums five parts, including `qreditsFeePhp`, and the card
  // drew four, so a consultation's itemisation visibly stopped short of its total. The
  // Qredits row is drawn whenever the server sends one (web calls it "Platform fee"), and a
  // guaranteed-zero convenience row is not drawn at all. The 50 / 50 / 15 / 14 = 129 fixture
  // is a server breakdown in the shape of `MeetingFeeBreakdownSchema`
  // (`packages/contracts/src/modules/v1/appointments/appointments.schema.ts`), as
  // `resolveMeetingPaymentFees` builds it (`apps/backend/src/modules/v1/appointments/lib/
  // meeting-payment-breakdown.ts`). The card adds nothing up itself; the tests assert it
  // draws the server's parts.
  group(
    'CON-5 (PAL-56) — the fee card draws every part its own consistency check counts.',
    () {
      TestWidgetsFlutterBinding.ensureInitialized();

      Future<void> pumpCard(WidgetTester tester, FeeBreakdown fee) =>
          pumpComponent(
            tester,
            RequestFeeCard(fee: fee),
            chrome: PumpChrome.component,
            theme: AppTheme.light(),
          );

      testWidgets(
        'CON5-T01: a consultation-shaped breakdown shows five amounts summing to the total',
        (WidgetTester tester) async {
          const FeeBreakdown fee = FeeBreakdown(
            notarialFeePhp: 50,
            qreditsConsumed: 1,
            qreditsFeePhp: 50,
            convenienceFeePhp: 0,
            processingFeePhp: 15,
            vatPhp: 14,
            totalPhp: 129,
          );
          expect(fee.isConsistent, isTrue);
          await pumpCard(tester, fee);

          expect(find.text('Platform fee'), findsOneWidget);
          // Two ₱50 rows (lawyer, platform), processing, VAT, and the total.
          expect(find.text(PhFormats.currency(50)), findsNWidgets(2));
          expect(find.text(PhFormats.currency(15)), findsOneWidget);
          expect(find.text(PhFormats.currency(14)), findsOneWidget);
          expect(find.text(PhFormats.currency(129)), findsOneWidget);
          expect(50 + 50 + 15 + 14, 129);
        },
      );

      testWidgets('CON5-T02: a zero convenience fee draws no convenience row', (
        WidgetTester tester,
      ) async {
        await pumpCard(
          tester,
          const FeeBreakdown(
            notarialFeePhp: 100,
            convenienceFeePhp: 0,
            processingFeePhp: 15,
            vatPhp: 14,
            totalPhp: 129,
          ),
        );
        expect(find.text('Service fee'), findsNothing);
        expect(
          find.text('Platform fee'),
          findsNothing,
          reason: 'no Qredits on this quote, so no platform row either',
        );
      });

      testWidgets(
        'CON5-T03: an inconsistent breakdown still shows the total alone',
        (WidgetTester tester) async {
          const FeeBreakdown fee = FeeBreakdown(
            notarialFeePhp: 50,
            qreditsFeePhp: 50,
            convenienceFeePhp: 0,
            processingFeePhp: 15,
            vatPhp: 14,
            totalPhp: 200,
          );
          expect(fee.isConsistent, isFalse);
          await pumpCard(tester, fee);
          expect(find.text('Platform fee'), findsNothing);
          expect(find.text('Notarial fee'), findsNothing);
          expect(find.text(PhFormats.currency(200)), findsOneWidget);
        },
      );

      testWidgets(
        'CON5-T04: the platform row is read with its label and amount',
        (WidgetTester tester) async {
          final SemanticsHandle handle = tester.ensureSemantics();
          await pumpCard(
            tester,
            const FeeBreakdown(
              notarialFeePhp: 50,
              qreditsConsumed: 1,
              qreditsFeePhp: 50,
              convenienceFeePhp: 0,
              processingFeePhp: 15,
              vatPhp: 14,
              totalPhp: 129,
            ),
          );
          final Finder row = find.ancestor(
            of: find.text('Platform fee'),
            matching: find.byType(MergeSemantics),
          );
          expect(
            row,
            findsOneWidget,
            reason: 'label and amount are one announcement',
          );
          final SemanticsNode node = tester.getSemantics(row.first);
          final String spoken = node.getSemanticsData().label;
          expect(spoken, contains('Platform fee'));
          expect(spoken, contains(PhFormats.currency(50)));
          handle.dispose();
        },
      );
    },
  );

  // CON-7 (PAL-58) — the consultation money path, pinned in the shape it actually carries.
  //
  // A consultation quote has no document lines, a platform breakdown, a length, possibly
  // offered times, and is remote only. Every branch below already existed and had only
  // been exercised with a notarisation.
  //
  // **The payloads are built from the contracts, not recorded from staging**
  // (`DocumentReviewRequestSchema` in `document-review-requests/document-review-requests
  // .schema.ts`, `MeetingPaymentStatusSchema` in `appointments/appointments.schema.ts`,
  // both under `packages/contracts/src/modules/v1/`): no consultation quote existed on
  // staging to record. The live proof is CON-21's device pass.
  group(
    'CON-7 (PAL-58) — the consultation money path, pinned in the shape it actually carries.',
    () {
      TestWidgetsFlutterBinding.ensureInitialized();

      BookingQuote consultation({
        SessionMode? mode = SessionMode.remote,
        List<DateTime> slots = const <DateTime>[],
      }) => BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 50,
        isPaid: false,
        sessionMode: mode,
        purpose: AppointmentPurpose.consultation,
        durationMinutes: 60,
        offeredSlots: slots,
      );

      group('CON7-T01: a consultation quote is itemisable and adds up', () {
        test('with the Qredits line the server bills today', () {
          const FeeBreakdown fee = FeeBreakdown(
            notarialFeePhp: 100,
            qreditsConsumed: 2,
            qreditsFeePhp: 100,
            convenienceFeePhp: 0,
            processingFeePhp: 15,
            vatPhp: 26,
            totalPhp: 241,
          );
          final BookingQuote quote = consultation().withCharge(
            const QuotePayment(
              appointmentId: 'a1',
              isPaid: false,
              totalFeePhp: 241,
              breakdown: fee,
            ),
          );
          expect(quote.documentLines, isEmpty);
          expect(quote.isItemisable, isTrue);
          expect(100 + 100 + 0 + 15 + 26, quote.totalFeePhp);
        });

        test('without it, once CON-BE-1 lands', () {
          const FeeBreakdown fee = FeeBreakdown(
            notarialFeePhp: 100,
            convenienceFeePhp: 0,
            processingFeePhp: 15,
            vatPhp: 14,
            totalPhp: 129,
          );
          final BookingQuote quote = consultation().withCharge(
            const QuotePayment(
              appointmentId: 'a1',
              isPaid: false,
              totalFeePhp: 129,
              breakdown: fee,
            ),
          );
          expect(quote.isItemisable, isTrue);
        });
      });

      test(
        'CON7-T02: a consultation never allows cash, at any session mode',
        () {
          for (final SessionMode? mode in <SessionMode?>[
            ...SessionMode.values,
            null,
          ]) {
            expect(
              consultation(mode: mode).allowsCashPayment,
              isFalse,
              reason: 'mode $mode',
            );
          }
        },
      );

      testWidgets(
        'CON7-T03: offered times block accepting until one is chosen, and say why',
        (WidgetTester tester) async {
          final List<DateTime?> accepted = <DateTime?>[];
          await pumpComponent(
            tester,
            BookingQuoteScreen(
              quote:
                  consultation(
                    slots: <DateTime>[
                      // Two: a single offered time is the booked time (QTIME-T02).
                      DateTime.utc(2026, 10, 7, 6),
                      DateTime.utc(2026, 10, 8, 6),
                    ],
                  ).withCharge(
                    const QuotePayment(
                      appointmentId: 'a1',
                      isPaid: false,
                      totalFeePhp: 129,
                      breakdown: FeeBreakdown(
                        notarialFeePhp: 100,
                        convenienceFeePhp: 0,
                        processingFeePhp: 15,
                        vatPhp: 14,
                        totalPhp: 129,
                      ),
                    ),
                  ),
              onAccept: accepted.add,
              onPay: accepted.add,
              onCancel: () {},
              onBack: () {},
            ),
            chrome: PumpChrome.page,
            theme: AppTheme.light(),
          );
          expect(
            find.text('Choose one of the times above first.'),
            findsOneWidget,
          );
          expect(accepted, isEmpty);
        },
      );

      test(
        'CON7-T04: accept, pay, then status ends paid with a receipt',
        () async {
          final _Con7Scripted server = _Con7Scripted();
          final HttpRequestClient client = HttpRequestClient(shellLike(server));

          final QuotePayment started = await client.startQuotePayment('r1');
          expect(started.appointmentId, 'apt-1');
          expect(started.checkoutUrl, 'https://pay.example/checkout');

          final QuotePayment status = await client.quotePaymentStatus('apt-1');
          expect(status.isPaid, isTrue);
          expect(status.reference, 'pi_123');
          expect(status.hasReceipt, isTrue);

          await client.acceptReviewQuote('r1', wasPaidOnline: true);
          final Map<String, Object?> body =
              jsonDecode(jsonEncode(server.posts.last.data))
                  as Map<String, Object?>;
          expect(body['paymentMethod'], 'online');
          expect(body.containsKey('selectedSlot'), isFalse);
        },
      );
    },
  );

  // CON-16 (PAL-67) — cancelling a consultation.
  //
  // Read from the server, not assumed: the reasons are one client list chosen by who
  // cancels (`appointment-cancel-reasons.ts`), and the fee is the client's cancellation
  // count alone (`WalletService.getClientCancelPreview`). So a consultation is offered the
  // same codes and shown the server's own preview; only the words name a lawyer.
  group('CON-16 (PAL-67) — cancelling a consultation.', () {
    TestWidgetsFlutterBinding.ensureInitialized();

    test('CON16-T05: cancelling targets the booked appointment, not the request '
        '(device pass, 2026-10-06)', () {
      // The quote screen is opened by the **review request** id (the Documents row and the
      // "Your quote is ready" alert both do). Cancel and its preview are appointment
      // endpoints, so sending that id asked for appointment `c8df3633…`, which does not
      // exist: "We couldn't check what cancelling would cost", every time. The booked
      // appointment is the quote's own `quoteAppointmentId` (`fca9b692…` on staging).
      const BookingQuote booked = BookingQuote(
        appointmentId: 'review-1',
        isPaymentRequired: true,
        totalFeePhp: 174,
        isPaid: true,
        quoteAppointmentId: 'appt-1',
        purpose: AppointmentPurpose.consultation,
      );
      expect(BookingQuoteRoute.cancelTargetOf(booked, 'review-1'), 'appt-1');
      // A quote with no staging appointment (a free one) keeps the id it was opened with.
      expect(
        BookingQuoteRoute.cancelTargetOf(
          const BookingQuote(
            appointmentId: 'appt-2',
            isPaymentRequired: false,
            totalFeePhp: 0,
            isPaid: false,
          ),
          'appt-2',
        ),
        'appt-2',
      );
      expect(BookingQuoteRoute.cancelTargetOf(null, 'appt-3'), 'appt-3');
    });

    /// A recorded `GET /appointments/{id}/cancel-preview` body, shaped by
    /// `ClientCancelPreviewSchema` (`wallet.schema.ts`): a second cancellation, so the
    /// ₱50 fee is deferred to the next quote and the ₱150 already paid becomes credit.
    const Map<String, Object?> recordedPreview = <String, Object?>{
      'appointmentId': 'appt-1',
      'isFirstFreeCancellation': false,
      'cancellationFeePhp': 50,
      'reusableTokenCreditTokens': 0,
      'reusableTokenCreditPhp': 0,
      'creditToTokenPhp': 150,
      'creditToTokenTokens': 3,
      'requiresCancellationFeePayment': false,
      'deferFeeToNextQuotePhp': 50,
      'netTokenCreditAfterCancelPhp': 150,
      'netTokenCreditAfterCancelTokens': 3,
    };

    Future<void> pumpSheet(
      WidgetTester tester, {
      required bool isConsultation,
    }) async {
      await pumpComponent(
        tester,
        AppointmentCancelSheet(
          appointmentId: 'appt-1',
          loadPreview: (_) async => CancelPreview.fromJson(recordedPreview)!,
          isConsultation: isConsultation,
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('CON16-T01: a consultation is offered the server\'s reasons, '
        'worded for a lawyer', (tester) async {
      await pumpSheet(tester, isConsultation: true);
      expect(find.text('I found another lawyer'), findsOneWidget);
      expect(find.textContaining('notary'), findsNothing);
      expect(find.textContaining('Notary'), findsNothing);
      // Same six codes as a notarisation: the server has one client list.
      expect(ClientCancelReason.values.map((r) => r.code), <String>[
        'schedule_conflict',
        'change_of_plans',
        'found_another_notary',
        'documents_not_ready',
        'personal_emergency',
        'other',
      ]);
    });

    testWidgets(
      'CON16-T01: the code sent is unchanged; only the words differ',
      (tester) async {
        await pumpSheet(tester, isConsultation: true);
        final BuildContext context = tester.element(
          find.byType(AppointmentCancelSheet),
        );
        final AppL10n l10n = AppL10n.of(context);
        expect(
          ClientCancelReason.foundAnotherNotary.reasonTextOf(
            l10n,
            isConsultation: true,
          ),
          'I found another lawyer',
        );
        expect(
          ClientCancelReason.foundAnotherNotary.code,
          'found_another_notary',
        );
      },
    );

    testWidgets('CON16-T02: the previewed fee is the recorded server preview', (
      tester,
    ) async {
      await pumpSheet(tester, isConsultation: true);
      expect(
        find.textContaining('cancellation fee will be added to your next paid'),
        findsOneWidget,
      );
      expect(find.textContaining('₱50'), findsWidgets);
      expect(find.textContaining('₱150'), findsWidgets);
    });

    testWidgets('CON16-T03: a notarisation cancellation is unchanged', (
      tester,
    ) async {
      await pumpSheet(tester, isConsultation: false);
      expect(find.text('I found another notary'), findsOneWidget);
      expect(find.text('I found another lawyer'), findsNothing);
    });
  });
}
