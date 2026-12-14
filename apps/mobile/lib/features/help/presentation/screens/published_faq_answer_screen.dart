import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/domain/published_faq.dart';
import 'package:mobile/features/help/presentation/widgets/help_action_group.dart';
import 'package:mobile/features/help/presentation/widgets/help_escalation.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One published answer, drawn as the website writes it (SUP-1, FR-SUP-05).
///
/// Its own screen rather than [HelpTopicScreen], which takes a title and one body string:
/// these answers carry sub-headings, numbered steps and the e-notarisation eligibility
/// table, and flattening them into a paragraph would lose the part a reader came for.
/// The escalation beneath is the same block every answer screen shows (FR-SUP-04).
class PublishedFaqAnswerScreen extends StatelessWidget {
  const PublishedFaqAnswerScreen({
    super.key,
    required this.entry,
    required this.relatedQuestion,
    required this.onOpenRelated,
    required this.onBack,
    this.onChat,
    this.onCall,
    this.isOffline = false,
  });

  final PublishedFaq entry;

  /// The question behind a [FaqReference], or null where the app does not have it. A
  /// reference the app cannot resolve is drawn as nothing rather than as a row that opens
  /// an empty screen.
  final String? Function(String id) relatedQuestion;

  final void Function(String id) onOpenRelated;
  final VoidCallback onBack;

  final QAction? onChat;
  final VoidCallback? onCall;
  final bool isOffline;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'help',
      step: 'published_faq_answer',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            key: Key('published-faq-answer-${entry.id}'),
            padding: AppLayout.behindBottomBar(context, AppLayout.pagePadding),
            child: QReadableWidth(
              // **Plain `Text` throughout, not `SelectableText`** (`SUP1-T21`). The
              // selectable widget publishes itself to the semantics tree as a text field
              // with a long-press action, so a one-line paragraph becomes a 24dp "tap
              // target" that SF-10 fails; wrapping the page in a `SelectionArea` instead
              // puts a `MouseRegion` where the snapshot harness expects a paragraph and
              // blinds its truncation check. Reading is what this screen is for.
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    entry.category,
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Semantics(
                    key: const Key('published-faq-answer-header'),
                    header: true,
                    child: Text(
                      entry.question,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  for (final FaqBlock block in entry.blocks)
                    ..._block(context, block),
                  const SizedBox(height: AppSpacing.lg),
                  HelpEscalation(
                    onChat: onChat,
                    onCall: onCall,
                    isOffline: isOffline,
                    fallbackTitle: l10n.supSiteTitle,
                  ),
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _block(BuildContext context, FaqBlock block) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final TextStyle? body = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );

    return switch (block) {
      FaqParagraph(:final String text) => <Widget>[
        Text(text, style: body),
        const SizedBox(height: AppSpacing.sm),
      ],
      FaqHeading(:final String text) => <Widget>[
        Semantics(
          header: true,
          child: Text(text, style: theme.textTheme.titleSmall),
        ),
        const SizedBox(height: AppSpacing.xs),
      ],
      // Set apart rather than run in with the prose, which is what the website does with
      // it: a caveat a reader skims past is a caveat that was not made.
      FaqNote(:final String text) => <Widget>[
        QCard(
          tone: QCardTone.tinted,
          child: Text(text, style: body),
        ),
        const SizedBox(height: AppSpacing.sm),
      ],
      FaqBullets(:final List<String> items) => <Widget>[
        _MarkedList(items: items, isNumbered: false),
        const SizedBox(height: AppSpacing.sm),
      ],
      FaqSteps(:final List<String> items) => <Widget>[
        _MarkedList(items: items, isNumbered: true),
        const SizedBox(height: AppSpacing.sm),
      ],
      FaqTable(:final List<String> headers, :final List<List<String>> rows) =>
        <Widget>[
          for (final List<String> row in rows) ...<Widget>[
            _TableRecord(headers: headers, cells: row),
            const SizedBox(height: AppSpacing.xs),
          ],
          const SizedBox(height: AppSpacing.xs),
        ],
      FaqReference(:final String id) => switch (relatedQuestion(id)) {
        final String question? => <Widget>[
          Semantics(
            header: true,
            child: Padding(
              padding: const EdgeInsets.only(
                left: AppSpacing.xs,
                bottom: AppSpacing.xs,
              ),
              child: Text(
                l10n.helpFaqRelated,
                style: theme.textTheme.titleSmall,
              ),
            ),
          ),
          HelpActionGroup(
            items: <HelpActionItem>[
              HelpActionItem(
                key: ValueKey<String>('published-faq-related-$id'),
                title: question,
                leadingIcon: const QIcon(QIcons.next),
                semanticLabel: question,
                onTap: () => onOpenRelated(id),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        _ => const <Widget>[],
      },
    };
  }
}

/// One record of a published table, as a stack of labelled cells.
///
/// **Not a grid.** The eligibility table is three columns wide and its last column is a
/// full sentence; on a phone a grid either clips it or scrolls sideways, and a table a
/// reader has to drag is a table they will not read. Every word and every header survives —
/// only the arrangement changes.
class _TableRecord extends StatelessWidget {
  const _TableRecord({required this.headers, required this.cells});

  final List<String> headers;
  final List<String> cells;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          for (final (int index, String cell) in cells.indexed) ...<Widget>[
            if (index > 0) const SizedBox(height: AppSpacing.xs),
            // The first cell is the record's own name — the website prints it in the
            // first column, and a label above it would read "Document: Document".
            if (index > 0 && index < headers.length) ...<Widget>[
              Text(
                headers[index],
                style: theme.textTheme.labelSmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
            ],
            Text(
              cell,
              style: index == 0
                  ? theme.textTheme.titleSmall
                  : theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
            ),
          ],
        ],
      ),
    );
  }
}

/// A bulleted or numbered list, with the copy's own punctuation left alone.
class _MarkedList extends StatelessWidget {
  const _MarkedList({required this.items, required this.isNumbered});

  final List<String> items;
  final bool isNumbered;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final TextStyle? style = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        for (final (int index, String item) in items.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // A marker is punctuation, not copy, and is excluded from semantics so a
                // screen reader reads the item rather than "bullet" before each one.
                ExcludeSemantics(
                  child: Text(isNumbered ? '${index + 1}.' : '•', style: style),
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(child: Text(item, style: style)),
              ],
            ),
          ),
      ],
    );
  }
}
