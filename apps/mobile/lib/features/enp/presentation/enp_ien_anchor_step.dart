import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_anchor.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/enp/presentation/ien/ien_widgets.dart';
import 'package:mobile/shared/widgets/widgets.dart';

enum _Liveness { unknown, checking, done, needed, refused }

/// Lets the stepper's sticky footer drive the anchor step's main action (spec §4.17 screen
/// 3.4: "Capture my location" lives in the footer, then the footer moves on to "Send sign
/// links"). The step registers itself here and keeps these fields current; with no
/// controller the step draws its own capture button, as it always did.
class IenAnchorController extends ChangeNotifier {
  VoidCallback? _capture;

  /// Liveness is fine and nothing else is in flight.
  bool canCapture = false;
  bool capturing = false;
  bool captured = false;

  void capture() => _capture?.call();

  void _sync({
    required VoidCallback capture,
    required bool canCapture,
    required bool capturing,
    required bool captured,
  }) {
    _capture = capture;
    if (this.canCapture == canCapture &&
        this.capturing == capturing &&
        this.captured == captured) {
      return;
    }
    this.canCapture = canCapture;
    this.capturing = capturing;
    this.captured = captured;
    // Called while the step builds: tell the footer after the frame.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_disposed) notifyListeners();
    });
  }

  bool _disposed = false;

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

/// The anchor step of the in-person card (IEN-7, PAL-139): today's liveness, then a
/// location check, then the anchor itself, with when it was set, how accurate it was and
/// whether it is still fresh. Mirrors `EnpLocationAnchorCard` on the web.
///
/// Reports `ready` (captured and fresh, the web's `enpAnchorReady`) through [onReady] so
/// the card can enable "Send sign links".
class EnpIenAnchorStep extends ConsumerStatefulWidget {
  const EnpIenAnchorStep({
    super.key,
    required this.appointmentId,
    required this.onReady,
    this.locked = false,
    this.controller,
  });

  final String appointmentId;
  final ValueChanged<bool> onReady;

  /// Another action on the card is in flight.
  final bool locked;

  /// When given, the main capture action is the host's (a sticky footer) and this step only
  /// draws "Capture again" after a capture.
  final IenAnchorController? controller;

  @override
  ConsumerState<EnpIenAnchorStep> createState() => _EnpIenAnchorStepState();
}

class _EnpIenAnchorStepState extends ConsumerState<EnpIenAnchorStep> {
  EnpAnchorStatus? _status;
  bool _statusFailed = false;
  _Liveness _liveness = _Liveness.checking;
  bool _capturing = false;
  bool _startingLiveness = false;
  double? _accuracy;
  EnpAnchorFailure? _failure;
  String? _serverError;
  String? _livenessMessage;
  Timer? _staleTimer;
  bool? _reported;

  @override
  void initState() {
    super.initState();
    unawaited(Future<void>.microtask(_refresh));
  }

  @override
  void dispose() {
    _staleTimer?.cancel();
    super.dispose();
  }

  Future<void> _refresh() async {
    await Future.wait([_readStatus(), _readLiveness()]);
  }

  Future<void> _readStatus() async {
    try {
      final status = await ref
          .read(enpAnchorClientProvider)
          .status(widget.appointmentId);
      if (!mounted) return;
      _apply(status);
    } on Object {
      if (mounted) setState(() => _statusFailed = true);
    }
  }

  void _apply(EnpAnchorStatus status) {
    setState(() {
      _status = status;
      _statusFailed = false;
    });
    _report(status.ready);
    _staleTimer?.cancel();
    final at = status.capturedAt;
    if (status.ready && at != null && status.freshnessTtlMinutes > 0) {
      final left =
          at
              .add(Duration(minutes: status.freshnessTtlMinutes))
              .difference(DateTime.now()) +
          const Duration(seconds: 1);
      if (!left.isNegative) {
        _staleTimer = Timer(left, () => unawaited(_readStatus()));
      }
    }
  }

  void _report(bool ready) {
    if (_reported == ready) return;
    _reported = ready;
    // After the frame: this runs inside a build-time setState chain.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) widget.onReady(ready);
    });
  }

  Future<void> _readLiveness() async {
    if (mounted) setState(() => _liveness = _Liveness.checking);
    try {
      final status = await ref.read(dailyLivenessClientProvider).status();
      if (!mounted) return;
      setState(
        () => _liveness = status.isVerified
            ? _Liveness.done
            : status.wasRefused
            ? _Liveness.refused
            : _Liveness.needed,
      );
    } on Object {
      if (mounted) setState(() => _liveness = _Liveness.unknown);
    }
  }

  Future<void> _startLiveness() async {
    if (_startingLiveness) return;
    final l10n = context.l10n;
    setState(() {
      _startingLiveness = true;
      _livenessMessage = null;
    });
    try {
      final outcome = await ref
          .read(dailyLivenessControllerProvider.notifier)
          .start();
      if (!mounted) return;
      switch (outcome) {
        case DailyLivenessStartOutcome.alreadyPassed:
          await _readLiveness();
        case DailyLivenessStartOutcome.opened:
          setState(() => _livenessMessage = l10n.enpIenAnchorLivenessOpened);
        case DailyLivenessStartOutcome.couldNotOpen:
          setState(
            () => _livenessMessage = l10n.enpIenAnchorLivenessCouldNotOpen,
          );
      }
    } on Object catch (e) {
      if (mounted) setState(() => _livenessMessage = enpError(e));
    } finally {
      if (mounted) setState(() => _startingLiveness = false);
    }
  }

  Future<void> _capture() async {
    if (_capturing) return;
    setState(() {
      _capturing = true;
      _failure = null;
      _serverError = null;
    });
    try {
      final pipeline = EnpAnchorPipeline(
        lobby: ref.read(sessionJoinClientProvider),
        location: ref.read(deviceLocationProbeProvider),
        egress: ref.read(publicEgressProbeProvider),
        anchors: ref.read(enpAnchorClientProvider),
      );
      final outcome = await pipeline.capture(widget.appointmentId);
      if (!mounted) return;
      final status = outcome.status;
      if (status != null) {
        _accuracy = outcome.accuracyMeters;
        _apply(status);
        // The write can answer with a lagging view; the read is the authority.
        await _readStatus();
      } else {
        setState(() => _failure = outcome.failure);
      }
    } on Object catch (e) {
      if (mounted) setState(() => _serverError = enpError(e));
    } finally {
      if (mounted) setState(() => _capturing = false);
    }
  }

  String _failureText(EnpAnchorFailure f) {
    final l10n = context.l10n;
    return switch (f) {
      EnpAnchorFailure.behindVpn => l10n.enpIenAnchorVpn,
      EnpAnchorFailure.outside => l10n.enpIenAnchorOutside,
      EnpAnchorFailure.permissionDenied => l10n.enpIenAnchorPermissionDenied,
      EnpAnchorFailure.locationOff => l10n.enpIenAnchorLocationOff,
      EnpAnchorFailure.locationUnavailable => l10n.enpIenAnchorUnavailable,
      EnpAnchorFailure.accuracyLow => l10n.enpIenAnchorAccuracyLow,
      EnpAnchorFailure.notVerified => l10n.enpIenAnchorNotVerified,
    };
  }

  @override
  Widget build(BuildContext context) =>
      QReadableWidth(child: _content(context));

  Widget _content(BuildContext context) {
    final l10n = context.l10n;
    final status = _status;
    final radius = status?.radiusMeters ?? 0;
    final canCapture =
        !widget.locked &&
        !_capturing &&
        _liveness != _Liveness.needed &&
        _liveness != _Liveness.refused &&
        _liveness != _Liveness.checking;
    final error = _failure != null
        ? _failureText(_failure!)
        : _serverError ?? (_statusFailed ? l10n.enpIenAnchorStatusError : null);
    final host = widget.controller;
    if (host != null) {
      host._sync(
        capture: _capture,
        canCapture: canCapture,
        capturing: _capturing,
        captured: status?.captured ?? false,
      );
    }

    final livenessLine = switch (_liveness) {
      _Liveness.done => l10n.enpIenAnchorLivenessDone,
      _Liveness.needed => l10n.enpIenAnchorLivenessNeeded,
      _Liveness.refused => l10n.enpIenAnchorLivenessRefused,
      _Liveness.unknown => l10n.enpIenAnchorLivenessUnknown,
      _Liveness.checking => null,
    };
    final livenessTone = switch (_liveness) {
      _Liveness.done => IenCalloutTone.success,
      _Liveness.checking => IenCalloutTone.info,
      _ => IenCalloutTone.warning,
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          radius > 0
              ? l10n.enpIenAnchorIntro(radius)
              : l10n.enpIenAnchorIntroNoRadius,
        ),
        const SizedBox(height: AppSpacing.xs),
        if (livenessLine != null)
          IenCallout(text: livenessLine, tone: livenessTone, live: true),
        if (_liveness != _Liveness.done && _liveness != _Liveness.checking) ...[
          const SizedBox(height: AppSpacing.xs),
          if (_liveness == _Liveness.needed || _liveness == _Liveness.refused)
            _startingLiveness
                ? QButton.secondary(
                    label: l10n.enpIenAnchorLivenessStart,
                    onPressed: () {},
                    isLoading: true,
                    loadingLabel: l10n.enpIenAnchorLivenessStart,
                  )
                : SizedBox(
                    width: double.infinity,
                    child: OutlinedButton(
                      onPressed: widget.locked ? null : _startLiveness,
                      child: Text(l10n.enpIenAnchorLivenessStart),
                    ),
                  ),
          const SizedBox(height: AppSpacing.xs),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: widget.locked ? null : _readLiveness,
              child: Text(l10n.enpIenAnchorLivenessRecheck),
            ),
          ),
        ],
        if (_livenessMessage != null) ...[
          const SizedBox(height: AppSpacing.xs),
          IenCallout(text: _livenessMessage!, live: true),
        ],
        const SizedBox(height: AppSpacing.xs),
        ..._anchorLines(),
        if (error != null) ...[
          const SizedBox(height: AppSpacing.xs),
          IenCallout(text: error, tone: IenCalloutTone.error, live: true),
        ],
        if (host == null || (status?.captured ?? false)) ...[
          const SizedBox(height: AppSpacing.xs),
          _capturing
              ? QButton.primary(
                  label: l10n.enpIenAnchorCapture,
                  onPressed: () {},
                  isLoading: true,
                  loadingLabel: l10n.enpIenAnchorCapturing,
                )
              : SizedBox(
                  width: double.infinity,
                  child: (status?.captured ?? false)
                      ? OutlinedButton(
                          onPressed: canCapture ? _capture : null,
                          child: Text(l10n.enpIenAnchorRecapture),
                        )
                      : FilledButton(
                          onPressed: canCapture ? _capture : null,
                          child: Text(l10n.enpIenAnchorCapture),
                        ),
                ),
        ],
      ],
    );
  }

  List<Widget> _anchorLines() {
    final l10n = context.l10n;
    final status = _status;
    if (status == null || !status.captured) {
      return [IenCallout(text: l10n.enpIenAnchorNone)];
    }
    final at = status.capturedAt?.toLocal();
    final time = at == null
        ? ''
        : MaterialLocalizations.of(
            context,
          ).formatTimeOfDay(TimeOfDay.fromDateTime(at));
    return [
      IenCallout(
        text: time.isNotEmpty
            ? l10n.enpIenAnchorSet(time)
            : l10n.enpIenAnchorNone,
        tone: status.fresh ? IenCalloutTone.success : IenCalloutTone.warning,
        trailing: IenPill(
          label: status.fresh ? 'Valid' : 'Expired',
          tone: status.fresh ? IenCalloutTone.success : IenCalloutTone.warning,
          icon: status.fresh ? Icons.check : Icons.schedule,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (_accuracy != null)
              Text(l10n.enpIenAnchorAccuracy(_accuracy!.round())),
            Semantics(
              liveRegion: true,
              child: status.fresh
                  ? Text(l10n.enpIenAnchorFresh(status.freshnessTtlMinutes))
                  : Text(l10n.enpIenAnchorStale(status.freshnessTtlMinutes)),
            ),
          ],
        ),
      ),
    ];
  }
}
