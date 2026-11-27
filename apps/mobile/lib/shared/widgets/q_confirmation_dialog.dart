import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_button.dart';

/// The destructive-action confirmation (FR-GEN-06, SF-24).
///
/// SF-24 is precise about the shape, and every clause is enforced here rather than left
/// to whoever writes the next delete button:
///
/// * **Names the specific consequence in plain language** — [consequence] is required,
///   and [title] names the object ("Delete Authorization Letter?").
/// * **Safe option presented first** — Cancel is rendered above Confirm in the vertical
///   stack, so it is what the eye and the screen reader reach first.
/// * **Destructive verb labelled** — [confirmLabel] goes through
///   [QButton.destructive], which refuses "OK", "Yes", "Confirm" and the rest.
/// * **Generous separation** — [AppSizing.destructiveNeighbourSpacing] (16) sits between
///   the two, above the SF-11 minimum of 8, because a mis-tap here is unrecoverable.
///
/// DOC-3 and every other destructive flow consumes this. `Technical notes: Reuse the
/// confirmation component from FND-1 — do not hand-roll a dialog.`
class QConfirmationDialog extends StatelessWidget {
  const QConfirmationDialog({
    super.key,
    required this.title,
    required this.consequence,
    required this.confirmLabel,
    required this.cancelLabel,
    this.isDestructive = true,
    this.scrollActionsAtLargeText = false,
  }) : assert(title != '', 'SF-24: the confirmation names what is affected.'),
       assert(
         consequence != '',
         'SF-24: the confirmation states the specific consequence in plain language. '
         'A bare "Are you sure?" is the pattern this component exists to prevent.',
       );

  /// Names the object — "Delete Authorization Letter?".
  final String title;

  /// What will happen, in plain language, including irreversibility where it applies —
  /// "This cannot be undone. You will need to upload it again."
  final String consequence;

  /// The destructive verb and its object — "Delete document".
  final String confirmLabel;

  /// The safe option — "Keep document".
  final String cancelLabel;

  /// `false` for a confirmation that is significant but not destructive; the confirm
  /// button is then primary rather than error-coloured. The safe-option-first ordering
  /// and the consequence requirement do not relax.
  final bool isDestructive;

  /// From 1.5x, scroll the buttons with the message instead of pinning them (MQA-13 H).
  ///
  /// **Off by default, on for sign-out only** (Miguel, 2026-11-06). Pinned, a long
  /// message reads through a short window cut mid-line at 200% on a small phone; scrolled,
  /// the confirm button can sit below the fold. For a destructive or in-session dialog
  /// (End session, Delete account) the reachable button wins, and their tests hold it
  /// in view at 200%. Sign-out is the reading case.
  final bool scrollActionsAtLargeText;

  /// Shows the dialog and resolves to whether the user confirmed.
  ///
  /// Resolves `false` on a barrier tap, an Escape key or a system back gesture, so the
  /// destructive path is never the default outcome of dismissing the dialog.
  ///
  /// **Three independent ways out (SF-34).** The visible cancel action, the labelled
  /// barrier and Escape — see [QModalScope]. Flutter's own barrier handles a tap and the
  /// back gesture, but neither is reachable by switch control or an external keyboard, and
  /// neither is announced.
  ///
  /// **`showGeneralDialog`, not `showDialog` (SF-31).** `showDialog`'s transition is fixed;
  /// this one asks [MotionPolicy] whether the user has requested reduced motion, and
  /// becomes an instant cross-fade when they have. The dialog is essential motion — a
  /// destructive confirmation appearing without any transition at all reads as a glitch —
  /// so it fades rather than vanishing the animation entirely.
  static Future<bool> show(
    BuildContext context, {
    required String title,
    required String consequence,
    required String confirmLabel,
    required String cancelLabel,
    bool isDestructive = true,
    bool scrollActionsAtLargeText = false,
  }) async {
    final bool? result = await showGeneralDialog<bool>(
      context: context,
      barrierDismissible: true,
      barrierLabel: cancelLabel,
      barrierColor: Theme.of(context).colorScheme.scrim,
      transitionDuration: MotionPolicy.durationFor(
        context,
        AppMotion.standard,
        kind: MotionKind.essential,
      ),
      transitionBuilder:
          (
            BuildContext context,
            Animation<double> animation,
            Animation<double> secondary,
            Widget child,
          ) => FadeTransition(opacity: animation, child: child),
      pageBuilder:
          (
            BuildContext dialogContext,
            Animation<double> animation,
            Animation<double> secondary,
          ) => QModalScope(
            dismissLabel: cancelLabel,
            onDismiss: () => Navigator.of(dialogContext).pop(false),
            // **`SafeArea`, which `showDialog` adds and this route does not** (MQA-2,
            // 2026-10-27). The help pill's room is reserved as bottom padding
            // (`SupportScope`), and `AlertDialog` sizes itself from the view insets, not
            // the padding; at 200% the sign-out confirmation grew to the bottom of a
            // 375x667 screen and the pill covered its Sign out button.
            child: SafeArea(
              child: QConfirmationDialog(
                title: title,
                consequence: consequence,
                confirmLabel: confirmLabel,
                cancelLabel: cancelLabel,
                isDestructive: isDestructive,
                scrollActionsAtLargeText: scrollActionsAtLargeText,
              ),
            ),
          ),
    );
    return result ?? false;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Text message = Text(consequence, style: theme.textTheme.bodyMedium);

    // The buttons are laid out by this widget, not by `actions`, because `actions`
    // lays out horizontally and wraps unpredictably at 200% font scale — which is
    // exactly where a mis-tap between "keep" and "delete" would happen (SF-03, SF-11).
    final Widget buttons = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        // Safe option first (SF-24).
        QButton.secondary(
          label: cancelLabel,
          onPressed: () => Navigator.of(context).pop(false),
        ),
        const SizedBox(height: AppSizing.destructiveNeighbourSpacing),
        if (isDestructive)
          QButton.destructive(
            label: confirmLabel,
            onPressed: () => Navigator.of(context).pop(true),
          )
        else
          QButton.primary(
            label: confirmLabel,
            onPressed: () => Navigator.of(context).pop(true),
          ),
      ],
    );

    // **From 1.5x, where the caller asks, the buttons scroll with the message** (MQA-13
    // H). `scrollable` scrolls the title and content but pins `actions`; see
    // [scrollActionsAtLargeText]. Below 1.5x nothing changes.
    if (scrollActionsAtLargeText &&
        MediaQuery.textScalerOf(context).scale(1) >= 1.5) {
      return AlertDialog(
        scrollable: true,
        title: Text(title),
        content: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            message,
            const SizedBox(height: AppSpacing.lg),
            buttons,
          ],
        ),
      );
    }

    return AlertDialog(
      scrollable: true,
      title: Text(title),
      content: message,
      actionsPadding: const EdgeInsets.fromLTRB(
        AppSpacing.xl,
        0,
        AppSpacing.xl,
        AppSpacing.xl,
      ),
      actions: <Widget>[buttons],
    );
  }
}
