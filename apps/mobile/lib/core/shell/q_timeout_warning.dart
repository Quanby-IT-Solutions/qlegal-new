import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The SF-23 pre-expiry warning and its one-tap extension (AC-A-09, FR-GEN-11).
///
/// Both buttons keep the user's session. That is deliberate and it is the detail most
/// implementations get wrong: a warning dialog whose second button is "Sign out" or
/// "Cancel" turns a moment of inattention into a lost form. SF-23 asks for an extension,
/// not a choice between an extension and a penalty — so "I need more time" and "I'm still
/// here" do the same thing, and there is no way to dismiss this and lose anything.
///
/// Escape and the labelled barrier come from FND-3's [QModalScope], so the dialog is
/// dismissible by switch control and an external keyboard as well as by touch (SF-34) —
/// and dismissing it extends, for the same reason.
class QTimeoutWarning extends StatelessWidget {
  const QTimeoutWarning({super.key, required this.onExtend});

  final VoidCallback onExtend;

  /// Shows the warning. Resolves once the user has been given more time.
  ///
  /// `showGeneralDialog` rather than `showDialog`, and essential motion rather than
  /// decorative, for the reason `QConfirmationDialog` documents: a dialog that appears
  /// with no transition at all reads as a glitch, and this one appears while the user is
  /// mid-task (SF-31).
  static Future<void> show(
    BuildContext context, {
    required VoidCallback onExtend,
  }) async {
    final String dismissLabel = context.l10n.shellTimeoutContinueAction;
    await showGeneralDialog<void>(
      context: context,
      barrierDismissible: true,
      barrierLabel: dismissLabel,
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
            dismissLabel: dismissLabel,
            // Dismissal extends. No outcome of this dialog costs the user anything,
            // which is precisely why it is safe to let it be dismissed at all.
            onDismiss: () {
              onExtend();
              Navigator.of(dialogContext).pop();
            },
            // `SafeArea` for the reason `QConfirmationDialog.show` gives: it is what keeps
            // a tall dialog clear of the help pill's reserved room.
            child: SafeArea(
              child: QTimeoutWarning(
                onExtend: () {
                  onExtend();
                  Navigator.of(dialogContext).pop();
                },
              ),
            ),
          ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      liveRegion: true,
      explicitChildNodes: true,
      child: QCard(
        tone: QCardTone.surface,
        // Scrolls when the room it is given is shorter than the card: at 200% text the
        // card is taller than a small phone's frame, and clipping it hides the actions.
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(
                context.l10n.shellTimeoutWarningTitle,
                style: theme.textTheme.titleMedium,
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                context.l10n.shellTimeoutWarningBody,
                style: theme.textTheme.bodyMedium,
              ),
              const SizedBox(height: AppSpacing.md),
              QButton.primary(
                label: context.l10n.shellTimeoutExtendAction,
                onPressed: onExtend,
                analyticsAction: 'extend_step_timeout',
              ),
              const SizedBox(height: AppSizing.minNeighbourSpacing),
              QButton.tertiary(
                label: context.l10n.shellTimeoutContinueAction,
                onPressed: onExtend,
                fullWidth: true,
                analyticsAction: 'acknowledge_step_timeout',
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// What the user sees if the step expired anyway (SF-23, AC-A-09).
///
/// The copy promises the entered data survived, and [DraftStore] is what makes that true.
/// A message that says "your progress is saved" without a store behind it is the worst of
/// both: the user trusts it, starts again, and finds nothing.
class QTimeoutExpiredView extends StatelessWidget {
  const QTimeoutExpiredView({
    super.key,
    required this.resumeLabel,
    required this.onResume,
  });

  /// Where the user goes to pick up — the owning screen's words, from the Copy Deck.
  final String resumeLabel;
  final VoidCallback onResume;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      liveRegion: true,
      explicitChildNodes: true,
      child: QCard(
        tone: QCardTone.surface,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              context.l10n.shellTimeoutExpiredTitle,
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              context.l10n.shellTimeoutExpiredBody,
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              label: resumeLabel,
              onPressed: onResume,
              analyticsAction: 'resume_after_timeout',
            ),
          ],
        ),
      ),
    );
  }
}
