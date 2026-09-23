import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/shared/widgets/widgets.dart';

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
    required this.onStartNotarization,
    required this.onSeeAllDocuments,
    required this.onOpenDocument,
    required this.onGetHelp,
    required this.onOpenSettings,
    this.onRefresh,
    this.now,
  });

  final HomeSummary summary;

  /// The one primary action. Gated by FR-NAV-05 for a browse-only user — the caller
  /// decides, because the explanation and the resume belong to the shell, not here.
  final VoidCallback onStartNotarization;

  final VoidCallback onSeeAllDocuments;
  final void Function(HomeDocument document) onOpenDocument;
  final VoidCallback onGetHelp;

  /// SET-1 (FR-SET-01). The header control, because Annex A-2's binding nav bar has no
  /// Profile tab for Settings to live in — see `WN-059`.
  final VoidCallback onOpenSettings;

  /// Fetches the dashboard again (`WN-183`).
  final Future<void> Function()? onRefresh;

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
          // A `ListView`, never a `SingleChildScrollView` — see `QRefreshable`'s doc
          // comment for why (`WN-183` follow-up, the iOS refresh-jitter fix).
          child: ListView(
            // Always scrollable, or a short dashboard cannot be pulled.
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.lg,
              AppSpacing.md,
              AppSpacing.lg,
              AppSpacing.xl,
            ),
            // See `QRefreshable.unboundedCacheExtent` — without it a control below the
            // fold can drop out of the semantics tree (SF-03).
            scrollCacheExtent: QRefreshable.unboundedCacheExtent,
            // One opaque page child, not an itemised list — see `QRefreshable`'s doc
            // comment for what leaving indexing on does to the semantics tree.
            addSemanticIndexes: false,
            children: <Widget>[
              QReadableWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    // SET-1's entry point. **Here, not in a fifth tab.** Annex A-2's four-tab
                    // bar is binding under DES-01 and has no Profile destination; the proposed
                    // settings design shows a different bar entirely, which is a change to a
                    // binding annex and the Client's to make (`WN-059`). A header control is
                    // the least invasive place that reaches Settings from the app's home.
                    Row(
                      children: <Widget>[
                        const Expanded(
                          child: QBrandLockup(
                            height: 28,
                            // DES-11: the lockup names the product, so it is not decorative.
                            semantics: QImageSemantics.informative(
                              'Quanby Legal',
                            ),
                          ),
                        ),
                        QTapTarget(
                          child: IconButton(
                            onPressed: onOpenSettings,
                            icon: const Icon(Icons.settings_outlined),
                            tooltip: l10n.setTitle,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.lg),

                    // Greeting and its subtitle read as one sentence — two nodes would make a
                    // screen reader pause between "Good morning, Maria" and being told why.
                    Semantics(
                      header: true,
                      label:
                          '${greeting(l10n, summary.firstName, now ?? DateTime.now())} '
                          '${l10n.homeGreetingSubtitle}',
                      excludeSemantics: true,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            greeting(
                              l10n,
                              summary.firstName,
                              now ?? DateTime.now(),
                            ),
                            style: theme.textTheme.headlineSmall,
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            l10n.homeGreetingSubtitle,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.lg),

                    _PrimaryCard(onPressed: onStartNotarization),
                    const SizedBox(height: AppSpacing.xl),

                    Row(
                      children: <Widget>[
                        Expanded(
                          child: Text(
                            l10n.homeDocumentsTitle,
                            style: theme.textTheme.titleLarge,
                          ),
                        ),
                        // Offered whenever the list is not known to be empty — including
                        // while it is still unknown, which is exactly when a user who has
                        // documents needs a way through to them.
                        if (summary.documents.isNotEmpty ||
                            summary.documentsUnknown)
                          QTapTarget(
                            child: TextButton(
                              onPressed: onSeeAllDocuments,
                              child: Text(l10n.homeDocumentsSeeAll),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),

                    // FR-DOC-09 / NFR-OFF-04 — above the rows it qualifies, so it is read
                    // before them rather than after (the same placement DOC-2 uses).
                    //
                    // **Only where there are rows to qualify.** With no rows the honest
                    // states are already drawn: the empty card when the list is known to be
                    // empty, and "See all" while it is unknown. A "last updated" line over an
                    // absence would date a list the user cannot see.
                    if (summary.documentsStale &&
                        summary.documents.isNotEmpty) ...<Widget>[
                      QStaleNotice(
                        retrievedAt: summary.documentsRetrievedAt,
                        now: now ?? DateTime.now(),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                    ],

                    // **Only when the list is known to be empty** (`documentsUnknown`).
                    // Home used to say "Nothing here yet" from a field nothing ever filled;
                    // now it can still be asked before the list has been answered, and
                    // claiming emptiness then would be the same false sentence from a
                    // different cause.
                    if (summary.documents.isEmpty && !summary.documentsUnknown)
                      // FR-NAV-06 / FR-GEN-09 — never a blank area. Qee names the first action
                      // rather than the absence.
                      QGuidanceSlot(
                        title: l10n.homeEmptyDocumentsTitle,
                        message: l10n.homeEmptyDocumentsBody,
                        tone: QCardTone.tinted,
                        // **One Qee per screen.** The hero card above already carries him
                        // waving beside the dominant action, and a second mascot two hundred
                        // pixels below it reads as decoration rather than guidance — the
                        // brand moment is diluted by being made twice.
                        //
                        // The illustration says the thing this card is actually for: a
                        // document with an add badge, for a list with nothing in it. It is
                        // also what the Documents tab shows for the same state, so the two
                        // agree instead of describing one situation two ways.
                        //
                        // (`QeePose.neutral` held this slot briefly after it was delivered.
                        // That was the wrong read — the pose was missing, so anything was an
                        // improvement; with it present the duplication is the visible problem.)
                        mascot: const QIllustration(
                          QIllustrations.addDocument,
                          height: AppSizing.illustrationSm,
                          semantics: QImageSemantics.decorative(),
                        ),
                      )
                    else
                      for (final HomeDocument document in summary.documents)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                          child: _DocumentRow(
                            document: document,
                            onTap: () => onOpenDocument(document),
                          ),
                        ),

                    const SizedBox(height: AppSpacing.md),
                    QOptionTile(
                      title: l10n.homeHelpTitle,
                      description: l10n.homeHelpSubtitle,
                      icon: Icons.support_agent_outlined,
                      semanticLabel:
                          '${l10n.homeHelpTitle}. ${l10n.homeHelpSubtitle}',
                      onTap: onGetHelp,
                    ),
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

/// The one dominant action (FR-NAV-01, FR-GEN-01, SF-12).
class _PrimaryCard extends StatelessWidget {
  const _PrimaryCard({required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      tone: QCardTone.hero,
      // The whole card is the target, not just the label. Annex A-2 draws it as one
      // block, and a card whose only live area is a line of text is a card people tap
      // and nothing happens.
      onTap: onPressed,
      semanticLabel: '${l10n.homePrimaryTitle} ${l10n.homePrimaryAction}',
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // **No colour here** (`WN-135`). `QCard`'s hero tone already wraps its
                // children in a `DefaultTextStyle` of white, "because its background is
                // fixed by the gradient rather than by the theme" — and this overrode it
                // with `onPrimary`, which is *dark* in the dark scheme. The result was
                // near-black copy on a dark purple gradient: the one dominant action on
                // the home screen, unreadable, in the theme half the users pick.
                Text(
                  l10n.homePrimaryTitle,
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w600,
                    color: QCard.heroForeground,
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                // **The action, drawn as one** (FR-NAV-01, SF-12).
                //
                // This was a line of `titleMedium` in the same white as the title beside a
                // white icon — the one dominant action on the home screen rendered as a
                // second line of copy. The whole card has always been the tap target, so
                // it *worked*; nothing about it said so, which is a different failure and
                // the one a user reported.
                //
                // Inverting the hero gradient — solid white behind royal-purple copy — is
                // the strongest contrast this surface can carry, and `royalPurple on white`
                // is already an SF-06 registered pairing at `normalText`, so no new
                // evidence is needed for it.
                //
                // **Not a `QButton`.** The card is already one target with one semantic
                // label; a real button inside it would be a second focus stop announcing
                // the same thing twice, and SF-30 names "button, button" as the noise to
                // avoid. This is the affordance without the duplicate control.
                DecoratedBox(
                  decoration: const BoxDecoration(
                    color: QCard.heroForeground,
                    borderRadius: AppRadius.pillAll,
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpacing.md,
                      vertical: AppSpacing.xs,
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        Flexible(
                          child: Text(
                            l10n.homePrimaryAction,
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.w600,
                              color: QCard.heroAccent,
                            ),
                          ),
                        ),
                        const SizedBox(width: AppSpacing.xs),
                        // Keeps the product's own mark rather than swapping in a generic
                        // arrow: the pill shape already carries "this is an action", and
                        // the seal is what says *which* action (`WN-136`).
                        const QIcon(
                          QIcons.notarialSeal,
                          size: AppSizing.iconMd,
                          color: QCard.heroAccent,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          const QMascotSlot(
            pose: QeePose.waving,
            height: 96,
            semantics: QImageSemantics.decorative(),
          ),
        ],
      ),
    );
  }
}

/// One document, with its status in words (FR-NAV-01).
class _DocumentRow extends StatelessWidget {
  const _DocumentRow({required this.document, required this.onTap});

  final HomeDocument document;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final String status = document.status.labelOf(l10n);
    final String? detail = document.detailOf(l10n);

    return QOptionTile(
      title: document.title,
      description: detail == null ? status : '$status\n$detail',
      // `Icons.description_outlined` is a file. Every document in this app has been
      // signed and sealed by a notary, which is the product (`WN-136`).
      leadingIcon: const QIcon(QIcons.signedDocument),
      // One node: name, state, and what is happening. Three fragments read separately is
      // how a screen-reader user loses track of which document they are on.
      semanticLabel: <String>[document.title, status, ?detail].join('. '),
      trailing: QStatusBadge(label: status, tone: document.status.tone),
      onTap: onTap,
    );
  }
}
