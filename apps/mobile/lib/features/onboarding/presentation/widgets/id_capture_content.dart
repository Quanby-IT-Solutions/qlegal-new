import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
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
    required this.rejection,
    required this.isCapturing,
    required this.isProviderAvailable,
  });

  static const double captureButtonSize = 88;

  final IdCaptureSide side;
  final VoidCallback onCapture;
  final VoidCallback? onChooseFromGallery;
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
          style: theme.textTheme.headlineSmall,
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(l10n.onbIdCaptureIntro, style: theme.textTheme.bodyMedium),
        const SizedBox(height: AppSpacing.lg),
        const Center(
          child: QIllustration(
            QIllustrations.sampleGovernmentId,
            height: AppSizing.illustrationLg,
            semantics: QImageSemantics.decorative(),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        if (rejection != null) ...<Widget>[
          _RejectionNotice(reason: rejection!),
          const SizedBox(height: AppSpacing.lg),
        ],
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
      child: SizedBox(
        width: IdCaptureContent.captureButtonSize,
        height: IdCaptureContent.captureButtonSize,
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
