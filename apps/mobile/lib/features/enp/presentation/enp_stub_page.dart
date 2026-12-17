import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The page shell of an ENP screen that a later phase builds out. It has a back control
/// and the page title; the route, parameters and title are already final.
class EnpStubPage extends StatelessWidget {
  const EnpStubPage({
    super.key,
    required this.title,
    this.stubKey,
    this.detail,
  });

  final String title;
  final Key? stubKey;

  /// A route parameter, shown so the wiring can be seen.
  final String? detail;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.md,
                AppSpacing.xs,
              ),
              child: QPageHeader.pushed(
                title: title,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.others),
              ),
            ),
            Expanded(
              child: Center(
                key: stubKey,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Text(context.l10n.enpStubComingSoon),
                    if (detail != null) Text(detail!),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
