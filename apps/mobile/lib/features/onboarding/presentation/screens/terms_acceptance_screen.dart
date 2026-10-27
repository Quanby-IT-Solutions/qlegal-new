import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The step that asks a signed-in account to accept the Terms of Use and the Privacy
/// Policy before it enters the app (SHIP-13).
///
/// Presentation only: the route owns the request, so this renders the same from a test and
/// from the app. It mirrors the web's "Before you enter the platform" step, reduced to what
/// a phone needs: the two documents to read, one affirmative consent, one button.
///
/// **There is no Back.** The step is a gate; the only ways off it are accepting and signing
/// out, so a user is never left on an app that will refuse every call.
class TermsAcceptanceScreen extends StatefulWidget {
  const TermsAcceptanceScreen({
    super.key,
    required this.onReadTerms,
    required this.onReadPrivacy,
    required this.onAccept,
    required this.onSignOut,
    this.isSubmitting = false,
    this.errorMessage,
    this.isUnderReview = false,
    this.onCheckAgain,
    this.isCheckingAgain = false,
  });

  final VoidCallback onReadTerms;
  final VoidCallback onReadPrivacy;
  final Future<void> Function() onAccept;
  final VoidCallback onSignOut;

  /// The acceptance is in flight; the button says so and cannot be pressed twice.
  final bool isSubmitting;

  /// The words for a refused acceptance, already the app's own (FR-GEN-05).
  final String? errorMessage;

  /// A person is reviewing this account's identity (MQA-2).
  ///
  /// The server refuses the acceptance until the review ends, and this step is the only
  /// screen such an account can reach, so it is where the account waits: the same words as
  /// the pending screen, and "Check again" rather than another pass through verification.
  final bool isUnderReview;

  /// Asks for the review's outcome; shown only while [isUnderReview].
  final Future<void> Function()? onCheckAgain;

  /// The check is in flight.
  final bool isCheckingAgain;

  @override
  State<TermsAcceptanceScreen> createState() => _TermsAcceptanceScreenState();
}

class _TermsAcceptanceScreenState extends State<TermsAcceptanceScreen> {
  bool _agreed = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: QReadableWidth(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Semantics(
                  header: true,
                  child: Text(
                    l10n.termsGateTitle,
                    style: theme.textTheme.headlineSmall,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(l10n.termsGateBody, style: theme.textTheme.bodyLarge),
                const SizedBox(height: AppSpacing.md),
                Align(
                  alignment: Alignment.centerLeft,
                  child: QButton.tertiary(
                    key: const Key('terms-gate-read-terms'),
                    label: l10n.termsGateReadTerms,
                    onPressed: widget.onReadTerms,
                    analyticsAction: 'terms_gate_read_terms',
                  ),
                ),
                // SF-11: adjacent controls keep 8dp between them.
                const SizedBox(height: AppSpacing.xs),
                Align(
                  alignment: Alignment.centerLeft,
                  child: QButton.tertiary(
                    key: const Key('terms-gate-read-privacy'),
                    label: l10n.termsGateReadPrivacy,
                    onPressed: widget.onReadPrivacy,
                    analyticsAction: 'terms_gate_read_privacy',
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                _ConsentRow(
                  key: const Key('terms-gate-agree'),
                  value: _agreed,
                  label: l10n.termsGateAgree,
                  onChanged: widget.isSubmitting
                      ? null
                      : (bool? v) => setState(() => _agreed = v ?? false),
                ),
                if (widget.isUnderReview) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  Semantics(
                    liveRegion: true,
                    child: QCard(
                      key: const Key('terms-gate-under-review'),
                      tone: QCardTone.tinted,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            l10n.onbPendingTitle,
                            style: theme.textTheme.titleMedium,
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            l10n.onbPendingBody,
                            style: theme.textTheme.bodyMedium,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          QButton.secondary(
                            key: const Key('terms-gate-check-again'),
                            label: l10n.identityReviewCheckAgain,
                            onPressed: widget.onCheckAgain,
                            isLoading: widget.isCheckingAgain,
                            loadingLabel: l10n.shellLoadingLabel,
                            analyticsAction: 'terms_gate_check_again',
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
                if (widget.errorMessage != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      widget.errorMessage!,
                      key: const Key('terms-gate-error'),
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.error,
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: AppSpacing.md),
                QButton.primary(
                  key: const Key('terms-gate-accept'),
                  label: l10n.termsGateAccept,
                  // **Disabled while under review, with the reason** (MQA-2). The server
                  // refuses the acceptance until the review ends; an enabled button that
                  // sent it anyway looked dead on the phone, the second time this step
                  // had a control that could not succeed.
                  onPressed: _agreed && !widget.isUnderReview
                      ? widget.onAccept
                      : null,
                  disabledReason: widget.isUnderReview
                      ? l10n.identityReviewStill
                      : _agreed
                      ? null
                      : l10n.termsGateAcceptDisabled,
                  isLoading: widget.isSubmitting,
                  loadingLabel: l10n.shellLoadingLabel,
                  analyticsAction: 'terms_gate_accept',
                ),
                const SizedBox(height: AppSpacing.xs),
                Align(
                  child: QButton.tertiary(
                    key: const Key('terms-gate-sign-out'),
                    label: l10n.setSignOut,
                    onPressed: widget.isSubmitting ? null : widget.onSignOut,
                    disabledReason: widget.isSubmitting
                        ? l10n.shellLoadingLabel
                        : null,
                    analyticsAction: 'terms_gate_sign_out',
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

/// The affirmative consent action: a checkbox, the whole row the target, the label the
/// accessible name (the same shape as the identity step's consent, SEC-08).
class _ConsentRow extends StatelessWidget {
  const _ConsentRow({
    super.key,
    required this.value,
    required this.onChanged,
    required this.label,
  });

  final bool value;
  final ValueChanged<bool?>? onChanged;
  final String label;

  @override
  Widget build(BuildContext context) {
    final ValueChanged<bool?>? change = onChanged;
    return Semantics(
      checked: value,
      label: label,
      // The action as well as the state: `excludeSemantics` drops the `InkWell`'s tap
      // action, and consent that a screen-reader user cannot give is consent the product
      // cannot claim.
      onTap: change == null ? null : () => change(!value),
      excludeSemantics: true,
      child: QTapTarget(
        child: InkWell(
          onTap: change == null ? null : () => change(!value),
          borderRadius: AppRadius.mdAll,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Checkbox(value: value, onChanged: change),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    label,
                    style: Theme.of(context).textTheme.bodyMedium,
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
