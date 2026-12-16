import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/domain/legal_document.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One legal document, in the Client's own words (SET-1, FR-SET-05).
///
/// **Collapsed by default.** The Terms run to twenty-two parts and the Privacy Policy to
/// eighteen; presented as one column, the first part is followed by ten screens of scrolling
/// before the second. So the parts open one at a time and the screen lands as a list of
/// headings — the mobile equivalent of the web page's table of contents, which is where its
/// reader starts too.
///
/// **Nothing is abridged.** Every paragraph and bullet the web publishes is here, in order.
/// See [LegalDocument] on why the app may not shorten a binding document for a small screen.
class LegalDocumentScreen extends StatefulWidget {
  const LegalDocumentScreen({
    super.key,
    required this.document,
    required this.onBack,
  });

  final LegalDocument document;
  final VoidCallback onBack;

  @override
  State<LegalDocumentScreen> createState() => _LegalDocumentScreenState();
}

class _LegalDocumentScreenState extends State<LegalDocumentScreen> {
  /// How much of the introduction the screen shows before the disclosure.
  ///
  /// Two paragraphs, the same as the web page: enough to say what the document is and what
  /// it covers, before the definitions of the parties start.
  static const int _introPreview = 2;

  bool _isIntroExpanded = false;

  /// Which parts are open, by index. Several at once, because a reader comparing what is
  /// collected (Privacy Policy, part 3) with how long it is kept (part 11) should not have
  /// the first close as they open the second.
  final Set<int> _openSections = <int>{};

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final LegalDocument document = widget.document;
    final List<String> intro = document.intro;
    final bool hasMoreIntro = intro.length > _introPreview;
    final List<String> shownIntro = _isIntroExpanded || !hasMoreIntro
        ? intro
        : intro.take(_introPreview).toList();

    return QAnalyticsStep(
      flow: 'settings',
      step: 'legal_document',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('settings-detail-viewport'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            key: Key('legal-document-scroll-${document.kind.slug}'),
            // The bottom inset as end padding, as Settings has had since MQA-2 F4: the help
            // pill is drawn over pushed screens, and at 200% it covered the last control
            // with no scroll left to clear it (MQA-9, 10/29).
            padding:
                AppLayout.pagePadding +
                EdgeInsets.only(bottom: MediaQuery.paddingOf(context).bottom),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                  ),
                  const SizedBox(height: AppSpacing.xs),

                  // SEC-08 — the wording a consent is recorded against. Above the document,
                  // not below it: which version this is belongs with the title, not after
                  // twenty parts of it.
                  Text(
                    l10n.legalEffective(document.effectiveDate),
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Semantics(
                    key: const Key('settings-detail-header'),
                    header: true,
                    child: Text(
                      document.heading,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  for (final String paragraph in shownIntro) ...<Widget>[
                    _LegalParagraph(paragraph),
                    const SizedBox(height: AppSpacing.xs),
                  ],
                  if (hasMoreIntro)
                    QButton.tertiary(
                      key: const Key('legal-intro-disclosure'),
                      label: _isIntroExpanded
                          ? l10n.legalIntroLess
                          : l10n.legalIntroMore,
                      onPressed: () =>
                          setState(() => _isIntroExpanded = !_isIntroExpanded),
                      analyticsAction: 'legal_intro_disclosure',
                    ),
                  const SizedBox(height: AppSpacing.md),

                  Semantics(
                    header: true,
                    child: Text(
                      l10n.legalSectionsHeading,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  GuardedSoftCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        for (
                          int index = 0;
                          index < document.sections.length;
                          index++
                        ) ...<Widget>[
                          if (index > 0) const Divider(height: AppSpacing.xs),
                          _LegalSectionTile(
                            key: Key('legal-section-$index'),
                            section: document.sections[index],
                            isOpen: _openSections.contains(index),
                            onToggle: () => setState(
                              () => _openSections.contains(index)
                                  ? _openSections.remove(index)
                                  : _openSections.add(index),
                            ),
                          ),
                        ],
                      ],
                    ),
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
}

/// One part of the document, collapsed to its heading until it is asked for.
///
/// Its own widget rather than a Material `ExpansionTile` so the announcement is explicit:
/// SF-30 requires a control to say what it is and what tapping it does, and a heading that
/// hides a part of a legal document has to say that it can be opened.
class _LegalSectionTile extends StatelessWidget {
  const _LegalSectionTile({
    super.key,
    required this.section,
    required this.isOpen,
    required this.onToggle,
  });

  final LegalSection section;
  final bool isOpen;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Semantics(
          button: true,
          label: section.heading,
          hint: isOpen ? l10n.legalSectionHintOpen : l10n.legalSectionHint,
          excludeSemantics: true,
          child: QTapTarget(
            child: Material(
              type: MaterialType.transparency,
              child: InkWell(
                onTap: onToggle,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                    vertical: AppSpacing.sm,
                  ),
                  child: Row(
                    children: <Widget>[
                      Expanded(
                        child: Text(
                          section.heading,
                          style: theme.textTheme.titleSmall?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const SizedBox(width: AppSpacing.xs),
                      // Rotated rather than swapped for a second asset: the chevron the
                      // settings rows use, turned to point at what it will reveal.
                      RotatedBox(
                        quarterTurns: isOpen ? 1 : 0,
                        child: QIcon(
                          QIcons.next,
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
        if (isOpen)
          Padding(
            padding: const EdgeInsets.only(
              left: AppSpacing.md,
              right: AppSpacing.md,
              bottom: AppSpacing.md,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                for (final String paragraph in section.paragraphs) ...<Widget>[
                  _LegalParagraph(paragraph),
                  const SizedBox(height: AppSpacing.xs),
                ],
                if (section.bullets.isNotEmpty) _LegalBullets(section.bullets),
                for (final LegalClause clause in section.clauses) ...<Widget>[
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    header: true,
                    child: Text(
                      clause.heading,
                      style: theme.textTheme.titleSmall,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  for (final String paragraph in clause.paragraphs) ...<Widget>[
                    _LegalParagraph(paragraph),
                    const SizedBox(height: AppSpacing.xs),
                  ],
                  if (clause.bullets.isNotEmpty) _LegalBullets(clause.bullets),
                ],
              ],
            ),
          ),
      ],
    );
  }
}

/// A paragraph of the document.
///
/// **Plain [Text], not `SelectableText`.** Selecting a clause to quote back to support would
/// be useful, and both ways of offering it cost more than it is worth here: a
/// `SelectableText` publishes itself as a text field with a long-press action, so every
/// one-line paragraph becomes a 24dp "tap target" that SF-10 fails, and a `SelectionArea`
/// puts a `MouseRegion` where the snapshot harness expects a paragraph, which blinds its
/// truncation check on this screen. The words are the point; copying them is not.
class _LegalParagraph extends StatelessWidget {
  const _LegalParagraph(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Text(
      text,
      style: theme.textTheme.bodyMedium?.copyWith(
        color: theme.colorScheme.onSurfaceVariant,
      ),
    );
  }
}

/// An enumerated list, with the copy's own punctuation left alone.
class _LegalBullets extends StatelessWidget {
  const _LegalBullets(this.items);

  final List<String> items;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final TextStyle? style = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        for (final String item in items)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // The marker is punctuation, not copy, and is excluded from semantics so a
                // screen reader reads the item rather than "bullet" before each one.
                ExcludeSemantics(child: Text('•', style: style)),
                const SizedBox(width: AppSpacing.xs),
                Expanded(child: Text(item, style: style)),
              ],
            ),
          ),
      ],
    );
  }
}
