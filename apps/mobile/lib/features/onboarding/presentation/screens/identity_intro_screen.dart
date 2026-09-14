import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security_notice/security_notice_barrel.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 7 — Identity introduction and consent (FR-ON-07, SEC-07, SEC-08, SEC-10).
///
/// **The legal gateway to biometrics**, and the screen where getting the shape wrong is a
/// compliance defect rather than a usability one.
///
/// **Consent is a separate, affirmative act.** Annex A screen 7 draws only "Continue", and
/// treating continuation as consent would make it *implied* and *bundled* — the two things
/// SEC-08 names. So there is an explicit control, unticked, and Continue explains why it is
/// unavailable until it is used (SF-08). The divergence from the sheet is recorded in
/// `WN-028`; the criterion that requires it is the argument for it.
///
/// **No camera is touched here.** SEC-10 permits the request only *after* this screen, and
/// only after a plain-language explanation — which is the next screen, not this one.
class IdentityIntroScreen extends StatefulWidget {
  const IdentityIntroScreen({
    super.key,
    required this.onConsent,
    required this.onBack,
    required this.onLearnMoreAboutSecurity,
    this.acceptedIds = const <String>[],
    this.noticeVersion,
    this.isRecording = false,
  });

  /// Called with the notice version that was on screen (SEC-08).
  final void Function(String noticeVersion) onConsent;

  final VoidCallback onBack;
  final VoidCallback onLearnMoreAboutSecurity;

  /// The accepted government IDs. **Empty until Annex E open item #6 is answered** — the
  /// list is Client-authored regulatory copy (DES-32), and naming an ID the Client has not
  /// approved would be the Developer writing it.
  final List<String> acceptedIds;

  /// The Privacy Notice version shown, recorded with the consent. `null` while the Copy
  /// Deck is unissued (`WN-013`), which the screen states rather than inventing one.
  final String? noticeVersion;

  final bool isRecording;

  @override
  State<IdentityIntroScreen> createState() => _IdentityIntroScreenState();
}

class _IdentityIntroScreenState extends State<IdentityIntroScreen> {
  /// **Never pre-ticked** (SEC-08). Initialised false and there is no parameter that
  /// could start it true.
  bool _consented = false;

  void _toggle(bool? value) {
    setState(() => _consented = value ?? false);
    QSemantics.announce(
      context,
      _consented
          ? context.l10n.onbConsentLabel
          : context.l10n.onbConsentRequired,
    );
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String version =
        widget.noticeVersion ?? l10n.onbConsentVersionUnavailable;

    return QAnalyticsStep(
      key: const Key('identity-intro-screen'),
      flow: 'onboarding',
      step: 'identity_intro',
      index: 7,
      count: 10,
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.sm,
                  AppSpacing.xs,
                  AppSpacing.xl,
                  0,
                ),
                child: Row(
                  children: <Widget>[
                    QBackControl(
                      label: l10n.commonBack,
                      onPressed: widget.onBack,
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: QStepProgressBar(
                        currentStep: 7,
                        totalSteps: 10,
                        stepLabel: l10n.onbStepIdentityIntro,
                        showStepLabel: false,
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: QFormLayout(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.xl,
                    AppSpacing.sm,
                    AppSpacing.xl,
                    0,
                  ),
                  primaryAction: ColoredBox(
                    color: theme.colorScheme.surface,
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xxl),
                      child: QButton.primary(
                        key: const Key('identity-intro-primary'),
                        label: l10n.onbContinueAction,
                        onPressed: _consented && !widget.isRecording
                            ? () => widget.onConsent(version)
                            : null,
                        icon: Icons.arrow_forward,
                        isLoading: widget.isRecording,
                        loadingLabel: l10n.shellLoadingLabel,
                        // SF-08: a disabled control says why and what to do.
                        disabledReason: widget.isRecording
                            ? l10n.shellLoadingBody
                            : (_consented ? null : l10n.onbConsentRequired),
                        analyticsAction: 'consent_and_continue',
                      ),
                    ),
                  ),
                  children: <Widget>[
                    Text(
                      key: const Key('identity-intro-title'),
                      l10n.onbIdentityIntroTitle,
                      style: theme.textTheme.headlineSmall,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      l10n.onbConsentExplanation,
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: AppSpacing.sm),

                    _AcceptedIds(
                      key: const Key('identity-intro-accepted-ids'),
                      ids: widget.acceptedIds,
                    ),
                    const SizedBox(height: AppSpacing.sm),

                    _ConsentControl(
                      key: const Key('identity-intro-consent'),
                      value: _consented,
                      onChanged: _toggle,
                      label: l10n.onbConsentLabel,
                    ),
                    const SizedBox(height: AppSpacing.sm),

                    // The complete actionable explainer stays with the legal choice,
                    // before non-actionable supporting detail can continue below fold.
                    QSecurityNotice(
                      title: l10n.securityNoticeTitle,
                      body: l10n.securityNoticeBody,
                      learnMoreLabel: l10n.securityNoticeAction,
                      onLearnMore: widget.onLearnMoreAboutSecurity,
                    ),
                    const SizedBox(height: AppSpacing.sm),

                    Semantics(
                      header: true,
                      child: Text(
                        key: const Key('identity-intro-assurance-heading'),
                        l10n.onbAssuranceListLabel,
                        style: theme.textTheme.titleMedium,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),

                    const Center(
                      child: QIllustration(
                        QIllustrations.identityCheck,
                        height: AppSizing.illustrationSm,
                        semantics: QImageSemantics.decorative(),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),

                    // The three assurance pills, verbatim (AC 1).
                    Semantics(
                      key: const Key('identity-intro-last-content'),
                      container: true,
                      label: l10n.onbAssuranceListLabel,
                      explicitChildNodes: true,
                      child: QCheckmarkList(
                        semanticsLabel: l10n.onbAssuranceListLabel,
                        items: <QCheckmarkItem>[
                          QCheckmarkItem(text: l10n.onbAssuranceSecure),
                          QCheckmarkItem(text: l10n.onbAssuranceQuick),
                          QCheckmarkItem(text: l10n.onbAssuranceCompliant),
                        ],
                      ),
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

/// The accepted-ID list, or an honest account of its absence (AC 1, open item #6).
class _AcceptedIds extends StatelessWidget {
  const _AcceptedIds({super.key, required this.ids});

  final List<String> ids;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      container: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(l10n.onbAcceptedIdsHeading, style: theme.textTheme.titleSmall),
            const SizedBox(height: AppSpacing.xs),
            // **No sample ID here, deliberately.** This card answers "which documents
            // count", which a named list answers exactly; a picture of a generic ID does
            // not narrow it. The framing illustration lives on the capture screen instead,
            // where the question is "how do I hold it" and the answer arrives at the
            // moment it is needed rather than a screen early.
            if (ids.isEmpty)
              // Named, not guessed. Listing an ID the Client has not approved would be
              // the Developer authoring regulatory copy, which DES-32 prohibits — and
              // getting it wrong sends someone to a notary with the wrong document.
              Text(
                l10n.onbAcceptedIdsUnavailable,
                style: theme.textTheme.bodyMedium,
              )
            else
              QCheckmarkList(
                semanticsLabel: l10n.onbAcceptedIdsHeading,
                items: <QCheckmarkItem>[
                  for (final String id in ids) QCheckmarkItem(text: id),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

/// The affirmative, unbundled consent action (SEC-08, AC 2).
///
/// A checkbox rather than a switch: a switch reads as a preference that can be left as it
/// was found, and consent is an act. The whole row is the target (SF-10), and the label is
/// the accessible name so a screen reader announces what is being agreed to rather than
/// "checkbox, checked".
class _ConsentControl extends StatelessWidget {
  const _ConsentControl({
    super.key,
    required this.value,
    required this.onChanged,
    required this.label,
  });

  final bool value;
  final ValueChanged<bool?> onChanged;
  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      checked: value,
      label: label,
      excludeSemantics: true,
      child: QTapTarget(
        child: InkWell(
          onTap: () => onChanged(!value),
          borderRadius: AppRadius.mdAll,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Checkbox(value: value, onChanged: onChanged),
                const SizedBox(width: AppSpacing.sm),
                Expanded(child: Text(label, style: theme.textTheme.bodyMedium)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
