import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/request/domain/marketplace_offer.dart';
import 'package:mobile/features/request/presentation/screens/offers_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

part 'offers_route.g.dart';

/// The standing offers on one open-pool request.
///
/// **Read from the request, like [reviewQuote] beside it.** Offers ride on
/// `DocumentReviewRequestSchema`, so there is no separate endpoint and no second failure to
/// handle; the two providers differ only in which field of the same payload they take.
@riverpod
Future<MarketplaceOfferBoard> reviewOffers(Ref ref, String requestId) async {
  return ref.read(requestClientProvider).reviewOffers(requestId);
}

/// Wires [OffersScreen] to the server (the open-pool half of FR-REQ-06).
class OffersRoute extends ConsumerStatefulWidget {
  const OffersRoute({
    super.key,
    required this.requestId,
    required this.onBack,
    required this.onChosen,
  });

  final String requestId;
  final VoidCallback onBack;

  /// Where to go once an offer has been assigned — the ordinary quote screen, which can
  /// now answer for this request because the server has materialised the quote.
  final void Function(String requestId) onChosen;

  @override
  ConsumerState<OffersRoute> createState() => _OffersRouteState();
}

class _OffersRouteState extends ConsumerState<OffersRoute> {
  /// The offer being assigned, or null when nothing is in flight.
  String? _choosing;

  /// A refusal, already in the user's words.
  String? _error;

  @override
  Widget build(BuildContext context) {
    final AsyncValue<MarketplaceOfferBoard> board = ref.watch(
      reviewOffersProvider(widget.requestId),
    );

    return board.when(
      loading: () => Scaffold(body: QLoadingView.standard(context)),
      error: (Object error, StackTrace _) => Scaffold(
        body: QErrorView(
          failure: FailureMapper.map(error),
          onRetry: () => ref.invalidate(reviewOffersProvider(widget.requestId)),
          // SF-26 — an offers list that fails offline resolves to `alternative`, which
          // asserts without both of these.
          alternativeLabel: context.l10n.commonBack,
          onAlternative: widget.onBack,
        ),
      ),
      data: (MarketplaceOfferBoard value) => Scaffold(
        body: OffersScreen(
          board: value,
          choosingOfferId: _choosing,
          errorMessage: _error,
          onRefresh: () async {
            // The pool is a race with other clients, so a refresh is the one action that
            // always makes sense here — and it clears a stale refusal with it.
            if (mounted) setState(() => _error = null);
            ref.invalidate(reviewOffersProvider(widget.requestId));
            await ref.read(reviewOffersProvider(widget.requestId).future);
          },
          // Returned, not `unawaited`: choosing assigns the notary. `isChoosing` disables
          // the control, but only from the next frame — the guard covers this one.
          onChoose: (MarketplaceOffer offer) => _choose(offer),
          onBack: widget.onBack,
        ),
      ),
    );
  }

  /// Assigns one notary and hands the user to the quote.
  ///
  /// **A refusal is not a crash.** The likeliest failure is a race — the notary withdrew
  /// the offer, or another device took it — and the screen says so and stays put rather
  /// than throwing the user back to the list with nothing explained.
  Future<void> _choose(MarketplaceOffer offer) async {
    if (_choosing != null) return;
    final AppL10n l10n = context.l10n;
    setState(() {
      _choosing = offer.id;
      _error = null;
    });
    try {
      await ref
          .read(requestClientProvider)
          .selectOffer(widget.requestId, offer.id);
      if (!mounted) return;
      // The request has left the pool, so anything still holding this board is stale.
      ref.invalidate(reviewOffersProvider(widget.requestId));
      ref.invalidate(reviewQuoteProvider(widget.requestId));
      widget.onChosen(widget.requestId);
    } on Object {
      if (!mounted) return;
      setState(() => _error = l10n.reqOffersChooseFailed);
    } finally {
      if (mounted) setState(() => _choosing = null);
    }
  }
}
