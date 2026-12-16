import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/auth/sign_out_confirmation.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The ENP variant of the More tab (spec §3.1, mockup 06): a profile card, then the web
/// sidebar's groups as grey grouped lists, then Sign out. Every row opens an existing
/// screen or a registered ENP page.
class EnpMoreScreen extends ConsumerWidget {
  const EnpMoreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final UserProfile? profile = ref.watch(currentProfileProvider).value;
    final DashboardData? dash = ref.watch(enpDashboardProvider).value;
    final int unreadChats = ref.watch(unreadConversationsProvider).value ?? 0;
    final Map<String, dynamic> practice = dash?.profile ?? <String, dynamic>{};
    final bool lawyerOnly = practice['consultationsOnly'] == true;
    final bool commissionActive =
        '${practice['commissionStatus'] ?? ''}'.toLowerCase() == 'active' &&
        profile?.commissionBlocked != true;
    final Object? tokens = dash?.map('tokens')['availableTokens'];
    final String? balance = tokens == null ? null : '$tokens';

    void push(String route) => unawaited(context.push<void>(route));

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
            Semantics(
              header: true,
              child: Text(
                l10n.enpMoreTitle,
                style: theme.textTheme.headlineMedium?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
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
                  _Row(
                    key: const Key('enp-more-notarial-book'),
                    icon: Icons.menu_book_outlined,
                    title: l10n.enpMoreNotarialBook,
                    subtitle: l10n.enpMoreNotarialBookSub,
                    onTap: () => push(AppRoutes.enpNotarialBook),
                  ),
                _Row(
                  key: const Key('enp-more-recordings'),
                  icon: Icons.video_library_outlined,
                  title: l10n.enpMoreRecordings,
                  subtitle: l10n.enpMoreRecordingsSub,
                  onTap: () => push(AppRoutes.enpRecordings),
                ),
                _Row(
                  key: const Key('enp-more-templates'),
                  icon: Icons.article_outlined,
                  title: l10n.enpMoreTemplates,
                  subtitle: l10n.enpMoreTemplatesSub,
                  onTap: () => push(AppRoutes.enpTemplates),
                ),
                _Row(
                  key: const Key('enp-more-record-requests'),
                  icon: Icons.fact_check_outlined,
                  title: l10n.enpMoreRecordRequests,
                  subtitle: l10n.enpMoreRecordRequestsSub,
                  onTap: () => push(AppRoutes.enpRecordRequests),
                ),
              ],
            ),
            _Section(l10n.enpMoreSectionMyDocuments),
            QSoftGroup(
              children: <Widget>[
                _Row(
                  key: const Key('enp-more-transactions'),
                  icon: Icons.upload_file_outlined,
                  title: l10n.enpMoreTransactions,
                  subtitle: l10n.enpMoreTransactionsSub,
                  onTap: () => push(AppRoutes.documents),
                ),
                _Row(
                  key: const Key('enp-more-notarized'),
                  icon: Icons.task_outlined,
                  title: l10n.enpMoreNotarized,
                  subtitle: l10n.enpMoreNotarizedSub,
                  onTap: () => push(AppRoutes.enpNotarized),
                ),
              ],
            ),
            _Section(l10n.enpMoreSectionAccountTools),
            QSoftGroup(
              children: <Widget>[
                _Row(
                  key: const Key('enp-more-qchat'),
                  icon: Icons.chat_bubble_outline,
                  title: l10n.enpMoreQchat,
                  badge: unreadChats,
                  onTap: () => push(AppRoutes.messages),
                ),
                _Row(
                  key: const Key('enp-more-notifications'),
                  icon: Icons.notifications_none,
                  title: l10n.enpMoreNotifications,
                  onTap: () => push(AppRoutes.notifications),
                ),
                _Row(
                  key: const Key('enp-more-billing'),
                  icon: Icons.receipt_long_outlined,
                  title: l10n.enpMoreBilling,
                  subtitle: l10n.enpMoreBillingSub,
                  onTap: () => push(AppRoutes.enpBillingAccounts),
                ),
                _Row(
                  key: const Key('enp-more-qredits'),
                  icon: Icons.toll_outlined,
                  title: l10n.enpMoreQredits,
                  subtitle: balance == null
                      ? null
                      : l10n.enpMoreQreditsBalance(balance),
                  onTap: () => push(AppRoutes.enpQredits),
                ),
                _Row(
                  key: const Key('enp-more-invite-qr'),
                  icon: Icons.qr_code_2,
                  title: l10n.enpMoreInviteQr,
                  onTap: () => push(AppRoutes.enpInviteQr),
                ),
                _Row(
                  key: const Key('enp-more-verifier'),
                  icon: Icons.verified_outlined,
                  title: l10n.enpMoreVerifier,
                  onTap: () => unawaited(_openVerifier(context)),
                ),
              ],
            ),
            _Section(l10n.enpMoreSectionSupport),
            QSoftGroup(
              children: <Widget>[
                _Row(
                  key: const Key('enp-more-help'),
                  icon: Icons.help_outline,
                  title: l10n.enpMoreHelp,
                  onTap: () => push(AppRoutes.help),
                ),
                _Row(
                  key: const Key('enp-more-settings'),
                  icon: Icons.settings_outlined,
                  title: l10n.enpMoreSettings,
                  onTap: () => push(AppRoutes.settings),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            QSoftGroup(
              children: <Widget>[
                _Row(
                  key: const Key('enp-more-sign-out'),
                  icon: Icons.logout,
                  title: l10n.enpMoreSignOut,
                  destructive: true,
                  onTap: () async {
                    final bool signedOut = await confirmAndSignOut(
                      context,
                      ref,
                    );
                    if (signedOut && context.mounted) {
                      context.go(AppRoutes.login);
                    }
                  },
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  /// The web document verifier in an in-app browser tab (ENP-014 / R-19).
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
          CircleAvatar(
            radius: 26,
            backgroundColor: AppPalette.navy,
            child: initials.isEmpty
                ? const Icon(Icons.person_outline, color: AppPalette.white)
                : Text(
                    initials,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: AppPalette.white,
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

class _Row extends StatelessWidget {
  const _Row({
    super.key,
    required this.icon,
    required this.title,
    required this.onTap,
    this.subtitle,
    this.badge = 0,
    this.destructive = false,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final int badge;
  final bool destructive;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color ink = destructive ? AppPalette.accentRed : AppPalette.navy;
    return Semantics(
      button: true,
      label: <String>[title, ?subtitle, if (badge > 0) '$badge'].join(', '),
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md,
              vertical: AppSpacing.sm,
            ),
            child: Row(
              children: <Widget>[
                Container(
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
                    color: destructive
                        ? AppPalette.accentRed
                        : AppPalette.royalBlue,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        title,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: ink,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      if (subtitle != null)
                        Text(
                          subtitle!,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: AppSemanticColors.textSecondary,
                          ),
                        ),
                    ],
                  ),
                ),
                if (badge > 0) ...<Widget>[
                  Container(
                    constraints: const BoxConstraints(minWidth: 24),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 6,
                      vertical: 3,
                    ),
                    decoration: const BoxDecoration(
                      color: AppSemanticColors.error,
                      borderRadius: AppRadius.pillAll,
                    ),
                    child: Text(
                      badge > 9 ? '9+' : '$badge',
                      textAlign: TextAlign.center,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: AppPalette.white,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                ],
                if (!destructive)
                  const Icon(Icons.chevron_right, color: AppPalette.royalBlue),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
