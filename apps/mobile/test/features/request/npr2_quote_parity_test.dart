import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/cancel_reason.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';

/// NPR-2 — the quote states the whole arrangement, and cash is a real way out of it.
///
/// Two differences from web this ticket closes: mobile could accept a quote only by paying
/// online, and its quote model carried no signing mode, signer count, roles or per-signer
/// schedules — so a principal could not see that two other people were expected, nor that
/// their own slot was an hour after everybody else's.
void main() {
  BookingQuote quote({
    SessionMode? mode = SessionMode.inPerson,
    int total = 500,
    List<QuotedDocument> lines = const <QuotedDocument>[],
  }) => BookingQuote(
    appointmentId: 'a-1',
    isPaymentRequired: total > 0,
    totalFeePhp: total,
    isPaid: false,
    sessionMode: mode,
    documentLines: lines,
  );

  group('NPR2 — cash follows the server rule, not the client\'s convenience', () {
    test('an in-person quote may be settled in cash', () {
      // `bookingQuoteCashAllowed(sessionMode)` is `in_person`, and nothing else.
      expect(quote(mode: SessionMode.inPerson).allowsCashPayment, isTrue);
    });

    test('remote and hybrid never offer cash', () {
      // The server refuses these outright — "Remote appointments must be paid from your
      // wallet before confirmation" — so offering the control would offer an action that
      // cannot finish.
      expect(quote(mode: SessionMode.remote).allowsCashPayment, isFalse);
      expect(quote(mode: SessionMode.hybrid).allowsCashPayment, isFalse);
    });

    test('an unstated mode offers cash to nobody', () {
      // The safe direction is the path the server always accepts.
      expect(quote(mode: null).allowsCashPayment, isFalse);
    });

    test('a video quote must be paid online before it confirms', () {
      expect(quote(mode: SessionMode.remote).requiresOnlinePayment, isTrue);
      expect(quote(mode: SessionMode.inPerson).requiresOnlinePayment, isFalse);
      // Nothing to pay is nothing to require.
      expect(
        quote(mode: SessionMode.remote, total: 0).requiresOnlinePayment,
        isFalse,
      );
    });

    test('isVideoMeeting is derived from the mode, so it cannot disagree', () {
      expect(quote(mode: SessionMode.remote).isVideoMeeting, isTrue);
      expect(quote(mode: SessionMode.hybrid).isVideoMeeting, isTrue);
      expect(quote(mode: SessionMode.inPerson).isVideoMeeting, isFalse);
    });
  });

  group('NPR2 — the signing plan is the ENP\'s, read whole', () {
    SigningPlan planFrom(List<Map<String, Object?>> slots, {int? count}) =>
        SigningPlan.fromJson(<String, Object?>{
          'signingMode': 'live',
          'expectedSessionSignerCount': ?count,
          'sessionSignerRoles': <String>['enp', 'principal', 'witness'],
          'sessionSignerSlots': slots,
        });

    test('mode, count, roles and slots all survive the read', () {
      final SigningPlan plan = planFrom(
        <Map<String, Object?>>[
          <String, Object?>{
            'role': 'principal',
            'scheduledAt': '2026-09-01T06:00:00.000Z',
          },
          <String, Object?>{
            'role': 'enp',
            'scheduledAt': '2026-09-01T06:00:00.000Z',
          },
        ],
        count: 3,
      );

      expect(plan.signingMode, SigningMode.live);
      expect(plan.expectedSignerCount, 3);
      expect(plan.roles, <SessionSignerRole>[
        SessionSignerRole.enp,
        SessionSignerRole.principal,
        SessionSignerRole.witness,
      ]);
      expect(plan.slots.length, 2);
      expect(plan.isStated, isTrue);
    });

    test('shared schedules collapse to one meeting', () {
      // `areSignerSchedulesShared` — to the minute, so two slots seconds apart are one
      // meeting rather than two.
      final SigningPlan plan = planFrom(<Map<String, Object?>>[
        <String, Object?>{
          'role': 'principal',
          'scheduledAt': '2026-09-01T06:00:00.000Z',
        },
        <String, Object?>{
          'role': 'witness',
          'scheduledAt': '2026-09-01T06:00:42.000Z',
        },
      ]);

      expect(plan.schedulesAreShared, isTrue);
      expect(plan.hasSplitSchedules, isFalse);
      expect(plan.distinctScheduledInstants.length, 1);
    });

    test('distinct schedules are a split, and are not collapsed', () {
      // `shouldSplitRenIntoChildMeetings`. Showing one time here would hide from the
      // principal that this is not a meeting everybody attends together.
      final SigningPlan plan = planFrom(<Map<String, Object?>>[
        <String, Object?>{
          'role': 'principal',
          'scheduledAt': '2026-09-01T06:00:00.000Z',
        },
        <String, Object?>{
          'role': 'witness',
          'scheduledAt': '2026-09-01T07:00:00.000Z',
        },
      ]);

      expect(plan.schedulesAreShared, isFalse);
      expect(plan.hasSplitSchedules, isTrue);
      expect(plan.distinctScheduledInstants.length, 2);
      expect(plan.nonEnpSlots.length, 2);
    });

    test('an ENP-only difference is not a split', () {
      // The contract mirrors the latest signer's time onto the ENP, so the ENP is never a
      // party to the shared-versus-split question.
      final SigningPlan plan = planFrom(<Map<String, Object?>>[
        <String, Object?>{
          'role': 'enp',
          'scheduledAt': '2026-09-01T07:00:00.000Z',
        },
      ]);

      expect(plan.nonEnpSlots, isEmpty);
      expect(plan.hasSplitSchedules, isFalse);
    });

    test('an unstated plan says so rather than inventing one', () {
      final SigningPlan plan = SigningPlan.fromJson(<String, Object?>{});

      expect(plan.isStated, isFalse);
      expect(plan.signingMode, isNull);
      expect(plan.expectedSignerCount, isNull);
      expect(plan.schedulesAreShared, isTrue);
    });

    test('an unrecognised signing mode is not read as live', () {
      // Defaulting an unknown mode to the one that asks the principal to sign in session
      // would put a signature prompt in front of someone whose document is pre-signed.
      expect(
        SigningPlan.fromJson(<String, Object?>{
          'signingMode': 'notarise_by_post',
        }).signingMode,
        isNull,
      );
    });

    test('a slot with an unreadable time is dropped, not shown at the epoch', () {
      final SigningPlan plan = SigningPlan.fromJson(<String, Object?>{
        'sessionSignerSlots': <Object?>[
          <String, Object?>{'role': 'principal', 'scheduledAt': 'soon'},
          <String, Object?>{
            'role': 'witness',
            'scheduledAt': '2026-09-01T06:00:00.000Z',
          },
        ],
      });

      expect(plan.slots.length, 1);
      expect(plan.slots.single.role, SessionSignerRole.witness);
    });

    test('the quote reads its plan from the quoted document lines', () {
      final BookingQuote value = quote(
        lines: <QuotedDocument>[
          QuotedDocument(
            label: 'Deed of Sale',
            feePhp: 500,
            plan: planFrom(
              <Map<String, Object?>>[
                <String, Object?>{
                  'role': 'principal',
                  'scheduledAt': '2026-09-01T06:00:00.000Z',
                },
              ],
              count: 2,
            ),
          ),
        ],
      );

      expect(value.plan.expectedSignerCount, 2);
      expect(quote().plan.isStated, isFalse);
    });
  });

  group('NPR2 — the receipt is the server\'s, field for field', () {
    QuotePayment paymentFrom(Map<String, Object?> json) =>
        HttpRequestClient.paymentForTest(json, fallbackId: 'a-1');

    test('reference, provider, method and settlement all survive the read', () {
      final QuotePayment receipt = paymentFrom(<String, Object?>{
        'appointmentId': 'a-1',
        'paid': true,
        'totalFeePhp': 1500,
        'paymentIntentId': 'pi_123',
        'paymentProvider': 'tlpe',
        'bookingPaymentMethod': 'online',
        'settlementStatus': 'settled',
        'settledAt': '2026-09-01T06:00:00.000Z',
      });

      expect(receipt.reference, 'pi_123');
      expect(receipt.provider, 'tlpe');
      expect(receipt.paymentMethod, 'online');
      expect(receipt.settlement, PaymentSettlement.settled);
      expect(receipt.settledAt, isNotNull);
      expect(receipt.hasReceipt, isTrue);
    });

    test('a cash booking settles outside the provider, and says so', () {
      final QuotePayment cash = paymentFrom(<String, Object?>{
        'paid': true,
        'paymentIntentId': 'pi_cash',
        'bookingPaymentMethod': 'cash',
        'settlementStatus': 'not_applicable',
      });

      // `not_applicable` is an answer, not an absence: a client told "pending" would wait
      // for a confirmation that never comes.
      expect(cash.settlement, PaymentSettlement.notApplicable);
      expect(cash.paymentMethod, 'cash');
    });

    test('an unpaid intent is not a receipt', () {
      final QuotePayment unpaid = paymentFrom(<String, Object?>{
        'paid': false,
        'paymentIntentId': 'pi_started',
      });

      expect(unpaid.hasReceipt, isFalse);
    });

    test('a paid payment with no reference is not a receipt either', () {
      expect(
        paymentFrom(<String, Object?>{'paid': true}).hasReceipt,
        isFalse,
        reason: 'a receipt with no reference is a number nobody can quote to support',
      );
    });

    test('refund and saved-credit state are reported, never computed', () {
      final QuotePayment released = paymentFrom(<String, Object?>{
        'paid': true,
        'paymentIntentId': 'pi_1',
        'refundRequestStatus': 'pending_approval',
        'releasedPaymentCreditPhp': 500,
      });

      expect(released.refundRequestStatus, 'pending_approval');
      expect(released.savedCreditPhp, 500);
    });

    test('an unreadable body is unpaid, not settled', () {
      final QuotePayment nothing = paymentFrom(<String, Object?>{});

      expect(nothing.isPaid, isFalse);
      expect(nothing.settlement, isNull);
      expect(nothing.savedCreditPhp, isNull);
    });
  });

  group('NPR2 — a cancellation reason travels as the contract expects', () {
    test('every preset carries the contract\'s own code', () {
      expect(
        ClientCancelReason.values.map((ClientCancelReason r) => r.code),
        <String>[
          'schedule_conflict',
          'change_of_plans',
          'found_another_notary',
          'documents_not_ready',
          'personal_emergency',
          'other',
        ],
      );
    });
  });

  group('NPR2 — the cancellation preview is the only authority on cost', () {
    test('a free cancellation is one with nothing to pay either way', () {
      const CancelPreview free = CancelPreview(
        appointmentId: 'a-1',
        isFirstFreeCancellation: true,
        cancellationFeePhp: 0,
        deferFeeToNextQuotePhp: 0,
        creditToTokenPhp: 0,
      );

      expect(free.isFree, isTrue);
    });

    test('a deferred fee is not a free cancellation', () {
      const CancelPreview deferred = CancelPreview(
        appointmentId: 'a-1',
        isFirstFreeCancellation: false,
        cancellationFeePhp: 0,
        deferFeeToNextQuotePhp: 75,
        creditToTokenPhp: 500,
      );

      expect(
        deferred.isFree,
        isFalse,
        reason:
            'nothing is charged today, but ₱75 lands on the next quote — a client told '
            '"this costs you nothing" would be misled',
      );
      expect(deferred.creditToTokenPhp, 500);
    });
  });
}
