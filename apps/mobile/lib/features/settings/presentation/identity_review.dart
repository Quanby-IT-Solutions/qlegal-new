import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// How long to keep re-reading after the server says it applied a decision.
///
/// The server records the decision at once but promotes the profile in the background (a
/// short wait, the duplicate check and its retries, up to about a minute), so one re-read
/// can still say pending. `apps/web` re-reads every 3 s for 90 s; this does the same.
const Duration identityRecheckInterval = Duration(seconds: 3);
const int identityRecheckAttempts = 30;

/// Asks the server to check HyperVerge, then re-reads the profile (PAL-92).
///
/// **Asking is the part that was missing.** Re-reading `/profile/me` only shows what the
/// server already knows, and a reviewer's decision reaches the server by a webhook that can
/// be late or missing; the server's own backstop poll waits 15 minutes, then an hour, then
/// six. The web asks every 15 s while pending. A failed ask is not an error to the user: the
/// re-read still happens and still answers.
Future<IdentityStatus?> recheckIdentity(
  BuildContext context,
  WidgetRef ref,
) async {
  bool updated = false;
  try {
    updated = await ref.read(profileClientProvider).refreshIdentityStatus();
  } on Object {
    // Throttled, offline, or an older server without the route: the re-read below decides.
  }
  if (!context.mounted) return null;
  ref.invalidate(currentProfileProvider);
  UserProfile? profile = await ref.read(currentProfileProvider.future);
  for (
    int attempt = 0;
    updated &&
        profile?.identityStatus.isUnderReview == true &&
        attempt < identityRecheckAttempts;
    attempt++
  ) {
    await Future<void>.delayed(identityRecheckInterval);
    if (!context.mounted) return profile?.identityStatus;
    ref.invalidate(currentProfileProvider);
    profile = await ref.read(currentProfileProvider.future);
  }
  return profile?.identityStatus;
}

/// "Check again" (PAL-92): [recheckIdentity], and says so when nothing changed.
///
/// **Never silent.** While a person is still reviewing, nothing on screen changes, so a
/// tap that only refetched would look like a dead button. The snackbar says it is still
/// being checked and that the user will be notified, which is the whole answer.
///
/// **Only where [context] is inside a Scaffold.** A snackbar is drawn by a Scaffold, and a
/// pushed page sits on `QPage._opaque`, which is not one; raised there, the message would
/// be drawn on the screen underneath. Settings has its own bare Scaffold since MQA-12, so
/// all three callers now show it; the guard stays for any future caller without one.
///
/// Shared by Settings, Home's verification sheet and the request gate, so the three cannot
/// disagree about what "Check again" does.
Future<IdentityStatus?> checkIdentityAgain(
  BuildContext context,
  WidgetRef ref,
) async {
  final IdentityStatus? status = await recheckIdentity(context, ref);
  if (status?.isUnderReview == true &&
      context.mounted &&
      Scaffold.maybeOf(context) != null) {
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
      SnackBar(
        key: const Key('identity-still-under-review'),
        content: Text(context.l10n.identityReviewStill),
      ),
    );
  }
  return status;
}
