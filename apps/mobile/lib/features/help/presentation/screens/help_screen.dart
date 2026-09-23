import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The Help tab (SUP-1, FR-SUP-04, FR-SUP-05), from the proposed design.
class HelpScreen extends StatelessWidget {
  const HelpScreen({
    super.key,
    required this.contact,
    required this.onChat,
    this.isChatAvailable = true,
    required this.onCall,
    required this.onOpenFaq,
    required this.onRefresher,
    required this.onOpenTopic,
    required this.onLeaveMessage,
    this.contextualEntry,
    this.isOffline = false,
  });

  /// FND-4's contact details. **Read, not restated** — a second hotline constant is a
  /// hotline that changes in one place and not the other.
  final SupportContact contact;

  final VoidCallback onChat;

  /// WIR-19 / FR-SUP-01 — whether anyone is actually available to message. **Asked, never
  /// assumed**: an empty support roster is a real state, and a chat card that opens onto
  /// nobody is worse than one that is plainly not offered. The hotline beside it still
  /// works, which is why this is a missing option rather than a dead end (SF-26).
  final bool isChatAvailable;
  final VoidCallback onCall;
  final void Function(FaqItem item) onOpenFaq;
  final VoidCallback onRefresher;
  final void Function(HelpEntry entry) onOpenTopic;

  /// WIR-4 — leave a message, for the user who cannot ring during opening hours.
  final VoidCallback onLeaveMessage;

  /// Help for the screen the user came from, when there is one (FR-SUP-04).
  final HelpEntry? contextualEntry;

  final bool isOffline;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final HelpEntry? contextual = contextualEntry;

    return QAnalyticsStep(
      flow: 'help',
      step: 'help',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.helpTitle,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // FR-SUP-07 — help ships with the app, so offline it still reads. The
                  // notice says what still works rather than what does not; only chat needs
                  // a connection, and FND-4 already handles that on its own control.
                  if (isOffline) ...<Widget>[
                    Semantics(
                      liveRegion: true,
                      child: QCard(
                        tone: QCardTone.tinted,
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Icon(
                              Icons.cloud_off_outlined,
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                            const SizedBox(width: AppSpacing.xs),
                            Expanded(
                              child: Text(
                                l10n.helpOfflineNotice,
                                style: theme.textTheme.bodyMedium,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],

                  // Chat and call, the proposed design's pair. `Expanded` on both halves:
                  // at 200% the two labels together exceed the smallest supported screen.
                  // `IntrinsicHeight` so the two cards match: `stretch` alone asks for
                  // infinite height inside a scroll view, and letting them size themselves
                  // leaves the hero card visibly shorter than the one beside it.
                  //
                  // Each card only when it goes somewhere: chat when somebody is there, call
                  // when a hotline is configured. A "Call us" card with no number did
                  // nothing on tap and showed a blank subtitle.
                  if (isChatAvailable || contact.isConfigured) ...<Widget>[
                    IntrinsicHeight(
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: <Widget>[
                          if (isChatAvailable)
                            Expanded(
                              child: _ContactCard(
                                icon: Icons.chat_bubble_outline,
                                title: l10n.helpChat,
                                subtitle: l10n.helpChatSubtitle,
                                onTap: onChat,
                              ),
                            ),
                          if (isChatAvailable && contact.isConfigured)
                            const SizedBox(width: AppSpacing.xs),
                          if (contact.isConfigured)
                            Expanded(
                              child: _ContactCard(
                                icon: Icons.call_outlined,
                                title: l10n.helpCall,
                                subtitle: contact.hotline,
                                onTap: onCall,
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],

                  // FR-SUP-04 — the help for the screen the user just left, above the
                  // general questions. Someone who tapped help from the liveness step wants
                  // that step's answer, not a manual to search.
                  if (contextual != null) ...<Widget>[
                    _TopicRow(
                      entry: contextual,
                      heading: l10n.helpAboutThisScreen,
                      onTap: () => onOpenTopic(contextual),
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],

                  Semantics(
                    header: true,
                    child: Text(
                      l10n.helpCommonQuestions,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  for (final FaqItem item in FaqItem.all(l10n))
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                      child: QOptionTile(
                        title: item.question,
                        semanticLabel: item.question,
                        onTap: () => onOpenFaq(item),
                      ),
                    ),

                  // **A group break, not a gap.** The questions above carry no icon and the
                  // two actions below carry a tinted one, so at `xs` they read as one list
                  // where colour arrives partway down for no reason. The larger space says
                  // what is true: these are a different kind of thing — a way to reach
                  // someone, rather than an answer to read (`WN-105`).
                  const SizedBox(height: AppSpacing.md),
                  // FR-SUP-05's refresher. Opens ONB-2's screen rather than a second copy
                  // of it — two "how it works" explanations would drift apart, and the
                  // approved one is ONB-2's.
                  QOptionTile(
                    title: l10n.supTicketTitle,
                    description: l10n.supTicketBody,
                    semanticLabel:
                        '${l10n.supTicketTitle}. ${l10n.supTicketBody}',
                    icon: Icons.mail_outline,
                    onTap: onLeaveMessage,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  QOptionTile(
                    title: l10n.helpRefresher,
                    semanticLabel: l10n.helpRefresher,
                    icon: Icons.menu_book_outlined,
                    onTap: onRefresher,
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

/// One of the two ways to reach a person (`11-help-support.png`).
///
/// **Both cards carry the same weight, deliberately.** Chat used `QCardTone.hero` — the dark
/// gradient reserved for a page's single large call to action — while Call beside it was white.
/// Two equal choices drawn at different weights reads as one recommendation and one
/// afterthought, and the annex screen draws them as a matched pair (`WN-105`).
class _ContactCard extends StatelessWidget {
  const _ContactCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return QCard(
      tone: QCardTone.surface,
      onTap: onTap,
      semanticLabel: '$title. $subtitle',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          // The tinted plate the annex draws, and the same one SET-1's rows use — the
          // colour arrives as an accent on the icon rather than as a slab behind the card.
          DecoratedBox(
            decoration: BoxDecoration(
              color: theme.colorScheme.primaryContainer,
              borderRadius: AppRadius.mdAll,
            ),
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.xs),
              child: Icon(
                icon,
                size: AppSizing.iconMd,
                color: theme.colorScheme.primary,
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            title,
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            subtitle,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

class _TopicRow extends StatelessWidget {
  const _TopicRow({
    required this.entry,
    required this.heading,
    required this.onTap,
  });

  final HelpEntry entry;
  final String heading;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(heading, style: theme.textTheme.titleMedium),
        ),
        const SizedBox(height: AppSpacing.xs),
        QOptionTile(
          title: entry.title,
          description: entry.body,
          semanticLabel: '${entry.title}. ${entry.body}',
          onTap: onTap,
        ),
      ],
    );
  }
}
