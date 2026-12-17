import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/whats_new/whats_new_entries.dart';
import 'package:mobile/features/enp/presentation/whats_new/whats_new_seen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Native What's new — same static entries as web WhatsNewMenu at cc598dfc2.
class EnpWhatsNewScreen extends ConsumerStatefulWidget {
  const EnpWhatsNewScreen({super.key});

  @override
  ConsumerState<EnpWhatsNewScreen> createState() => _EnpWhatsNewScreenState();
}

class _EnpWhatsNewScreenState extends ConsumerState<EnpWhatsNewScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final String? latest = latestWhatsNewId();
      if (latest != null) {
        ref.read(whatsNewSeenProvider.notifier).markSeen(latest);
      }
    });
  }

  Future<void> _open(String path) async {
    if (path == '/dashboard') {
      if (mounted) context.go(AppRoutes.home);
      return;
    }
    if (path == '/transactions') {
      if (mounted) context.push(AppRoutes.documents);
      return;
    }
    if (path == '/upload-document') {
      if (mounted) context.push(AppRoutes.enpUploadForClient);
      return;
    }
    final Uri uri = Uri.parse(AppConfig.webPortalUrl).resolve(path);
    try {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } on Object {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.enpWhatsNewOpenFailed)),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final List<WhatsNewRelease> releases = whatsNewReleases();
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
                title: l10n.enpWhatsNewTitle,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.others),
              ),
            ),
            Expanded(
              child: releases.isEmpty
                  ? QPageEmptyState(
                      title: l10n.enpWhatsNewTitle,
                      hint: l10n.enpWhatsNewEmptyHint,
                    )
                  : ListView(
                      key: const Key('enp-whats-new-scroll'),
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.md,
                        AppSpacing.sm,
                        AppSpacing.md,
                        AppSpacing.xl,
                      ),
                      children: <Widget>[
                        for (final WhatsNewRelease release in releases) ...<
                          Widget
                        >[
                          QDayKicker(
                            l10n.enpWhatsNewReleaseLabel(
                              DateFormat(
                                'MMM d, yyyy',
                              ).format(DateTime.parse(release.date)),
                            ),
                          ),
                          for (final WhatsNewEntry entry in release.entries)
                            Padding(
                              padding: const EdgeInsets.only(
                                bottom: AppSpacing.lg,
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  Text(
                                    entry.title,
                                    style: theme.textTheme.titleSmall?.copyWith(
                                      color: AppPalette.navy,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  const SizedBox(height: AppSpacing.xs),
                                  Text(
                                    entry.body,
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      color: AppSemanticColors.textSecondary,
                                      height: 1.45,
                                    ),
                                  ),
                                  if (entry.href != null) ...<Widget>[
                                    const SizedBox(height: AppSpacing.xs),
                                    TextButton(
                                      onPressed: () => _open(entry.href!),
                                      child: Text(
                                        entry.linkLabel ??
                                            l10n.enpWhatsNewTakeALook,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                        ],
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
