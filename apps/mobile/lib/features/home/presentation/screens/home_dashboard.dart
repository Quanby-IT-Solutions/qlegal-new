import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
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
                // Vencent (2026-12-16): only the greeting card gets wider, with 12px
                // side margins instead of the page's 20.
                _SideOutset(
                  outset: _GreetingCard.sideOutset,
                  child: _GreetingCard(
                    firstName: summary.firstName,
                    at: now ?? DateTime.now(),
                  ),
                ),
                // Vencent: about 16 between the greeting card and "Our ENPs".
                const SizedBox(height: AppSpacing.md),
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

/// The greeting card under the top bar (Option A5, restyled to Vencent's reference): a
/// blue gradient card with radius 28 and a soft blue glow, a waving-hand emoji on its own
/// line, "Good afternoon," in regular white, the first name large and bold below, and a
/// frosted document with a seal badge and sparkles on the right. With no name, only the
/// emoji and the greeting line.
class _GreetingCard extends StatelessWidget {
  const _GreetingCard({required this.firstName, required this.at});

  final String? firstName;

  /// Local time decides the greeting. Boundaries as the old Annex A-2 greeting: afternoon
  /// from 12:00, evening from 18:00.
  final DateTime at;

  static const double height = 112;
  static const double radius = 28;

  /// How far the card extends past the page's 20px side padding on each side, so its
  /// margin to the screen edge is 12.
  static const double sideOutset = 8;

  /// Below this card width the illustration is hidden so it never crowds the text. The
  /// right side stays reserved for it at every text scale, so the text stays on the
  /// darker left of the gradient and keeps its contrast.
  static const double illustrationMinWidth = 300;

  /// Width kept free on the right for the illustration.
  static const double illustrationReserve = 124;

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
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints box) {
        final bool showArt = box.maxWidth >= illustrationMinWidth;
        return DecoratedBox(
          key: const Key('home-greeting'),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(radius),
            boxShadow: <BoxShadow>[
              // Soft blue glow under the card.
              BoxShadow(
                color: const Color(0xFF2F6BE0).withValues(alpha: 0.32),
                blurRadius: 28,
                offset: const Offset(0, 12),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(radius),
            child: Container(
              constraints: const BoxConstraints(minHeight: height),
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.centerLeft,
                  end: Alignment.centerRight,
                  colors: <Color>[
                    kClientHomeBrandBlue,
                    Color(0xFF2F6BE0),
                    Color(0xFF4A86F0),
                  ],
                  // The text column ends near 64% of the card; it stays at #2F6BE0 or
                  // darker (white contrast 4.9:1 or better), and only the illustration
                  // side lightens to the reference blue.
                  stops: <double>[0, 0.66, 1],
                ),
              ),
              child: Stack(
                children: <Widget>[
                  const Positioned.fill(
                    child: ExcludeSemantics(
                      child: CustomPaint(
                        key: Key('home-greeting-blobs'),
                        painter: _GreetingBlobsPainter(),
                      ),
                    ),
                  ),
                  if (showArt)
                    const Positioned(
                      right: 10,
                      top: 0,
                      bottom: 0,
                      width: 112,
                      child: ExcludeSemantics(
                        child: Center(
                          child: CustomPaint(
                            key: Key('home-greeting-icon'),
                            size: Size(112, 104),
                            painter: _GreetingIllustrationPainter(),
                          ),
                        ),
                      ),
                    ),
                  Padding(
                    padding: EdgeInsets.only(
                      right: showArt ? illustrationReserve : 20,
                    ),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(22, 14, 0, 16),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          const ExcludeSemantics(
                            child: Text(
                              '\u{1F44B}',
                              key: Key('home-greeting-wave'),
                              style: TextStyle(fontSize: 22, height: 1.1),
                            ),
                          ),
                          const SizedBox(height: 4),
                          _ScaleDownText(
                            greetingOf(context.l10n, at),
                            key: const Key('home-greeting-line'),
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: AppPalette.white,
                              fontWeight: FontWeight.w400,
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
            ),
          ),
        );
      },
    );
  }
}

/// Soft, faint, lighter-blue blob and wave shapes on the right half of the greeting card.
class _GreetingBlobsPainter extends CustomPainter {
  const _GreetingBlobsPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;
    final Paint soft = Paint()
      ..color = const Color(0xFF8FB6FF).withValues(alpha: 0.16);
    canvas.drawCircle(Offset(w * 0.86, h * 0.18), h * 0.62, soft);
    canvas.drawCircle(
      Offset(w * 0.64, h * 1.02),
      h * 0.55,
      Paint()..color = const Color(0xFFA9C6FF).withValues(alpha: 0.16),
    );
    // A gentle wave sweeping from the lower middle to the right edge.
    final Path wave = Path()
      ..moveTo(w * 0.48, h)
      ..cubicTo(w * 0.62, h * 0.62, w * 0.78, h * 0.78, w, h * 0.42)
      ..lineTo(w, h)
      ..close();
    canvas.drawPath(
      wave,
      Paint()..color = const Color(0xFF9DBEFF).withValues(alpha: 0.14),
    );
  }

  @override
  bool shouldRepaint(_GreetingBlobsPainter oldDelegate) => false;
}

/// The greeting illustration: a frosted tilted document with faint text lines, a blue
/// seal badge with a white check and a ribbon tail, and small amber sparkles.
class _GreetingIllustrationPainter extends CustomPainter {
  const _GreetingIllustrationPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;

    // Document, tilted slightly clockwise.
    canvas.save();
    canvas.translate(w * 0.50, h * 0.52);
    canvas.rotate(0.14);
    final double dw = w * 0.56;
    final double dh = h * 0.74;
    final Rect doc = Rect.fromCenter(
      center: Offset.zero,
      width: dw,
      height: dh,
    );
    final double fold = dw * 0.28;
    final double rr = 8;
    final Path page = Path()
      ..moveTo(doc.left + rr, doc.top)
      ..lineTo(doc.right - fold, doc.top)
      ..lineTo(doc.right, doc.top + fold)
      ..lineTo(doc.right, doc.bottom - rr)
      ..quadraticBezierTo(doc.right, doc.bottom, doc.right - rr, doc.bottom)
      ..lineTo(doc.left + rr, doc.bottom)
      ..quadraticBezierTo(doc.left, doc.bottom, doc.left, doc.bottom - rr)
      ..lineTo(doc.left, doc.top + rr)
      ..quadraticBezierTo(doc.left, doc.top, doc.left + rr, doc.top)
      ..close();
    // Soft shadow under the frosted page.
    canvas.drawPath(
      page.shift(const Offset(0, 4)),
      Paint()
        ..color = const Color(0xFF0E3A9E).withValues(alpha: 0.18)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6),
    );
    canvas.drawPath(
      page,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: <Color>[
            Colors.white.withValues(alpha: 0.92),
            Colors.white.withValues(alpha: 0.62),
          ],
        ).createShader(doc),
    );
    canvas.drawPath(
      page,
      Paint()
        ..color = Colors.white.withValues(alpha: 0.7)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1,
    );
    // Folded top-right corner.
    canvas.drawPath(
      Path()
        ..moveTo(doc.right - fold, doc.top)
        ..lineTo(doc.right - fold, doc.top + fold)
        ..lineTo(doc.right, doc.top + fold)
        ..close(),
      Paint()..color = const Color(0xFFD6E4FF).withValues(alpha: 0.95),
    );
    // Faint light-blue text lines.
    final Paint textLine = Paint()
      ..color = const Color(0xFF6E9BF2).withValues(alpha: 0.55)
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    final List<double> widths = <double>[0.62, 0.7, 0.5, 0.36];
    for (int i = 0; i < widths.length; i++) {
      final double y = doc.top + dh * (0.36 + i * 0.14);
      canvas.drawLine(
        Offset(doc.left + dw * 0.16, y),
        Offset(doc.left + dw * (0.16 + widths[i]), y),
        textLine,
      );
    }
    canvas.restore();

    // Seal badge overlapping the document's bottom-right.
    final Offset seal = Offset(w * 0.74, h * 0.74);
    final double r = w * 0.17;
    final Paint ribbon = Paint()..color = const Color(0xFF1B4FC4);
    canvas.drawPath(
      Path()
        ..moveTo(seal.dx - r * 0.55, seal.dy + r * 0.5)
        ..lineTo(seal.dx - r * 0.8, seal.dy + r * 1.75)
        ..lineTo(seal.dx - r * 0.1, seal.dy + r * 1.35)
        ..lineTo(seal.dx + r * 0.25, seal.dy + r * 1.8)
        ..lineTo(seal.dx + r * 0.45, seal.dy + r * 0.55)
        ..close(),
      ribbon,
    );
    canvas.drawCircle(
      seal.translate(0, 2),
      r,
      Paint()
        ..color = const Color(0xFF0E3A9E).withValues(alpha: 0.25)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4),
    );
    canvas.drawCircle(
      seal,
      r,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: <Color>[Color(0xFF4A86F0), Color(0xFF1E5BD8)],
        ).createShader(Rect.fromCircle(center: seal, radius: r)),
    );
    canvas.drawCircle(
      seal,
      r * 0.78,
      Paint()
        ..color = Colors.white.withValues(alpha: 0.55)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1,
    );
    canvas.drawPath(
      Path()
        ..moveTo(seal.dx - r * 0.42, seal.dy + r * 0.02)
        ..lineTo(seal.dx - r * 0.1, seal.dy + r * 0.34)
        ..lineTo(seal.dx + r * 0.46, seal.dy - r * 0.3),
      Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.6
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );

    // Amber sparkles above-left of the document.
    final Paint sparkle = Paint()
      ..color = const Color(0xFFFFC247)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round;
    void star(Offset c, double s) {
      canvas.drawLine(c.translate(0, -s), c.translate(0, s), sparkle);
      canvas.drawLine(c.translate(-s, 0), c.translate(s, 0), sparkle);
    }

    star(Offset(w * 0.17, h * 0.20), 6);
    star(Offset(w * 0.30, h * 0.08), 4);
    star(Offset(w * 0.08, h * 0.38), 3.5);
  }

  @override
  bool shouldRepaint(_GreetingIllustrationPainter oldDelegate) => false;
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

/// Lays [child] out [outset] wider than this box on each side and paints it shifted
/// left by [outset], keeping this box's own size. Lets one list item be wider than the
/// list's padding without negative padding.
class _SideOutset extends SingleChildRenderObjectWidget {
  const _SideOutset({required this.outset, super.child});

  final double outset;

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderSideOutset(outset);

  @override
  void updateRenderObject(
    BuildContext context,
    covariant _RenderSideOutset renderObject,
  ) {
    renderObject.outset = outset;
  }
}

class _RenderSideOutset extends RenderProxyBox {
  _RenderSideOutset(this._outset);

  double _outset;
  double get outset => _outset;
  set outset(double value) {
    if (value == _outset) return;
    _outset = value;
    markNeedsLayout();
  }

  @override
  void performLayout() {
    final RenderBox? child = this.child;
    if (child == null) {
      size = constraints.smallest;
      return;
    }
    final double width = constraints.maxWidth + 2 * _outset;
    child.layout(
      BoxConstraints(
        minWidth: width,
        maxWidth: width,
        maxHeight: constraints.maxHeight,
      ),
      parentUsesSize: true,
    );
    size = constraints.constrain(Size(constraints.maxWidth, child.size.height));
  }

  Offset get _shift => Offset(-_outset, 0);

  @override
  void paint(PaintingContext context, Offset offset) {
    final RenderBox? child = this.child;
    if (child != null) context.paintChild(child, offset + _shift);
  }

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) {
    final RenderBox? child = this.child;
    if (child == null) return false;
    return result.addWithPaintOffset(
      offset: _shift,
      position: position,
      hitTest: (BoxHitTestResult result, Offset transformed) =>
          child.hitTest(result, position: transformed),
    );
  }

  @override
  void applyPaintTransform(RenderObject child, Matrix4 transform) {
    transform.translateByDouble(-_outset, 0, 0, 1);
  }
}
