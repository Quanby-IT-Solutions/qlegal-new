import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_actions.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_models.dart';

/// ENP phase 4: record request stage logic mirrors the web `enpReviewPanel`
/// (spec §4.7) and the stage actions are the contract's endpoints.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  RecordRequestDetail detail(
    String kind,
    String status, {
    Map<String, dynamic> review = const <String, dynamic>{},
    String role = 'enp',
  }) => RecordRequestDetail(<String, dynamic>{
    'id': 'r1',
    'kind': kind,
    'status': status,
    'viewerRole': role,
    'review': review,
  });

  group('panel', () {
    test('inspection', () {
      expect(
        detail('inspection', 'received').panel,
        RecordPanel.inspectionReview,
      );
      expect(detail('inspection', 'paid').panel, RecordPanel.inspectionReview);
      expect(
        detail('inspection', 'approved_scheduled').panel,
        RecordPanel.inspectionFulfilment,
      );
      expect(detail('inspection', 'awaiting_payment').panel, RecordPanel.none);
      expect(
        detail(
          'inspection',
          'awaiting_payment',
          review: <String, dynamic>{
            'fee': <String, dynamic>{'paymentSubmittedAt': '2026-01-01'},
          },
        ).panel,
        RecordPanel.confirmPayment,
      );
      expect(detail('inspection', 'declined').panel, RecordPanel.none);
    });

    test('reproduction', () {
      expect(
        detail('reproduction', 'received').panel,
        RecordPanel.reproductionAccept,
      );
      expect(detail('reproduction', 'accepted').panel, RecordPanel.feeQuote);
      expect(
        detail('reproduction', 'paid').panel,
        RecordPanel.startVerification,
      );
      expect(
        detail('reproduction', 'under_verification').panel,
        RecordPanel.reproductionDecision,
      );
      expect(
        detail('reproduction', 'approved').panel,
        RecordPanel.reproductionRelease,
      );
      expect(
        detail('reproduction', 'approved_scheduled').panel,
        RecordPanel.inspectionFulfilment,
      );
      expect(detail('reproduction', 'released').panel, RecordPanel.none);
    });
  });

  group('actions', () {
    List<String> actions(RecordRequestDetail d) =>
        recordActionsFor(d, l10n).map((RecordAction a) => a.action).toList();

    test('reproduction received: accept or return', () {
      expect(actions(detail('reproduction', 'received')), <String>[
        'accept',
        'return',
      ]);
    });

    test('inspection review: approve, decline, fee, requirements, notes', () {
      expect(actions(detail('inspection', 'under_review')), <String>[
        'approve-inspection',
        'decline-inspection',
        'fee-quote',
        'requirements',
        'enp-use-only',
      ]);
      // Waiting on the principal: no second requirements request.
      expect(
        actions(detail('inspection', 'pending_requirements')),
        isNot(contains('requirements')),
      );
    });

    test('payment, verification and decision stages', () {
      expect(actions(detail('reproduction', 'accepted')), <String>[
        'fee-quote',
      ]);
      expect(actions(detail('reproduction', 'paid')), <String>[
        'start-verification',
      ]);
      expect(actions(detail('reproduction', 'under_verification')), <String>[
        'approve-reproduction',
        'unable-to-verify',
      ]);
    });

    test('approved reproduction: release, or schedule when for inspection', () {
      expect(actions(detail('reproduction', 'approved')), <String>['release']);
      expect(
        actions(
          detail(
            'reproduction',
            'approved',
            review: <String, dynamic>{
              'fulfilment': <String, dynamic>{'releaseMode': 'inspection'},
            },
          ),
        ),
        <String>['schedule-inspection-release'],
      );
    });

    test('scheduled inspection: outcome, reschedule, no-show', () {
      expect(actions(detail('inspection', 'approved_scheduled')), <String>[
        'outcome',
        'reschedule',
        'no-show',
      ]);
    });

    test('a secretary can quote and schedule but not decide', () {
      expect(
        actions(detail('inspection', 'received', role: 'secretary')),
        <String>['fee-quote'],
      );
      expect(
        actions(detail('reproduction', 'received', role: 'secretary')),
        isEmpty,
      );
      expect(
        actions(detail('inspection', 'approved_scheduled', role: 'secretary')),
        <String>['reschedule'],
      );
    });

    test('closed requests have no actions', () {
      expect(actions(detail('inspection', 'completed')), isEmpty);
      expect(actions(detail('reproduction', 'released')), isEmpty);
    });
  });

  test('status labels and next step follow the web wording', () {
    expect(
      recordStatusLabel('approved_scheduled', l10n),
      'Approved – Scheduled',
    );
    expect(
      detail('reproduction', 'received').nextStep(l10n),
      'Accept the request (1 Qredit is charged to you) or return it.',
    );
    expect(detail('inspection', 'declined').nextStep(l10n), isNull);
  });
}
