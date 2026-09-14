import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 8 — Government ID capture (FR-ON-08, INT-03, SF-10, SF-22, SF-29).
///
/// **The provider owns the camera; this screen owns everything around it.** The KYC SDK
/// supplies the viewfinder, the framing overlay and the live guidance, and ONB-8's
/// technical note forbids working around it — a plain camera posted to the server would
/// skip the provider's document checks entirely. So what is built here is the part that is
/// ours: the instructions before, the review after, the translation of a rejection into
/// one thing to change, and the escalation to a person when the third try fails.
///
/// **Each side is its own screen** (AC 4): "photograph both sides" is two tasks, and SF-12
/// permits one.
class IdCaptureScreen extends StatelessWidget {
  const IdCaptureScreen({
    super.key,
    required this.side,
    required this.onCapture,
    required this.onBack,
    this.onChooseFromGallery,
    this.rejection,
    this.attempts = 0,
    this.isCapturing = false,
    this.isProviderAvailable = true,
  });

  final IdCaptureSide side;

  /// Hands off to the provider's own capture experience.
  final VoidCallback onCapture;

  final VoidCallback onBack;

  /// AC 6 — "where the platform permits". Null hides it rather than showing a control
  /// that cannot work.
  final VoidCallback? onChooseFromGallery;

  /// The last rejection, shown as one corrective instruction (AC 5).
  final IdRejectionReason? rejection;

  /// Failed attempts so far. At [kIdCaptureAttemptsBeforeHelp] the shell offers help
  /// without being asked (SF-29) — this screen reports the count and does not draw the
  /// offer, because FND-4 owns it and a second one would be the coverage gap its audit
  /// exists to catch.
  final int attempts;

  final bool isCapturing;

  /// INT-03 — false when the KYC provider is not configured on this build (`R-04`).
  final bool isProviderAvailable;

  /// The capture control. **Generously above SF-10's floor** (AC 2): this is the one
  /// control on the screen, aimed at someone with shaky hands and an old phone, and the
  /// annex draws it large.
  static const double captureButtonSize = 88;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      key: Key('id-capture-${side.name}-screen'),
      flow: 'onboarding',
      step: side == IdCaptureSide.front
          ? 'id_capture_front'
          : 'id_capture_back',
      index: 8,
      count: 10,
      child: Scaffold(
        body: SafeArea(
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: Column(
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.sm,
                    AppSpacing.md,
                    AppSpacing.xl,
                    0,
                  ),
                  child: RepaintBoundary(
                    child: Row(
                      key: const Key('id-capture-header'),
                      children: <Widget>[
                        QBackControl(label: l10n.commonBack, onPressed: onBack),
                        const SizedBox(width: AppSpacing.xs),
                        Expanded(
                          child: QStepProgressBar(
                            currentStep: 8,
                            totalSteps: 10,
                            stepLabel: l10n.onbStepIdVerification,
                            showStepLabel: false,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                Padding(
                  padding: AppLayout.pagePadding,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        key: const Key('id-capture-title'),
                        side == IdCaptureSide.front
                            ? l10n.onbIdCaptureTitle
                            : l10n.onbIdCaptureBackTitle,
                        style: theme.textTheme.headlineSmall,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        l10n.onbIdCaptureIntro,
                        style: theme.textTheme.bodyMedium,
                      ),
                      const SizedBox(height: AppSpacing.lg),

                      const _IdFrameGuide(),
                      const SizedBox(height: AppSpacing.lg),

                      if (rejection != null) ...<Widget>[
                        _RejectionNotice(reason: rejection!),
                        const SizedBox(height: AppSpacing.lg),
                      ],

                      // AC 1 — the exact approved tips, in the annex's order.
                      QCheckmarkList(
                        key: const Key('id-capture-last-content'),
                        semanticsLabel: l10n.onbIdTipsLabel,
                        items: <QCheckmarkItem>[
                          QCheckmarkItem(text: l10n.onbIdTipCorners),
                          QCheckmarkItem(text: l10n.onbIdTipGlare),
                          QCheckmarkItem(text: l10n.onbIdTipReadable),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.xl),

                      if (!isProviderAvailable)
                        const _ProviderUnavailable()
                      else ...<Widget>[
                        Center(
                          child: _CaptureButton(
                            key: const Key('id-capture-primary'),
                            label: l10n.onbIdTakePhoto,
                            onPressed: isCapturing ? null : onCapture,
                            isBusy: isCapturing,
                          ),
                        ),
                        if (onChooseFromGallery != null) ...<Widget>[
                          const SizedBox(height: AppSpacing.lg),
                          // DES-27: the annex draws a bare gallery glyph; an icon without
                          // a label is a puzzle for the user this screen is written for.
                          QButton.tertiary(
                            label: l10n.onbIdChooseFromGallery,
                            onPressed: onChooseFromGallery,
                            icon: Icons.photo_library_outlined,
                            fullWidth: true,
                            analyticsAction: 'choose_id_from_gallery',
                          ),
                        ],
                      ],
                      const SizedBox(height: AppSpacing.lg),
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

/// What a correctly framed ID looks like (AC 1).
///
/// **This was an empty box.** It drew a rounded border at the ID-1 aspect ratio and
/// nothing else, under a doc comment promising "corner marks" that were never implemented
/// — and because the KYC provider is not wired, there is no camera preview behind it
/// either. A hollow rectangle above the tips list reads as something that failed to load.
///
/// The supplied illustration is the thing the box was standing in for: a Philippine ID
/// inside capture brackets, which shows the framing the three tips below describe in
/// words. Decorative, because those tips already say it — corners visible, no glare, text
/// readable — and an image repeating them adds nothing for a screen reader (DES-11).
class _IdFrameGuide extends StatelessWidget {
  const _IdFrameGuide();

  @override
  Widget build(BuildContext context) => const Center(
    child: QIllustration(
      QIllustrations.sampleGovernmentId,
      height: AppSizing.illustrationLg,
      semantics: QImageSemantics.decorative(),
    ),
  );
}

/// One rejection, one instruction (AC 5).
class _RejectionNotice extends StatelessWidget {
  const _RejectionNotice({required this.reason});

  final IdRejectionReason reason;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    // One instruction, never a list. A rejection that offers three things to change is a
    // rejection the user has to diagnose themselves.
    final String message = switch (reason) {
      IdRejectionReason.blurry => l10n.onbIdRejectBlurry,
      IdRejectionReason.glare => l10n.onbIdRejectGlare,
      IdRejectionReason.cornersCut => l10n.onbIdRejectCorners,
      IdRejectionReason.tooDark => l10n.onbIdRejectTooDark,
      IdRejectionReason.wrongDocument => l10n.onbIdRejectWrongDocument,
      IdRejectionReason.unclear => l10n.onbIdRejectUnclear,
    };

    return Semantics(
      container: true,
      liveRegion: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            // SF-06/SF-07: icon and text, never colour alone.
            Icon(
              Icons.info_outline,
              size: AppSizing.iconMd,
              color: theme.colorScheme.primary,
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: Text(message, style: theme.textTheme.bodyMedium)),
          ],
        ),
      ),
    );
  }
}

/// The shutter. Large, labelled, and generously clear of the screen edges (AC 2).
class _CaptureButton extends StatelessWidget {
  const _CaptureButton({
    super.key,
    required this.label,
    required this.onPressed,
    required this.isBusy,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool isBusy;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      button: true,
      label: label,
      enabled: onPressed != null,
      excludeSemantics: true,
      child: SizedBox(
        width: IdCaptureScreen.captureButtonSize,
        height: IdCaptureScreen.captureButtonSize,
        child: Material(
          color: onPressed == null
              ? theme.colorScheme.surfaceContainerHighest
              : theme.colorScheme.primary,
          shape: const CircleBorder(),
          child: InkWell(
            onTap: onPressed,
            customBorder: const CircleBorder(),
            child: isBusy
                ? Center(
                    child: SizedBox(
                      width: AppSizing.iconMd,
                      height: AppSizing.iconMd,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: theme.colorScheme.onPrimary,
                      ),
                    ),
                  )
                : Icon(
                    Icons.photo_camera,
                    size: AppSizing.iconLg,
                    color: theme.colorScheme.onPrimary,
                  ),
          ),
        ),
      ),
    );
  }
}

/// INT-03 is unanswered on this build (`R-04`).
class _ProviderUnavailable extends StatelessWidget {
  const _ProviderUnavailable();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      container: true,
      liveRegion: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              l10n.onbIdUnavailableTitle,
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            // No capture control is drawn at all. A shutter that cannot take a photo is
            // worse than none: the user taps it, nothing happens, and they conclude the
            // app is broken rather than unfinished.
            Text(l10n.onbIdUnavailableBody, style: theme.textTheme.bodyMedium),
          ],
        ),
      ),
    );
  }
}
