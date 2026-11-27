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

    final AppL10n l10n = context.l10n;

    return OperationalStateViewport(
      icon: QIcons.warning,
      title: l10n.opsFeatureOffTitle,
      body: flag.degradedMessageOf(l10n),
      primaryAction: QButton.primary(
        key: const Key('ops-primary-action'),
        label: l10n.docListGetHelp,
        onPressed: onGetHelp,
        analyticsAction: 'feature_gate_help_${flag.moduleKey}',
      ),
    );
  }
}

/// Full-screen composition shared by Task 6's operational stop states.
///
/// A minimum viewport-height child centers short states while the outer scroll view lets
/// localized and accessibility-sized copy grow naturally. This keeps exports as complete
/// phone screens rather than card-sized component crops.
class OperationalStateViewport extends StatelessWidget {
  const OperationalStateViewport({
    super.key,
    required this.icon,
    required this.title,
    required this.body,
    required this.primaryAction,
    this.bodyDetails = const <Widget>[],
    this.beforePrimary = const <Widget>[],
    this.afterPrimary = const <Widget>[],
    this.tone = QCardTone.neutral,
  });

  final String icon;
  final String title;
  final String body;
  final Widget primaryAction;
  final List<Widget> bodyDetails;
  final List<Widget> beforePrimary;
  final List<Widget> afterPrimary;
  final QCardTone tone;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Material(
      key: const Key('ops-state-viewport'),
      type: MaterialType.transparency,
      child: SafeArea(
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            return SingleChildScrollView(
              key: const Key('ops-state-scroll'),
              padding: AppLayout.pagePadding,
              physics: const AlwaysScrollableScrollPhysics(),
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  minHeight: constraints.hasBoundedHeight
                      ? constraints.maxHeight - (AppSpacing.xl * 2)
                      : 0,
                ),
                child: Center(
                  child: QReadableWidth(
                    child: Column(
                      key: const Key('ops-state-composition'),
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        Semantics(
                          liveRegion: true,
                          label: '$title. $body',
                          excludeSemantics: true,
                          child: QCard(
                            tone: tone,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                QIcon(icon, size: AppSizing.iconLg),
                                const SizedBox(height: AppSpacing.md),
                                Semantics(
                                  key: const Key('ops-state-title'),
                                  header: true,
                                  child: Text(
                                    title,
                                    style: theme.textTheme.headlineMedium,
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.xs),
                                Text(
                                  body,
                                  key: const Key('ops-state-body'),
                                  style: theme.textTheme.bodyLarge,
                                ),
                                if (bodyDetails.isNotEmpty) ...<Widget>[
                                  const SizedBox(height: AppSpacing.sm),
                                  ...bodyDetails,
                                ],
                              ],
                            ),
                          ),
                        ),
                        if (beforePrimary.isNotEmpty) ...<Widget>[
                          const SizedBox(height: AppSpacing.md),
                          ...beforePrimary,
                        ],
                        const SizedBox(height: AppSpacing.xl),
                        primaryAction,
                        if (afterPrimary.isNotEmpty) ...<Widget>[
                          const SizedBox(height: AppSpacing.md),
                          ...afterPrimary,
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}
