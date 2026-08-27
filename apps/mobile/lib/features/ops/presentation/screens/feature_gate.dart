import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Degrades a risk-bearing screen when its flag is off (OPS-1, NFR-REL-05).
///
/// **One widget, wrapped round the route.** The alternative — each screen checking its own
/// flag — is three checks that drift apart and a fourth screen that forgets. Here the flag
/// carries its own message, so a feature cannot be gated without saying what the user
/// should do instead.
class FeatureGate extends ConsumerWidget {
  const FeatureGate({
    super.key,
    required this.flag,
    required this.child,
    required this.onGetHelp,
  });

  final FeatureFlag flag;
  final Widget child;

  /// SF-26 — the way forward from a degraded screen. Required, not optional: a screen that
  /// says "unavailable" and offers nothing is where a user stops using the app.
  final VoidCallback onGetHelp;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(isFeatureEnabledProvider(flag))) return child;

    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Material(
      type: MaterialType.transparency,
      child: SafeArea(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              const SizedBox(height: AppSpacing.xl),
              Semantics(
                header: true,
                child: Text(
                  l10n.opsFeatureOffTitle,
                  style: theme.textTheme.headlineSmall,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              QGuidanceSlot(
                // Each flag says what is paused **and what still works** — the difference
                // between a pause and an app the user concludes is broken.
                message: flag.degradedMessageOf(l10n),
                action: QButton.secondary(
                  label: l10n.docListGetHelp,
                  onPressed: onGetHelp,
                  analyticsAction: 'feature_gate_help_${flag.moduleKey}',
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
