import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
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
  ///
  /// Sized to the reference's proportion of the page rather than to the old 240, which
  /// took a third of the viewport and pushed the briefing below the fold.
  static const double faceCircleSize = 120;

  /// How far the framing brackets sit inside the circle's bounding box.
  ///
  /// The corners of that box are outside the circle; at this inset the brackets land on
  /// the inscribed square, which is where the reference draws them and the only place
  /// they read as a frame around a face rather than as marks floating beside one.
  static const double faceBracketInset = faceCircleSize * 0.2;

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
        // The campaign band is pinned below everything so FND-4's pill floats over
        // artwork rather than over the primary action. See [QCampaignFooter].
        body: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppLayout.pageGutter,
                  AppSpacing.xs,
                  AppLayout.pageGutter,
                  0,
                ),
                child: Column(
                  key: const Key('liveness-header'),
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    QBrandLockup(
                      height: AppSizing.brandLockupHeight,
                      semantics: QImageSemantics.informative(l10n.appTitle),
                    ),
                    Row(
                      children: <Widget>[
                        QBackControl(
                          label: l10n.commonBack,
                          onPressed: widget.onBack,
                          showLabel: false,
                        ),
                        const SizedBox(width: AppSpacing.xxs),
                        // The name of the check, beside the way out of it. A heading
                        // rather than body text: it is what a screen reader should land
                        // on when the user asks what this screen is.
                        Expanded(
                          child: Semantics(
                            header: true,
                            child: Text(
                              l10n.onbLivenessEyebrow,
                              style: theme.textTheme.titleLarge?.copyWith(
                                color: theme.colorScheme.secondary,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              Expanded(
                child: QFormLayout(
                  // The header above already carries the page's top gap; the form's own
                  // would double it and the reassurance card is what falls off the bottom.
                  padding: AppLayout.pagePadding.copyWith(top: AppSpacing.sm),
                  primaryAction: QButton.primary(
                    key: const Key('liveness-primary'),
                    label: counting
                        ? l10n.onbLivenessCountdown(_secondsLeft)
                        : l10n.onbLivenessStart,
                    onPressed: widget.isRunning || counting
                        ? null
                        : _beginReadiness,
                    icon: Icons.arrow_forward,
                    iconAlignment: IconAlignment.end,
                    disabledReason: counting
                        ? l10n.onbLivenessReadyBody
                        : (widget.isRunning ? l10n.shellLoadingBody : null),
                    analyticsAction: 'start_liveness_check',
                  ),
                  // SF-35: one tap, and present before any failure.
                  //
                  // **The link, and then the sentence that makes it an equal route.**
                  // The reference draws the link alone; AC 6 asks for the alternative to
                  // be framed as equivalent rather than as a concession, and a bare link
                  // says nothing about what taking it costs. One line does.
                  secondaryAction: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      QButton.tertiary(
                        label: l10n.onbLivenessAssistedAction,
                        onPressed: widget.onRequestAssistance,
                        fullWidth: true,
                        analyticsAction: 'request_assisted_verification',
                      ),
                      Text(
                        l10n.onbLivenessAssistedBody,
                        textAlign: TextAlign.center,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                  children: <Widget>[
                    Text(
                      key: const Key('liveness-title'),
                      l10n.onbLivenessTitle,
                      style: theme.textTheme.displaySmall,
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      l10n.onbLivenessIntro,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xs),

                    Center(child: _FaceCircle(isActive: widget.isRunning)),
                    const SizedBox(height: AppSpacing.xs),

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
                      const SizedBox(height: AppSpacing.sm),
                      _ProgressDots(current: step.position),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    if (_failureMessage != null) ...<Widget>[
                      _FailureNotice(message: _failureMessage!),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    // The briefing, read before the camera opens. **Not the same thing
                    // as the instructions delivered during the check**, which arrive one
                    // at a time because SF-18 forbids a list to remember while a camera
                    // is watching you — nothing is watching yet.
                    //
                    // No chevrons: these rows lead nowhere, and [QJourneyRow] draws one
                    // only for a row that does.
                    for (final (
                          int number,
                          String icon,
                          String title,
                          String detail,
                        )
                        in <(int, String, String, String)>[
                          (
                            1,
                            QIcons.profile,
                            l10n.onbLivenessPrepCentreTitle,
                            l10n.onbLivenessPrepCentreDetail,
                          ),
                          (
                            2,
                            QIcons.camera,
                            l10n.onbLivenessPrepCameraTitle,
                            l10n.onbLivenessPrepCameraDetail,
                          ),
                          (
                            3,
                            QIcons.liveness,
                            l10n.onbLivenessPrepTurnTitle,
                            l10n.onbLivenessPrepTurnDetail,
                          ),
                        ]) ...<Widget>[
                      QJourneyRow(
                        icon: icon,
                        number: number,
                        title: title,
                        detail: detail,
                      ),
                      const SizedBox(height: AppSizing.minNeighbourSpacing),
                    ],

                    QJourneyRow(
                      key: const Key('liveness-last-content'),
                      icon: QIcons.support,
                      title: l10n.onbLivenessDurationTitle,
                      detail: l10n.onbLivenessDurationBody,
                      tone: QCardTone.tinted,
                      showDivider: true,
                    ),
                  ],
                ),
              ),
              const QCampaignFooter(),
            ],
          ),
        ),
      ),
    );
  }
}

/// The face circle, as drawn: a ringed portrait area with framing brackets at its corners.
///
/// **A target, not a preview.** There is no camera behind it — the provider's own
/// full-screen check is what the primary action opens (INT-03) — so it shows where a face
/// will go rather than pretending to show one. The brackets are the reference's, and they
/// are what makes the circle read as a frame instead of an avatar.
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
        child: Stack(
          alignment: Alignment.center,
          children: <Widget>[
            DecoratedBox(
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: theme.colorScheme.primaryContainer,
                border: Border.all(
                  color: isActive
                      ? theme.colorScheme.primary
                      : theme.colorScheme.primaryContainer,
                  width: AppSizing.captureRingWidth,
                ),
              ),
              child: const Center(
                child: QIcon(
                  QIcons.faceVerification,
                  size: AppSizing.illustrationSm,
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(LivenessScreen.faceBracketInset),
              child: CustomPaint(
                size: Size.square(LivenessScreen.faceCircleSize),
                painter: _FrameBrackets(colour: theme.colorScheme.primary),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The four corner brackets of the face frame.
///
/// Painted rather than assembled from boxes: four L-shapes are one path each, and four
/// nested `Align`ed borders would be twelve widgets to say the same thing.
class _FrameBrackets extends CustomPainter {
  const _FrameBrackets({required this.colour});

  final Color colour;

  @override
  void paint(Canvas canvas, Size size) {
    final Paint paint = Paint()
      ..color = colour
      ..strokeWidth = AppSizing.borderWidthSelected * 2
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;
    final double arm = size.width / 6;

    for (final (double x, double dx) in <(double, double)>[
      (0, 1),
      (size.width, -1),
    ]) {
      for (final (double y, double dy) in <(double, double)>[
        (0, 1),
        (size.height, -1),
      ]) {
        canvas.drawPath(
          Path()
            ..moveTo(x, y + arm * dy)
            ..lineTo(x, y)
            ..lineTo(x + arm * dx, y),
          paint,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_FrameBrackets oldDelegate) =>
      oldDelegate.colour != colour;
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
