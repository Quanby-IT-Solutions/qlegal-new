import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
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
          child: SingleChildScrollView(
            // Always scrollable, or a short dashboard cannot be pulled.
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(
              AppLayout.pageGutter,
              AppSpacing.md,
              AppLayout.pageGutter,
              AppSpacing.xl,
            ),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      QBrandLockup(
                        height: AppSizing.iconLg,
                        semantics: QImageSemantics.informative(l10n.appTitle),
                        variant: BrandLockupVariant.markOnly,
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Text(
                          greeting(
                            l10n,
                            summary.firstName,
                            now ?? DateTime.now(),
                          ),
                          style: theme.textTheme.titleMedium,
                        ),
                      ),
                      QTapTarget(
                        child: IconButton(
                          onPressed: onOpenSettings,
                          icon: const QIcon(QIcons.settings),
                          tooltip: l10n.setTitle,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _PrimaryCard(onPressed: onStartNotarization),
                  const SizedBox(height: AppSpacing.xl),

                  Row(
                    key: const Key('home-recent-list'),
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

                  // **Only when the list is known to be empty** (`documentsUnknown`).
                  // Home used to say "Nothing here yet" from a field nothing ever filled;
                  // now it can still be asked before the list has been answered, and
                  // claiming emptiness then would be the same false sentence from a
                  // different cause.
                  if (summary.documents.isEmpty && !summary.documentsUnknown)
                    // FR-NAV-06 / FR-GEN-09 — never a blank area.
                    QGuidanceSlot(
                      title: l10n.homeEmptyDocumentsTitle,
                      message: l10n.homeEmptyDocumentsBody,
                      tone: QCardTone.tinted,
                      // The illustration says the thing this card is actually for: a
                      // document with an add badge, for a list with nothing in it. It is
                      // also what the Documents tab shows for the same state, so the two
                      // agree instead of describing one situation two ways.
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
                    leadingIcon: const QIcon(QIcons.support),
                    semanticLabel:
                        '${l10n.homeHelpTitle}. ${l10n.homeHelpSubtitle}',
                    onTap: onGetHelp,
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

/// The one dominant action (FR-NAV-01, FR-GEN-01, SF-12).
class _PrimaryCard extends StatelessWidget {
  const _PrimaryCard({required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        QCampaignStrip(
          key: const Key('home-campaign-strip'),
          label: l10n.campaignFromSiargao,
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(l10n.homePrimaryTitle, style: theme.textTheme.titleMedium),
        const SizedBox(height: AppSpacing.xs),
        QButton.primary(
          key: const Key('home-primary-action'),
          label: l10n.homePrimaryAction,
          onPressed: onPressed,
          icon: Icons.arrow_forward,
          analyticsAction: 'start_notarization',
        ),
      ],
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
      onTap: onTap,
      compact: true,
    );
  }
}
