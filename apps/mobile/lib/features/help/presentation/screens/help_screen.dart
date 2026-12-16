import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/domain/published_faq.dart';
import 'package:mobile/features/help/presentation/widgets/help_action_group.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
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
    required this.onBrowseQuestions,
    required this.onRefresher,
    required this.onOpenTopic,
    required this.onOpenSupportSite,
    this.contextualEntry,
    this.isOffline = false,
    this.onOpenProfile,
    this.initials,
    this.lawyerQuestions = const <PublishedFaq>[],
    this.onOpenPublishedFaq,
    this.onBack,
  });

  /// FND-4's contact details. **Read, not restated** — a second hotline constant is a
  /// hotline that changes in one place and not the other.
  final SupportContact contact;

  /// A [QAction]: opening a conversation is a request, so the row it sits on stays shut
  /// while that request is in flight (`WN-297`), and the wait is shown in front of this
  /// screen rather than squeezed above the menu.
  final QAction onChat;

  /// WIR-19 / FR-SUP-01 — whether anyone is actually available to message. **Asked, never
  /// assumed**: an empty support roster is a real state, and a chat card that opens onto
  /// nobody is worse than one that is plainly not offered. The hotline beside it still
  /// works, which is why this is a missing option rather than a dead end (SF-26).
  final bool isChatAvailable;

  final VoidCallback onCall;
  final void Function(FaqItem item) onOpenFaq;

  /// Opens the questions the website publishes (FR-SUP-05). A separate list rather than
  /// twenty-four more rows here: these five are the ones a person notarising a document
  /// asks, and burying them under the enrolment and fee answers would answer nobody first.
  final VoidCallback onBrowseQuestions;
  final VoidCallback onRefresher;
  final void Function(HelpEntry entry) onOpenTopic;

  /// Opens the help centre (support.notario.ph), for the user who cannot ring during
  /// opening hours. Written-to support lives there, not in an in-app ticket form.
  final VoidCallback onOpenSupportSite;

  /// Opens Settings from the header avatar, as on every other tab (`NPH-UI-5`).
  /// Ignored when [onBack] is set (ENP-002 / R-02): Back + title replace branding.
  final VoidCallback? onOpenProfile;

  /// The account's initials for that avatar.
  final String? initials;

  /// When set, draws [QBackControl] + the page title instead of the brand header
  /// (ENP-002 / ENP-010 / R-02 / R-18).
  final VoidCallback? onBack;

  /// Common questions for a lawyer (ENP) account, from the website's ENP category. Empty
  /// for everyone else, who sees the app's own five.
  final List<PublishedFaq> lawyerQuestions;

  /// Opens one of [lawyerQuestions].
  final void Function(PublishedFaq entry)? onOpenPublishedFaq;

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
            padding: AppLayout.behindBottomBar(
              context,
              EdgeInsets.symmetric(
                // R-14: 16 dp only when ENP sets onBack; client keeps pageGutter.
                horizontal: onBack != null
                    ? AppLayout.compactPageGutter
                    : AppLayout.pageGutter,
                vertical: AppSpacing.xl,
              ),
            ),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  if (onBack != null) ...<Widget>[
                    QBackControl(
                      label: l10n.commonBack,
                      onPressed: onBack!,
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.helpTitle,
                        style: theme.textTheme.headlineMedium,
                      ),
                    ),
                  ] else ...<Widget>[
                    QScreenHeader(
                      onOpenProfile: onOpenProfile,
                      initials: initials,
                    ),
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.helpTitle,
                        style: theme.textTheme.headlineLarge,
                      ),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.xxs),
                  Text(l10n.helpLead, style: theme.textTheme.titleMedium),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    l10n.helpIntro,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),

                  // FR-SUP-07 — help ships with the app, so offline it still reads. The
                  // notice says what still works rather than what does not; only chat needs
                  // a connection, and FND-4 already handles that on its own control.
                  if (isOffline) ...<Widget>[
                    Semantics(
                      liveRegion: true,
                      child: GuardedSoftCard(
                        tinted: true,
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            QIcon(
                              QIcons.warning,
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

                  HelpActionGroup(
                    items: <HelpActionItem>[
                      if (isChatAvailable)
                        HelpActionItem(
                          key: const Key('help-chat-action'),
                          title: l10n.helpChat,
                          // The roster says someone is on it, so the row says so — the
                          // reference's second half, an average response time, is not
                          // measured anywhere and is not invented here.
                          description:
                              '${l10n.helpChatSubtitle}\n${l10n.helpChatOnline}',
                          leadingIcon: const QIcon(QIcons.chat),
                          semanticLabel:
                              '${l10n.helpChat}. ${l10n.helpChatSubtitle} '
                              '${l10n.helpChatOnline}',
                          // The row's own re-entrancy guard is [QSingleTap], which holds
                          // it shut until the opener's Future finishes — and what the
                          // user sees while it does is [ChatOpeningSheet] (`WN-297`).
                          onTap: onChat,
                        ),
                      // No number, no row (MQA-8 F1): with the hotline unset the row
                      // promised "a support specialist" and the tap did nothing, as the
                      // topic screen already knows (`onCall` is null there).
                      if (contact.isConfigured)
                        HelpActionItem(
                          key: const Key('help-call-action'),
                          title: l10n.helpCall,
                          // The number and the hours, both from FND-4's configuration —
                          // and only the parts of it that are actually set (open item #9).
                          description: <String>[
                            l10n.helpCallSubtitle,
                            if (contact.hotline.isNotEmpty) contact.hotline,
                            if (contact.hours.isNotEmpty) contact.hours,
                          ].join('\n'),
                          leadingIcon: const QIcon(QIcons.phone),
                          semanticLabel:
                              '${l10n.helpCall}. ${l10n.helpCallSubtitle} '
                              '${contact.hotline} ${contact.hours}',
                          onTap: onCall,
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),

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
                  const SizedBox(height: AppSpacing.xxs),
                  HelpActionGroup(
                    items: <HelpActionItem>[
                      if (lawyerQuestions.isNotEmpty &&
                          onOpenPublishedFaq != null)
                        for (final (int index, PublishedFaq faq)
                            in lawyerQuestions.indexed)
                          HelpActionItem(
                            key: ValueKey<String>('help-faq-$index'),
                            title: faq.question,
                            leadingIcon: const QIcon(QIcons.help),
                            semanticLabel: faq.question,
                            onTap: () => onOpenPublishedFaq!(faq),
                          )
                      else
                        for (final (int index, FaqItem item) in FaqItem.all(
                          l10n,
                          hasPhoneLine: contact.isConfigured,
                        ).indexed)
                          HelpActionItem(
                            key: ValueKey<String>('help-faq-$index'),
                            title: item.question,
                            leadingIcon: const QIcon(QIcons.help),
                            semanticLabel: item.question,
                            onTap: () => onOpenFaq(item),
                          ),
                      HelpActionItem(
                        key: const Key('help-faq-browse'),
                        title: l10n.helpFaqBrowse,
                        description: l10n.helpFaqBrowseSubtitle,
                        leadingIcon: const QIcon(QIcons.documents),
                        semanticLabel:
                            '${l10n.helpFaqBrowse}. ${l10n.helpFaqBrowseSubtitle}',
                        onTap: onBrowseQuestions,
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  HelpSupportContinuation(
                    key: const Key('help-more-support'),
                    label: l10n.helpStillStuck,
                    description: l10n.supSiteBody,
                  ),
                  const SizedBox(height: AppSpacing.xxl),
                  HelpActionGroup(
                    key: const Key('help-support-actions'),
                    items: <HelpActionItem>[
                      HelpActionItem(
                        key: const Key('help-support-site-action'),
                        title: l10n.supSiteTitle,
                        semanticLabel:
                            '${l10n.supSiteTitle}. ${l10n.supSiteBody}',
                        leadingIcon: const QIcon(QIcons.help),
                        onTap: onOpenSupportSite,
                      ),
                      HelpActionItem(
                        key: const Key('help-refresher-action'),
                        title: l10n.helpRefresher,
                        semanticLabel: l10n.helpRefresher,
                        // Outlined, like every other row here (`NPH-UI-5`). The information
                        // glyph is a filled disc and stood out as the one heavy icon on the
                        // page; this is the same mark "What happens next" uses for the journey.
                        leadingIcon: const QIcon(QIcons.trackStatus),
                        onTap: onRefresher,
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),
                  // The reference closes the page with when someone is there and how long
                  // an answer takes. Drawn only where the hours are configured — an empty
                  // "Support Hours" card would be a promise with nothing behind it.
                  if (contact.hours.isNotEmpty)
                    _SupportHours(hours: contact.hours),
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

/// When someone is there, and how long an answer takes.
class _SupportHours extends StatelessWidget {
  const _SupportHours({required this.hours});

  final String hours;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      container: true,
      child: GuardedSoftCard(
        tinted: true,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SizedBox.square(
              dimension: MediaQuery.textScalerOf(
                context,
              ).scale(AppSizing.minTouchTarget),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.surface,
                  shape: BoxShape.circle,
                ),
                child: const Center(
                  child: QIcon(QIcons.clock, size: AppSizing.iconMd),
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    l10n.helpSupportHoursTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: theme.colorScheme.secondary,
                    ),
                  ),
                  Text(hours, style: theme.textTheme.bodyMedium),
                  Text(
                    l10n.helpSupportHoursResponse,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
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
          leadingIcon: const QIcon(QIcons.help),
          semanticLabel: '${entry.title}. ${entry.body}',
          onTap: onTap,
          compact: true,
        ),
      ],
    );
  }
}
