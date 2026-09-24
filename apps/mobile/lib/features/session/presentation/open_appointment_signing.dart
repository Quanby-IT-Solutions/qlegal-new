import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/session/data/ien_session_entry.dart';
import 'package:url_launcher/url_launcher.dart';

/// What an in-app link points at: an appointment, and what to do when you get there.
enum AppointmentLinkKind {
  /// `…/appointments/{id}/ien-sign?documentFileId=…&role=…` — the signing page.
  signing,

  /// `…/appointments/{id}/lobby` — the session lobby, which mobile has its own route for.
  lobby,
}

/// An in-app destination a link names (`WN-272`, corrected by `WN-273`).
class AppointmentLink {
  const AppointmentLink({required this.appointmentId, required this.kind});

  final String appointmentId;
  final AppointmentLinkKind kind;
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
    'ien-sign' => AppointmentLink(
      appointmentId: id,
      kind: AppointmentLinkKind.signing,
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

/// Opens an appointment's signing surface through the app (`WN-272`).
///
/// **One path, shared by the documents list and a signing message.** A link in a message
/// was handed straight to the browser, which skips everything the app knows: whether the
/// acknowledgement is owed first, whether a document is attached at all, and — the one
/// that bites — whether the link is still good. A signing URL pasted into a conversation
/// days ago may have expired; asking the server again resolves the *current* one.
///
/// The last step is still the provider's web page, and that is not a shortcut taken here:
/// there is no in-app signer to route to. `/sign` is `SigningHoldingScreen`, which exists
/// precisely to say so — FR-SGN-01 forbids building one while Annex E open item #24 is
/// unanswered. What the app can own is the journey up to that page, and this is it.
///
/// Reports every outcome in approved copy (FR-GEN-05), including the ones that are not
/// failures: an unacknowledged entry and a missing document are states, not errors.
Future<void> openAppointmentSigning(
  BuildContext context,
  WidgetRef ref,
  String appointmentId,
) async {
  final AppL10n l10n = context.l10n;
  final ScaffoldMessengerState? messenger = ScaffoldMessenger.maybeOf(context);

  // **A messenger is not somewhere to show a message** (`WN-274`).
  //
  // `ScaffoldMessenger.maybeOf` finds the one `MaterialApp` installs at the root, so it is
  // never null — but `showSnackBar` asserts unless a `Scaffold` is *registered with it*,
  // and a pushed route whose screen is a bare `Material` has none. This threw on every tap
  // from a message, fatally, before the signing entry had even been asked for.
  //
  // Checked rather than caught: the assert is debug-only, so catching would leave a
  // release build silently dropping the one sentence that explains what happened.
  final bool canShow = Scaffold.maybeOf(context) != null;
  void say(String message) {
    if (!canShow) {
      QDiagnostics.debugPrint('[signing] no scaffold to say: $message');
      return;
    }
    messenger?.showSnackBar(SnackBar(content: Text(message)));
  }

  say(l10n.apptEntryOpening);
  try {
    final IenEntryResult result = await ref
        .read(ienSessionEntryProvider)
        .open(appointmentId);
    switch (result) {
      case IenEntryReady(:final String signUrl):
        final bool opened = await launchUrl(
          Uri.parse(signUrl),
          mode: LaunchMode.externalApplication,
        );
        if (!opened) say(l10n.apptEntryCouldNotOpen);
      case IenEntryNoDocument():
        say(l10n.apptEntryNoDocument);
      case IenEntryNeedsAcknowledgement():
        say(l10n.apptEntryAcknowledgementFirst);
    }
  } on Object catch (error) {
    say(FailureCopy.of(l10n, FailureMapper.map(error)).body);
  }
}
