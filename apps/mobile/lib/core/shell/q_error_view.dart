import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_copy.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The one surface an error is shown on (FR-GEN-05, SF-26).
///
/// **No screen builds its own.** A screen that catches a failure hands it here and gets
/// plain language, a support-referenceable code and a forward path. That is what stops
/// "what happened → why → what to do" from being re-decided, differently, on every screen.
///
/// **The forward path is not optional.** [QFailure] carries a [FailureRecovery] that
/// cannot be omitted, and this widget renders one of exactly three endings — try again,
/// do something else, or talk to a person. There is no arrangement of inputs that produces
/// a dead end, which is how SF-26 is met rather than remembered.
class QErrorView extends StatelessWidget {
  QErrorView({
    super.key,
    required this.failure,
    this.onRetry,
    this.alternativeLabel,
    this.onAlternative,
    this.mascot,
  }) : assert(
         failure.recovery != FailureRecovery.retry || onRetry != null,
         'SF-26: a retryable failure with no retry handler is a dead end. Pass onRetry, '
         'or map the failure to a different recovery.',
       ),
       assert(
         failure.recovery != FailureRecovery.alternative ||
             (alternativeLabel != null && onAlternative != null),
         'SF-26: an "alternative" recovery must name the alternative and provide it. '
         'The label is screen-specific copy and belongs to the owning ticket.',
       );

  final QFailure failure;

  /// Repeats the operation. Required when the recovery is [FailureRecovery.retry].
  final VoidCallback? onRetry;

  /// What else the user can do — "Go back", "Sign in", "Choose another file". The words
  /// are the owning screen's, from the Copy Deck; the shell only requires that they exist.
  final String? alternativeLabel;
  final VoidCallback? onAlternative;

  /// The approved Qee asset, when the screen has one. Absent by default — open item #13
  /// is unanswered and no stand-in is drawn (DES-10).
  final Widget? mascot;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final FailureCopy copy = FailureCopy.of(context.l10n, failure);

    return Semantics(
      container: true,
      // Announced when it arrives: an error a screen-reader user has to go looking for is
      // an error they act on late (SF-30).
      liveRegion: true,
      explicitChildNodes: true,
      child: QCard(
        tone: QCardTone.surface,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (mascot != null) ...<Widget>[
              Center(child: mascot),
              const SizedBox(height: AppSpacing.md),
            ],
            Text(copy.title, style: theme.textTheme.titleMedium),
            const SizedBox(height: AppSpacing.xs),
            Text(copy.body, style: theme.textTheme.bodyMedium),
            if (failure.fieldErrors.isNotEmpty) ...<Widget>[
              const SizedBox(height: AppSpacing.sm),
              // The per-field words sit beside their field (SF-08); what belongs here is
              // only how many need looking at.
              Text(
                failure.fieldErrors.keys.join(', '),
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.error,
                ),
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            ..._recoveryActions(context),
            const SizedBox(height: AppSpacing.sm),
            // FR-GEN-05 permits this and nothing more machine-shaped than this.
            Text(
              copy.supportCode,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _recoveryActions(BuildContext context) {
    switch (failure.recovery) {
      case FailureRecovery.retry:
        return <Widget>[
          QButton.primary(
            label: context.l10n.shellRetryAction,
            onPressed: onRetry,
            analyticsAction: 'retry_after_failure',
          ),
        ];
      case FailureRecovery.alternative:
        return <Widget>[
          QButton.primary(
            label: alternativeLabel!,
            onPressed: onAlternative,
            analyticsAction: 'failure_alternative',
          ),
          if (onRetry != null) ...<Widget>[
            const SizedBox(height: AppSizing.minNeighbourSpacing),
            QButton.secondary(
              label: context.l10n.shellRetryAction,
              onPressed: onRetry,
              analyticsAction: 'retry_after_failure',
            ),
          ],
        ];
      case FailureRecovery.contactSupport:
        // Deliberately empty. FND-4 mounts the support affordance above every route, and
        // its audit prohibits a screen drawing a second one — a per-screen help button
        // looks like coverage in a screenshot and disappears when that screen changes.
        // The forward path is already on screen; adding one here would break the rule
        // this shell is supposed to uphold.
        return const <Widget>[];
    }
  }
}
