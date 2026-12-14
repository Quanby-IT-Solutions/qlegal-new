import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/domain/published_faq.dart';
import 'package:mobile/features/help/presentation/widgets/help_action_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The questions the website publishes, by category (SUP-1, FR-SUP-05).
///
/// **Grouped the way the website groups them.** A caller comparing the two is reading one
/// list in two places; re-sorting it here would make the same answers look like different
/// ones. Categories with nothing in them are not drawn — an empty heading is a promise the
/// page does not keep.
class PublishedFaqScreen extends StatelessWidget {
  const PublishedFaqScreen({
    super.key,
    required this.categories,
    required this.entries,
    required this.onOpen,
    required this.onBack,
  });

  /// The website's category order.
  final List<String> categories;

  /// Every published question. Answers the website hides from its list — a policy quoted in
  /// full under the question that refers to it — are filtered out here, not upstream, so
  /// the content file stays a faithful copy and this screen owns the presentation choice.
  final List<PublishedFaq> entries;

  final void Function(PublishedFaq entry) onOpen;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'help',
      step: 'published_faq',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            key: const Key('published-faq-scroll'),
            padding: AppLayout.behindBottomBar(context, AppLayout.pagePadding),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    key: const Key('published-faq-header'),
                    header: true,
                    child: Text(
                      l10n.helpFaqBrowse,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.helpFaqBrowseIntro,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  for (final String category in categories)
                    ..._category(context, category),
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _category(BuildContext context, String category) {
    final List<PublishedFaq> listed = <PublishedFaq>[
      for (final PublishedFaq entry in entries)
        if (entry.isListed && entry.category == category) entry,
    ];
    if (listed.isEmpty) return const <Widget>[];

    return <Widget>[
      Semantics(
        header: true,
        child: Padding(
          padding: const EdgeInsets.only(
            left: AppSpacing.xs,
            bottom: AppSpacing.xs,
          ),
          child: Text(category, style: Theme.of(context).textTheme.titleMedium),
        ),
      ),
      HelpActionGroup(
        items: <HelpActionItem>[
          for (final PublishedFaq entry in listed)
            HelpActionItem(
              key: ValueKey<String>('published-faq-${entry.id}'),
              title: entry.question,
              leadingIcon: const QIcon(QIcons.help),
              semanticLabel: entry.question,
              onTap: () => onOpen(entry),
            ),
        ],
      ),
      const SizedBox(height: AppSpacing.md),
    ];
  }
}
