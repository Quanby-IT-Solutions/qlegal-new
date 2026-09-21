import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/brand/page_backdrop.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The review step (FR-ON-08 AC 3).
///
/// **"Equally discoverable" is the requirement, and it decides the layout.** Retake and
/// Use this photo are the same size, the same shape and stacked one above the other, not a
/// primary button with a text link beside it. A user who is unsure whether the photo is
/// good enough must not be nudged toward keeping it by the buttons alone — the nudge is
/// what produces a rejected capture two screens later, and by then the shot they could
/// have retaken is gone.
///
/// Retake is first, because the question above it is "does this look right?" and the
/// answer that costs nothing should be the nearest.
///
/// **The checklist is the same three faults the capture step warned about, plus focus.**
/// Repeating them here is not redundancy: at capture they were advice about a photo that
/// did not exist yet, and here they are criteria for one the user can actually look at.
class IdReviewScreen extends StatelessWidget {
  const IdReviewScreen({
    super.key,
    required this.preview,
    required this.onRetake,
    required this.onUse,
    this.onBack,
    this.backLabel,
  });

  /// The captured image, supplied by whoever took it. ONB-8 does not own the camera, so
  /// it does not own the bytes either.
  final Widget preview;

  final VoidCallback onRetake;
  final VoidCallback onUse;

  /// Optional, because this step is reached from the capture screen's own shutter rather
  /// than from a push the user can unwind — a back control is drawn only where the route
  /// has somewhere to send them.
  final VoidCallback? onBack;
  final String? backLabel;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'id_review',
      index: 8,
      count: 10,
      child: QOnboardingScaffold(
        currentStep: 8,
        totalSteps: 10,
        stepLabel: l10n.onbStepIdVerification,
        showStepLabel: true,
        onBack: onBack,
        backLabel: backLabel,
        motifs: QBackdropArrangements.identityPair,
        footer: QOnboardingFooter.none,
        child: QFormLayout(
          // Same variant, same width, same weight — neither is the "real" button.
          primaryAction: QButton.secondary(
            label: l10n.onbIdRetake,
            onPressed: onRetake,
            icon: Icons.refresh,
            analyticsAction: 'retake_id_photo',
          ),
          secondaryAction: QButton.secondary(
            label: l10n.onbIdUsePhoto,
            onPressed: onUse,
            icon: Icons.check,
            analyticsAction: 'use_id_photo',
          ),
          children: <Widget>[
            Text(l10n.onbIdReviewTitle, style: theme.textTheme.headlineLarge),
            const SizedBox(height: AppSpacing.sm),
            Text(l10n.onbIdReviewIntro, style: theme.textTheme.bodyLarge),
            const SizedBox(height: AppSpacing.lg),
            QCard(tone: QCardTone.surface, child: preview),
            const SizedBox(height: AppSpacing.lg),
            // Qee holds the magnifier because the user is being asked to *inspect*
            // something — the pose is the instruction, which is why he sits beside the
            // criteria rather than above the photo.
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const QMascotSlot(
                  pose: QeePose.holdingId,
                  height: AppSizing.illustrationSm,
                  semantics: QImageSemantics.decorative(),
                ),
                const SizedBox(width: AppSpacing.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        l10n.onbIdReviewChecklistTitle,
                        style: theme.textTheme.titleSmall?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      QCheckmarkList(
                        semanticsLabel: l10n.onbIdReviewChecklistTitle,
                        items: <QCheckmarkItem>[
                          QCheckmarkItem(text: l10n.onbIdTipInFocus),
                          QCheckmarkItem(text: l10n.onbIdTipCorners),
                          QCheckmarkItem(text: l10n.onbIdTipGlare),
                          QCheckmarkItem(text: l10n.onbIdTipReadable),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.lg),
          ],
        ),
      ),
    );
  }
}
