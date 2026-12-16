import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Page frame shared by the tools pages: back control, title (22/700), up to two header
/// actions, a body, and an optional sticky footer. White canvas (spec §1.1).
class EnpToolsScaffold extends StatelessWidget {
  const EnpToolsScaffold({
    super.key,
    required this.title,
    required this.body,
    this.actions = const <Widget>[],
    this.footer,
  });

  final String title;
  final Widget body;
  final List<Widget> actions;
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
      bottomNavigationBar: footer,
      body: SafeArea(
        bottom: footer == null,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.xs,
              ),
              child: Row(
                children: <Widget>[
                  IconButton(
                    key: const Key('enp-tools-back'),
                    tooltip: MaterialLocalizations.of(
                      context,
                    ).backButtonTooltip,
                    icon: const Icon(Icons.arrow_back),
                    onPressed: () => context.canPop()
                        ? context.pop()
                        : context.go(AppRoutes.others),
                  ),
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  ...actions,
                ],
              ),
            ),
            Expanded(child: body),
          ],
        ),
      ),
    );
  }
}

/// A 48 dp round grey header button (spec §1 "Round button").
class EnpRoundAction extends StatelessWidget {
  const EnpRoundAction({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(right: AppSpacing.xs),
    child: Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      child: Material(
        color: Theme.of(context).colorScheme.surfaceContainer,
        shape: const CircleBorder(),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onTap,
          child: SizedBox.square(
            dimension: AppSizing.minTouchTarget,
            child: Icon(icon, color: AppPalette.navy),
          ),
        ),
      ),
    ),
  );
}

/// Inline failure with Retry; the rest of the page keeps working (spec §4 states).
class EnpToolsError extends StatelessWidget {
  const EnpToolsError({super.key, required this.error, required this.onRetry});

  final Object error;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            const Icon(
              Icons.error_outline,
              size: 40,
              color: AppSurfaces.formError,
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              enpError(error),
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: AppSpacing.md),
            QButton.secondary(
              key: const Key('enp-tools-retry'),
              label: EnpToolsStrings.retry(l10n),
              fullWidth: false,
              onPressed: onRetry,
            ),
          ],
        ),
      ),
    );
  }
}

/// Empty or no-match state: icon tile, one sentence, optional action.
class EnpToolsEmpty extends StatelessWidget {
  const EnpToolsEmpty({
    super.key,
    required this.icon,
    required this.title,
    this.hint,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String? hint;
  final String? actionLabel;
  final QAction? onAction;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            DecoratedBox(
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainer,
                borderRadius: BorderRadius.circular(AppRadius.field),
              ),
              child: SizedBox.square(
                dimension: 56,
                child: Icon(icon, color: theme.colorScheme.primary),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              title,
              textAlign: TextAlign.center,
              style: theme.textTheme.titleMedium?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
            if (hint != null) ...<Widget>[
              const SizedBox(height: AppSpacing.xxs),
              Text(hint!, textAlign: TextAlign.center),
            ],
            if (actionLabel != null && onAction != null) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              QButton.secondary(
                label: actionLabel!,
                fullWidth: false,
                onPressed: onAction,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// A section heading used between grouped cards.
class EnpToolsHeading extends StatelessWidget {
  const EnpToolsHeading(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.xxs,
      AppSpacing.md,
      AppSpacing.xxs,
      AppSpacing.xs,
    ),
    child: Semantics(
      header: true,
      child: Text(
        text,
        style: Theme.of(context).textTheme.titleMedium?.copyWith(
          color: AppPalette.navy,
          fontWeight: FontWeight.w700,
        ),
      ),
    ),
  );
}

final NumberFormat _pesos = NumberFormat.currency(
  locale: 'en_PH',
  symbol: '\u20B1',
  decimalDigits: 0,
);

/// `₱1,500`.
String enpPeso(num v) => _pesos.format(v);

/// `16 Dec 2026`.
String enpShortDate(DateTime d) => DateFormat('d MMM y').format(d);

/// Wraps [child] in the standard page padding of a list screen.
const EdgeInsets enpToolsPagePadding = EdgeInsets.fromLTRB(
  AppLayout.compactPageGutter,
  AppSpacing.xs,
  AppLayout.compactPageGutter,
  AppSpacing.xl,
);
