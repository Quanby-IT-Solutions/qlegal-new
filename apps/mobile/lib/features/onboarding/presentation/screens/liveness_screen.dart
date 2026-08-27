import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/liveness.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 9 — Liveness check (FR-ON-09, SF-18, SF-23, SF-31, SF-32, SF-35).
///
/// **The step most likely to exclude the people this product exists for**, and the ticket
/// says so in its first line. Four things follow from that, and none is decoration:
///
/// * **One instruction at a time, in large type** (SF-18). Not a list to remember while a
///   camera watches you.
/// * **Multi-modal delivery through FND-3** (SF-32). Every instruction is announced and
///   accompanied by a haptic — and both go through `FeedbackService`, so a user who turned
///   feedback off is not buzzed anyway. Reaching for `HapticFeedback` directly here would
///   break the setting quietly, which is why SF-32 names this screen.
/// * **An unhurried readiness cue** the user starts themselves (AC 3). The check begins
///   when they say so, not when the screen decides.
/// * **The assisted alternative is on screen from the beginning** (SF-35, AC 6) — not
///   revealed after three failures. Someone who already knows they cannot do this should
///   not have to fail three times to be told there is another way.
class LivenessScreen extends StatefulWidget {
  const LivenessScreen({
    super.key,
    required this.onStart,
    required this.onRequestAssistance,
    required this.onBack,
    required this.feedback,
    this.failure,
    this.isRunning = false,
    this.currentStep,
    this.readinessCue = kLivenessReadinessCue,
  });

  /// Begins the provider's check. Called after the readiness cue completes.
  final VoidCallback onStart;

  /// SF-35's one tap. Present from the start.
  final VoidCallback onRequestAssistance;

  final VoidCallback onBack;

  /// FND-3's service. Injected rather than read from a provider so the delivery is
  /// assertable — SF-32 is about what actually fires, not about what was intended.
  final FeedbackService feedback;

  final LivenessFailure? failure;

  /// Whether the provider's check is running, and which instruction is showing.
  final bool isRunning;
  final LivenessStep? currentStep;

  final Duration readinessCue;

  /// The face circle. Annex A draws Qee inside it; the provider's viewfinder replaces
  /// that when INT-03 lands.
  static const double faceCircleSize = 240;

  @override
  State<LivenessScreen> createState() => _LivenessScreenState();
}

class _LivenessScreenState extends State<LivenessScreen> {
  Timer? _countdown;
  int _secondsLeft = 0;
  LivenessStep? _announced;

  @override
  void didUpdateWidget(LivenessScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    _deliverIfChanged();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _deliverIfChanged();
  }

  /// SF-32 — every instruction arrives in more than one channel.
  ///
  /// Announced *and* felt. The announcement is what a screen reader speaks, so a separate
  /// text-to-speech would say the same sentence twice to the users most likely to be
  /// using one; the haptic is what reaches someone who is looking at the camera rather
  /// than the screen, which on this screen is everyone.
  void _deliverIfChanged() {
    final LivenessStep? step = widget.currentStep;
    if (step == null || step == _announced) return;
    _announced = step;

    QSemantics.announce(
      context,
      _instructionFor(step),
      assertiveness: Assertiveness.assertive,
    );
    // Through FND-3, never directly: a user who turned feedback off must not be buzzed
    // by the one screen that decided it knew better.
    widget.feedback.fire(FeedbackMoment.stepCompleted);
  }

  String _instructionFor(LivenessStep step) => switch (step) {
    LivenessStep.centre => context.l10n.onbLivenessStepCentre,
    LivenessStep.turnRight => context.l10n.onbLivenessStepTurnRight,
    LivenessStep.turnLeft => context.l10n.onbLivenessStepTurnLeft,
  };

  String? get _failureMessage {
    final LivenessFailure? failure = widget.failure;
    if (failure == null) return null;
    final AppL10n l10n = context.l10n;
    return switch (failure) {
      LivenessFailure.faceNotFound => l10n.onbLivenessFailFaceNotFound,
      LivenessFailure.tooFast => l10n.onbLivenessFailTooFast,
      LivenessFailure.tooDark => l10n.onbLivenessFailTooDark,
      LivenessFailure.unclear => l10n.onbLivenessFailUnclear,
    };
  }

  void _beginReadiness() {
    setState(() => _secondsLeft = widget.readinessCue.inSeconds);
    QSemantics.announce(context, context.l10n.onbLivenessReadyBody);

    _countdown?.cancel();
    _countdown = Timer.periodic(const Duration(seconds: 1), (Timer timer) {
      if (!mounted) return;
      setState(() => _secondsLeft--);
      if (_secondsLeft <= 0) {
        timer.cancel();
        widget.onStart();
        return;
      }
      QSemantics.announce(
        context,
        context.l10n.onbLivenessCountdown(_secondsLeft),
      );
    });
  }

  @override
  void dispose() {
    _countdown?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final LivenessStep? step = widget.currentStep;
    final bool counting = _secondsLeft > 0;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'liveness',
      index: 9,
      count: 10,
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.md,
                  AppSpacing.lg,
                  0,
                ),
                child: QStepProgressBar(
                  currentStep: 9,
                  totalSteps: 10,
                  stepLabel: l10n.onbStepLiveness,
                  showStepLabel: false,
                ),
              ),
              Align(
                alignment: Alignment.centerLeft,
                child: Padding(
                  padding: const EdgeInsets.only(left: AppSpacing.sm),
                  child: QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                  ),
                ),
              ),
              Expanded(
                child: QFormLayout(
                  primaryAction: QButton.primary(
                    label: counting
                        ? l10n.onbLivenessCountdown(_secondsLeft)
                        : l10n.onbLivenessStart,
                    onPressed: widget.isRunning || counting
                        ? null
                        : _beginReadiness,
                    icon: Icons.videocam_outlined,
                    disabledReason: counting
                        ? l10n.onbLivenessReadyBody
                        : (widget.isRunning ? l10n.shellLoadingBody : null),
                    analyticsAction: 'start_liveness_check',
                  ),
                  // SF-35: one tap, and present before any failure.
                  secondaryAction: QButton.tertiary(
                    label: l10n.onbLivenessAssistedAction,
                    onPressed: widget.onRequestAssistance,
                    fullWidth: true,
                    analyticsAction: 'request_assisted_verification',
                  ),
                  children: <Widget>[
                    Text(
                      l10n.onbLivenessTitle,
                      style: theme.textTheme.headlineSmall,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      l10n.onbLivenessIntro,
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: AppSpacing.lg),

                    Center(child: _FaceCircle(isActive: widget.isRunning)),
                    const SizedBox(height: AppSpacing.lg),

                    if (step != null) ...<Widget>[
                      // SF-18: exactly one, and in the largest type on the screen —
                      // someone holding a phone at arm's length reads this, not the
                      // heading.
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          _instructionFor(step),
                          style: theme.textTheme.titleLarge,
                          textAlign: TextAlign.center,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      _ProgressDots(current: step.position),
                      const SizedBox(height: AppSpacing.lg),
                    ],

                    if (_failureMessage != null) ...<Widget>[
                      _FailureNotice(message: _failureMessage!),
                      const SizedBox(height: AppSpacing.lg),
                    ],

                    QGuidanceSlot(
                      title: l10n.onbLivenessAssistedTitle,
                      message: l10n.onbLivenessAssistedBody,
                      tone: QCardTone.tinted,
                    ),
                    const SizedBox(height: AppSpacing.lg),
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

/// The face circle, as drawn.
class _FaceCircle extends StatelessWidget {
  const _FaceCircle({required this.isActive});

  final bool isActive;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return ExcludeSemantics(
      child: SizedBox(
        width: LivenessScreen.faceCircleSize,
        height: LivenessScreen.faceCircleSize,
        child: DecoratedBox(
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(
              color: theme.colorScheme.primary,
              width: AppSizing.borderWidthSelected,
            ),
          ),
          child: const Center(
            child: QMascotSlot(
              pose: QeePose.headTurn,
              height: 180,
              // DES-11: on *this* screen the mascot is informative — it shows which way
              // to turn, which is the instruction. The description is the catalogue's,
              // supplied when the artwork is (open item #13, WN-025).
              semantics: QImageSemantics.decorative(),
            ),
          ),
        ),
      ),
    );
  }
}

/// The progress dots, and their words.
///
/// SF-30: a row of dots tells a screen-reader user nothing, so the group carries the
/// sentence and the dots themselves are excluded.
class _ProgressDots extends StatelessWidget {
  const _ProgressDots({required this.current});

  final int current;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      label: context.l10n.onbLivenessProgress(current, LivenessStep.count),
      excludeSemantics: true,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: <Widget>[
          for (int i = 1; i <= LivenessStep.count; i++)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xs),
              child: QMotion(
                duration: AppMotion.fast,
                // Decorative: under Reduce Motion this stops animating entirely, which
                // is SF-31's "removed outright" for motion that carries no information
                // the words do not already carry.
                kind: MotionKind.decorative,
                child: Container(
                  key: ValueKey<bool>(i <= current),
                  width: AppSpacing.sm,
                  height: AppSpacing.sm,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: i <= current
                        ? theme.colorScheme.primary
                        : theme.colorScheme.surfaceContainerHighest,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _FailureNotice extends StatelessWidget {
  const _FailureNotice({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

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
