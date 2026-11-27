import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class IdCaptureContent extends StatelessWidget {
  const IdCaptureContent({
    super.key,
    required this.side,
    required this.onCapture,
    required this.onChooseFromGallery,
    required this.onToggleFlash,
    required this.rejection,
    required this.isCapturing,
    required this.isProviderAvailable,
  });

  static const double captureButtonSize = 88;

  final IdCaptureSide side;
  final VoidCallback onCapture;
  final VoidCallback? onChooseFromGallery;
  final VoidCallback? onToggleFlash;
  final IdRejectionReason? rejection;
  final bool isCapturing;
  final bool isProviderAvailable;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(
          key: const Key('id-capture-title'),
          side == IdCaptureSide.front
              ? l10n.onbIdCaptureTitle
              : l10n.onbIdCaptureBackTitle,
          textAlign: TextAlign.center,
          style: theme.textTheme.displaySmall,
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          side == IdCaptureSide.front
              ? l10n.onbIdCaptureIntro
              : l10n.onbIdCaptureBackIntro,
          textAlign: TextAlign.center,
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        const _SampleFrame(),
        const SizedBox(height: AppSpacing.sm),
        if (rejection != null) ...<Widget>[
          _RejectionNotice(reason: rejection!),
          const SizedBox(height: AppSpacing.md),
        ],
        QCard(
          key: const Key('id-capture-last-content'),
          child: QCheckmarkList(
            semanticsLabel: l10n.onbIdTipsLabel,
            dividers: true,
            badged: true,
            items: <QCheckmarkItem>[
              QCheckmarkItem(
                text: l10n.onbIdTipCorners,
                detail: l10n.onbIdTipCornersDetail,
              ),
              QCheckmarkItem(
                text: l10n.onbIdTipGlare,
                detail: l10n.onbIdTipGlareDetail,
              ),
              QCheckmarkItem(
                text: l10n.onbIdTipReadable,
                detail: l10n.onbIdTipReadableDetail,
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        if (!isProviderAvailable)
          const _ProviderUnavailable()
        else
          _CaptureControls(
            onCapture: isCapturing ? null : onCapture,
            onChooseFromGallery: onChooseFromGallery,
            onToggleFlash: onToggleFlash,
            isCapturing: isCapturing,
          ),
        const SizedBox(height: AppSpacing.sm),
      ],
    );
  }
}

/// The framed example the annex leads with.
///
/// **A picture of a well-framed ID, not a viewfinder.** The provider owns the camera
/// (`WN-127`, INT-03): its own full-screen flow is what the shutter opens, and there is no
/// preview for this panel to show. Drawing a live-looking frame that never updates would
/// be the same defect as a shutter that does nothing — the user waits for their ID to
/// appear in it and concludes the app is broken. So it reads as an example, and the
/// accessible name says so out loud, which is the only channel a screen-reader user has.
class _SampleFrame extends StatelessWidget {
  const _SampleFrame();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    // Sized by the artwork rather than by a box the artwork floats in: an aspect-ratio
    // panel has to be tall enough for the widest case, and every dp of the slack it
    // leaves comes off the bottom of the screen, where the shutter is.
    return ClipRRect(
      borderRadius: AppRadius.cardAll,
      child: ColoredBox(
        color: theme.colorScheme.surfaceContainerHighest,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xs),
          child: QIllustration(
            QIllustrations.sampleGovernmentId,
            height: AppSizing.illustrationLg,
            semantics: QImageSemantics.informative(
              context.l10n.onbIdSampleLabel,
            ),
          ),
        ),
      ),
    );
  }
}

/// The shutter, with the two controls the annex sets either side of it.
///
/// **Three slots, whether or not all three are filled.** The shutter is centred on the
/// screen in the annex, and centring it on *whatever is present* would slide it left when
/// the gallery action is hidden — so the side slots hold their width empty. Neither side
/// control is drawn unless something can actually perform it (AC 6): a gallery button on a
/// platform that forbids the picker, or a flash toggle with no camera to light, is a
/// control the user taps once before deciding the app is broken.
class _CaptureControls extends StatelessWidget {
  const _CaptureControls({
    required this.onCapture,
    required this.onChooseFromGallery,
    required this.onToggleFlash,
    required this.isCapturing,
  });

  final VoidCallback? onCapture;
  final VoidCallback? onChooseFromGallery;
  final VoidCallback? onToggleFlash;
  final bool isCapturing;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Row(
      key: const Key('id-capture-controls'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Expanded(
          child: Align(
            alignment: Alignment.centerLeft,
            child: onChooseFromGallery == null
                ? const SizedBox.shrink()
                : _SideControl(
                    icon: Icons.photo_library_outlined,
                    label: l10n.onbIdChooseFromGallery,
                    onPressed: onChooseFromGallery,
                    analyticsAction: 'choose_id_from_gallery',
                  ),
          ),
        ),
        const SizedBox(width: AppSizing.minNeighbourSpacing),
        _CaptureButton(
          key: const Key('id-capture-primary'),
          label: l10n.onbIdTakePhoto,
          onPressed: onCapture,
          isBusy: isCapturing,
        ),
        const SizedBox(width: AppSizing.minNeighbourSpacing),
        Expanded(
          child: Align(
            alignment: Alignment.centerRight,
            child: onToggleFlash == null
                ? const SizedBox.shrink()
                : _SideControl(
                    icon: Icons.bolt_outlined,
                    label: l10n.onbIdFlash,
                    onPressed: onToggleFlash,
                    analyticsAction: 'toggle_id_capture_flash',
                  ),
          ),
        ),
      ],
    );
  }
}

/// A tinted disc with its name beneath it.
///
/// The label is live text rather than a tooltip: DES-27 pairs every icon with one, and the
/// annex draws these captioned.
class _SideControl extends StatelessWidget {
  const _SideControl({
    required this.icon,
    required this.label,
    required this.onPressed,
    required this.analyticsAction,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  final String analyticsAction;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      onTap: onPressed,
      child: InkWell(
        onTap: () {
          // The same event a `QButton.tertiary` would send, because that is what this is:
          // the annex draws it as a captioned disc rather than a bar, and the shape of a
          // control is not a reason for it to disappear from the funnel.
          AnalyticsScope.serviceOf(context).log(
            AnalyticsEvent.actionTapped,
            parameters: <AnalyticsParam, AnalyticsValue>{
              ...?AnalyticsScope.stepOf(context)?.parameters,
              AnalyticsParam.role: AnalyticsValue.token(
                QButtonVariant.tertiary.analyticsRole,
              ),
              AnalyticsParam.action: AnalyticsValue.token(analyticsAction),
            },
          );
          onPressed?.call();
        },
        borderRadius: AppRadius.cardAll,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
          child: Column(
            mainAxisSize: MainAxisSize.min,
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
                  child: Icon(
                    icon,
                    size: AppSizing.iconMd,
                    color: theme.colorScheme.onPrimaryContainer,
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                label,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.primary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RejectionNotice extends StatelessWidget {
  const _RejectionNotice({required this.reason});

  final IdRejectionReason reason;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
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
      onTap: onPressed,
      child: SizedBox(
        width: IdCaptureContent.captureButtonSize,
        height: IdCaptureContent.captureButtonSize,
        child: Material(
          // The annex draws a ring around the shutter rather than a filled disc, which is
          // what a camera shutter looks like everywhere else on a phone.
          color: onPressed == null
              ? theme.colorScheme.surfaceContainerHighest
              : theme.colorScheme.primary,
          shape: CircleBorder(
            side: BorderSide(
              color: theme.colorScheme.primaryContainer,
              width: AppSizing.captureRingWidth,
            ),
          ),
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
            Text(l10n.onbIdUnavailableBody, style: theme.textTheme.bodyMedium),
          ],
        ),
      ),
    );
  }
}
