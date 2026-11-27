import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/marketplace_offer.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The open-pool offers, and the one tap that ends the bidding.
///
/// **Why this screen exists at all.** A request created in the app never names a notary, so
/// it goes to the open pool and every quote against it arrives as an *offer*. The phone read
/// the request's status and nothing else, so a request with three standing offers said
/// "Waiting for notary" and offered Rename and Withdraw — it invited the user to withdraw a
/// request that had just been priced three times.
///
/// **It hands off rather than growing.** Choosing an offer calls `select-offer`, which
/// assigns the ENP and materialises the quote server-side; the request then reads
/// `quote_sent` and `BookingQuoteScreen` takes over with nothing changed. So nothing about
/// accepting, declining or paying is duplicated here.
class OffersScreen extends StatelessWidget {
  const OffersScreen({
    super.key,
    required this.board,
    required this.onChoose,
    required this.onBack,
    this.onRefresh,
    this.choosingOfferId,
    this.errorMessage,
  });

  final MarketplaceOfferBoard board;

  /// Called with the offer the user picked.
  final void Function(MarketplaceOffer offer) onChoose;

  final VoidCallback onBack;

  final Future<void> Function()? onRefresh;

  /// The offer currently being sent to the server, or null when nothing is in flight.
  ///
  /// **One at a time, and named rather than a bare bool**, so the card being chosen can show
  /// the work while its neighbours say why they are unavailable. Two assignments racing is
  /// the one thing this screen must not allow.
  final String? choosingOfferId;

  /// A refused selection, already in the user's words.
  final String? errorMessage;

  bool get _isChoosing => choosingOfferId != null;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final List<MarketplaceOffer> offers = board.choosable;

    return QAnalyticsStep(
      flow: 'request',
      step: 'offers',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: QRefreshable(
            onRefresh: onRefresh ?? () async {},
            // A `ListView`, never a `SingleChildScrollView` — see `QRefreshable`'s doc
            // comment for why (`WN-183` follow-up, the iOS refresh-jitter fix).
            child: ListView(
              // Always scrollable, or a short list cannot be pulled to refresh — and this
              // screen's content is a race with other clients, so refreshing matters.
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.pagePadding,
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
                      QBackControl(label: l10n.commonBack, onPressed: onBack),
                      const SizedBox(height: AppSpacing.md),

                      Semantics(
                        header: true,
                        child: Text(
                          l10n.reqOffersTitle,
                          style: theme.textTheme.headlineMedium,
                        ),
                      ),

                      if (offers.isNotEmpty) ...<Widget>[
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          l10n.reqOffersSubtitle(offers.length),
                          style: theme.textTheme.bodyLarge?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],

                      // The refusal goes above the cards, because it is about the list the
                      // user is looking at and they should read it before tapping again.
                      if (errorMessage case final String message) ...<Widget>[
                        const SizedBox(height: AppSpacing.md),
                        QCard(
                          tone: QCardTone.tinted,
                          child: Text(
                            message,
                            style: theme.textTheme.bodyMedium,
                          ),
                        ),
                      ],

                      const SizedBox(height: AppSpacing.md),

                      if (offers.isEmpty)
                        _Empty()
                      else
                        for (final MarketplaceOffer offer
                            in offers) ...<Widget>[
                          _OfferCard(
                            offer: offer,
                            isChoosing: offer.id == choosingOfferId,
                            // SF-08 — every other card says why it cannot be used while one
                            // assignment is in flight, rather than failing on a second tap.
                            disabledReason:
                                _isChoosing && offer.id != choosingOfferId
                                ? l10n.reqOffersChoosing
                                : null,
                            onChoose: () => onChoose(offer),
                          ),
                          const SizedBox(height: AppSpacing.sm),
                        ],

                      // The deadline last: it qualifies the whole list, and a user who has
                      // already chosen never needs it.
                      if (board.closesAt
                          case final DateTime closes) ...<Widget>[
                        const SizedBox(height: AppSpacing.sm),
                        Text(
                          l10n.reqOffersClosesAt(PhFormats.date(closes)),
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Every offer was withdrawn, or the last one was taken while this screen was open.
class _Empty extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(l10n.reqOffersEmptyTitle, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          Text(
            l10n.reqOffersEmptyBody,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

class _OfferCard extends StatelessWidget {
  const _OfferCard({
    required this.offer,
    required this.onChoose,
    required this.isChoosing,
    this.disabledReason,
  });

  final MarketplaceOffer offer;
  final VoidCallback onChoose;
  final bool isChoosing;
  final String? disabledReason;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String price = PhFormats.currency(offer.totalPhp);

    // One node for the whole card. A notary's name, their price and their times read as
    // three unrelated fragments otherwise, and the price is the one number being compared.
    final String announcement = QSemantics.spoken(<String>[
      offer.enpName,
      price,
      for (final DateTime slot in offer.proposedSlots)
        '${PhFormats.date(slot)} ${PhFormats.time(slot)}',
      if (offer.proposedSlots.isEmpty) l10n.reqOffersTimeToBeConfirmed,
      ?offer.notes,
    ]);

    return QCard(
      semanticLabel: announcement,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Expanded(
                child: Text(offer.enpName, style: theme.textTheme.titleMedium),
              ),
              const SizedBox(width: AppSpacing.sm),
              Text(price, style: theme.textTheme.titleMedium),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),

          if (offer.proposedSlots.isEmpty)
            Text(
              l10n.reqOffersTimeToBeConfirmed,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            )
          else
            for (final DateTime slot in offer.proposedSlots)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
                child: Text(
                  <String>[
                    '${PhFormats.date(slot)} · ${PhFormats.time(slot)}',
                    if (offer.durationMinutes case final int minutes)
                      l10n.reqOffersDuration(minutes),
                  ].join(' · '),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ),

          if (offer.notes case final String notes) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(notes, style: theme.textTheme.bodyMedium),
          ],

          const SizedBox(height: AppSpacing.sm),
          QButton.secondary(
            label: l10n.reqOffersChoose,
            // Null while anything is in flight, so a second assignment cannot start.
            onPressed: isChoosing || disabledReason != null ? null : onChoose,
            disabledReason: isChoosing
                ? l10n.reqOffersChoosing
                : disabledReason,
            // SF-30 — a busy control announces what it is doing, and the assertion in
            // QButton refuses one that does not.
            isLoading: isChoosing,
            loadingLabel: l10n.reqOffersChoosing,
            analyticsAction: 'choose_offer',
          ),
        ],
      ),
    );
  }
}
