import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notary's price, and the two ways out of it (WIR-14, FR-REQ-06, FR-REQ-07).
///
/// **This is the screen that precedes payment**, so this is where FR-REQ-05's rule bites:
/// no full breakdown, no accept. The review step cannot enforce it — a quote does not
/// exist until the notary sends one, which cannot happen before the appointment is created
/// (`WN-078`).
class BookingQuoteScreen extends StatelessWidget {
  const BookingQuoteScreen({
    super.key,
    required this.quote,
    required this.onAccept,
    required this.onCancel,
    required this.onBack,
    this.isBusy = false,
    this.isAccepted = false,
  });

  /// Null while the notary has not quoted. Not an error — see [l10n.reqQuoteWaiting].
  final BookingQuote? quote;

  final VoidCallback onAccept;
  final VoidCallback onCancel;
  final VoidCallback onBack;
  final bool isBusy;
  final bool isAccepted;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final BookingQuote? value = quote;

    return QAnalyticsStep(
      flow: 'request',
      step: 'quote',
      index: 1,
      count: 1,
      child: QFormLayout(
        primaryAction: QButton.primary(
          label: l10n.reqQuoteAccept,
          // **Accepting is its own action.** FR-REQ-06 requires the breakdown in full
          // before any payment step, and a price whose parts do not add up has not been
          // shown in full — so it cannot be accepted, only queried.
          onPressed:
              value == null || isBusy || isAccepted || !value.isItemisable
              ? null
              : onAccept,
          disabledReason: value == null
              ? l10n.reqQuoteWaiting
              : (!value.isItemisable ? l10n.reqReviewFeeUnavailable : null),
          analyticsAction: 'request_quote_accepted',
        ),
        secondaryAction: QButton.tertiary(
          label: l10n.reqQuoteCancel,
          onPressed: isBusy ? null : onCancel,
          analyticsAction: 'request_cancel_started',
        ),
        children: <Widget>[
          QBackControl(label: l10n.commonBack, onPressed: onBack),
          const SizedBox(height: AppSpacing.xs),
          Semantics(
            header: true,
            child: Text(
              l10n.reqQuoteTitle,
              style: theme.textTheme.headlineMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          if (value == null)
            QCard(
              tone: QCardTone.tinted,
              child: Text(
                l10n.reqQuoteWaiting,
                style: theme.textTheme.bodyLarge,
              ),
            )
          else ...<Widget>[
            if (value.breakdown case final breakdown?)
              RequestFeeCard(fee: breakdown),
            if (isAccepted) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Semantics(
                liveRegion: true,
                child: QCard(
                  tone: QCardTone.tinted,
                  child: Text(
                    l10n.reqQuoteAccepted,
                    style: theme.textTheme.bodyLarge,
                  ),
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }

  /// What cancelling costs, in one sentence per consequence (SF-24).
  ///
  /// Built here rather than in the dialog so it can be asserted without pumping a screen,
  /// and so "free" is never assumed — the caller must have a [CancelPreview] to say
  /// anything at all.
  static String consequenceOf(AppL10n l10n, CancelPreview preview) {
    final List<String> lines = <String>[];
    if (preview.isFree) {
      lines.add(l10n.reqCancelFree);
    } else {
      // The fee is deferred to the next quote, so the sentence says *when* as well as how
      // much. "You will be charged ₱75" would be wrong about the part the user plans
      // around.
      final int amount = preview.deferFeeToNextQuotePhp > 0
          ? preview.deferFeeToNextQuotePhp
          : preview.cancellationFeePhp;
      lines.add(l10n.reqCancelFee(PhFormats.currency(amount)));
    }
    if (preview.creditToTokenPhp > 0) {
      lines.add(
        l10n.reqCancelCredit(PhFormats.currency(preview.creditToTokenPhp)),
      );
    }
    return lines.join('\n\n');
  }
}

/// The confirmation after `POST /appointments` (WIR-14, FR-REQ-02).
class RequestSentScreen extends StatelessWidget {
  const RequestSentScreen({
    super.key,
    required this.request,
    required this.onDone,
  });

  final SubmittedRequest request;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'request',
      step: 'sent',
      index: 1,
      count: 1,
      child: QFormLayout(
        primaryAction: QButton.primary(
          label: l10n.commonContinue,
          onPressed: onDone,
          analyticsAction: 'request_sent_acknowledged',
        ),
        children: <Widget>[
          QBackControl(label: l10n.commonBack, onPressed: onDone),
          const SizedBox(height: AppSpacing.xs),
          Semantics(
            header: true,
            child: Text(
              l10n.reqSentTitle,
              style: theme.textTheme.headlineMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          // Plain text, not `SelectableText`. Selectable text registers a long-press tap
          // target the height of one line, which is 25 logical pixels — below DES-20's 48,
          // and the a11y check catches it. A copy affordance would need a real 48-pixel
          // control; the reference is short enough to read aloud meanwhile.
          Text(
            l10n.reqSentReference(request.displayReference),
            style: theme.textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(l10n.reqSentBody, style: theme.textTheme.bodyLarge),
          if (request.wasAlreadyCreated) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            QCard(
              tone: QCardTone.tinted,
              child: Text(
                l10n.reqSentAlready,
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
