import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Back arrow + title row shared by the pages this phase owns that open from the More tab
/// (record requests, notarized documents). Back returns to the previous page, or to More
/// when the page was opened directly.
class EnpPageHeader extends StatelessWidget {
  const EnpPageHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.trailing,
    this.fallbackRoute,
  });

  final String title;
  final String? subtitle;
  final Widget? trailing;

  /// Where back goes when there is nothing to pop.
  final String? fallbackRoute;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xs,
        AppSpacing.xs,
        AppSpacing.md,
        AppSpacing.xs,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          QPageHeader.pushed(
            title: title,
            onBack: () => context.canPop()
                ? context.pop()
                : context.go(fallbackRoute ?? AppRoutes.others),
            trailing: trailing,
          ),
          if (subtitle != null)
            Padding(
              padding: const EdgeInsets.only(
                left: AppSpacing.xl + AppSpacing.sm,
                right: AppSpacing.xs,
              ),
              child: Text(
                subtitle!,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
