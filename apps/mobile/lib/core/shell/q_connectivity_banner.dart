import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The persistent connectivity indicator (NFR-OFF-01, NFR-OFF-03).
///
/// NFR-OFF-01 asks for an indicator that is **persistent** and **non-alarming**, and those
/// two words rule out most of what an app reaches for. Not a toast — it disappears, and the
/// condition has not. Not a modal — it blocks work the user can still do offline. Not red —
/// losing signal on a jeepney is a condition, not an error the user committed.
///
/// So: a warning-toned strip pinned above the content, stating the condition and
/// immediately answering the question it raises — *"Don't worry — we saved your work."*
/// That pairing is the whole design, and it is verbatim from `mock_offline.png`.
class QConnectivityBanner extends StatelessWidget {
  const QConnectivityBanner({super.key, this.onRetry});

  /// Checks the connection now. Optional: the monitor recovers on its own, and a banner
  /// whose only affordance fails repeatedly is worse than one that simply waits.
  final Future<void> Function()? onRetry;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;

    return Semantics(
      container: true,
      liveRegion: true,
      // Read as one statement with its meaning, rather than as two fragments a screen
      // reader hands over separately (SF-30).
      label: context.l10n.shellOfflineIndicatorSemantics,
      excludeSemantics: true,
      child: Material(
        color: semantic.warningContainer,
        child: SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md,
              vertical: AppSpacing.sm,
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Icon(
                  Icons.cloud_off,
                  size: AppSizing.iconMd,
                  color: semantic.warning,
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        context.l10n.shellOfflineTitle,
                        style: theme.textTheme.labelLarge?.copyWith(
                          color: semantic.onWarning,
                        ),
                      ),
                      Text(
                        context.l10n.shellOfflineBody,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: semantic.onWarning,
                        ),
                      ),
                    ],
                  ),
                ),
                if (onRetry != null) ...<Widget>[
                  const SizedBox(width: AppSpacing.sm),
                  QTapTarget(
                    child: TextButton(
                      onPressed: () => onRetry!(),
                      child: Text(context.l10n.shellRetryAction),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Wraps [child] and shows [QConnectivityBanner] above it while offline.
///
/// The banner takes space rather than floating over the content: an overlay covers
/// whatever is beneath it, and at 200% font scale (SF-03) that is a whole row of a form.
class QConnectivityScope extends StatelessWidget {
  const QConnectivityScope({
    super.key,
    required this.isOffline,
    required this.child,
    this.onRetry,
  });

  final bool isOffline;
  final Widget child;
  final Future<void> Function()? onRetry;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        // Essential motion: the banner's arrival is information, so under Reduce Motion it
        // becomes a brief cross-fade rather than nothing at all (FND-3, SF-31).
        QMotion(
          duration: AppMotion.standard,
          kind: MotionKind.essential,
          child: isOffline
              ? QConnectivityBanner(onRetry: onRetry)
              : const SizedBox.shrink(),
        ),
        Expanded(child: child),
      ],
    );
  }
}
