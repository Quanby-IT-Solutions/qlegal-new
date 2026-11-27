import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';
import 'package:mobile/features/request/presentation/widgets/request_lawyer_step.dart';
import 'package:mobile/features/request/presentation/widgets/request_purpose_step.dart';
import 'package:mobile/features/request/presentation/widgets/request_review_step.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// Every control in the request flow runs **once per press**.
///
/// The one that matters most is Send: `POST /document-review-requests` has no idempotency
/// support on the server (`WN-075`), so two presses are two appointments, and the
/// reconciliation in `_findExisting` cannot collapse them — it looks for a request the
/// first POST has not finished creating. `QA-REQ-1 AC4` fixed the controller's own
/// re-entry guard; this asserts the control in front of it.
///
/// Presses land inside one frame, which is what a double-tap does on a frame that is
/// already busy drawing a seven-answer review summary.
void main() {
  /// Complete enough that Send is enabled — the same shape `mul3`'s `_ready` uses.
  RequestDraft readyDraft() => const RequestDraft(
    purpose: AppointmentPurpose.notarization,
    documents: <RequestDocument>[
      RequestDocument(
        // FLOW-5: a notarization document says why.
        purpose: 'Bank requirement',
        fileObjectIds: <String>['file-1'],
        title: 'Deed of Sale',
        sizeBytes: 1024,
      ),
    ],
    mode: SessionMode.remote,
    clientRecordingRequested: false,
    idempotencyKey: 'key-1',
  );

  ({QAction action, int Function() calls, void Function() release}) spied() {
    final Completer<void> gate = Completer<void>();
    int calls = 0;
    return (
      action: () async {
        calls++;
        await gate.future;
      },
      calls: () => calls,
      release: () {
        if (!gate.isCompleted) gate.complete();
      },
    );
  }

  Future<void> spam(WidgetTester tester, Finder control) async {
    await tester.ensureVisible(control);
    await tester.pump();
    await tester.tap(control, warnIfMissed: false);
    await tester.tap(control, warnIfMissed: false);
    await tester.tap(control, warnIfMissed: false);
    await tester.pump();
  }

  testWidgets('Send submits the request once', (WidgetTester tester) async {
    final spy = spied();
    await pumpComponentRaw(
      tester,
      RequestReviewStep(draft: readyDraft(), fee: null, onConfirm: spy.action),
    );

    await spam(tester, find.byKey(const Key('request-review-action')));
    expect(
      spy.calls(),
      1,
      reason:
          'two presses are two appointments — the server has no idempotency',
    );
    spy.release();
    await tester.pump();
  });

  testWidgets('a review Edit link jumps once', (WidgetTester tester) async {
    int calls = 0;
    final Completer<void> gate = Completer<void>();
    await tester.binding.setSurfaceSize(const Size(402, 2400));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await pumpComponentRaw(
      tester,
      RequestReviewStep(
        draft: readyDraft(),
        fee: null,
        onConfirm: () {},
        onEdit: (RequestStep _) async {
          calls++;
          await gate.future;
        },
      ),
    );

    await spam(
      tester,
      find.byKey(Key('request-review-edit-${RequestStep.mode.name}')),
    );
    expect(calls, 1);
    gate.complete();
    await tester.pump();
  });

  testWidgets('the purpose step advances once', (WidgetTester tester) async {
    final spy = spied();
    await pumpComponentRaw(
      tester,
      RequestPurposeStep(
        selected: AppointmentPurpose.notarization,
        onChosen: (AppointmentPurpose _) {},
        onContinue: spy.action,
      ),
    );

    await spam(tester, find.byType(QButton));
    expect(spy.calls(), 1);
    spy.release();
    await tester.pump();
  });

  testWidgets('the lawyer step continues once', (WidgetTester tester) async {
    final spy = spied();
    await tester.binding.setSurfaceSize(const Size(402, 2000));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await pumpComponentRaw(
      tester,
      RequestLawyerStep(
        draft: const RequestDraft(
          purpose: AppointmentPurpose.consultation,
        ).withLawyer('enp-reyes', 'Maria Reyes'),
        lawyers: const AsyncData<List<NotaryOption>>(<NotaryOption>[]),
        onAny: () {},
        onLawyer: (NotaryOption _) {},
        onRetry: () {},
        onContinue: spy.action,
      ),
    );

    await spam(tester, find.byKey(const Key('request-lawyer-continue')));
    expect(spy.calls(), 1);
    spy.release();
    await tester.pump();
  });

  /// The recording checkbox is deliberately **not** guarded: it is a toggle, and
  /// refusing the second tap would mean a user who checked it could not uncheck it.
  testWidgets('the recording checkbox still toggles on every tap', (
    WidgetTester tester,
  ) async {
    int calls = 0;
    await tester.binding.setSurfaceSize(const Size(402, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    bool value = false;
    await pumpComponentRaw(
      tester,
      RequestModeStep(
        selected: SessionMode.remote,
        purpose: AppointmentPurpose.notarization,
        recordingRequested: value,
        onChosen: (SessionMode _) {},
        onRecordingChanged: (bool next) {
          calls++;
          value = next;
        },
        onContinue: () {},
      ),
    );

    await spam(tester, find.byKey(const Key('request-mode-recording')));
    expect(
      calls,
      3,
      reason:
          'a checkbox a user cannot uncheck is a worse bug than a double tap',
    );
  });

  /// The quote is where money is committed, so it gets the same treatment.
  ///
  /// A paid quote with an offered time: the accept control is enabled, and accepting is a
  /// `POST` that takes a slot out of a notary's calendar.
  BookingQuote pricedQuote(DateTime slot) => BookingQuote(
    appointmentId: 'r1',
    isPaymentRequired: true,
    totalFeePhp: 500,
    isPaid: false,
    offeredSlots: <DateTime>[slot],
    documentLines: const <QuotedDocument>[
      QuotedDocument(label: 'Affidavit of Loss', feePhp: 500),
    ],
  );

  testWidgets('the quote Pay control runs once', (WidgetTester tester) async {
    final DateTime slot = DateTime.utc(2026, 10, 12, 2);
    int calls = 0;
    final Completer<void> gate = Completer<void>();
    await tester.binding.setSurfaceSize(const Size(402, 2600));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await pumpComponentRaw(
      tester,
      BookingQuoteScreen(
        quote: pricedQuote(slot),
        onAccept: (DateTime? _) {},
        onCancel: () {},
        onBack: () {},
        onPay: (DateTime? _) async {
          calls++;
          await gate.future;
        },
      ),
    );

    // The offered time has to be chosen before the control is enabled (`WN-180`).
    await tester.tap(find.byType(QCard).last, warnIfMissed: false);
    await tester.pump();

    await spam(tester, find.byKey(const Key('booking-quote-action')));
    expect(calls, 1, reason: 'each press is a payment intent and a slot taken');
    gate.complete();
    await tester.pump();
  });
}
