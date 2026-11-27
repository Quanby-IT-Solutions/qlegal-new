// MQA-6 (PAL-181), 2026-10-28: the list cache kept a row's words but not its routing.
//
// `toJson` wrote id, title, status and a few display fields. Session mode, the signing
// plan, the booking client's appearance, the split parent and children and the cancel
// codes were dropped, although NPR-3 says they decide which room a live row opens and
// what a cancelled row tells the client to do. After a cold start every cached row came
// back as a remote, unsplit, unexplained booking until the next refresh.
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';
import 'package:mobile/features/session/domain/session_path.dart';

void main() {
  test('every routing field survives the cache', () {
    final DateTime at = DateTime.utc(2026, 10, 27, 7, 43);
    final DocumentSummary row = DocumentSummary(
      id: 'apt-1',
      title: 'Deed of Sale',
      status: PlainStatus.cancelled,
      kind: DocumentRowKind.appointment,
      sessionMode: SessionMode.hybrid,
      clientAppearance: SignerAppearance.inPerson,
      clientId: 'client-1',
      plan: SigningPlan(
        signingMode: SigningMode.live,
        expectedSignerCount: 3,
        roles: const <SessionSignerRole>[
          SessionSignerRole.enp,
          SessionSignerRole.principal,
          SessionSignerRole.witness,
        ],
        slots: <SessionSignerSlot>[
          SessionSignerSlot(role: SessionSignerRole.enp, scheduledAt: at),
          SessionSignerSlot(role: SessionSignerRole.principal, scheduledAt: at),
        ],
      ),
      parentAppointmentId: 'parent-1',
      childAppointmentIds: const <String>['child-1', 'child-2'],
      cancelReasonCode: 'client_no_show',
      cancelledBy: 'enp',
    );

    final DocumentSummary back = DocumentSummary.fromJson(row.toJson())!;

    expect(back.sessionMode, SessionMode.hybrid);
    expect(back.clientAppearance, SignerAppearance.inPerson);
    expect(back.clientId, 'client-1');
    expect(back.plan.signingMode, SigningMode.live);
    expect(back.plan.expectedSignerCount, 3);
    expect(back.plan.roles, row.plan.roles);
    expect(back.plan.slots, row.plan.slots);
    expect(back.parentAppointmentId, 'parent-1');
    expect(back.childAppointmentIds, <String>['child-1', 'child-2']);
    expect(back.cancelReasonCode, 'client_no_show');
    expect(back.cancelledBy, 'enp');
  });

  test('a row cached before these were stored still reads, as unstated', () {
    final DocumentSummary back = DocumentSummary.fromJson(<String, Object?>{
      'id': 'apt-1',
      'title': 'Deed of Sale',
      'status': 'notarized',
    })!;

    expect(back.sessionMode, isNull);
    expect(back.plan.isStated, isFalse);
    expect(back.childAppointmentIds, isEmpty);
  });
}
