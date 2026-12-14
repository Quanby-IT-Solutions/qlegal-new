import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/features/session/presentation/widgets/ready_to_sign_section.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// Annex A-2 screen 1 — the front door (NAV-1, FR-NAV-01, FR-NAV-06).
///
/// **One dominant primary action, and everything else subordinate to it** (FR-GEN-01,
/// SF-12). The hero card is the only filled, full-width, high-contrast element on the
/// screen; "See all" is a text link, the help row is a tinted card, and the document rows
/// are neutral. That hierarchy is the requirement, not decoration: a home screen with
/// three equally weighted calls to action is the one where a senior user reads all three
/// and taps none.
class HomeDashboard extends StatelessWidget {
  const HomeDashboard({
    super.key,
    required this.summary,
    required this.onStartRequest,
    required this.onSeeAllDocuments,
    required this.onOpenDocument,
    required this.onOpenSettings,
    this.onScanQr,
    this.initials,
    this.onRefresh,
    this.now,
    this.onOpenMessages,
    this.unreadConversations,
    this.onConfirmEmail,
    this.readyToSign = const <PendingIenSigning>[],
    this.onSignPending,
  });

  /// The limited Home's "Confirm your email" card (PAL-111). Non-null only while the
  /// account's address is unconfirmed: the card is drawn above the rest, and its action
  /// opens the email code step. Null draws Home exactly as it was.
  final QAction? onConfirmEmail;

  /// In-person signings waiting for this user (IEN-5, PAL-137). Empty draws nothing.
  final List<PendingIenSigning> readyToSign;

  /// Opens one pending signing's sign page. Null leaves the section off.
  final void Function(PendingIenSigning item)? onSignPending;

  final HomeSummary summary;

  /// The one primary action. Gated by FR-NAV-05 for a browse-only user — the caller
  /// decides, because the explanation and the resume belong to the shell, not here.
  final QAction onStartRequest;

  /// Opens the camera for any QLegal QR.
  ///
  /// **The door the scanner never had.** `ScanDocumentCodeScreen` shipped behind the
  /// verify action on a notarized document the user already held, so the one thing a QR
  /// is for — reading a code off something in front of you, like the invite an independent
  /// notary hands out — had no entry point anywhere in the app. Null leaves the control
  /// off rather than drawing one that goes nowhere.
  final VoidCallback? onScanQr;

  final VoidCallback onSeeAllDocuments;
  final FutureOr<void> Function(HomeDocument document) onOpenDocument;

  /// SET-1 (FR-SET-01). The header control, because Annex A-2's binding nav bar has no
  /// Profile tab for Settings to live in — see `WN-059`.
  final QAction onOpenSettings;

  /// The account's initials for the header avatar, or null for a person glyph.
  final String? initials;

  /// Fetches the dashboard again (`WN-183`).
  final Future<void> Function()? onRefresh;

  /// Opens QChat (QC-9). Null leaves the entry off: a visitor with no session has no
  /// conversations, and the route is gated on one.
  final QAction? onOpenMessages;

  /// How many conversations have unread messages, or null while it is not known. Null
  /// draws no badge rather than a zero nobody reported.
  final int? unreadConversations;

  /// Injected so the greeting is testable. `DateTime.now()` in a build method is a widget
  /// that renders differently depending on when the test runs.
  final DateTime? now;

  /// The Annex A-2 greeting, by time of day.
  static String greeting(AppL10n l10n, String? name, DateTime at) {
    if (name == null || name.trim().isEmpty) return l10n.homeGreetingNoName;
    final String first = name.trim().split(RegExp(r'\s+')).first;
    // Boundaries chosen to match ordinary Philippine usage rather than a clock: "good
    // afternoon" at 12:00 and "good evening" from 18:00.
    if (at.hour < 12) return l10n.homeGreetingMorning(first);
    if (at.hour < 18) return l10n.homeGreetingAfternoon(first);
    return l10n.homeGreetingEvening(first);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'app',
      step: 'home',
      index: 1,
      count: 1,
      child: SafeArea(
        bottom: false,
        child: QRefreshable(
          onRefresh: onRefresh ?? () async {},
          // **A `ListView`, never a `SingleChildScrollView`** (`WN-283`). The same iOS
          // refresh-jitter fix the notification centre took, which named four screens and
          // missed this one and Documents: on a bouncing overscroll a
          // `SingleChildScrollView` clamps the offset back into range on every relayout,
          // and the dashboard relayouts whenever the document list answers underneath it.
          // The cache extent keeps everything below the fold in the semantics tree
          // (SF-03) — see `QRefreshable`'s doc comment for both halves.
          child: ListView(
            // Always scrollable, or a short dashboard cannot be pulled.
            physics: const AlwaysScrollableScrollPhysics(),
            // 24 at the top like the other tabs (`NPH-UI-6`), so the shared header does not
            // jump 8dp when switching to or from Home.
            padding: AppLayout.behindBottomBar(context, AppLayout.pagePadding),
            scrollCacheExtent: QRefreshable.unboundedCacheExtent,
            addSemanticIndexes: false,
            children: <Widget>[
              QReadableWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    // **The same header as every other tab** (`NPH-UI-5`): the lockup and the
                    // account's initials, which open Settings. Home drew a gear here while
                    // Documents drew a bell and a person and Help drew nothing.
                    QScreenHeader(
                      key: const Key('home-header'),
                      onOpenProfile: onOpenSettings,
                      initials: initials,
                    ),
                    // Sentence case: the letter-spaced eyebrow belongs to Welcome alone (`NPH-UI-5`).
                    Text(
                      l10n.authEyebrow,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: theme.colorScheme.primary,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    // NTF-22: at 310% "afternoon," was wider than the page and broke.
                    QWordSafeText(
                      key: const Key('home-greeting'),
                      greeting(l10n, summary.firstName, now ?? DateTime.now()),
                      style: theme.textTheme.headlineLarge,
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      l10n.homeGreetingSubtitle,
                      style: theme.textTheme.bodyLarge?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),

                    if (onConfirmEmail != null) ...<Widget>[
                      _ConfirmEmailCard(onConfirm: onConfirmEmail!),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    // **A signing that is waiting comes first** (IEN-5): the client is
                    // usually standing next to the notary, and this is the thing they came
                    // to do. Nothing is drawn when there is none.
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

                    // **Only when the list is known to be empty** (`documentsUnknown`).
                    // Home used to say "Nothing here yet" from a field nothing ever filled;
                    // now it can still be asked before the list has been answered, and
                    // claiming emptiness then would be the same false sentence from a
                    // different cause.
                    if (summary.documents.isEmpty &&
                        !summary.documentsUnknown) ...<Widget>[
                      // **A different hero for an account with nothing in it**, as the
                      // reference draws it: the campaign card sells a service to someone
                      // who already knows what it is, and says nothing to someone who has
                      // never been through the flow. This one names all four steps.
                      _FirstNotarizationCard(onPressed: onStartRequest),
                      const SizedBox(height: AppSpacing.md),
                      if (onOpenMessages != null) ...<Widget>[
                        _MessagesEntry(
                          unread: unreadConversations,
                          onOpen: onOpenMessages!,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],
                      // FR-NAV-06 / FR-GEN-09 — never a blank area.
                      _EmptyActivity(key: const Key('home-recent-list')),
                      const SizedBox(height: AppSpacing.md),
                      const _Assurances(),
                    ] else ...<Widget>[
                      _PrimaryCard(
                        onPressed: onStartRequest,
                        onScanQr: onScanQr,
                      ),
                      const SizedBox(height: AppSpacing.md),
                      if (onOpenMessages != null) ...<Widget>[
                        _MessagesEntry(
                          unread: unreadConversations,
                          onOpen: onOpenMessages!,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],
                      // **Grouped by state, as the reference draws it.** One undifferentiated
                      // list made the user read every row to find the one still waiting on
                      // them; the two headings answer "what needs me" and "what is done"
                      // before a single title is read. A group with nothing in it is not
                      // drawn — an empty "Completed" heading is a claim about the account,
                      // not a layout.
                      for (final (
                            Key key,
                            String heading,
                            HomeDocumentStatus state,
                          )
                          in <(Key, String, HomeDocumentStatus)>[
                            (
                              const Key('home-recent-list'),
                              l10n.homeSectionInProgress,
                              HomeDocumentStatus.inProgress,
                            ),
                            (
                              const Key('home-completed-list'),
                              l10n.homeSectionCompleted,
                              HomeDocumentStatus.completed,
                            ),
                          ])
                        if (summary.documents.any(
                          (HomeDocument d) => d.status == state,
                        ))
                          _Section(
                            key: key,
                            heading: heading,
                            documents: summary.documents
                                .where((HomeDocument d) => d.status == state)
                                .toList(),
                            onSeeAll: onSeeAllDocuments,
                            onOpenDocument: onOpenDocument,
                          ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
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

/// One heading, its "View all", and the documents under it.
/// QChat's door on Home (QC-9, D-4): one tap from Home, with the unread count on it.
///
/// **Under the main card, in both Home layouts**, so it is on the first screen without
/// competing with the one primary action. The count is spoken with the title, in words
/// (SF-07), and a badge is drawn only for a count above zero.
class _MessagesEntry extends StatelessWidget {
  const _MessagesEntry({required this.unread, required this.onOpen});

  final int? unread;
  final QAction onOpen;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final int count = unread ?? 0;
    final String? badge = count > 0
        ? l10n.homeMessagesUnreadConversations(count)
        : null;
    return QCard(
      key: const Key('home-messages'),
      tone: count > 0 ? QCardTone.tinted : QCardTone.surface,
      onTap: onOpen,
      semanticLabel: QSemantics.spoken(<String>[
        l10n.msgTitle,
        ?badge,
        l10n.homeMessagesBody,
      ]),
      child: Row(
        children: <Widget>[
          ExcludeSemantics(
            child: Container(
              width: AppSizing.minTouchTarget,
              height: AppSizing.minTouchTarget,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: theme.colorScheme.primaryContainer,
                borderRadius: AppRadius.mdAll,
              ),
              child: Icon(
                Icons.chat_bubble_outline,
                color: theme.colorScheme.primary,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Wrap(
                  spacing: AppSpacing.xs,
                  runSpacing: AppSpacing.xxs,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: <Widget>[
                    QWordSafeText(
                      l10n.msgTitle,
                      style: theme.textTheme.titleMedium,
                    ),
                    if (badge != null)
                      QStatusBadge(
                        label: badge,
                        tone: QStatusTone.inProgress,
                        // Not the rotating arrows, which read as "loading".
                        icon: Icons.mark_chat_unread_outlined,
                        wordSafe: true,
                      ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xxs),
                QWordSafeText(
                  l10n.homeMessagesBody,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          ExcludeSemantics(
            child: Icon(
              Icons.chevron_right,
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    super.key,
    required this.heading,
    required this.documents,
    required this.onSeeAll,
    required this.onOpenDocument,
  });

  final String heading;
  final List<HomeDocument> documents;
  final QAction onSeeAll;
  final FutureOr<void> Function(HomeDocument document) onOpenDocument;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Row(
          children: <Widget>[
            Expanded(child: Text(heading, style: theme.textTheme.titleLarge)),
            QTapTarget(
              child: TextButton(
                onPressed: onSeeAll,
                child: Text(l10n.homeDocumentsSeeAll),
              ),
            ),
          ],
        ),
        for (final HomeDocument document in documents)
          Padding(
            padding: const EdgeInsets.only(
              bottom: AppSizing.minNeighbourSpacing,
            ),
            child: _DocumentRow(
              document: document,
              onTap: () => onOpenDocument(document),
            ),
          ),
        const SizedBox(height: AppSpacing.xs),
      ],
    );
  }
}

/// The one dominant action (FR-NAV-01, FR-GEN-01, SF-12).
///
/// **The campaign photograph is the card**, as the reference draws it: the supplied
/// `campaign-intro` image bled to the card's edges, the copy on the left over a scrim that
/// fades out before it reaches the subject, and the siargao script sitting on the sky.
///
/// **The scrim is not decoration.** Navy type on an unmodified photograph fails contrast
/// somewhere in every image; the left third is held at the page's own colour so the
/// heading, the body and the button are read against a known surface rather than against
/// whatever the sky happens to be that day.
class _PrimaryCard extends StatelessWidget {
  const _PrimaryCard({required this.onPressed, this.onScanQr});

  final VoidCallback onPressed;

  /// The scanner, when the shell has one to offer.
  final VoidCallback? onScanQr;

  /// The brand mark's diameter. Fixed, not scaled with text: it is decoration, and the
  /// copy beneath it is what has to survive 200% text on a 375 pt screen.
  static const double _markSize = 112;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color page = theme.colorScheme.surface;

    return SizedBox(
      // Full width, or the card shrink-wraps its copy column and the photograph with it.
      width: double.infinity,
      child: ClipRRect(
        key: const Key('home-hero'),
        borderRadius: AppRadius.cardAll,
        child: Stack(
          children: <Widget>[
            // **The graph paper the web's hero sits on, where a photograph used to be.**
            // The card was led by a stock portrait on a beach — the same frame the entry
            // screen used, cropped to its right half. notario.ph has no photographic hero
            // at all: it sets its mark on ruled paper, and so does this.
            const Positioned.fill(
              child: QBrandAtmosphere(child: SizedBox.expand()),
            ),
            // A soft wash from the paper at the top to the page behind the copy.
            Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: <Color>[page.withValues(alpha: 0), page, page],
                    stops: const <double>[0, 0.34, 1],
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  // **The picture sits above the copy** (Miguel, 2026-10-14). Beside it,
                  // the mark took ~40% of the width, so the paragraph wrapped to six
                  // lines and "Scan a QR code" to two inside its own button. Stacked,
                  // the copy and both buttons have the card's full width.
                  Center(
                    child: ExcludeSemantics(
                      child: QBrandOrbit(diameter: _markSize, compact: true),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      // **No eyebrow of its own.** This card used to open with "Same
                      // Nadine. A bigger tomorrow." — a campaign line about a photograph
                      // that is no longer here, above a title that already says what the
                      // card is for. The page's brand line sits three lines above it.
                      Text(
                        l10n.homePrimaryTitle,
                        style: theme.textTheme.headlineMedium,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.homePrimaryBody,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      QButton.primary(
                        key: const Key('home-primary-action'),
                        label: l10n.homePrimaryAction,
                        onPressed: onPressed,
                        icon: Icons.arrow_forward,
                        iconAlignment: IconAlignment.end,
                        fullWidth: true,
                        analyticsAction: 'start_request',
                      ),
                      // **Secondary, and below the primary.** Starting a request is still
                      // the one thing this card is for; scanning is how a user who was
                      // handed a QR gets to the same place without typing a notary's name.
                      if (onScanQr case final QAction scan) ...<Widget>[
                        const SizedBox(height: AppSpacing.sm),
                        QButton.secondary(
                          key: const Key('home-scan-action'),
                          label: l10n.homeScanAction,
                          icon: Icons.qr_code_scanner_outlined,
                          fullWidth: true,
                          onPressed: scan,
                          analyticsAction: 'scan_qr',
                        ),
                      ],
                    ],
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

/// One document, with its status in words (FR-NAV-01).
class _DocumentRow extends StatelessWidget {
  const _DocumentRow({required this.document, required this.onTap});

  final HomeDocument document;
  final QAction onTap;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    // DOC-2's word for it when Home knows it — see `HomeDocument.labelOf`.
    final String status = document.labelOf(l10n);
    final String? detail = document.detailOf(l10n);

    final ThemeData theme = Theme.of(context);

    // One node: name, state, and what is happening. Three fragments read separately is
    // how a screen-reader user loses track of which document they are on. The card owns
    // the label rather than an enclosing `Semantics`, because the card *is* the control.
    return QCard(
      onTap: onTap,
      semanticLabel: QSemantics.spoken(<String>[
        document.title,
        status,
        ?detail,
      ]),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          SizedBox.square(
            dimension: MediaQuery.textScalerOf(
              context,
            ).scale(AppSizing.minTouchTarget),
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: theme.colorScheme.primaryContainer,
                borderRadius: AppRadius.controlAll,
              ),
              child: const Center(
                // `Icons.description_outlined` is a file. Every document in this app
                // has been signed and sealed by a notary, which is the product
                // (`WN-136`).
                child: QIcon(QIcons.signedDocument, size: AppSizing.iconMd),
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                QWordSafeText(
                  document.title,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: theme.colorScheme.secondary,
                  ),
                ),
                if (detail != null)
                  QWordSafeText(
                    detail,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                const SizedBox(height: AppSpacing.xxs),
                // **Wrapped, not a fixed row.** At 200% the badge and the chevron
                // together are wider than the row, and SF-03 asks for reflow.
                QStatusBadge(
                  label: status,
                  tone: document.tone,
                  icon: document.badgeIcon,
                  wordSafe: true,
                ),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.xs),
          Icon(
            Icons.chevron_right,
            size: AppSizing.iconSm,
            color: theme.colorScheme.primary,
          ),
        ],
      ),
    );
  }
}

/// The filled card an account with no activity gets instead of the campaign hero.
///
/// **Filled, not tinted.** It is the only thing on the screen that can be acted on, and
/// the whole card is the target rather than a button inside it — the arrow is the
/// reference's affordance, not a second control.
class _FirstNotarizationCard extends StatelessWidget {
  const _FirstNotarizationCard({required this.onPressed});

  /// **A [QAction], guarded like a button.** The whole card is the control here rather
  /// than a `QButton` inside it, so it did not inherit [QSingleTap] — and three fast taps
  /// started three requests. This card is what an account with nothing in it taps first,
  /// which is exactly the user least likely to believe the first tap worked.
  final QAction onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color on = theme.colorScheme.onPrimary;

    return QSingleTap(
      action: onPressed,
      builder: (BuildContext context, VoidCallback? activate) => Semantics(
        button: true,
        label: '${l10n.homeFirstTitle} ${l10n.homeFirstBody}',
        excludeSemantics: true,
        // The guarded activation, not the raw action: a screen-reader double-activation
        // must be refused on the same terms as a double-tap.
        onTap: activate,
        child: Material(
          color: theme.colorScheme.primary,
          borderRadius: AppRadius.cardAll,
          child: InkWell(
            key: const Key('home-primary-action'),
            onTap: activate,
            borderRadius: AppRadius.cardAll,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QIcon(QIcons.documents, size: AppSizing.iconLg, color: on),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        Text(
                          l10n.homeFirstTitle,
                          style: theme.textTheme.titleMedium?.copyWith(
                            color: on,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xxs),
                        QWordSafeText(
                          l10n.homeFirstBody,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: on,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  SizedBox.square(
                    dimension: MediaQuery.textScalerOf(
                      context,
                    ).scale(AppSizing.minTouchTarget),
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: on,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        Icons.arrow_forward,
                        size: AppSizing.iconMd,
                        color: theme.colorScheme.primary,
                      ),
                    ),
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

/// What the account has so far, which is nothing, said without blaming anyone for it.
class _EmptyActivity extends StatelessWidget {
  const _EmptyActivity({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      container: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          const Center(
            child: QIllustration(
              QIllustrations.documentUpload,
              height: AppSizing.illustrationMd,
              semantics: QImageSemantics.decorative(),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            l10n.homeEmptyDocumentsTitle,
            textAlign: TextAlign.center,
            style: theme.textTheme.titleLarge,
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            l10n.homeEmptyDocumentsBody,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

/// The two reassurances the reference sets beneath the empty state.
class _Assurances extends StatelessWidget {
  const _Assurances();

  /// Above this the pair stacks instead of sharing a row.
  ///
  /// Two columns of a phone's width are four words a line at 100%; at 150% they are two,
  /// and SF-03 asks for reflow rather than a pair of ever-narrower ribbons.
  static const double _stackScale = 1.3;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(1) >= _stackScale;

    final List<Widget> items = <Widget>[
      _Assurance(
        icon: QIcons.shieldCheck,
        title: l10n.homeAssuranceSafeTitle,
        detail: l10n.homeAssuranceSafeDetail,
      ),
      _Assurance(
        icon: QIcons.clock,
        title: l10n.homeAssuranceFastTitle,
        detail: l10n.homeAssuranceFastDetail,
      ),
    ];

    if (stacked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          items.first,
          const SizedBox(height: AppSpacing.md),
          items.last,
        ],
      );
    }
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Expanded(child: items.first),
          const VerticalDivider(width: AppSpacing.md),
          Expanded(child: items.last),
        ],
      ),
    );
  }
}

class _Assurance extends StatelessWidget {
  const _Assurance({
    required this.icon,
    required this.title,
    required this.detail,
  });

  final String icon;
  final String title;
  final String detail;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      label: '$title. $detail',
      excludeSemantics: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          SizedBox.square(
            dimension: MediaQuery.textScalerOf(
              context,
            ).scale(AppSizing.minTouchTarget),
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: theme.colorScheme.primaryContainer,
                shape: BoxShape.circle,
              ),
              child: Center(child: QIcon(icon, size: AppSizing.iconMd)),
            ),
          ),
          const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  title,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: theme.colorScheme.secondary,
                  ),
                ),
                Text(
                  detail,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
