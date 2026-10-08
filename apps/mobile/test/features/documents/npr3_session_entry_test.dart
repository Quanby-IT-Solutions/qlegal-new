import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/domain/session_entry.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';
import 'package:mobile/features/session/data/ien_session_entry.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

/// NPR-3 — a live row goes where the server says, not always to the lobby.
///
/// Mobile routed **every** `sessionLive` row to the LiveKit lobby. Web has always split
/// this: `sessionUsesVideoMeeting` reaches the meeting and `sessionIsInPersonOnly` reaches
/// IEN signing. The substitution is not a cosmetic difference — it puts a client in an
/// empty video call while their notary waits in an office.
void main() {
  SigningPlan planWith(List<String> isoTimes) =>
      SigningPlan.fromJson(<String, Object?>{
        'sessionSignerSlots': <Object?>[
          for (final String at in isoTimes)
            <String, Object?>{'role': 'principal', 'scheduledAt': at},
        ],
      });

  group('NPR3 — the mode decides the destination', () {
    test('remote and hybrid reach the video lobby', () {
      for (final SessionMode mode in <SessionMode>[
        SessionMode.remote,
        SessionMode.hybrid,
      ]) {
        final AppointmentEntry entry = AppointmentEntry.resolve(
          appointmentId: 'a-1',
          sessionMode: mode,
        );
        expect(entry.entry, SessionEntry.videoLobby, reason: mode.name);
        expect(entry.isJoinable, isTrue);
      }
    });

    test('in-person bypasses LiveKit entirely', () {
      final AppointmentEntry entry = AppointmentEntry.resolve(
        appointmentId: 'a-1',
        sessionMode: SessionMode.inPerson,
      );

      expect(entry.entry, SessionEntry.inPersonSigning);
      expect(entry.appointmentId, 'a-1');
      expect(IenSessionEntry.handles(entry.entry), isTrue);
    });

    test('an unstated mode opens neither', () {
      final AppointmentEntry entry = AppointmentEntry.resolve(
        appointmentId: 'a-1',
        sessionMode: null,
      );

      // Defaulting to the lobby is how a client reaches a room that was never created.
      expect(entry.entry, SessionEntry.unknown);
      expect(entry.isJoinable, isFalse);
      expect(IenSessionEntry.handles(entry.entry), isFalse);
    });
  });

  group('NPR3 — shared REN is one meeting, split REN is the client\'s own', () {
    test('a shared schedule joins the parent, which is the room', () {
      final AppointmentEntry entry = AppointmentEntry.resolve(
        appointmentId: 'parent',
        sessionMode: SessionMode.remote,
        plan: planWith(<String>[
          '2026-09-01T06:00:00.000Z',
          '2026-09-01T06:00:00.000Z',
        ]),
        childAppointmentIds: <String>['child-1', 'child-2'],
      );

      expect(entry.appointmentId, 'parent');
      expect(entry.isParentShell, isFalse);
      expect(entry.isJoinable, isTrue);
    });

    test('a split schedule joins this client\'s own child meeting', () {
      final AppointmentEntry entry = AppointmentEntry.resolve(
        appointmentId: 'parent',
        sessionMode: SessionMode.remote,
        plan: planWith(<String>[
          '2026-09-01T06:00:00.000Z',
          '2026-09-01T07:00:00.000Z',
        ]),
        childAppointmentIds: <String>['child-1', 'child-2'],
        selfAppointmentId: 'child-2',
      );

      expect(entry.appointmentId, 'child-2');
      expect(entry.isParentShell, isFalse);
      expect(entry.isJoinable, isTrue);
    });

    test('a split parent with no resolved child is never joined', () {
      final AppointmentEntry entry = AppointmentEntry.resolve(
        appointmentId: 'parent',
        sessionMode: SessionMode.remote,
        plan: planWith(<String>[
          '2026-09-01T06:00:00.000Z',
          '2026-09-01T07:00:00.000Z',
        ]),
        childAppointmentIds: <String>['child-1', 'child-2'],
      );

      // The billing/registry shell. Joining it would join a record, not a room.
      expect(entry.isParentShell, isTrue);
      expect(entry.isJoinable, isFalse);
    });

    test('in-person never splits, because there is no room to split', () {
      final AppointmentEntry entry = AppointmentEntry.resolve(
        appointmentId: 'a-1',
        sessionMode: SessionMode.inPerson,
        plan: planWith(<String>[
          '2026-09-01T06:00:00.000Z',
          '2026-09-01T07:00:00.000Z',
        ]),
        childAppointmentIds: <String>['child-1'],
      );

      expect(entry.entry, SessionEntry.inPersonSigning);
      expect(entry.isParentShell, isFalse);
      expect(entry.appointmentId, 'a-1');
    });
  });

  group('NPR3 — the list collapses a shared REN and keeps a split one', () {
    DocumentSummary row(
      String id, {
      String? parent,
      List<String> children = const <String>[],
      SigningPlan plan = const SigningPlan.unstated(),
    }) => DocumentSummary(
      id: id,
      title: id,
      status: PlainStatus.sessionLive,
      sessionMode: SessionMode.remote,
      plan: plan,
      parentAppointmentId: parent,
      childAppointmentIds: children,
    );

    test('shared children are suppressed, leaving one meeting entry', () {
      final DocumentList list = DocumentList(
        documents: <DocumentSummary>[
          row(
            'parent',
            children: <String>['c1', 'c2'],
            plan: planWith(<String>[
              '2026-09-01T06:00:00.000Z',
              '2026-09-01T06:00:00.000Z',
            ]),
          ),
          row('c1', parent: 'parent'),
          row('c2', parent: 'parent'),
        ],
      );

      expect(
        list.visible.map((DocumentSummary d) => d.id),
        <String>['parent'],
        reason: 'listing all three shows the same room once per signer',
      );
      expect(list.documents.length, 3, reason: 'nothing is lost, only hidden');
    });

    test('split children stay and the parent shell goes', () {
      final DocumentList list = DocumentList(
        documents: <DocumentSummary>[
          row(
            'parent',
            children: <String>['c1', 'c2'],
            plan: planWith(<String>[
              '2026-09-01T06:00:00.000Z',
              '2026-09-01T07:00:00.000Z',
            ]),
          ),
          row('c1', parent: 'parent'),
          row('c2', parent: 'parent'),
        ],
      );

      // `GET /appointments` returns the caller's own appointments, so the child meeting
      // that belongs to this client is already a row here. The parent has no room behind
      // it, so leaving it visible offers a row whose only outcome is a refusal.
      expect(list.visible.map((DocumentSummary d) => d.id), <String>[
        'c1',
        'c2',
      ]);
      for (final DocumentSummary child in list.visible) {
        expect(
          child.sessionEntry.isJoinable,
          isTrue,
          reason: 'each child is a real meeting this client can open',
        );
      }
    });

    test('an ordinary list is untouched', () {
      final DocumentList list = DocumentList(
        documents: <DocumentSummary>[row('a'), row('b')],
      );

      expect(list.visible.length, 2);
      expect(identical(list.visible, list.documents), isTrue);
    });
  });

  group('NPR3 — a cancellation keeps its own reason', () {
    test('the code and who cancelled both survive onto the row', () {
      const DocumentSummary noShow = DocumentSummary(
        id: 'a-1',
        title: 'Deed of Sale',
        status: PlainStatus.cancelled,
        cancelReasonCode: 'client_no_show',
        cancelledBy: 'enp',
      );

      // A generic "cancelled" loses the one thing that says what to do next.
      expect(noShow.cancelReasonCode, 'client_no_show');
      expect(noShow.cancelledBy, 'enp');
      expect(noShow.wasCancelledForNoShow, isTrue);
      expect(noShow.wasCancelledByEnp, isTrue);
    });

    test('an ordinary cancellation is not a no-show', () {
      const DocumentSummary byClient = DocumentSummary(
        id: 'a-2',
        title: 'Affidavit',
        status: PlainStatus.cancelled,
        cancelReasonCode: 'schedule_conflict',
        cancelledBy: 'client',
      );

      expect(byClient.wasCancelledForNoShow, isFalse);
      expect(byClient.wasCancelledByEnp, isFalse);
    });

    test('a live row is never a no-show, whatever code rides along', () {
      const DocumentSummary live = DocumentSummary(
        id: 'a-3',
        title: 'Deed',
        status: PlainStatus.sessionLive,
        cancelReasonCode: 'client_no_show',
      );

      expect(
        live.wasCancelledForNoShow,
        isFalse,
        reason:
            'the status is the authority; a stale code must not relabel a live row',
      );
    });
  });

  group('NPR3 — in-person entry distinguishes its three outcomes', () {
    test(
      'a booked document and a resolved link open the signing page',
      () async {
        final IenSessionEntry entry = IenSessionEntry(
          reader: const _Reader(documentFileId: 'file-1'),
          signing: const _Signing(
            SigningStep(
              signUrl: 'https://sign.example/abc',
              attestationRequired: true,
              attestationComplete: true,
            ),
          ),
        );

        final IenEntryResult result = await entry.open('a-1');

        expect(result, isA<IenEntryReady>());
        expect((result as IenEntryReady).signUrl, 'https://sign.example/abc');
      },
    );

    test('no booked document is its own answer, not a failure', () async {
      final IenSessionEntry entry = IenSessionEntry(
        reader: const _Reader(),
        signing: const _Signing(SigningStep.unavailable()),
      );

      expect(await entry.open('a-1'), isA<IenEntryNoDocument>());
    });

    test('a withheld link reads as acknowledgement outstanding', () async {
      // The server answers `signDocumentUrl: null` until the statement is confirmed. That
      // is the flow working, and reporting it as an error would say something is broken.
      final IenSessionEntry entry = IenSessionEntry(
        reader: const _Reader(documentFileId: 'file-1'),
        signing: const _Signing(
          SigningStep(
            signUrl: null,
            attestationRequired: true,
            attestationComplete: false,
          ),
        ),
      );

      expect(await entry.open('a-1'), isA<IenEntryNeedsAcknowledgement>());
    });
  });
}

class _Reader implements IenSigningReader {
  const _Reader({this.documentFileId});

  final String? documentFileId;

  @override
  Future<AppointmentSigning> read(String appointmentId) async =>
      AppointmentSigning(
        isActive: true,
        notarisationType: 'acknowledgment',
        sessionMode: 'in_person',
        documents: documentFileId == null
            ? const <SigningDocument>[]
            : <SigningDocument>[SigningDocument(fileObjectId: documentFileId!)],
      );
}

class _Signing implements IenSigningClient {
  const _Signing(this._step);

  final SigningStep _step;

  @override
  Future<SigningStep> appointmentSignUrl({
    required String appointmentId,
    required String documentFileId,
    String role = 'principal',
  }) async => _step;

  @override
  dynamic noSuchMethod(Invocation invocation) =>
      throw UnsupportedError('${invocation.memberName} is not part of NPR-3');
}
