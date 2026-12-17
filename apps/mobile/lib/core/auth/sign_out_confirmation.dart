import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/q_confirm_action_sheet.dart';

/// Asks before signing out, then signs out.
///
/// The redesigned confirmation is an iOS-style action sheet (standing rule: every
/// confirmation we redesign uses this style): a title, a one-line consequence, a blue
/// "Stay signed in" as the default action and a red destructive "Sign out", in one group
/// with no separate cancel button. Dismissing the sheet keeps the session.
///
/// Returns whether the user chose to sign out.
Future<bool> confirmAndSignOut(BuildContext context, WidgetRef ref) async {
  final AppL10n l10n = context.l10n;
  final bool confirmed = await showSignOutSheet(context);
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

/// The sign-out action sheet on its own; true when "Sign out" was chosen.
Future<bool> showSignOutSheet(BuildContext context) async {
  final AppL10n l10n = context.l10n;
  return showQConfirmActionSheet(
    context,
    title: l10n.authSignOutTitle,
    message: l10n.authSignOutMessage,
    keepLabel: l10n.authStaySignedIn,
    confirmLabel: l10n.authSignOutAction,
    sheetKey: const Key('sign-out-sheet'),
    keepKey: const Key('sign-out-stay'),
    confirmKey: const Key('sign-out-confirm'),
  );
}
