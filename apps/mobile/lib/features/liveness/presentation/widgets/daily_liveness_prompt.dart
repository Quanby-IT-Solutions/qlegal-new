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

  /// The hosted check is open in the browser.
  started,

  /// Today's check is already passed, so there is nothing left to ask.
  passed,
}

/// Shows the daily-liveness prompt. [context] must be at or below a Navigator.
///
/// A back gesture or a tap outside answers [DailyLivenessPromptChoice.later] — the same
/// intent, reached a different way. Null therefore means the route was removed from under
/// the user, who declined nothing.
///
/// A check that could not start leaves the prompt open with the reason and the same
/// button, so it can be tried again.
Future<DailyLivenessPromptChoice?> showDailyLivenessPrompt(
  BuildContext context,
) => showDialog<DailyLivenessPromptChoice>(
  context: context,
  // Dismissible, deliberately. The requirement is not negotiable but the *notice* is, and
  // a modal with no way out is how a user ends up force-quitting the app rather than
  // taking the check (SF-26). The gates still refuse without a pass, and the footnote
  // says so.
  barrierDismissible: true,
  builder: (BuildContext context) => PopScope<DailyLivenessPromptChoice>(
    canPop: false,
    onPopInvokedWithResult: (bool didPop, DailyLivenessPromptChoice? _) {
      if (didPop) return;
      Navigator.of(context).pop(DailyLivenessPromptChoice.later);
    },
    child: const _DailyLivenessPromptDialog(),
  ),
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

  /// Why the last attempt to start did not open, shown in place.
  String? _error;

  Future<void> _start() async {
    if (_starting) return;
    final AppL10n l10n = context.l10n;
    setState(() {
      _starting = true;
      _error = null;
    });
    String? error;
    try {
      final DailyLivenessStartOutcome outcome = await ref
          .read(dailyLivenessControllerProvider.notifier)
          .start();
      if (!mounted) return;
      switch (outcome) {
        case DailyLivenessStartOutcome.alreadyPassed:
          ScaffoldMessenger.maybeOf(
            context,
          )?.showSnackBar(SnackBar(content: Text(l10n.livenessDailyPassed)));
          _close(DailyLivenessPromptChoice.passed);
          return;
        case DailyLivenessStartOutcome.opened:
          _close(DailyLivenessPromptChoice.started);
          return;
        case DailyLivenessStartOutcome.couldNotOpen:
          error = l10n.vidLivenessCouldNotOpen;
      }
    } on Object catch (thrown) {
      if (!mounted) return;
      final QFailure failure = FailureMapper.map(thrown);
      error =
          failure.kind == FailureKind.forbidden ||
              failure.kind == FailureKind.validation
          ? l10n.livenessDailyNeedsIdentity
          : FailureCopy.of(l10n, failure).body;
    }
    setState(() {
      _starting = false;
      _error = error;
    });
  }

  /// Closes this dialog even when another route has been pushed over it.
  void _close(DailyLivenessPromptChoice choice) {
    final ModalRoute<Object?>? route = ModalRoute.of(context);
    if (route == null || !route.isActive) return;
    final NavigatorState navigator = Navigator.of(context);
    if (route.isCurrent) {
      navigator.pop(choice);
    } else {
      navigator.removeRoute(route, choice);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DailyLiveness? liveness = ref
        .watch(dailyLivenessControllerProvider)
        .value;
    final String? error =
        _error ??
        ((liveness?.wasRefused ?? false) ? l10n.livenessDailyRefused : null);

    // The pass can arrive while this is up: taken on the web, or settled on resume.
    ref.listen<AsyncValue<DailyLiveness>>(dailyLivenessControllerProvider, (
      AsyncValue<DailyLiveness>? _,
      AsyncValue<DailyLiveness> next,
    ) {
      if (next.isLoading || (next.value?.isOutstanding ?? true)) return;
      _close(DailyLivenessPromptChoice.passed);
    });

    return AlertDialog(
      scrollable: true,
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
          if (error != null) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Text(
              error,
              key: const Key('daily-liveness-prompt-error'),
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ],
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
          onPressed: _starting ? null : () => _start(),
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
