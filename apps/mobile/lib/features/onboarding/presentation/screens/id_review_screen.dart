import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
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
class IdReviewScreen extends StatelessWidget {
  const IdReviewScreen({
    super.key,
    required this.preview,
    required this.onRetake,
    required this.onUse,
  });

  /// The captured image, supplied by whoever took it. ONB-8 does not own the camera, so
  /// it does not own the bytes either.
  final Widget preview;

  final VoidCallback onRetake;
  final VoidCallback onUse;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      key: const Key('id-review-screen'),
      flow: 'onboarding',
      step: 'id_review',
      index: 8,
      count: 10,
      child: Scaffold(
        body: SafeArea(
          child: QReadableWidth(
            child: Column(
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.xl,
                    AppSpacing.xl,
                    AppSpacing.xl,
                    0,
                  ),
                  child: QStepProgressBar(
                    key: const Key('id-review-progress'),
                    currentStep: 8,
                    totalSteps: 10,
                    stepLabel: l10n.onbStepIdVerification,
                    showStepLabel: false,
                  ),
                ),
                Expanded(
                  child: Center(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.xl,
                        AppSpacing.sm,
                        AppSpacing.xl,
                        0,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: <Widget>[
                          Text(
                            l10n.onbIdReviewTitle,
                            key: const Key('id-review-title'),
                            style: theme.textTheme.headlineSmall,
                          ),
                          const SizedBox(height: AppSpacing.md),
                          QCard(
                            key: const Key('id-review-last-content'),
                            tone: QCardTone.surface,
                            child: ConstrainedBox(
                              constraints: const BoxConstraints(
                                minHeight: AppSizing.signaturePadMinHeight,
                              ),
                              child: AspectRatio(
                                aspectRatio: 0.79,
                                // The photo of the ID is a picture: whatever is printed on
                                // it is not the user's text and does not grow with the OS
                                // text size. Left to scale, a fixed-ratio preview whose
                                // contents are laid out as text overflowed at 200%.
                                child: MediaQuery.withNoTextScaling(
                                  child: preview,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),
                          QButton.secondary(
                            key: const Key('id-review-primary'),
                            label: l10n.onbIdRetake,
                            onPressed: onRetake,
                            icon: Icons.refresh,
                            analyticsAction: 'retake_id_photo',
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          QButton.secondary(
                            key: const Key('id-review-secondary'),
                            label: l10n.onbIdUsePhoto,
                            onPressed: onUse,
                            icon: Icons.check,
                            analyticsAction: 'use_id_photo',
                          ),
                          const SizedBox(height: AppSpacing.sm),
                        ],
                      ),
                    ),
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
