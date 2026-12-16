import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/auth/sign_out_confirmation.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/step_back.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_client.dart'
    show EnbSyncCounts, enbSyncCountsProvider;
import 'package:mobile/features/enp/presentation/whats_new/whats_new_entries.dart';
import 'package:mobile/features/enp/presentation/whats_new/whats_new_seen.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// ENP More tab (clean layout §2.18 / mockups 08, 08b).
class EnpMoreScreen extends ConsumerWidget {
  const EnpMoreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final UserProfile? profile = ref.watch(currentProfileProvider).value;
    final DashboardData? dash = ref.watch(enpDashboardProvider).value;
    final int unreadChats = ref.watch(unreadConversationsProvider).value ?? 0;
    final EnbSyncCounts? sync = ref.watch(enbSyncCountsProvider).value;
    final String? seen = ref.watch(whatsNewSeenProvider);
    final bool whatsNewUnseen =
        latestWhatsNewId() != null && seen != latestWhatsNewId();
    final Map<String, dynamic> practice = dash?.profile ?? <String, dynamic>{};
    final bool lawyerOnly = practice['consultationsOnly'] == true;
    final bool commissionActive =
        '${practice['commissionStatus'] ?? ''}'.toLowerCase() == 'active' &&
        profile?.commissionBlocked != true;
    final Object? tokens = dash?.map('tokens')['availableTokens'];
    final String? balance = tokens == null ? null : '$tokens';

    // N-14: Help / Notifications / QChat / Transactions are shell *tab* routes.
    // `context.push` switches the shell branch but leaves QAppShell drawing the
    // bottom nav (matchedLocation/uri can stay on More). Push them on the root
    // navigator so they cover the shell; header/system back still pop to More.
    void pushAboveShell(Widget page) {
      unawaited(
        Navigator.of(context, rootNavigator: true).push<void>(
          MaterialPageRoute<void>(builder: (_) => page),
        ),
      );
    }

    void push(String route) {
      switch (route) {
        case AppRoutes.help:
          pushAboveShell(const HelpRoute(fromPath: AppRoutes.others));
          return;
        case AppRoutes.notifications:
          pushAboveShell(
            NotificationCentreRoute(
              onFollowDeepLink: (String path) => followDeepLink(context, path),
            ),
          );
          return;
        case AppRoutes.messages:
          pushAboveShell(
            EmailConfirmationGate(
              onBack: () => Navigator.of(context, rootNavigator: true).pop(),
              child: MessagesRoute(
                showListBack: true,
                onBack: () => Navigator.of(context, rootNavigator: true).pop(),
              ),
            ),
          );
          return;
        case AppRoutes.documents:
          pushAboveShell(
            EmailConfirmationGate(
              onBack: () => Navigator.of(context, rootNavigator: true).pop(),
              child: DocumentListRoute(
                onGetHelp: () => pushAboveShell(
                  const HelpRoute(fromPath: AppRoutes.documents),
                ),
              ),
            ),
          );
          return;
        default:
          unawaited(context.push<void>(route));
      }
    }

    Widget iconTile(IconData icon, {bool destructive = false}) => Container(
      width: 40,
      height: 40,
      decoration: BoxDecoration(
        color: destructive
            ? AppSemanticColors.errorContainer
            : theme.colorScheme.surfaceContainerLowest,
        borderRadius: BorderRadius.circular(AppRadius.field),
      ),
      child: Icon(
        icon,
        size: 22,
        color: destructive ? AppPalette.accentRed : AppPalette.royalBlue,
      ),
    );

    Widget? trailingHint(String? text, {bool showDot = false}) {
      if (text == null && !showDot) return null;
      return Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          if (text != null)
            Text(
              text,
              style: theme.textTheme.bodySmall?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
          if (showDot) ...<Widget>[
            if (text != null) const SizedBox(width: AppSpacing.xs),
            Container(
              width: 8,
              height: 8,
              decoration: const BoxDecoration(
                color: AppPalette.royalBlue,
                shape: BoxShape.circle,
              ),
            ),
          ],
          const SizedBox(width: AppSpacing.xxs),
          const Icon(Icons.chevron_right, color: AppPalette.royalBlue),
        ],
      );
    }

    return Material(
      color: theme.colorScheme.surface,
      child: SafeArea(
        bottom: false,
        child: ListView(
          key: const Key('enp-more-scroll'),
          padding: AppLayout.behindBottomBar(
            context,
            const EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.md,
              AppSpacing.md,
              AppSpacing.xl,
            ),
          ),
          children: <Widget>[
            QPageHeader.tab(title: l10n.enpMoreTitle),
            const SizedBox(height: AppSpacing.md),
            _ProfileCard(
              name: profile?.name ?? '',
              commissionActive: commissionActive,
              onTap: () => push(AppRoutes.settingsProfile),
            ),
            _Section(l10n.enpMoreSectionNotaryWork),
            QSoftGroup(
              children: <Widget>[
                if (!lawyerOnly)
                  QEntityRow(
                    key: const Key('enp-more-notarial-book'),
                    embedded: true,
                    title: l10n.enpMoreNotarialBook,
                    titleMaxLines: 1,
                    leading: iconTile(Icons.menu_book_outlined),
                    trailing: trailingHint(
                      sync != null && sync.pendingAll > 0
                          ? l10n.enpMoreToSync(sync.pendingAll)
                          : null,
                    ),
                    semanticLabel: l10n.enpMoreNotarialBook,
                    onTap: () => push(AppRoutes.enpNotarialBook),
                  ),
                QEntityRow(
                  key: const Key('enp-more-templates'),
                  embedded: true,
                  title: l10n.enpMoreTemplates,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.article_outlined),
                  semanticLabel: l10n.enpMoreTemplates,
                  onTap: () => push(AppRoutes.enpTemplates),
                ),
                QEntityRow(
                  key: const Key('enp-more-recordings'),
                  embedded: true,
                  title: l10n.enpMoreRecordings,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.video_library_outlined),
                  semanticLabel: l10n.enpMoreRecordings,
                  onTap: () => push(AppRoutes.enpRecordings),
                ),
                QEntityRow(
                  key: const Key('enp-more-record-requests'),
                  embedded: true,
                  title: l10n.enpMoreRecordRequests,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.fact_check_outlined),
                  semanticLabel: l10n.enpMoreRecordRequests,
                  onTap: () => push(AppRoutes.enpRecordRequests),
                ),
              ],
            ),
            _Section(l10n.enpMoreSectionMyDocuments),
            QSoftGroup(
              children: <Widget>[
                QEntityRow(
                  key: const Key('enp-more-transactions'),
                  embedded: true,
                  title: l10n.enpMoreTransactions,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.upload_file_outlined),
                  semanticLabel: l10n.enpMoreTransactions,
                  onTap: () => push(AppRoutes.documents),
                ),
                QEntityRow(
                  key: const Key('enp-more-notarized'),
                  embedded: true,
                  title: l10n.enpMoreNotarized,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.task_outlined),
                  semanticLabel: l10n.enpMoreNotarized,
                  onTap: () => push(AppRoutes.enpNotarized),
                ),
              ],
            ),
            _Section(l10n.enpMoreSectionMoney),
            QSoftGroup(
              children: <Widget>[
                QEntityRow(
                  key: const Key('enp-more-billing'),
                  embedded: true,
                  title: l10n.enpMoreBilling,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.account_balance_outlined),
                  semanticLabel: l10n.enpMoreBilling,
                  onTap: () => push(AppRoutes.enpBillingAccounts),
                ),
                QEntityRow(
                  key: const Key('enp-more-qredits'),
                  embedded: true,
                  title: l10n.enpMoreQredits,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.toll_outlined),
                  trailing: trailingHint(balance),
                  semanticLabel: l10n.enpMoreQredits,
                  onTap: () => push(AppRoutes.enpQredits),
                ),
              ],
            ),
            _Section(l10n.enpMoreSectionPractice),
            QSoftGroup(
              children: <Widget>[
                QEntityRow(
                  key: const Key('enp-more-activity-stats'),
                  embedded: true,
                  title: l10n.enpMoreActivityStats,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.show_chart_outlined),
                  trailing: trailingHint(l10n.enpMoreActivityStatsHint),
                  semanticLabel: l10n.enpMoreActivityStats,
                  onTap: () => push(AppRoutes.enpActivityStats),
                ),
              ],
            ),
            _Section(l10n.enpMoreSectionAccountTools),
            QSoftGroup(
              children: <Widget>[
                QEntityRow(
                  key: const Key('enp-more-qchat'),
                  embedded: true,
                  title: l10n.enpMoreQchat,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.chat_bubble_outline),
                  trailing: trailingHint(
                    unreadChats > 0
                        ? l10n.enpMoreQchatUnread(unreadChats)
                        : null,
                  ),
                  semanticLabel: l10n.enpMoreQchat,
                  onTap: () => push(AppRoutes.messages),
                ),
                QEntityRow(
                  key: const Key('enp-more-notifications'),
                  embedded: true,
                  title: l10n.enpMoreNotifications,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.notifications_none),
                  semanticLabel: l10n.enpMoreNotifications,
                  onTap: () => push(AppRoutes.notifications),
                ),
                QEntityRow(
                  key: const Key('enp-more-whats-new'),
                  embedded: true,
                  title: l10n.enpMoreWhatsNew,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.campaign_outlined),
                  trailing: trailingHint(null, showDot: whatsNewUnseen),
                  semanticLabel: l10n.enpMoreWhatsNew,
                  onTap: () => push(AppRoutes.enpWhatsNew),
                ),
                QEntityRow(
                  key: const Key('enp-more-profile'),
                  embedded: true,
                  title: l10n.enpMoreProfile,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.person_outline),
                  semanticLabel: l10n.enpMoreProfile,
                  onTap: () => push(AppRoutes.settingsProfile),
                ),
                QEntityRow(
                  key: const Key('enp-more-settings'),
                  embedded: true,
                  title: l10n.enpMoreSettings,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.settings_outlined),
                  semanticLabel: l10n.enpMoreSettings,
                  onTap: () => push(AppRoutes.settings),
                ),
                QEntityRow(
                  key: const Key('enp-more-invite-qr'),
                  embedded: true,
                  title: l10n.enpMoreInviteQr,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.qr_code_2),
                  semanticLabel: l10n.enpMoreInviteQr,
                  onTap: () => push(AppRoutes.enpInviteQr),
                ),
                QEntityRow(
                  key: const Key('enp-more-verifier'),
                  embedded: true,
                  title: l10n.enpMoreVerifier,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.qr_code_scanner_outlined),
                  semanticLabel: l10n.enpMoreVerifier,
                  onTap: () => unawaited(_openVerifier(context)),
                ),
              ],
            ),
            _Section(l10n.enpMoreSectionSupport),
            QSoftGroup(
              children: <Widget>[
                QEntityRow(
                  key: const Key('enp-more-help'),
                  embedded: true,
                  title: l10n.enpMoreHelp,
                  titleMaxLines: 1,
                  leading: iconTile(Icons.help_outline),
                  semanticLabel: l10n.enpMoreHelp,
                  onTap: () => push(AppRoutes.help),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            QSoftGroup(
              children: <Widget>[
                Semantics(
                  button: true,
                  label: l10n.enpMoreSignOut,
                  excludeSemantics: true,
                  child: InkWell(
                    key: const Key('enp-more-sign-out'),
                    onTap: () async {
                      final bool signedOut = await confirmAndSignOut(
                        context,
                        ref,
                      );
                      if (signedOut && context.mounted) {
                        context.go(AppRoutes.login);
                      }
                    },
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.sm),
                      child: Row(
                        children: <Widget>[
                          iconTile(Icons.logout, destructive: true),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              l10n.enpMoreSignOut,
                              style: theme.textTheme.titleSmall?.copyWith(
                                color: AppPalette.accentRed,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openVerifier(BuildContext context) async {
    final Uri uri = Uri.parse(
      AppConfig.webPortalUrl,
    ).resolve('/verify/document');
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    final String failed = context.l10n.enpMoreVerifierFailed;
    try {
      if (await launchUrl(uri, mode: LaunchMode.inAppBrowserView)) return;
      if (await launchUrl(uri, mode: LaunchMode.externalApplication)) return;
    } on Object {
      // Fall through to the message.
    }
    messenger.showSnackBar(SnackBar(content: Text(failed)));
  }
}

class _Section extends StatelessWidget {
  const _Section(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.xs,
      AppSpacing.lg,
      0,
      AppSpacing.xs,
    ),
    child: Semantics(
      header: true,
      child: Text(
        text.toUpperCase(),
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
          color: AppSemanticColors.textSecondary,
          letterSpacing: 0.8,
          fontWeight: FontWeight.w700,
          fontSize: 11,
        ),
      ),
    ),
  );
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({
    required this.name,
    required this.commissionActive,
    required this.onTap,
  });

  final String name;
  final bool commissionActive;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String initials = QScreenHeader.initialsFrom(name) ?? '';
    return QSoftCard(
      key: const Key('enp-more-profile'),
      onTap: onTap,
      semanticLabel: name,
      child: Row(
        children: <Widget>[
          Container(
            width: 52,
            height: 52,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainerLowest,
              borderRadius: BorderRadius.circular(AppRadius.field),
            ),
            child: initials.isEmpty
                ? const Icon(Icons.person_outline, color: AppPalette.royalBlue)
                : Text(
                    initials,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: AppPalette.royalBlue,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  name,
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Wrap(
                  spacing: AppSpacing.xs,
                  runSpacing: AppSpacing.xxs,
                  children: <Widget>[
                    if (commissionActive)
                      QStatusBadge(
                        label: l10n.enpMorePillCommissionActive,
                        tone: QStatusTone.success,
                        wordSafe: true,
                      ),
                    QStatusBadge(
                      label: l10n.enpMorePillEnp,
                      tone: QStatusTone.inProgress,
                      icon: Icons.verified_user_outlined,
                    ),
                  ],
                ),
              ],
            ),
          ),
          const Icon(Icons.chevron_right, color: AppPalette.royalBlue),
        ],
      ),
    );
  }
}
