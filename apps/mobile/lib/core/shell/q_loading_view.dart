import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The shared loading state (FR-GEN-09).
///
/// FR-GEN-09 forbids "unexplained blank screens" for anything over a second, which is a
/// requirement about *words*, not about spinners. A bare `CircularProgressIndicator`
/// satisfies nobody: it says something is happening and not what, and for a user who is
/// already unsure whether they pressed the right thing, that is the anxious case.
///
/// So the loading state always carries a label, and the label is a required parameter —
/// there is no default that a screen can accept without thinking about what it is doing.
class QLoadingView extends StatelessWidget {
  const QLoadingView({super.key, required this.label, this.body, this.mascot})
    : assert(
        label != '',
        'FR-GEN-09: a progress state with no words is the unexplained blank screen the '
        'requirement prohibits.',
      );

  /// What is happening, in the user's terms — "Sending your code", not "Loading".
  final String label;

  /// Optional reassurance beneath it.
  final String? body;

  /// The approved Qee asset, when the screen has one (open item #13).
  final Widget? mascot;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      liveRegion: true,
      label: label,
      excludeSemantics: true,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              if (mascot != null) ...<Widget>[
                mascot!,
                const SizedBox(height: AppSpacing.md),
              ],
              SizedBox(
                // Sized from the icon token so the indicator tracks the text at 200%
                // rather than shrinking away from it (SF-03).
                width: AppSizing.iconLg,
                height: AppSizing.iconLg,
                child: const CircularProgressIndicator(strokeWidth: 3),
              ),
              const SizedBox(height: AppSpacing.md),
              Text(
                label,
                style: theme.textTheme.titleSmall,
                textAlign: TextAlign.center,
              ),
              if (body != null) ...<Widget>[
                const SizedBox(height: AppSpacing.xs),
                Text(
                  body!,
                  style: theme.textTheme.bodySmall,
                  textAlign: TextAlign.center,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  /// The default shell loading state, for callers with nothing more specific to say.
  static Widget standard(BuildContext context) => QLoadingView(
    label: context.l10n.shellLoadingLabel,
    body: context.l10n.shellLoadingBody,
  );
}

/// States plainly that a step needs a connection **before** it is started (NFR-OFF-06).
///
/// The requirement's ordering is the whole point: "when the user *would* start it". An app
/// that lets someone fill a form offline and fails at submit has technically told them,
/// too late to be of use.
class QConnectionRequiredView extends StatelessWidget {
  const QConnectionRequiredView({super.key, this.onRetry, this.mascot});

  final Future<void> Function()? onRetry;
  final Widget? mascot;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      liveRegion: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (mascot != null) ...<Widget>[
              Center(child: mascot),
              const SizedBox(height: AppSpacing.md),
            ],
            Text(
              context.l10n.shellConnectionRequiredTitle,
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              context.l10n.shellConnectionRequiredBody,
              style: theme.textTheme.bodyMedium,
            ),
            if (onRetry != null) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              QButton.primary(
                key: const Key('connection-retry-button'),
                label: context.l10n.shellRetryAction,
                onPressed: () => onRetry!(),
                analyticsAction: 'check_connection',
              ),
            ],
          ],
        ),
      ),
    );
  }
}
