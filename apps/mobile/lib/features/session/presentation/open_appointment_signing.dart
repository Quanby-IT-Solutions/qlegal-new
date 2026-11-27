import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';

/// What an in-app link points at: an appointment, and what to do when you get there.
enum AppointmentLinkKind {
  /// `…/appointments/{id}/ien-sign?documentFileId=…&role=…` — the signing page.
  signing,

  /// `…/appointments/{id}/lobby` — the session lobby, which mobile has its own route for.
  lobby,
}

/// An in-app destination a link names (`WN-272`, corrected by `WN-273`).
class AppointmentLink {
  const AppointmentLink({
    required this.appointmentId,
    required this.kind,
    this.documentFileId,
    this.role,
  });

  final String appointmentId;
  final AppointmentLinkKind kind;

  /// `documentFileId` from a signing link, when it names one.
  final String? documentFileId;

  /// `role` from a signing link (`principal`, `witness` or `enp`), when it names one.
  final String? role;
}

/// The appointment a link names, or null when it names none (`WN-273`).
///
/// **Read from the builders, not from a test.** `WN-272` matched
/// `…/ien/{appointmentId}/{fileObjectId}/{role}`, which is the shape
/// `quicksign.service.spec.ts` *mocks* — no code builds it. The real ones are
/// `IenAttestationService.buildIenSignPageUrl`, producing
/// `…/appointments/{id}/ien-sign?documentFileId=…&role=…`, and the lobby link
/// `…/appointments/{id}/lobby`. Nothing matched, so every signing link fell through to
/// the browser wearing an "Open link" label.
AppointmentLink? appointmentLinkFrom(Uri link) {
  final List<String> parts = link.pathSegments
      .where((String s) => s.isNotEmpty)
      .toList();
  final int at = parts.indexOf('appointments');
  if (at < 0 || at + 2 >= parts.length) return null;

  final String id = parts[at + 1].trim();
  if (id.isEmpty) return null;

  return switch (parts[at + 2]) {
    // QSIGN's signing page is the same act for the same signer: the in-app signing
    // screen keeps the statement and presence gate in front of it.
    'ien-sign' || 'qsign-sign' => AppointmentLink(
      appointmentId: id,
      kind: AppointmentLinkKind.signing,
      documentFileId: link.queryParameters['documentFileId'],
      role: link.queryParameters['role'],
    ),
    'lobby' => AppointmentLink(
      appointmentId: id,
      kind: AppointmentLinkKind.lobby,
    ),
    // An appointment path this build does not recognise is not an in-app destination:
    // guessing one would send the user somewhere the link did not ask for.
    _ => null,
  };
}

/// The `role` query value for the session notary (IEN-8). Without it the server resolves
/// the **principal's** link, which is the wrong capacity for the notary and is refused.
const String ienSigningRoleNotary = 'enp';

/// Opens an appointment's in-person signing page inside the app (`WN-272`, IEN-2).
///
/// **One path, shared by the documents list and a signing message.** A link in a message
/// was once handed straight to the browser, which skips everything the app knows. It now
/// opens the in-app sign page (`/appointments/:id/ien-sign`), which owns the whole journey
/// up to the signing link: the schedule lock, the witness wait, the statement, today's
/// liveness, the location check and the presence gate. The server releases the signing
/// link only after those, and the browser path never ran them, so a signer saw "Stand near
/// your notary and complete the presence check" with no screen to do it on.
///
/// [documentFileId] and [role] come from a signing link when it names them; without them
/// the page uses the appointment's first booked document and the principal role.
Future<void> openAppointmentSigning(
  BuildContext context,
  WidgetRef ref,
  String appointmentId, {
  String? documentFileId,
  String? role,
}) async {
  await context.push<void>(
    AppRoutes.ienSignFor(
      appointmentId,
      documentFileId: documentFileId,
      role: role,
    ),
  );
}
