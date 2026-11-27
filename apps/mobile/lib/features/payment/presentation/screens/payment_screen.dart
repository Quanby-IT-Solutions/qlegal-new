import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The hand-off, and the five outcomes (REQ-2, FR-REQ-06..09).
///
/// **One screen, five states.** The criterion asks for "a distinct approved screen" per
/// outcome, and they are distinct — different heading, body, actions and semantics. They
/// share a host for the same reason REQ-1's steps do: the analytics step, the amount and
/// the way onward are properties of *being* a payment screen, and a state cannot forget
/// them.
class PaymentScreen extends StatelessWidget {
  const PaymentScreen({
    super.key,
    required this.amountPhp,
    required this.onBack,
    this.attempt,
    this.isAvailable = true,
    this.isSubmitting = false,
    this.canSubmit = true,
    this.policy,
    this.hasAcknowledgedPolicy = false,
    this.onAcknowledgePolicy,
    this.onHandOff,
    this.onRetry,
    this.onCheckAgain,
    this.onViewReceipt,
    this.onGetHelp,
  });

  final int amountPhp;
  final VoidCallback onBack;

  /// `null` before the user has been handed off — the state that shows the warning and the
  /// policy (FR-REQ-06, FR-REQ-09).
  final PaymentAttempt? attempt;

  /// Whether the gateway is configured at all (INT-06).
  final bool isAvailable;

  final bool isSubmitting;

  /// False once a payment has succeeded, so the control cannot be tapped twice
  /// (FR-REQ-07).
  final bool canSubmit;

  /// The cancellation and reschedule terms. Client-owned; omitted rather than invented.
  final String? policy;

  final bool hasAcknowledgedPolicy;
  final ValueChanged<bool>? onAcknowledgePolicy;

  final VoidCallback? onHandOff;
  final VoidCallback? onRetry;
  final VoidCallback? onCheckAgain;
  final VoidCallback? onViewReceipt;
  final VoidCallback? onGetHelp;

  /// The analytics step name — one per outcome, so OBJ-03 can tell them apart.
  String get _stepName => switch (attempt?.outcome) {
    null => 'payment_handoff',
    PaymentOutcome.succeeded => 'payment_succeeded',
    PaymentOutcome.failed => 'payment_failed',
    PaymentOutcome.cancelled => 'payment_cancelled',
    PaymentOutcome.timedOut => 'payment_timed_out',
    PaymentOutcome.pending => 'payment_pending',
  };

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'payment',
      step: _stepName,
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppLayout.pageGutter,
                ),
                child: Row(
                  children: <Widget>[
                    QBackControl(
                      label: l10n.commonBack,
                      onPressed: onBack,
                      showLabel: false,
                    ),
                    // Centred on the page rather than on what is left of it, so the back
                    // control's width is held again on the far side.
                    Expanded(
                      child: Center(
                        child: QBrandLockup(
                          height: AppSizing.brandLockupHeight,
                          semantics: QImageSemantics.informative(l10n.appTitle),
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSizing.minTouchTarget),
                  ],
                ),
              ),
              Expanded(
                child: !isAvailable
                    ? _unavailable(context, l10n)
                    : attempt == null
                    ? _handOff(context, l10n)
                    : _outcome(context, l10n, attempt!),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _unavailable(BuildContext context, AppL10n l10n) => QFormLayout(
    primaryAction: QButton.primary(
      label: l10n.docListGetHelp,
      onPressed: onGetHelp,
      analyticsAction: 'payment_unavailable_help',
    ),
    children: <Widget>[
      _StatusPanel(
        title: l10n.payUnavailableTitle,
        body: l10n.payUnavailableBody,
        icon: QIcons.warning,
      ),
    ],
  );

  /// Before the hand-off: what is about to happen, how much, and the terms (FR-REQ-06,
  /// FR-REQ-09).
  Widget _handOff(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    final bool blocked = policy != null && !hasAcknowledgedPolicy;

    return QFormLayout(
      primaryAction: QButton.primary(
        key: const Key('payment-primary-action'),
        label: l10n.payHandoffAction,
        // Disabled while a request is in flight and after one has succeeded — the
        // double-tap half of FR-REQ-07. The network half is FND-6's: a POST is not in the
        // idempotent allow-list, so the transport will not repeat it.
        onPressed: isSubmitting || !canSubmit || blocked ? null : onHandOff,
        isLoading: isSubmitting,
        loadingLabel: l10n.paySubmitting,
        // SF-08 — a disabled control says **why**, and the three reasons are different.
        // The `!canSubmit` one matters most: a user returning to a paid screen and
        // finding a dead button would conclude the app is broken, on the one screen
        // where they most need certainty about whether they paid.
        disabledReason: isSubmitting
            ? l10n.paySubmitting
            : !canSubmit
            ? l10n.payAlreadyPaid
            : blocked
            ? l10n.payPolicyAcknowledge
            : null,
        icon: Icons.arrow_forward,
        iconAlignment: IconAlignment.end,
        analyticsAction: 'payment_hand_off',
      ),
      // The way out of the hand-off. Not a decline: the quote stands, the user simply
      // has not paid yet.
      secondaryAction: QButton.tertiary(
        key: const Key('payment-cancel-action'),
        label: l10n.payCancel,
        onPressed: isSubmitting ? null : onBack,
        disabledReason: isSubmitting ? l10n.paySubmitting : null,
        fullWidth: true,
        analyticsAction: 'payment_hand_off_cancelled',
      ),
      children: <Widget>[
        Text(
          l10n.reqEyebrow,
          style: theme.textTheme.labelLarge?.copyWith(
            color: theme.colorScheme.primary,
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(l10n.payHandoffTitle, style: theme.textTheme.displaySmall),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          l10n.payHandoffBody,
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.md),

        // The last thing read before leaving is what will be charged.
        QCard(
          key: const Key('payment-total'),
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
                  child: const Center(
                    child: QIcon(QIcons.payment, size: AppSizing.iconMd),
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Semantics(
                  label: l10n.payAmount(PhFormats.currency(amountPhp)),
                  excludeSemantics: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        l10n.payAmountDue,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      QWordSafeText(
                        PhFormats.currency(amountPhp),
                        style: theme.textTheme.displaySmall,
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),

        // **Said before leaving, because nothing can be said while they are gone.** The
        // provider's page is outside this app; a user who closes it halfway has paid
        // nothing, and the only moment to tell them so is this one.
        Semantics(
          container: true,
          label: '${l10n.payNotCompleteTitle} ${l10n.payNotCompleteBody}',
          excludeSemantics: true,
          child: QCard(
            tone: QCardTone.tinted,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                QIcon(QIcons.information, color: theme.colorScheme.primary),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        l10n.payNotCompleteTitle,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: theme.colorScheme.secondary,
                        ),
                      ),
                      Text(
                        l10n.payNotCompleteBody,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),

        // FR-REQ-09 — stated plainly **before** confirmation.
        QCard(
          key: const Key('payment-policy'),
          tone: QCardTone.neutral,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(l10n.payPolicyTitle, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xs),
              Text(
                // Never invented. The terms are the Client's, and a refund policy the
                // Developer wrote is one the user would hold them to (`WN-046`).
                policy ?? l10n.payPolicyUnavailable,
                style: theme.textTheme.bodyMedium,
              ),
              if (policy != null) ...<Widget>[
                const SizedBox(height: AppSpacing.sm),
                // Affirmative, never inferred from continuing — the same rule SEC-08
                // sets for consent, applied to a term the user is bound by.
                // Its own `Material`. A `ListTile` paints its ink on the nearest
                // `Material` ancestor, and `QCard`'s decorated background sits between —
                // so without this the row acknowledges a legal term with **no visible
                // response to the tap**, which is the one place a control must obviously
                // have worked. Flutter asserts on it in debug; in release it would simply
                // look broken.
                Material(
                  type: MaterialType.transparency,
                  child: CheckboxListTile(
                    key: const Key('payment-policy-final-content'),
                    value: hasAcknowledgedPolicy,
                    onChanged: (bool? next) =>
                        onAcknowledgePolicy?.call(next ?? false),
                    contentPadding: EdgeInsets.zero,
                    controlAffinity: ListTileControlAffinity.leading,
                    title: Text(
                      l10n.payPolicyAcknowledge,
                      style: theme.textTheme.bodyMedium,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _outcome(
    BuildContext context,
    AppL10n l10n,
    PaymentAttempt attempt,
  ) => switch (attempt.outcome) {
    PaymentOutcome.succeeded => _OutcomeBody(
      title: l10n.paySuccessTitle,
      body: l10n.paySuccessBody,
      icon: QIcons.success,
      extra: <String>[
        attempt.hasReference
            ? l10n.payReference(attempt.referenceNumber!)
            : l10n.payReferencePending,
        if (attempt.isRefunded) l10n.payRefunded,
      ],
      primary: attempt.hasReceipt
          ? (label: l10n.payReceiptAction, onPressed: onViewReceipt)
          : (label: l10n.payBackToRequest, onPressed: onBack),
      secondary: attempt.hasReceipt
          ? (label: l10n.payBackToRequest, onPressed: onBack)
          : null,
    ),
    PaymentOutcome.failed => _OutcomeBody(
      title: l10n.payFailedTitle,
      body: l10n.payFailedBody,
      icon: QIcons.error,
      primary: (label: l10n.payRetryAction, onPressed: onRetry),
      secondary: (label: l10n.payBackToRequest, onPressed: onBack),
    ),
    PaymentOutcome.cancelled => _OutcomeBody(
      title: l10n.payCancelledTitle,
      body: l10n.payCancelledBody,
      // Not an error icon and not an error tone: nothing went wrong.
      icon: QIcons.close,
      primary: (label: l10n.payRetryAction, onPressed: onRetry),
      secondary: (label: l10n.payBackToRequest, onPressed: onBack),
    ),
    PaymentOutcome.pending => _OutcomeBody(
      title: l10n.payPendingTitle,
      body: l10n.payPendingBody,
      icon: QIcons.trackStatus,
      isBusy: true,
      // **No retry.** A second payment while the first is in flight is how a user is
      // charged twice, and a "Try again" button here is what invites it.
      primary: (label: l10n.payBackToRequest, onPressed: onBack),
    ),
    PaymentOutcome.timedOut => _OutcomeBody(
      title: l10n.payTimeoutTitle,
      body: l10n.payTimeoutBody,
      icon: QIcons.warning,
      // "Check again" is a GET. It is not a second payment, and the copy says so.
      primary: (label: l10n.payTimeoutCheck, onPressed: onCheckAgain),
      secondary: (label: l10n.payBackToRequest, onPressed: onBack),
    ),
  };
}

typedef _Action = ({String label, VoidCallback? onPressed});

class _OutcomeBody extends StatelessWidget {
  const _OutcomeBody({
    required this.title,
    required this.body,
    required this.icon,
    required this.primary,
    this.secondary,
    this.extra = const <String>[],
    this.isBusy = false,
  });

  final String title;
  final String body;
  final String icon;
  final _Action primary;
  final _Action? secondary;
  final List<String> extra;
  final bool isBusy;

  @override
  Widget build(BuildContext context) {
    return QFormLayout(
      primaryAction: QButton.primary(
        key: const Key('payment-outcome-action'),
        label: primary.label,
        onPressed: primary.onPressed,
        analyticsAction: 'payment_outcome_primary',
      ),
      secondaryAction: secondary == null
          ? null
          : QButton.secondary(
              label: secondary!.label,
              onPressed: secondary!.onPressed,
              analyticsAction: 'payment_outcome_secondary',
            ),
      children: <Widget>[
        // The whole outcome as one announcement: heading, explanation and any reference,
        // so a screen reader delivers the answer in one breath rather than in fragments.
        _StatusPanel(
          key: const Key('payment-outcome'),
          title: title,
          body: body,
          icon: icon,
          extra: extra,
        ),
        if (isBusy) ...<Widget>[
          const SizedBox(height: AppSpacing.lg),
          // The screen resolves itself; the indicator says so without being the only
          // signal, since the copy already does.
          const Center(child: CircularProgressIndicator()),
        ],
      ],
    );
  }
}

class _StatusPanel extends StatelessWidget {
  const _StatusPanel({
    super.key,
    required this.title,
    required this.body,
    required this.icon,
    this.extra = const <String>[],
  });

  final String title;
  final String body;
  final String icon;
  final List<String> extra;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      liveRegion: true,
      label: QSemantics.spoken(<String>[title, body, ...extra]),
      excludeSemantics: true,
      child: QCard(
        tone: QCardTone.neutral,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            QIcon(icon, size: AppSizing.iconLg),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Semantics(
                    header: true,
                    child: Text(title, style: theme.textTheme.headlineMedium),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  QWordSafeText(body, style: theme.textTheme.bodyLarge),
                  for (final String line in extra) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    QWordSafeText(line, style: theme.textTheme.titleMedium),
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
