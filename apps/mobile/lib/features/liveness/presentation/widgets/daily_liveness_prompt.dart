import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// What the user did with the prompt.
enum DailyLivenessPromptChoice {
  /// Take me to the card instead — a user who would rather see the check in context than
  /// start it from a dialog.
  openSettings,

  /// Not now. Holds the prompt back for [dailyLivenessPromptSnooze].
  later,
}

/// Shows the daily-liveness prompt.
///
/// Returns null when dismissed by a back gesture or a tap outside, which the caller treats
/// as [DailyLivenessPromptChoice.later] — the same intent, reached a different way.
///
/// **Starting the check closes the prompt without a result.** The sheet runs the hosted
/// hand-off itself and pops with null, so the caller snoozes: the browser now has the
/// screen, and a prompt waiting underneath it for a user who *is* taking the check would
/// greet them on return with the thing they just did.
Future<DailyLivenessPromptChoice?> showDailyLivenessPrompt(
  BuildContext context,
) => showDialog<DailyLivenessPromptChoice>(
  context: context,
  // Dismissible, deliberately. The requirement is not negotiable but the *notice* is, and
  // a modal with no way out is how a user ends up force-quitting the app rather than
  // taking the check (SF-26). The gates still refuse without a pass, and the footnote
  // says so.
  barrierDismissible: true,
  builder: (BuildContext context) => const _DailyLivenessPromptDialog(),
);

class _DailyLivenessPromptDialog extends ConsumerStatefulWidget {
  const _DailyLivenessPromptDialog();

  @override
  ConsumerState<_DailyLivenessPromptDialog> createState() =>
      _DailyLivenessPromptDialogState();
}

class _DailyLivenessPromptDialogState
    extends ConsumerState<_DailyLivenessPromptDialog> {
  bool _starting = false;

  Future<void> _start() async {
    if (_starting) return;
    final AppL10n l10n = context.l10n;
    final NavigatorState navigator = Navigator.of(context);
    final ScaffoldMessengerState? messenger = ScaffoldMessenger.maybeOf(
      context,
    );
    setState(() => _starting = true);
    try {
      final DailyLivenessStartOutcome outcome = await ref
          .read(dailyLivenessControllerProvider.notifier)
          .start();
      if (!mounted) return;
      // Closed before the message, so the snackbar is not read through a scrim.
      navigator.pop();
      switch (outcome) {
        case DailyLivenessStartOutcome.alreadyPassed:
          _say(messenger, l10n.livenessDailyPassed);
        case DailyLivenessStartOutcome.couldNotOpen:
          _say(messenger, l10n.vidLivenessCouldNotOpen);
        case DailyLivenessStartOutcome.opened:
        // The browser has the screen; the result arrives on resume.
      }
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _starting = false);
      final QFailure failure = FailureMapper.map(error);
      navigator.pop();
      _say(
        messenger,
        failure.kind == FailureKind.forbidden ||
                failure.kind == FailureKind.validation
            ? l10n.livenessDailyNeedsIdentity
            : FailureCopy.of(l10n, failure).body,
      );
    }
  }

  void _say(ScaffoldMessengerState? messenger, String message) {
    messenger?.showSnackBar(
      SnackBar(content: Text(message), duration: const Duration(seconds: 6)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return AlertDialog(
      key: const Key('daily-liveness-prompt'),
      icon: QIcon(QIcons.consent, color: theme.colorScheme.primary),
      title: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            l10n.livenessPromptEyebrow,
            style: theme.textTheme.labelLarge?.copyWith(
              color: theme.colorScheme.primary,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(l10n.livenessPromptTitle, style: theme.textTheme.titleLarge),
        ],
      ),
      content: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Text(l10n.livenessPromptBody, style: theme.textTheme.bodyMedium),
          const SizedBox(height: AppSpacing.sm),
          // **What "later" does, and what it does not do.** Dismissing a notice never
          // dismisses the requirement, and a user who thinks it might will meet the lobby
          // instead.
          Text(
            l10n.livenessPromptLaterNote,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
      actions: <Widget>[
        QButton.primary(
          key: const Key('daily-liveness-prompt-start'),
          label: _starting
              ? l10n.livenessDailyStarting
              : l10n.livenessDailyStart,
          onPressed: _starting ? null : () => unawaited(_start()),
          disabledReason: _starting ? l10n.shellLoadingBody : null,
          analyticsAction: 'daily_liveness_prompt_start',
        ),
        QButton.secondary(
          key: const Key('daily-liveness-prompt-settings'),
          label: l10n.livenessPromptOpenSettings,
          onPressed: _starting
              ? null
              : () => Navigator.of(
                  context,
                ).pop(DailyLivenessPromptChoice.openSettings),
          // Held while the hosted check is being opened: leaving now would strand the
          // browser hand-off this dialog has already started.
          disabledReason: _starting ? l10n.shellLoadingBody : null,
          analyticsAction: 'daily_liveness_prompt_settings',
        ),
        QButton.tertiary(
          key: const Key('daily-liveness-prompt-later'),
          label: l10n.livenessPromptLater,
          onPressed: _starting
              ? null
              : () =>
                    Navigator.of(context).pop(DailyLivenessPromptChoice.later),
          disabledReason: _starting ? l10n.shellLoadingBody : null,
          analyticsAction: 'daily_liveness_prompt_later',
        ),
      ],
    );
  }
}
