import 'package:flutter/widgets.dart';

import 'package:mobile/core/analytics/analytics_event.dart';
import 'package:mobile/core/analytics/analytics_service.dart';
import 'package:mobile/core/analytics/analytics_value.dart';

/// Where in a flow the user is, for events that need to say so.
@immutable
class AnalyticsStepContext {
  const AnalyticsStepContext({
    required this.flow,
    required this.step,
    this.index,
    this.count,
  });

  /// `onboarding`, `notarisation` — a vocabulary token (see [AnalyticsValue.token]).
  final String flow;

  /// `welcome`, `id_capture` — the step's stable name, never its heading. A heading is
  /// display copy: it is translated, it is rewritten by the Copy Deck, and it can carry
  /// interpolated user data. A funnel built on headings breaks on the first of those.
  final String step;

  final int? index;
  final int? count;

  /// The step parameters, ready to merge into any event's payload.
  Map<AnalyticsParam, AnalyticsValue>
  get parameters => <AnalyticsParam, AnalyticsValue>{
    AnalyticsParam.flow: AnalyticsValue.token(flow),
    AnalyticsParam.step: AnalyticsValue.token(step),
    if (index != null) AnalyticsParam.stepIndex: AnalyticsValue.count(index!),
    if (count != null) AnalyticsParam.stepCount: AnalyticsValue.count(count!),
  };

  @override
  bool operator ==(Object other) =>
      other is AnalyticsStepContext &&
      other.flow == flow &&
      other.step == step &&
      other.index == index &&
      other.count == count;

  @override
  int get hashCode => Object.hash(flow, step, index, count);
}

/// Carries the analytics service and the current step down the tree.
///
/// NFR-REL-06 requires events to "fire from the shared components … so screens inherit
/// tracking rather than adding it per screen". A component cannot read a Riverpod
/// provider without becoming a `ConsumerWidget`, and FND-1's library is deliberately free
/// of state-management dependencies, so the service travels the way the theme does:
/// through the element tree, reachable from any `BuildContext`.
///
/// The consequence worth stating: **a component in a tree with no scope emits nothing and
/// still works.** The component gallery has no scope, and every widget test that predates
/// OBS-1 still passes untouched. Instrumentation that breaks a widget the moment it is
/// rendered outside the app is instrumentation that screens learn to avoid.
class AnalyticsScope extends InheritedWidget {
  const AnalyticsScope({
    super.key,
    required this.service,
    this.step,
    required super.child,
  });

  final AnalyticsService service;

  /// The step, when one is in progress. `null` outside a [QAnalyticsStep].
  final AnalyticsStepContext? step;

  static AnalyticsScope? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<AnalyticsScope>();

  static final AnalyticsService _disabled = AnalyticsService.disabled();

  /// The service, or one that emits nothing when there is no scope.
  static AnalyticsService serviceOf(BuildContext context) =>
      maybeOf(context)?.service ?? _disabled;

  /// The current step, or `null`.
  static AnalyticsStepContext? stepOf(BuildContext context) =>
      maybeOf(context)?.step;

  @override
  bool updateShouldNotify(AnalyticsScope oldWidget) =>
      oldWidget.service != service || oldWidget.step != step;
}

/// The handle a screen uses to say how its step ended.
abstract interface class AnalyticsStepHandle {
  /// The step finished and the user moved forward.
  void completed();

  /// The step was attempted again after a failure, with a classified [reason].
  void retried({String? reason});
}

/// Wraps one step of a flow and emits its funnel events (NFR-REL-06).
///
/// A screen wraps its body in this and gets four of the six funnel events for free:
/// **view** on mount, **abandon** on dispose without completion, **resume** when the step
/// is re-entered from a saved position, and the duration on all of them. Only
/// [AnalyticsStepHandle.completed] needs a call, because only the screen knows what
/// finished means.
///
/// **Drop-off is measured by dispose, not by a screen remembering to report it.** That is
/// the whole reason this is a widget: a user who abandons onboarding does not tap
/// anything, so an event that depends on a tap cannot exist. The one event OBJ-03 most
/// needs is the one no screen can be trusted to send.
class QAnalyticsStep extends StatefulWidget {
  const QAnalyticsStep({
    super.key,
    required this.flow,
    required this.step,
    required this.child,
    this.index,
    this.count,
    this.isResumed = false,
  });

  final String flow;
  final String step;
  final int? index;
  final int? count;

  /// The user re-entered this step from a saved position (ONB-11). Emits `flow_resumed`
  /// before `step_viewed`, so the funnel can tell a resume from a fresh start.
  final bool isResumed;

  final Widget child;

  /// The handle for the nearest enclosing step, or `null`.
  static AnalyticsStepHandle? maybeOf(BuildContext context) =>
      context.findAncestorStateOfType<_QAnalyticsStepState>();

  @override
  State<QAnalyticsStep> createState() => _QAnalyticsStepState();
}

class _QAnalyticsStepState extends State<QAnalyticsStep>
    implements AnalyticsStepHandle {
  final Stopwatch _elapsed = Stopwatch();
  AnalyticsService? _service;
  bool _completed = false;
  bool _viewed = false;

  AnalyticsStepContext get _context => AnalyticsStepContext(
    flow: widget.flow,
    step: widget.step,
    index: widget.index,
    count: widget.count,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Resolved here rather than in `initState` because an `InheritedWidget` is not
    // reachable from `initState`, and held rather than re-read because `dispose` runs
    // after the element is unmounted, when the tree can no longer be walked.
    _service = AnalyticsScope.serviceOf(context);
    if (_viewed) return;
    _viewed = true;
    _elapsed.start();
    if (widget.isResumed) {
      _service!.log(
        AnalyticsEvent.flowResumed,
        parameters: _context.parameters,
      );
    }
    _service!.log(AnalyticsEvent.stepViewed, parameters: _context.parameters);
  }

  @override
  void completed() {
    if (_completed) return;
    _completed = true;
    _elapsed.stop();
    _service?.log(
      AnalyticsEvent.stepCompleted,
      parameters: <AnalyticsParam, AnalyticsValue>{
        ..._context.parameters,
        AnalyticsParam.durationMillis: AnalyticsValue.millis(
          _elapsed.elapsedMilliseconds,
        ),
        AnalyticsParam.outcome: const AnalyticsValue.token('succeeded'),
      },
    );
  }

  @override
  void retried({String? reason}) {
    _service?.log(
      AnalyticsEvent.stepRetried,
      parameters: <AnalyticsParam, AnalyticsValue>{
        ..._context.parameters,
        if (reason != null) AnalyticsParam.reason: AnalyticsValue.token(reason),
      },
    );
  }

  @override
  void dispose() {
    if (!_completed) {
      _elapsed.stop();
      _service?.log(
        AnalyticsEvent.stepAbandoned,
        parameters: <AnalyticsParam, AnalyticsValue>{
          ..._context.parameters,
          AnalyticsParam.durationMillis: AnalyticsValue.millis(
            _elapsed.elapsedMilliseconds,
          ),
          AnalyticsParam.outcome: const AnalyticsValue.token('abandoned'),
        },
      );
    }
    _elapsed.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnalyticsScope(
      service: _service ?? AnalyticsScope.serviceOf(context),
      step: _context,
      child: widget.child,
    );
  }
}
