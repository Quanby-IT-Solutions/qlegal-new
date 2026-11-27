import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Confirms and performs sign-out (SF-24) — the sequence Settings' "Sign out" runs.
///
/// **One place for the confirm-and-clear sequence, two callers.** Settings' own sign-out
/// and the invitation screen's "Sign in as {invitedEmail}" — which has to sign the
/// wrong account out before sending the user to sign in as the right one — both need the
/// same dialog, the same copy, and the same partial-purge handling:
/// [SessionController.signOut] clears the session even when the local purge fails, so the
/// caller still has to tell the user something on the device could not be cleared. Two
/// copies of that would be two places to keep in sync every time the confirmation wording
/// changes.
///
/// **Navigation is deliberately not included.** Both callers go to sign-in afterward, but
/// the invitation screen also records a return path back to itself first — a second step
/// Settings has no use for — so this stops at "signed out or not" and leaves what happens
/// next to the caller.
///
/// Returns whether the user is now signed out. `false` means they cancelled at the dialog.
/// A `true` that followed a partial purge still means signed out —
/// [SessionController.signOut]'s own contract is that a user who asked to be signed out is
/// signed out either way.
Future<bool> confirmAndSignOut(BuildContext context, WidgetRef ref) async {
  final AppL10n l10n = context.l10n;
  final bool confirmed = await QConfirmationDialog.show(
    context,
    title: l10n.setSignOutConfirmTitle,
    consequence: l10n.setSignOutConfirmBody,
    confirmLabel: l10n.setSignOut,
    cancelLabel: l10n.commonCancel,
    // A reading dialog, not a destructive one: at 200% the message scrolls whole with
    // its buttons (MQA-13 H).
    scrollActionsAtLargeText: true,
  );
  if (!confirmed) return false;

  try {
    await ref.read(sessionControllerProvider).signOut();
  } on Object {
    if (context.mounted) {
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(l10n.setSignOutPartial)));
    }
  }
  return true;
}
