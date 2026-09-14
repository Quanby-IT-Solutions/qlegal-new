import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/features/onboarding/presentation/widgets/id_capture_content.dart';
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
  static const double captureButtonSize = IdCaptureContent.captureButtonSize;

  @override
  Widget build(BuildContext context) {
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
                  child: IdCaptureContent(
                    side: side,
                    onCapture: onCapture,
                    onChooseFromGallery: onChooseFromGallery,
                    rejection: rejection,
                    isCapturing: isCapturing,
                    isProviderAvailable: isProviderAvailable,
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
