import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/liveness/presentation/widgets/daily_liveness_card.dart';

/// [DailyLivenessCard] wired to the controller, for Settings.
///
/// The card itself takes values and callbacks so it can be rendered at every state in a
/// widget test and in the design gallery; this is the one place that knows where those
/// values come from.
class DailyLivenessTile extends ConsumerStatefulWidget {
  const DailyLivenessTile({super.key});

  @override
  ConsumerState<DailyLivenessTile> createState() => _DailyLivenessTileState();
}

class _DailyLivenessTileState extends ConsumerState<DailyLivenessTile> {
  bool _starting = false;

  Future<void> _start() async {
    if (_starting) return;
    final AppL10n l10n = context.l10n;
    setState(() => _starting = true);
    try {
      final DailyLivenessStartOutcome outcome = await ref
          .read(dailyLivenessControllerProvider.notifier)
          .start();
      if (!mounted) return;
      switch (outcome) {
        case DailyLivenessStartOutcome.alreadyPassed:
          _say(l10n.livenessDailyPassed);
        case DailyLivenessStartOutcome.couldNotOpen:
          _say(l10n.vidLivenessCouldNotOpen);
        case DailyLivenessStartOutcome.opened:
        // The browser has the screen. Nothing to say here — the result arrives when the
        // user comes back, and a snackbar they will not see is noise in the log.
      }
    } on Object catch (error) {
      if (!mounted) return;
      // **The identity precondition has its own sentence.** The server refuses to start
      // the check at all for an unverified account, and the generic forbidden copy would
      // send that user to support for something they can fix themselves in two minutes.
      final QFailure failure = FailureMapper.map(error);
      _say(
        failure.kind == FailureKind.forbidden ||
                failure.kind == FailureKind.validation
            ? l10n.livenessDailyNeedsIdentity
            : FailureCopy.of(l10n, failure).body,
      );
    } finally {
      if (mounted) setState(() => _starting = false);
    }
  }

  void _say(String message) {
    if (!mounted) return;
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
      SnackBar(content: Text(message), duration: const Duration(seconds: 6)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AsyncValue<DailyLiveness> state = ref.watch(
      dailyLivenessControllerProvider,
    );

    return DailyLivenessCard(
      liveness: state.value,
      isChecking: state.isLoading && !state.hasValue,
      isStarting: _starting,
      onStart: () => unawaited(_start()),
    );
  }
}
