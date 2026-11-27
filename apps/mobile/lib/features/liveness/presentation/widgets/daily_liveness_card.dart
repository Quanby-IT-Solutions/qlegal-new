import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Where the user takes today's check (`DailyLivenessCard` on web).
///
/// **Draws nothing when the rule does not apply.** An account the platform does not ask
/// this of should not be shown a row saying so — the same decision web makes with its
/// `if (!required) return null`, and the reason the card takes a nullable [liveness] rather
/// than booleans: "not required" and "not loaded yet" are different, and only one of them
/// is a reason to render a placeholder.
class DailyLivenessCard extends StatelessWidget {
  const DailyLivenessCard({
    super.key,
    required this.liveness,
    required this.isStarting,
    required this.onStart,
    this.isChecking = false,
  });

  /// Null while the controller is still answering.
  final DailyLiveness? liveness;

  /// True while the hosted provider is being opened.
  final bool isStarting;

  /// True before the first answer. Drawn as "Checking…" rather than "Required": an
  /// unanswered question is not a refusal, and showing one asks the user for a check they
  /// may already have taken this morning.
  final bool isChecking;

  final VoidCallback onStart;

  /// The pass, with the day it covers when the server named one.
  ///
  /// A pass with no date is still a pass: the date is a courtesy, and dropping the whole
  /// confirmation because it is missing would hide the one fact the user came for.
  static String _doneLine(AppL10n l10n, String? validForDate) {
    final String date = validForDate?.trim() ?? '';
    if (date.isEmpty) return l10n.livenessDailyDone;
    return l10n.livenessDailyDoneOn(date);
  }

  @override
  Widget build(BuildContext context) {
    final DailyLiveness? state = liveness;

    // Nothing is known and nothing is loading — there is no card to draw.
    if (state == null && !isChecking) return const SizedBox.shrink();
    if (state != null && !state.isRequired) return const SizedBox.shrink();

    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool checking = isChecking && state == null;
    final bool complete = state?.isComplete ?? false;

    final String badge = checking
        ? l10n.livenessDailyBadgeChecking
        : complete
        ? l10n.livenessDailyBadgeComplete
        : l10n.livenessDailyBadgeRequired;

    final Color accent = complete
        ? context.semanticColors.success
        : checking
        ? theme.colorScheme.onSurfaceVariant
        : theme.colorScheme.primary;

    // The status, as a word rather than a coloured dot: colour alone cannot carry it
    // (AC-A — contrast and non-colour cues).
    final Widget statusWord = Text(
      badge,
      style: theme.textTheme.labelLarge?.copyWith(color: accent),
    );
    // At large text the word beside the title squeezed it until it broke mid-word
    // ("Today / 's live / ness" at 200%, MQA-9 F2), so from 150% it sits underneath.
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) >= 1.5;

    return QCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      semanticLabel: '${l10n.livenessDailyTitle}. $badge',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              QIcon(
                complete ? QIcons.shieldCheck : QIcons.consent,
                size: AppSizing.iconSm,
                color: accent,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      l10n.livenessDailyTitle,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (stacked) statusWord,
                  ],
                ),
              ),
              if (!stacked) ...<Widget>[
                const SizedBox(width: AppSpacing.sm),
                statusWord,
              ],
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            l10n.livenessDailyBody,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          if (complete) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(
              // The server's calendar day when it sent one. Never a locally formatted
              // date: the day is Asia/Manila's, and a phone in another timezone would
              // print a different one beside the same pass.
              _doneLine(l10n, state?.validForDate),
              style: theme.textTheme.bodyMedium?.copyWith(
                color: context.semanticColors.success,
              ),
            ),
          ],
          // **Said before the action, not after it.** A user whose check was refused needs
          // to know why the button is there a second time before they press it again.
          if (!complete &&
              !checking &&
              (state?.wasRefused ?? false)) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.livenessDailyRefused, style: theme.textTheme.bodyMedium),
          ],
          if (!complete) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            QButton.primary(
              key: const Key('daily-liveness-start'),
              label: isStarting
                  ? l10n.livenessDailyStarting
                  : checking
                  ? l10n.livenessDailyBadgeChecking
                  : l10n.livenessDailyStart,
              onPressed: isStarting || checking ? null : onStart,
              disabledReason: isStarting || checking
                  ? l10n.shellLoadingBody
                  : null,
              analyticsAction: 'daily_liveness_start',
            ),
          ],
        ],
      ),
    );
  }
}
