import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_card.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_state.dart';

/// Card stack container for incoming requests: front card full size + up to 2
/// peeking edges behind (10 dp / 20 dp above, inset 12 dp per layer), swipe
/// left/right between visible cards, and a per-front-card 60 s fill timer with
/// pause/resume and 240 ms timeout slide-out.
class IncomingRequestStack extends StatefulWidget {
  const IncomingRequestStack({
    super.key,
    required this.state,
    required this.reviewOpen,
    required this.onNotNow,
    required this.onApprove,
    required this.onReview,
    required this.onOk,
    required this.onLater,
    required this.onSendQuote,
    required this.onBrowseOpen,
    required this.onPrevious,
    required this.onNext,
    required this.onTimedOut,
  });

  final IncomingRequestState state;
  final bool reviewOpen;
  final VoidCallback onNotNow;
  final VoidCallback onApprove;
  final VoidCallback onReview;
  final VoidCallback onOk;
  final VoidCallback onLater;
  final VoidCallback onSendQuote;
  final VoidCallback onBrowseOpen;
  final VoidCallback onPrevious;
  final VoidCallback onNext;
  final VoidCallback onTimedOut;

  @override
  State<IncomingRequestStack> createState() => _IncomingRequestStackState();
}

class _IncomingRequestStackState extends State<IncomingRequestStack>
    with TickerProviderStateMixin {
  static const int _windowSeconds = 60;
  static const int _urgentThresholdSeconds = 10;
  static const Duration _slideDuration = Duration(milliseconds: 240);

  late final AnimationController _timerController;
  late final AnimationController _slideController;
  late final Animation<Offset> _slideAnimation;

  String? _frontCardId;
  int _frontIndex = 0;
  bool _isTouched = false;
  bool _isSwiping = false;
  double _dragOffset = 0;
  bool _slidingOut = false;
  bool _announcedTenSeconds = false;
  String? _activePauseReason;

  static String _shortId(String id) =>
      id.length <= 6 ? id : id.substring(id.length - 6);

  @override
  void initState() {
    super.initState();
    _timerController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: _windowSeconds),
    );
    _timerController.addListener(_onTimerTick);
    _timerController.addStatusListener(_onTimerStatus);

    _slideController = AnimationController(
      vsync: this,
      duration: _slideDuration,
    );
    _slideAnimation = Tween<Offset>(
      begin: Offset.zero,
      end: const Offset(1.15, 0),
    ).animate(
      CurvedAnimation(parent: _slideController, curve: Curves.easeInCubic),
    );

    _frontCardId = widget.state.frontItem?.id;
    _frontIndex = widget.state.clampedFrontIndex;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncTimerRunning();
  }

  @override
  void didUpdateWidget(covariant IncomingRequestStack oldWidget) {
    super.didUpdateWidget(oldWidget);
    final String? nextId = widget.state.frontItem?.id;
    final int nextIndex = widget.state.clampedFrontIndex;
    if (nextId != _frontCardId || nextIndex != _frontIndex) {
      _frontCardId = nextId;
      _frontIndex = nextIndex;
      _resetForFrontCard();
    } else {
      _syncTimerRunning();
    }
  }

  @override
  void dispose() {
    _timerController.removeListener(_onTimerTick);
    _timerController.removeStatusListener(_onTimerStatus);
    _timerController.dispose();
    _slideController.dispose();
    super.dispose();
  }

  void _resetForFrontCard() {
    _slidingOut = false;
    _announcedTenSeconds = false;
    _activePauseReason = null;
    _dragOffset = 0;
    _isSwiping = false;
    _slideController.value = 0;
    _timerController.value = 0;
    _syncTimerRunning();
  }

  String? _computePauseReason() {
    final IncomingRequestItem? front = widget.state.frontItem;
    if (front == null ||
        front.phase != IncomingRequestPhase.offer ||
        front.busy) {
      return 'phase_or_busy';
    }
    if (_slidingOut) return 'sliding_out';
    if (widget.reviewOpen) return 'review_open';
    if (_isTouched) return 'touch';
    if (_isSwiping) return 'swipe';
    if (mounted && MediaQuery.accessibleNavigationOf(context)) {
      return 'screen_reader';
    }
    return null;
  }

  void _syncTimerRunning() {
    if (!mounted) return;
    final String? nextReason = _computePauseReason();
    final String sid = _shortId(_frontCardId ?? '');

    if (nextReason != null) {
      if (_timerController.isAnimating) {
        _timerController.stop();
      }
      if (_activePauseReason != nextReason) {
        if (nextReason != 'sliding_out') {
          debugPrint('[incoming] timer paused id=$sid reason=$nextReason');
        }
        _activePauseReason = nextReason;
      }
      return;
    }

    if (_activePauseReason != null) {
      final String prevReason = _activePauseReason!;
      _activePauseReason = null;
      if (prevReason != 'sliding_out') {
        debugPrint('[incoming] timer resumed id=$sid reason=$prevReason');
      }
    }
    if (!_timerController.isAnimating && !_timerController.isCompleted) {
      unawaited(_timerController.forward());
    }
  }

  void _onTimerTick() {
    if (!mounted) return;
    final int remaining =
        (_windowSeconds - (_timerController.value * _windowSeconds))
            .ceil()
            .clamp(0, _windowSeconds);
    if (remaining <= _urgentThresholdSeconds &&
        remaining > 0 &&
        !_announcedTenSeconds) {
      _announcedTenSeconds = true;
      unawaited(
        QSemantics.announce(
          context,
          context.l10n.enpIncomingTenSecondsLeft,
          assertiveness: Assertiveness.polite,
        ),
      );
    }
  }

  void _onTimerStatus(AnimationStatus status) {
    if (status != AnimationStatus.completed || _slidingOut || !mounted) return;
    final IncomingRequestItem? front = widget.state.frontItem;
    if (front == null || front.phase != IncomingRequestPhase.offer) return;

    _slidingOut = true;
    final bool reduceMotion = MediaQuery.disableAnimationsOf(context);
    if (reduceMotion) {
      widget.onTimedOut();
      return;
    }
    unawaited(
      _slideController.forward(from: 0).then((_) {
        if (mounted && _slidingOut) {
          widget.onTimedOut();
        }
      }),
    );
  }

  void _onHorizontalDragStart(DragStartDetails details) {
    if (widget.state.visibleCount <= 1 ||
        widget.state.phase != IncomingRequestPhase.offer) {
      return;
    }
    setState(() {
      _isSwiping = true;
      _dragOffset = 0;
    });
    _syncTimerRunning();
  }

  void _onHorizontalDragUpdate(DragUpdateDetails details) {
    if (!_isSwiping) return;
    setState(() {
      _dragOffset = (_dragOffset + details.delta.dx).clamp(-96.0, 96.0);
    });
  }

  void _onHorizontalDragEnd(DragEndDetails details) {
    if (!_isSwiping) return;
    final double velocity = details.primaryVelocity ?? 0;
    final double offset = _dragOffset;
    setState(() {
      _isSwiping = false;
      _dragOffset = 0;
    });
    _syncTimerRunning();

    if (velocity < -200 || offset < -48) {
      widget.onNext();
    } else if (velocity > 200 || offset > 48) {
      widget.onPrevious();
    }
  }

  void _onHorizontalDragCancel() {
    if (!_isSwiping) return;
    setState(() {
      _isSwiping = false;
      _dragOffset = 0;
    });
    _syncTimerRunning();
  }

  @override
  Widget build(BuildContext context) {
    final IncomingRequestState state = widget.state;
    if (!state.visible || state.frontItem == null) {
      return const SizedBox.shrink();
    }

    final bool reduceMotion = MediaQuery.disableAnimationsOf(context);
    final int peekCount = (state.visibleCount - 1).clamp(0, 2);
    final double topInset = peekCount * 10.0;
    final bool canSwipe =
        state.visibleCount > 1 && state.phase == IncomingRequestPhase.offer;

    return Stack(
      clipBehavior: Clip.none,
      children: <Widget>[
        if (peekCount >= 2)
          const Positioned(
            top: 0,
            left: 24,
            right: 24,
            height: 48,
            child: _PeekEdge(),
          ),
        if (peekCount >= 1)
          Positioned(
            top: (peekCount - 1) * 10.0,
            left: 12,
            right: 12,
            height: 48,
            child: const _PeekEdge(),
          ),
        Padding(
          padding: EdgeInsets.only(top: topInset),
          child: SlideTransition(
            position: _slideAnimation,
            child: Transform.translate(
              offset: Offset(reduceMotion ? 0 : _dragOffset * 0.45, 0),
              child: Listener(
                onPointerDown: (_) {
                  if (!_isTouched) {
                    _isTouched = true;
                    _syncTimerRunning();
                  }
                },
                onPointerUp: (_) {
                  if (_isTouched) {
                    _isTouched = false;
                    _syncTimerRunning();
                  }
                },
                onPointerCancel: (_) {
                  if (_isTouched) {
                    _isTouched = false;
                    _syncTimerRunning();
                  }
                },
                child: GestureDetector(
                  behavior: HitTestBehavior.translucent,
                  onHorizontalDragStart:
                      canSwipe ? _onHorizontalDragStart : null,
                  onHorizontalDragUpdate:
                      canSwipe ? _onHorizontalDragUpdate : null,
                  onHorizontalDragEnd: canSwipe ? _onHorizontalDragEnd : null,
                  onHorizontalDragCancel:
                      canSwipe ? _onHorizontalDragCancel : null,
                  child: AnimatedBuilder(
                    animation: _timerController,
                    builder: (BuildContext context, Widget? _) {
                      final int remainingSeconds =
                          (_windowSeconds -
                                  (_timerController.value * _windowSeconds))
                              .ceil()
                              .clamp(0, _windowSeconds);
                      final int elapsedSeconds =
                          (_windowSeconds - remainingSeconds).clamp(
                            0,
                            _windowSeconds,
                          );
                      final double progress = reduceMotion
                          ? elapsedSeconds / _windowSeconds
                          : _timerController.value;
                      final bool urgent =
                          remainingSeconds <= _urgentThresholdSeconds;

                      return IncomingRequestCard(
                        state: state,
                        timerProgress: progress,
                        remainingSeconds: remainingSeconds,
                        timerUrgent: urgent,
                        onNotNow: widget.onNotNow,
                        onApprove: widget.onApprove,
                        onReview: widget.onReview,
                        onOk: widget.onOk,
                        onLater: widget.onLater,
                        onSendQuote: widget.onSendQuote,
                        onBrowseOpen: widget.onBrowseOpen,
                        onPrevious: widget.onPrevious,
                        onNext: widget.onNext,
                      );
                    },
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _PeekEdge extends StatelessWidget {
  const _PeekEdge();

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: ExcludeSemantics(
        child: DecoratedBox(
          decoration: const BoxDecoration(
            color: AppPalette.white,
            borderRadius: BorderRadius.vertical(
              top: Radius.circular(AppRadius.card),
            ),
            border: Border(
              top: BorderSide(color: AppSemanticColors.disabledSurface),
              left: BorderSide(color: AppSemanticColors.disabledSurface),
              right: BorderSide(color: AppSemanticColors.disabledSurface),
            ),
            boxShadow: <BoxShadow>[
              BoxShadow(
                offset: Offset(0, -2),
                blurRadius: 12,
                color: Color(0x240B2A68),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
