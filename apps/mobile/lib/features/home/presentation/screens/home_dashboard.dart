import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/widgets/client_top_bar.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// The client home (client home redesign, mockup v2).
///
/// A top bar with the notario.ph lockup, the QR scanner and the notification bell; "Our
/// ENPs" from the directory; the client's recent transactions in one grouped card; and
/// their upcoming sessions. Under the top bar, a blue greeting card greets the client by
/// first name (Option A5). No sidebar, no avatar and no search: starting a request is the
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
  });

  /// The limited Home's "Confirm your email" card (PAL-111). Non-null only while the
  /// account's address is unconfirmed.
  final QAction? onConfirmEmail;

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

  /// Injected so "upcoming" and the greeting are testable.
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
                ClientTopBar(
                  onScanQr: onScanQr,
                  onOpenNotifications: onOpenNotifications,
                  unread: unreadNotifications,
                ),
                const SizedBox(height: AppSpacing.md),
                _GreetingCard(
                  firstName: summary.firstName,
                  at: now ?? DateTime.now(),
                ),
                const SizedBox(height: AppSpacing.lg),
                if (onConfirmEmail != null) ...<Widget>[
                  _ConfirmEmailCard(onConfirm: onConfirmEmail!),
                  const SizedBox(height: AppSpacing.md),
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
                _RecentTransactionsCard(
                  documents: summary.documents.take(recentLimit).toList(),
                  showEmpty:
                      summary.documents.isEmpty && !summary.documentsUnknown,
                  // A link to an empty list teaches the user nothing works.
                  onViewAll: summary.documents.isEmpty
                      ? null
                      : onSeeAllDocuments,
                  onOpen: onOpenDocument,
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
                          padding: const EdgeInsets.only(bottom: 6),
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
                      if (i > 0) const SizedBox(width: HomeEnpCard.gap),
                      HomeEnpCard(
                        width: HomeEnpCard.widthForScreen(
                          MediaQuery.sizeOf(context).width,
                        ),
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
      padding: const EdgeInsets.all(12),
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
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: AppPalette.lightBlue,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(
              Icons.description_outlined,
              color: AppPalette.royalBlue,
            ),
          ),
          const SizedBox(width: 10),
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
                const SizedBox(height: 2),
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

/// Recent transactions as one white rounded card (Option A5, iOS grouped list style):
/// a header row inside with "Recent transactions" and "View all", then single-line rows
/// separated by thin inset dividers.
class _RecentTransactionsCard extends StatelessWidget {
  const _RecentTransactionsCard({
    required this.documents,
    required this.showEmpty,
    required this.onViewAll,
    required this.onOpen,
  });

  final List<HomeDocument> documents;
  final bool showEmpty;
  final VoidCallback? onViewAll;
  final FutureOr<void> Function(HomeDocument document) onOpen;

  static const double radius = 18;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color divider = AppSemanticColors.borderSubtle.withValues(alpha: 0.4);
    return Container(
      key: const Key('home-recent-card'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: AppSemanticColors.borderSubtle),
      ),
      child: Material(
        type: MaterialType.transparency,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              key: const Key('home-transactions-header'),
              padding: const EdgeInsets.fromLTRB(16, 6, 6, 6),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        l10n.clientHomeRecentTransactions,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  if (onViewAll != null)
                    TextButton(
                      key: const Key('home-transactions-view-all'),
                      onPressed: onViewAll,
                      style: TextButton.styleFrom(
                        foregroundColor: kClientHomeBrandBlue,
                      ),
                      child: Text(l10n.clientHomeViewAll),
                    )
                  else
                    const SizedBox(height: 40),
                ],
              ),
            ),
            if (showEmpty)
              Padding(
                key: const Key('home-recent-empty'),
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
                child: Text(
                  l10n.clientHomeNoTransactions,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
              )
            else
              Column(
                key: const Key('home-recent-list'),
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  for (final HomeDocument d in documents) ...<Widget>[
                    Divider(
                      key: Key('home-recent-divider-${d.id}'),
                      height: 1,
                      thickness: 1,
                      indent: _RecentRow.dividerIndent,
                      color: divider,
                    ),
                    _RecentRow(document: d, onTap: () => onOpen(d)),
                  ],
                ],
              ),
          ],
        ),
      ),
    );
  }
}

/// One recent transaction on a single line, about 56px: a document icon, the file name
/// (one line, ellipsis), its status pill and a chevron.
class _RecentRow extends StatelessWidget {
  const _RecentRow({required this.document, required this.onTap});

  final HomeDocument document;
  final QAction onTap;

  static const double height = 56;
  static const double dividerIndent = 58;

  @override
  Widget build(BuildContext context) {
    final String status = document.labelOf(context.l10n);
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints rowConstraints) {
        final double maxStatusWidth = rowConstraints.maxWidth * 0.4;
        return _build(context, status, maxStatusWidth);
      },
    );
  }

  Widget _build(BuildContext context, String status, double maxStatusWidth) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      button: true,
      label: QSemantics.spoken(<String>[document.title, status]),
      excludeSemantics: true,
      child: QSingleTap(
        action: onTap,
        builder: (BuildContext context, VoidCallback? activate) => InkWell(
          key: Key('home-recent-${document.id}'),
          onTap: activate,
          child: SizedBox(
            height: height,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Row(
                children: <Widget>[
                  Container(
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(
                      color: AppPalette.lightBlue,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: const Icon(
                      Icons.description_outlined,
                      size: 20,
                      color: AppPalette.royalBlue,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    // One line; a name that does not fit scales down rather than being
                    // cut with an ellipsis, so it stays readable at large text sizes.
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: AlignmentDirectional.centerStart,
                      child: Text(
                        document.title,
                        maxLines: 1,
                        softWrap: false,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  // Intrinsic width, capped at about 40% of the row; a longer status
                  // scales down instead of squeezing the file name.
                  LimitedBox(
                    maxWidth: maxStatusWidth,
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: AlignmentDirectional.centerEnd,
                      child: QStatusBadge(
                        label: status,
                        tone: document.tone,
                        icon: document.badgeIcon,
                        wordSafe: false,
                      ),
                    ),
                  ),
                  const SizedBox(width: 2),
                  const Icon(
                    Icons.chevron_right,
                    size: AppSizing.iconSm,
                    color: AppPalette.royalBlue,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The greeting card under the top bar (Option A5): a blue gradient card, about 96px
/// tall, with "Good afternoon," small on top, the first name large and bold below, and a
/// faint document-with-seal outline on the right. With no name, only the greeting line.
class _GreetingCard extends StatelessWidget {
  const _GreetingCard({required this.firstName, required this.at});

  final String? firstName;

  /// Local time decides the greeting. Boundaries as the old Annex A-2 greeting: afternoon
  /// from 12:00, evening from 18:00.
  final DateTime at;

  static const double height = 96;

  static String greetingOf(AppL10n l10n, DateTime at) {
    final int hour = at.toLocal().hour;
    if (hour < 12) return l10n.clientHomeGreetingMorning;
    if (hour < 18) return l10n.clientHomeGreetingAfternoon;
    return l10n.clientHomeGreetingEvening;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final String? name = firstName?.trim();
    final bool hasName = name != null && name.isNotEmpty;
    return Container(
      key: const Key('home-greeting'),
      // At least 96 tall; taller when large text needs it.
      constraints: const BoxConstraints(minHeight: height),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          // The lighter end stays dark enough for white text at 4.5:1 or better.
          colors: <Color>[kClientHomeBrandBlue, Color(0xFF2F6BE0)],
        ),
      ),
      child: Stack(
        children: <Widget>[
          Positioned(
            right: 18,
            top: 0,
            bottom: 0,
            child: Center(
              child: CustomPaint(
                key: const Key('home-greeting-icon'),
                size: const Size(52, 60),
                painter: _SealDocumentPainter(
                  AppPalette.white.withValues(alpha: 0.28),
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 84),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  _ScaleDownText(
                    greetingOf(context.l10n, at),
                    key: const Key('home-greeting-line'),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: AppPalette.white,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  if (hasName) ...<Widget>[
                    const SizedBox(height: 2),
                    _ScaleDownText(
                      name,
                      key: const Key('home-greeting-name'),
                      style: theme.textTheme.headlineSmall?.copyWith(
                        color: AppPalette.white,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// A faint outline of a document with a ribbon seal, drawn in [colour].
class _SealDocumentPainter extends CustomPainter {
  const _SealDocumentPainter(this.colour);

  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    final Paint line = Paint()
      ..color = colour
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round;
    final double w = size.width;
    final double h = size.height;
    // The page, with a folded top-right corner.
    final double fold = w * 0.26;
    final Path page = Path()
      ..moveTo(w * 0.08, h * 0.04)
      ..lineTo(w - fold, h * 0.04)
      ..lineTo(w * 0.96, h * 0.04 + fold)
      ..lineTo(w * 0.96, h * 0.96)
      ..lineTo(w * 0.08, h * 0.96)
      ..close();
    canvas.drawPath(page, line);
    canvas.drawPath(
      Path()
        ..moveTo(w - fold, h * 0.04)
        ..lineTo(w - fold, h * 0.04 + fold)
        ..lineTo(w * 0.96, h * 0.04 + fold),
      line,
    );
    // Text lines.
    for (final double y in <double>[0.3, 0.42]) {
      canvas.drawLine(Offset(w * 0.22, h * y), Offset(w * 0.62, h * y), line);
    }
    // The seal with two ribbon tails.
    final Offset seal = Offset(w * 0.62, h * 0.66);
    final double r = w * 0.15;
    canvas.drawPath(
      Path()
        ..moveTo(seal.dx - r * 0.7, seal.dy + r * 0.4)
        ..lineTo(seal.dx - r * 1.1, seal.dy + r * 2.0)
        ..lineTo(seal.dx - r * 0.2, seal.dy + r * 1.5)
        ..moveTo(seal.dx + r * 0.7, seal.dy + r * 0.4)
        ..lineTo(seal.dx + r * 1.1, seal.dy + r * 2.0)
        ..lineTo(seal.dx + r * 0.2, seal.dy + r * 1.5),
      line,
    );
    canvas.drawCircle(seal, r, line);
  }

  @override
  bool shouldRepaint(_SealDocumentPainter oldDelegate) =>
      oldDelegate.colour != colour;
}

/// One line of the greeting card that scales down, rather than ellipsising, when large
/// text or a long name would not fit beside the icon.
class _ScaleDownText extends StatelessWidget {
  const _ScaleDownText(this.data, {super.key, this.style});

  final String data;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) => FittedBox(
    fit: BoxFit.scaleDown,
    alignment: AlignmentDirectional.centerStart,
    child: Text(data, maxLines: 1, style: style),
  );
}
