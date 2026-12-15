import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/features/session/presentation/widgets/ready_to_sign_section.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// The client home (client home redesign, mockup v2).
///
/// A top bar with the notario.ph lockup, the QR scanner and the notification bell; "Our
/// ENPs" from the directory; the client's recent transactions; and their upcoming
/// sessions. No sidebar, no avatar, no greeting and no search: starting a request is the
/// bottom bar's + button.
class HomeDashboard extends StatelessWidget {
  const HomeDashboard({
    super.key,
    required this.summary,
    required this.onSeeAllDocuments,
    required this.onOpenDocument,
    this.enps = const AsyncValue<List<NotaryOption>>.loading(),
    this.onViewAllEnps,
    this.onBook,
    this.onRetryEnps,
    this.onScanQr,
    this.onOpenNotifications,
    this.unreadNotifications = 0,
    this.onRefresh,
    this.now,
    this.onConfirmEmail,
    this.readyToSign = const <PendingIenSigning>[],
    this.onSignPending,
  });

  /// The limited Home's "Confirm your email" card (PAL-111). Non-null only while the
  /// account's address is unconfirmed.
  final QAction? onConfirmEmail;

  /// In-person signings waiting for this user (IEN-5, PAL-137). Empty draws nothing.
  final List<PendingIenSigning> readyToSign;

  /// Opens one pending signing's sign page. Null leaves the section off.
  final void Function(PendingIenSigning item)? onSignPending;

  final HomeSummary summary;

  /// "Our ENPs": the directory, as the server answered it.
  final AsyncValue<List<NotaryOption>> enps;

  /// Opens the View all page. Null leaves the link off.
  final VoidCallback? onViewAllEnps;

  /// Opens the Book sheet for one person. Null draws the cards without a working Book.
  final FutureOr<void> Function(NotaryOption person)? onBook;

  /// Reads the directory again after a failure.
  final VoidCallback? onRetryEnps;

  /// Opens the camera for any QR. Null leaves the control off.
  final QAction? onScanQr;

  /// Opens the notification centre. Null leaves the bell off.
  final QAction? onOpenNotifications;

  /// Unread notifications; any draws the red dot on the bell.
  final int unreadNotifications;

  final VoidCallback onSeeAllDocuments;
  final FutureOr<void> Function(HomeDocument document) onOpenDocument;

  /// Fetches the dashboard again (`WN-183`).
  final Future<void> Function()? onRefresh;

  /// Injected so "upcoming" is testable.
  final DateTime? now;

  /// How many recent transactions Home lists before "View all".
  static const int recentLimit = 5;

  /// How many people "Our ENPs" shows before "View all".
  static const int enpLimit = 10;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final DateTime at = (now ?? DateTime.now()).toUtc();
    final List<HomeDocument> upcoming =
        summary.documents
            .where(
              (HomeDocument d) =>
                  d.status == HomeDocumentStatus.inProgress &&
                  d.scheduledAt != null &&
                  d.scheduledAt!.toUtc().isAfter(at),
            )
            .toList()
          ..sort(
            (HomeDocument a, HomeDocument b) =>
                a.scheduledAt!.compareTo(b.scheduledAt!),
          );

    return QAnalyticsStep(
      flow: 'app',
      step: 'home',
      index: 1,
      count: 1,
      child: ColoredBox(
        color: AppPalette.white,
        child: SafeArea(
          bottom: false,
          child: QRefreshable(
            onRefresh: onRefresh ?? () async {},
            // A `ListView`, never a `SingleChildScrollView` (`WN-283`).
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.behindBottomBar(
                context,
                const EdgeInsets.fromLTRB(20, 12, 20, 24),
              ),
              scrollCacheExtent: QRefreshable.unboundedCacheExtent,
              addSemanticIndexes: false,
              children: <Widget>[
                _TopBar(
                  onScanQr: onScanQr,
                  onOpenNotifications: onOpenNotifications,
                  unread: unreadNotifications,
                ),
                const SizedBox(height: AppSpacing.md),
                if (onConfirmEmail != null) ...<Widget>[
                  _ConfirmEmailCard(onConfirm: onConfirmEmail!),
                  const SizedBox(height: AppSpacing.md),
                ],
                if (onSignPending
                    case final void Function(PendingIenSigning)
                        sign) ...<Widget>[
                  ReadyToSignSection(
                    key: const Key('home-ready-to-sign'),
                    items: readyToSign,
                    onSign: sign,
                    now: now,
                  ),
                ],
                _SectionHeader(
                  key: const Key('home-enps-header'),
                  title: l10n.clientHomeOurEnps,
                  actionKey: const Key('home-enps-view-all'),
                  onAction: onViewAllEnps,
                ),
                const SizedBox(height: AppSpacing.xs),
                _EnpRow(enps: enps, onBook: onBook, onRetry: onRetryEnps),
                const SizedBox(height: AppSpacing.lg),
                _SectionHeader(
                  key: const Key('home-transactions-header'),
                  title: l10n.clientHomeRecentTransactions,
                  actionKey: const Key('home-transactions-view-all'),
                  // A link to an empty list teaches the user nothing works.
                  onAction: summary.documents.isEmpty
                      ? null
                      : onSeeAllDocuments,
                ),
                const SizedBox(height: AppSpacing.xs),
                if (summary.documents.isEmpty && !summary.documentsUnknown)
                  Padding(
                    key: const Key('home-recent-empty'),
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text(
                      l10n.clientHomeNoTransactions,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: AppSemanticColors.textSecondary,
                      ),
                    ),
                  )
                else
                  Column(
                    key: const Key('home-recent-list'),
                    children: <Widget>[
                      for (final HomeDocument d in summary.documents.take(
                        recentLimit,
                      ))
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: _TransactionRow(
                            document: d,
                            onTap: () => onOpenDocument(d),
                          ),
                        ),
                    ],
                  ),
                if (upcoming.isNotEmpty) ...<Widget>[
                  const SizedBox(height: AppSpacing.md),
                  _SectionHeader(
                    key: const Key('home-upcoming-header'),
                    title: l10n.clientHomeUpcomingSessions,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Column(
                    key: const Key('home-upcoming-list'),
                    children: <Widget>[
                      for (final HomeDocument d in upcoming)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: _TransactionRow(
                            document: d,
                            date: d.scheduledAt,
                            withTime: true,
                            onTap: () => onOpenDocument(d),
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The lockup on the left; the QR scanner and the bell on the right, as round grey
/// buttons.
class _TopBar extends StatelessWidget {
  const _TopBar({
    required this.onScanQr,
    required this.onOpenNotifications,
    required this.unread,
  });

  final QAction? onScanQr;
  final QAction? onOpenNotifications;
  final int unread;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Row(
      key: const Key('home-header'),
      children: <Widget>[
        Expanded(
          child: Align(
            alignment: AlignmentDirectional.centerStart,
            child: QBrandLockup(
              key: const Key('home-logo'),
              height: 36,
              semantics: QImageSemantics.informative(l10n.appTitle),
            ),
          ),
        ),
        if (onScanQr != null)
          QSingleTap(
            action: onScanQr,
            builder: (BuildContext context, VoidCallback? activate) =>
                _RoundButton(
                  key: const Key('home-scan-action'),
                  tooltip: l10n.clientHomeScanQr,
                  icon: Icons.qr_code_scanner,
                  onPressed: activate,
                ),
          ),
        if (onOpenNotifications != null) ...<Widget>[
          const SizedBox(width: 10),
          QSingleTap(
            action: onOpenNotifications,
            builder: (BuildContext context, VoidCallback? activate) =>
                _RoundButton(
                  key: const Key('home-notifications'),
                  tooltip: unread > 0
                      ? '${l10n.navNotifications}, ${l10n.notUnread}'
                      : l10n.navNotifications,
                  icon: Icons.notifications_none,
                  onPressed: activate,
                  dot: unread > 0,
                ),
          ),
        ],
      ],
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({
    super.key,
    required this.tooltip,
    required this.icon,
    required this.onPressed,
    this.dot = false,
  });

  final String tooltip;
  final IconData icon;
  final VoidCallback? onPressed;
  final bool dot;

  @override
  Widget build(BuildContext context) => Stack(
    clipBehavior: Clip.none,
    children: <Widget>[
      Material(
        color: kClientHomeRoundButton,
        shape: const CircleBorder(),
        child: IconButton(
          tooltip: tooltip,
          onPressed: onPressed,
          icon: Icon(icon, color: AppPalette.navy),
        ),
      ),
      if (dot)
        Positioned(
          top: 10,
          right: 11,
          child: Container(
            key: const Key('home-notifications-dot'),
            width: AppSizing.unreadDot,
            height: AppSizing.unreadDot,
            decoration: BoxDecoration(
              color: AppPalette.accentRed,
              shape: BoxShape.circle,
              border: Border.all(color: kClientHomeRoundButton, width: 1.5),
            ),
          ),
        ),
    ],
  );
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader({
    super.key,
    required this.title,
    this.actionKey,
    this.onAction,
  });

  final String title;
  final Key? actionKey;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Row(
      children: <Widget>[
        Expanded(
          child: Semantics(
            header: true,
            child: Text(
              title,
              style: theme.textTheme.titleMedium?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ),
        if (onAction != null)
          TextButton(
            key: actionKey,
            onPressed: onAction,
            child: Text(context.l10n.clientHomeViewAll),
          ),
      ],
    );
  }
}

/// The horizontal row of ENP and lawyer cards.
class _EnpRow extends StatelessWidget {
  const _EnpRow({required this.enps, required this.onBook, this.onRetry});

  final AsyncValue<List<NotaryOption>> enps;
  final FutureOr<void> Function(NotaryOption person)? onBook;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final TextStyle? muted = Theme.of(
      context,
    ).textTheme.bodyMedium?.copyWith(color: AppSemanticColors.textSecondary);
    return enps.when(
      loading: () => const SizedBox(
        height: 120,
        child: Center(child: CircularProgressIndicator()),
      ),
      error: (_, _) => Row(
        key: const Key('home-enps-failed'),
        children: <Widget>[
          Expanded(child: Text(l10n.clientHomeDirectoryFailed, style: muted)),
          if (onRetry != null)
            TextButton(onPressed: onRetry, child: Text(l10n.clientHomeRetry)),
        ],
      ),
      data: (List<NotaryOption> people) => people.isEmpty
          ? Padding(
              key: const Key('home-enps-empty'),
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Text(l10n.clientHomeDirectoryEmpty, style: muted),
            )
          : SingleChildScrollView(
              key: const Key('home-enps'),
              scrollDirection: Axis.horizontal,
              clipBehavior: Clip.none,
              child: IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    for (final (int i, NotaryOption p)
                        in people
                            .take(HomeDashboard.enpLimit)
                            .indexed) ...<Widget>[
                      if (i > 0) const SizedBox(width: 12),
                      HomeEnpCard(
                        key: Key('home-enp-${p.id}'),
                        person: p,
                        onBook: () => onBook?.call(p),
                      ),
                    ],
                  ],
                ),
              ),
            ),
    );
  }
}

/// One request: a document icon in a light-blue square, the title, its status chip and a
/// date.
class _TransactionRow extends StatelessWidget {
  const _TransactionRow({
    required this.document,
    required this.onTap,
    this.date,
    this.withTime = false,
  });

  final HomeDocument document;
  final QAction onTap;

  /// The date to show; defaults to the completion date, then the scheduled one.
  final DateTime? date;
  final bool withTime;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String status = document.labelOf(l10n);
    final String? detail = document.detailOf(l10n);
    final DateTime? when = date ?? document.completedOn ?? document.scheduledAt;
    final String? stamp = when == null
        ? null
        : withTime
        ? PhFormats.dateTime(when)
        : PhFormats.date(when);
    return QCard(
      onTap: onTap,
      semanticLabel: QSemantics.spoken(<String>[
        document.title,
        status,
        ?detail,
        ?stamp,
      ]),
      child: Row(
        children: <Widget>[
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: AppPalette.lightBlue,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.description_outlined,
              color: AppPalette.royalBlue,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  document.title,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (detail != null)
                  Text(
                    detail,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: <Widget>[
                    QStatusBadge(
                      label: status,
                      tone: document.tone,
                      icon: document.badgeIcon,
                      wordSafe: true,
                    ),
                    if (stamp != null)
                      Text(
                        stamp,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          const Icon(
            Icons.chevron_right,
            size: AppSizing.iconSm,
            color: AppPalette.royalBlue,
          ),
        ],
      ),
    );
  }
}

/// "Confirm your email" (PAL-111): what a limited Home leads with.
///
/// A tinted card with one primary action, so the single thing that unlocks the rest of the
/// app is also the loudest thing on the page. Not a banner that can be dismissed: it goes
/// away when the address is confirmed and not before.
class _ConfirmEmailCard extends StatelessWidget {
  const _ConfirmEmailCard({required this.onConfirm});

  final QAction onConfirm;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return QCard(
      key: const Key('home-confirm-email'),
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.homeConfirmEmailTitle,
              style: theme.textTheme.titleMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          QWordSafeText(
            l10n.homeConfirmEmailBody,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.sm),
          QButton.primary(
            key: const Key('home-confirm-email-action'),
            label: l10n.homeConfirmEmailAction,
            onPressed: onConfirm,
            analyticsAction: 'home_confirm_email',
          ),
        ],
      ),
    );
  }
}
