import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/session/data/ien_session_entry.dart';
import 'package:url_launcher/url_launcher.dart';

/// The appointment id a signing link names, or null when it names none (`WN-272`).
///
/// The server builds these as `…/ien/{appointmentId}/{fileObjectId}/{role}` — the shape
/// `quicksign.service.spec.ts` pins — so a link pasted into a message is not an opaque
/// address: it says which appointment it is for, and the app already has that appointment.
String? signingAppointmentIdFrom(Uri link) {
  final List<String> parts = link.pathSegments
      .where((String s) => s.isNotEmpty)
      .toList();
  final int ien = parts.indexOf('ien');
  if (ien < 0 || ien + 1 >= parts.length) return null;
  final String id = parts[ien + 1].trim();
  return id.isEmpty ? null : id;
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
  void say(String message) =>
      messenger?.showSnackBar(SnackBar(content: Text(message)));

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
