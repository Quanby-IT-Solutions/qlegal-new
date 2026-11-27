import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/onboarding/domain/accepted_id.dart';
import 'package:mobile/core/security_notice/security_notice_barrel.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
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
    this.acceptedIds = const <AcceptedId>[],
    this.noticeVersion,
    this.isRecording = false,
  });

  /// Called with the notice version that was on screen (SEC-08).
  final void Function(String noticeVersion) onConsent;

  final VoidCallback onBack;
  final VoidCallback onLearnMoreAboutSecurity;

  /// SUP-1's help centre. The reference names accessibility assistance here, which is the
  /// screen where someone who cannot photograph their own ID needs to know a human is
  /// reachable.

  /// The accepted government IDs. **Empty until Annex E open item #6 is answered** — the
  /// list is Client-authored regulatory copy (DES-32), and naming an ID the Client has not
  /// approved would be the Developer writing it.
  ///
  /// Each entry carries its own drawing, so the card can illustrate a list it does not
  /// author. See [AcceptedId].
  final List<AcceptedId> acceptedIds;

  /// The Privacy Notice version shown, recorded with the consent. `null` while the Copy
  /// Deck is unissued (`WN-013`), which the screen states rather than inventing one.
  final String? noticeVersion;

  final bool isRecording;

  static const int phaseStep = 4;
  static const int phaseLength = 4;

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
        // The campaign band is pinned below the scroll view so FND-4's pill always floats
        // over it rather than over a control. See [QTrustFooter].
        body: Column(
          children: <Widget>[
            Expanded(
              // Inside the safe area, so scrolled content stops below the clock
              // (`NPH-OB-3` AC8).
              child: SafeArea(
                bottom: false,
                child: SingleChildScrollView(
                  child: QReadableWidth(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AppLayout.pageGutter,
                        AppSpacing.xxs,
                        AppLayout.pageGutter,
                        AppSpacing.md,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          SizedBox(
                            width: double.infinity,
                            child: Wrap(
                              key: const Key('identity-intro-header'),
                              alignment: WrapAlignment.spaceBetween,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              spacing: AppSizing.minNeighbourSpacing,
                              runSpacing: AppSpacing.xs,
                              children: <Widget>[
                                Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    QBackControl(
                                      label: l10n.commonBack,
                                      onPressed: widget.onBack,
                                      showLabel: false,
                                    ),
                                    const SizedBox(width: AppSpacing.xxs),
                                    QBrandLockup(
                                      height: AppSizing.brandLockupHeight,
                                      semantics: QImageSemantics.informative(
                                        l10n.appTitle,
                                      ),
                                    ),
                                  ],
                                ),
                                QStepDots(
                                  currentStep: IdentityIntroScreen.phaseStep,
                                  totalSteps: IdentityIntroScreen.phaseLength,
                                  label: l10n.onbAccountPhase(
                                    IdentityIntroScreen.phaseStep,
                                    IdentityIntroScreen.phaseLength,
                                  ),
                                  semanticLabel: l10n.onbAccountPhaseSpoken(
                                    IdentityIntroScreen.phaseStep,
                                    IdentityIntroScreen.phaseLength,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),
                          // Sentence case, not the letter-spaced eyebrow (`NPH-OB-1` AC8).
                          Text(
                            l10n.onbIdentityEyebrow,
                            style: theme.textTheme.labelLarge?.copyWith(
                              color: theme.colorScheme.primary,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            key: const Key('identity-intro-title'),
                            l10n.onbIdentityHeadline,
                            style: theme.textTheme.displayLarge,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            l10n.onbIdentityBody,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),

                          _AcceptedIds(
                            key: const Key('identity-intro-accepted-ids'),
                            ids: widget.acceptedIds,
                          ),
                          const SizedBox(height: AppSpacing.md),

                          _PointsCard(
                            key: const Key('identity-intro-last-content'),
                            icon: QIcons.shieldCheck,
                            heading: l10n.onbProtectionHeading,
                            points: <(String, String, String)>[
                              (
                                QIcons.lock,
                                l10n.onbProtectionEncryptedTitle,
                                l10n.onbProtectionEncryptedDetail,
                              ),
                              (
                                QIcons.privacy,
                                l10n.onbProtectionPurposeTitle,
                                l10n.onbProtectionPurposeDetail,
                              ),
                              (
                                QIcons.shield,
                                l10n.onbProtectionSafeguardsTitle,
                                l10n.onbProtectionSafeguardsDetail,
                              ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.md),

                          _WhatHappensNext(
                            steps: <(String, String)>[
                              (
                                l10n.onbWhatNextCaptureTitle,
                                l10n.onbWhatNextCaptureDetail,
                              ),
                              (
                                l10n.onbWhatNextLivenessTitle,
                                l10n.onbWhatNextLivenessDetail,
                              ),
                              (
                                l10n.onbWhatNextReviewTitle,
                                l10n.onbWhatNextReviewDetail,
                              ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.md),

                          // The complete actionable explainer stays with the legal choice.
                          QSecurityNotice(
                            title: l10n.securityNoticeTitle,
                            body: l10n.securityNoticeBody,
                            learnMoreLabel: l10n.securityNoticeAction,
                            onLearnMore: widget.onLearnMoreAboutSecurity,
                          ),
                          const SizedBox(height: AppSpacing.md),

                          _ConsentControl(
                            key: const Key('identity-intro-consent'),
                            value: _consented,
                            onChanged: _toggle,
                            label: l10n.onbConsentLabel,
                          ),
                          const SizedBox(height: AppSpacing.xl),

                          QButton.primary(
                            key: const Key('identity-intro-primary'),
                            label: l10n.onbContinueAction,
                            onPressed: _consented && !widget.isRecording
                                ? () => widget.onConsent(version)
                                : null,
                            icon: Icons.arrow_forward,
                            iconAlignment: IconAlignment.end,
                            isLoading: widget.isRecording,
                            loadingLabel: l10n.shellLoadingLabel,
                            // SF-08: a disabled control says why and what to do.
                            disabledReason: widget.isRecording
                                ? l10n.shellLoadingBody
                                : (_consented ? null : l10n.onbConsentRequired),
                            analyticsAction: 'consent_and_continue',
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const QTrustFooter(),
          ],
        ),
      ),
    );
  }
}

/// The accepted-ID card (AC 1, open item #6).
///
/// **The list decides and the pictures follow it.** While [ids] is empty the card names no
/// document at all — not even as an illustration caption — because a thumbnail labelled
/// "Passport" on a screen whose accepted list is unresolved is the Developer authoring
/// regulatory copy by another route, and getting it wrong sends someone to a notary with
/// the wrong document. Once the Client supplies the list, each entry brings its own drawing
/// (see [AcceptedId]) and the card illustrates what it was given.
/// How many documents the approved board puts across a phone.
const int _idColumns = 3;

class _AcceptedIds extends StatelessWidget {
  const _AcceptedIds({super.key, required this.ids});

  final List<AcceptedId> ids;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool hasArt = ids.any((AcceptedId id) => id.art.asset != null);

    return Semantics(
      container: true,
      child: QCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                _Tile(icon: QIcons.idCard),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Semantics(
                        header: true,
                        child: Text(
                          l10n.onbAcceptedIdsHeading,
                          style: theme.textTheme.labelLarge?.copyWith(
                            color: theme.colorScheme.secondary,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      if (ids.isNotEmpty)
                        Text(
                          l10n.onbAcceptedIdsSubtitle,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),

            if (ids.isEmpty)
              Text(
                l10n.onbAcceptedIdsUnavailable,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              )
            else if (hasArt)
              // **A grid that loses columns, not a row that shrinks.** The board puts three
              // documents across, which is right on a phone at 100%; at 200% three captions
              // side by side are narrower than the words in them, so the column count drops
              // and the tiles get wider (SF-03 reflow rather than shrink-to-fit).
              LayoutBuilder(
                builder: (BuildContext context, BoxConstraints constraints) {
                  final double floor = MediaQuery.textScalerOf(
                    context,
                  ).scale(AppSizing.minAcceptedIdTile);
                  double widthAt(int columns) =>
                      (constraints.maxWidth - (columns - 1) * AppSpacing.xs) /
                      columns;

                  int columns = ids.length.clamp(1, _idColumns);
                  while (columns > 1 && widthAt(columns) < floor) {
                    columns--;
                  }
                  // Rows rather than a `Wrap`, so tiles beside each other are the same
                  // height: a `Wrap` sizes each child to its own caption, and a row of
                  // boxes with different bottoms reads as three unrelated things rather
                  // than one list of three.
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      for (int start = 0; start < ids.length; start += columns)
                        Padding(
                          padding: EdgeInsets.only(
                            top: start == 0 ? 0 : AppSpacing.xs,
                          ),
                          child: IntrinsicHeight(
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: <Widget>[
                                for (
                                  int slot = 0;
                                  slot < columns;
                                  slot++
                                ) ...<Widget>[
                                  if (slot > 0)
                                    const SizedBox(width: AppSpacing.xs),
                                  // An empty slot in the last run, so a short final row
                                  // keeps the column widths of the rows above it.
                                  if (start + slot < ids.length)
                                    Expanded(
                                      child: _IdThumbnail(
                                        id: ids[start + slot],
                                      ),
                                    )
                                  else
                                    const Spacer(),
                                ],
                              ],
                            ),
                          ),
                        ),
                    ],
                  );
                },
              )
            else
              QCheckmarkList(
                semanticsLabel: l10n.onbAcceptedIdsHeading,
                items: <QCheckmarkItem>[
                  for (final AcceptedId id in ids)
                    QCheckmarkItem(text: id.label),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

/// One accepted ID: its drawing, if it has one, and the name the Client gave it.
///
/// One semantic node — the picture and the words under it are one statement, and the
/// picture on its own has nothing to say that the name does not.
class _IdThumbnail extends StatelessWidget {
  const _IdThumbnail({required this.id});

  final AcceptedId id;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final String? asset = id.art.asset;

    return Semantics(
      label: id.label,
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.xs),
        decoration: BoxDecoration(
          color: theme.colorScheme.surface,
          borderRadius: AppRadius.controlAll,
          border: Border.all(
            color: theme.colorScheme.outlineVariant,
            width: AppSizing.borderWidth,
          ),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (asset != null)
              // Scaled down to the tile rather than clipped by it: the drawing is the only
              // thing that tells the three documents apart at a glance, and half a drawing
              // tells you nothing.
              FittedBox(
                fit: BoxFit.scaleDown,
                child: QIllustration(
                  asset,
                  height: AppSizing.illustrationSm,
                  semantics: QImageSemantics.decorative(),
                ),
              )
            else
              _Tile(icon: QIcons.file, size: AppSizing.illustrationSm),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              id.label,
              textAlign: TextAlign.center,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.secondary,
              ),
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
      // **The action, not only the state.** `excludeSemantics` drops the `InkWell`'s tap
      // action with everything else beneath it, so this announced itself as a checkbox
      // that assistive technology could not tick — on the one control in the app whose
      // whole purpose is an affirmative act (SEC-08). Consent that a screen-reader user
      // cannot give is consent the product cannot claim.
      onTap: () => onChanged(!value),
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

/// A card that heads a short list of points, each with its own icon, title and line.
///
/// The reference draws this twice — "Your information is protected" and, in a numbered
/// variant, "What happens next?" — so the composition lives in one place.
class _PointsCard extends StatelessWidget {
  const _PointsCard({
    super.key,
    required this.icon,
    required this.heading,
    required this.points,
  });

  final String icon;
  final String heading;

  /// `(icon, title, detail)` per point.
  final List<(String, String, String)> points;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return QCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          _Tile(icon: icon),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Semantics(
                  header: true,
                  child: Text(
                    heading,
                    style: theme.textTheme.labelLarge?.copyWith(
                      color: theme.colorScheme.secondary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                for (final (String icon, String title, String detail) in points)
                  Padding(
                    padding: const EdgeInsets.only(top: AppSpacing.sm),
                    child: Semantics(
                      // One node per point: a title and its line are one statement, and
                      // the icon repeats what the title says.
                      label: '$title. $detail',
                      excludeSemantics: true,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          _Tile(icon: icon, size: AppSizing.stepTile),
                          const SizedBox(width: AppSpacing.sm),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: <Widget>[
                                Text(
                                  title,
                                  style: theme.textTheme.labelMedium?.copyWith(
                                    color: theme.colorScheme.secondary,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                QWordSafeText(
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

/// The three steps that follow this screen, numbered.
///
/// **Content, not controls**, for the same reason ONB-2's step list is: they describe what
/// is about to happen, and there is nowhere for a tap to go that Continue does not already
/// go. So no chevrons and nothing in the focus order.
class _WhatHappensNext extends StatelessWidget {
  const _WhatHappensNext({required this.steps});

  /// `(title, detail)` per step.
  final List<(String, String)> steps;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          _Tile(icon: QIcons.trackStatus),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Semantics(
                  header: true,
                  child: Text(
                    l10n.onbWhatNextHeading,
                    style: theme.textTheme.labelLarge?.copyWith(
                      color: theme.colorScheme.secondary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                for (int i = 0; i < steps.length; i++)
                  Padding(
                    padding: const EdgeInsets.only(top: AppSpacing.sm),
                    child: Semantics(
                      label: '${steps[i].$1}. ${steps[i].$2}',
                      excludeSemantics: true,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          SizedBox.square(
                            dimension: MediaQuery.textScalerOf(
                              context,
                            ).scale(AppSizing.iconMd),
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                color: theme.colorScheme.primaryContainer,
                                shape: BoxShape.circle,
                              ),
                              child: Center(
                                child: Text(
                                  '${i + 1}',
                                  style: theme.textTheme.labelMedium?.copyWith(
                                    color: theme.colorScheme.onPrimaryContainer,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: <Widget>[
                                Text(
                                  steps[i].$1,
                                  style: theme.textTheme.labelMedium?.copyWith(
                                    color: theme.colorScheme.secondary,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                Text(
                                  steps[i].$2,
                                  style: theme.textTheme.bodySmall?.copyWith(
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
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The tinted rounded square the reference leads every card and point with.
class _Tile extends StatelessWidget {
  const _Tile({required this.icon, this.size});

  final String icon;
  final double? size;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final double box = size ?? AppSizing.illustrationSm * 0.75;

    return SizedBox.square(
      dimension: box,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: theme.colorScheme.primaryContainer,
          borderRadius: AppRadius.controlAll,
        ),
        child: Center(
          child: QIcon(
            icon,
            size: AppSizing.iconLg,
            color: theme.colorScheme.onPrimaryContainer,
          ),
        ),
      ),
    );
  }
}
