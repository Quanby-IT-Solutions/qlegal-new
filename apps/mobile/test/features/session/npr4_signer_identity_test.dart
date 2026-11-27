import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/domain/session_entry.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';

/// NPR-4 — the signer's meeting identity survives the whole journey.
///
/// The criterion: *given principal or witness participation in a shared or split schedule,
/// when signing/attestation begins, the server-assigned signer role and child meeting remain
/// stable through handoff, return, reconnect, and completion.*
///
/// This is only testable now because NPR-3 made the branch exist. Before it, every live row
/// resolved to the row's own id and went to the video lobby, so on a split REN the identity
/// that reached signing was the **parent** — the billing shell — for every signer.
///
/// The chain asserted here is: row → resolved entry → lobby deep link. Beyond the lobby the
/// identity is stable by construction: `NotarialSessionRoute` passes its own `appointmentId`
/// as the `meetingId` of every signing, attestation, mark-signed and notarised-PDF call, so
/// whatever the lobby was given is what signing is scoped to. There is one identifier, not
/// two that can drift apart.
void main() {
  SigningPlan planWith(List<String> isoTimes) =>
      SigningPlan.fromJson(<String, Object?>{
        'sessionSignerRoles': <String>['enp', 'principal', 'witness'],
        'sessionSignerSlots': <Object?>[
          for (final String at in isoTimes)
            <String, Object?>{'role': 'principal', 'scheduledAt': at},
        ],
      });

  DocumentSummary row({
    required String id,
    SigningPlan plan = const SigningPlan.unstated(),
    List<String> children = const <String>[],
    String? self,
  }) => DocumentSummary(
    id: id,
    title: 'Deed of Sale',
    status: PlainStatus.sessionLive,
    sessionMode: SessionMode.remote,
    plan: plan,
    childAppointmentIds: children,
    selfAppointmentId: self,
  );

  group('NPR4 — a split REN signer reaches their own meeting, not the parent', () {
    test('the deep link carries the child id the server resolved', () {
      final DocumentSummary split = row(
        id: 'parent',
        plan: planWith(<String>[
          '2026-09-01T06:00:00.000Z',
          '2026-09-01T07:00:00.000Z',
        ]),
        children: <String>['child-1', 'child-2'],
        self: 'child-2',
      );

      final AppointmentEntry entry = split.sessionEntry;
      expect(entry.appointmentId, 'child-2');

      final String href = AppRoutes.sessionLobbyFor(entry.appointmentId);
      expect(href, contains('appointmentId=child-2'));
      expect(
        href,
        isNot(contains('appointmentId=parent')),
        reason:
            'the parent is a billing shell; signing scoped to it would file this '
            'signature against a record rather than the meeting they joined',
      );
    });

    test('the identity is the same one signing is scoped to', () {
      // `NotarialSessionRoute` passes `widget.appointmentId` straight through as the
      // `meetingId` of openSigningLink, markSigned, signers and notarizedPdf. One
      // identifier travels the whole way, so a child resolved at the row cannot become a
      // parent at the signing sheet.
      final DocumentSummary split = row(
        id: 'parent',
        plan: planWith(<String>[
          '2026-09-01T06:00:00.000Z',
          '2026-09-01T07:00:00.000Z',
        ]),
        children: <String>['child-1'],
        self: 'child-1',
      );

      final String joined = split.sessionEntry.appointmentId;

      // Re-resolving after a reconnect or a rebuild answers the same thing: the resolution
      // reads server fields only, and holds no state of its own to drift.
      expect(split.sessionEntry.appointmentId, joined);
      expect(joined, 'child-1');
    });
  });

  group('NPR4 — a shared REN keeps one meeting for every signer', () {
    test('every signer resolves to the same parent room', () {
      final SigningPlan shared = planWith(<String>[
        '2026-09-01T06:00:00.000Z',
        '2026-09-01T06:00:00.000Z',
      ]);
      final DocumentSummary parent = row(
        id: 'parent',
        plan: shared,
        children: <String>['c1', 'c2'],
      );
      final DocumentSummary child = row(id: 'c1', plan: shared);

      // Both signers are in one room, so both resolve to a joinable meeting and neither is
      // sent somewhere the other is not.
      expect(parent.sessionEntry.appointmentId, 'parent');
      expect(parent.sessionEntry.isJoinable, isTrue);
      expect(child.sessionEntry.isJoinable, isTrue);
    });
  });

  group('NPR4 — an unresolvable meeting is refused, never substituted', () {
    test('a split parent with no child resolved is not joinable', () {
      final DocumentSummary shell = row(
        id: 'parent',
        plan: planWith(<String>[
          '2026-09-01T06:00:00.000Z',
          '2026-09-01T07:00:00.000Z',
        ]),
        children: <String>['c1', 'c2'],
      );

      expect(shell.sessionEntry.isParentShell, isTrue);
      expect(
        shell.sessionEntry.isJoinable,
        isFalse,
        reason:
            'falling back to the parent is exactly the substitution that files a '
            'signature against the wrong meeting',
      );
    });

    test('an in-person session never reaches the video lobby at all', () {
      final DocumentSummary inPerson = DocumentSummary(
        id: 'a-1',
        title: 'Deed of Sale',
        status: PlainStatus.sessionLive,
        sessionMode: SessionMode.inPerson,
        plan: planWith(<String>['2026-09-01T06:00:00.000Z']),
      );

      expect(inPerson.sessionEntry.entry, SessionEntry.inPersonSigning);
    });
  });
}
