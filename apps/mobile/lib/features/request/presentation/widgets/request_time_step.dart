import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/open_slots.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/consultation_length_picker.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// How long the consultation runs, and when it starts (CON-22).
///
/// **For a chosen lawyer, only starts where the whole length is free.** The server lists
/// a 30-minute grid with every booking already taken out for its full length; a longer
/// consultation needs that many consecutive open slots, and a start without them is never
/// drawn, so the client cannot pick a time the server would refuse. For any available
/// lawyer there is no calendar to read, and the client asks for a time as before.
class RequestTimeStep extends StatefulWidget {
  const RequestTimeStep({
    super.key,
    required this.draft,
    required this.slots,
    required this.onDraftChanged,
    required this.onRetry,
    required this.onContinue,
    this.now,
  });

  final RequestDraft draft;

  /// The chosen lawyer's open times; null for any available lawyer.
  final AsyncValue<LawyerOpenSlots>? slots;
  final void Function(RequestDraft draft) onDraftChanged;
  final VoidCallback onRetry;
  final VoidCallback onContinue;

  /// The clock the 14-day strip starts from. Tests pass one; the app reads the real one.
  final DateTime? now;

  /// Days the strip offers, matching the server's listing window.
  static const int days = 14;

  @override
  State<RequestTimeStep> createState() => _RequestTimeStepState();
}

class _RequestTimeStepState extends State<RequestTimeStep> {
  DateTime? _day;

  int get _length =>
      widget.draft.consultationDurationMinutes ??
      ConsultationDuration.defaultMinutes;

  List<DateTime> _fits(int length) =>
      widget.slots?.value?.startsThatFit(length) ?? const <DateTime>[];

  static bool _holds(List<DateTime> starts, DateTime? at) =>
      at != null &&
      starts.any(
        (DateTime s) => s.millisecondsSinceEpoch == at.millisecondsSinceEpoch,
      );

  /// A new length keeps the chosen start only if the whole new length still fits there.
  void _setLength(int minutes) {
    final RequestDraft next = widget.draft.copyWith(
      consultationDurationMinutes: minutes,
    );
    final bool keepsTime =
        !next.hasChosenLawyer ||
        widget.slots?.value == null ||
        _holds(_fits(minutes), next.scheduledAt);
    widget.onDraftChanged(keepsTime ? next : next.withoutTime());
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final RequestDraft draft = widget.draft;
    final bool chosen = draft.hasChosenLawyer;
    final List<DateTime> fits = _fits(_length);
    // For a chosen lawyer, a held time counts only while it is still one of theirs: a
    // time someone else has since taken is not an answer. When the list could not be
    // read, the server checks it instead.
    final bool complete =
        draft.isComplete(RequestStep.time) &&
        (!chosen ||
            widget.slots?.value == null ||
            _holds(fits, draft.scheduledAt));

    return SingleChildScrollView(
      key: const Key('request-time-scroll'),
      padding: AppLayout.pagePadding.copyWith(
        bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
      ),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              l10n.reqEyebrowNeutral,
              style: theme.textTheme.labelLarge?.copyWith(
                color: theme.colorScheme.primary,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(l10n.reqTimeTitle, style: theme.textTheme.displaySmall),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              chosen
                  ? l10n.reqTimeIntroChosen(
                      l10n.reqLawyerName(draft.notaryName ?? ''),
                    )
                  : l10n.reqTimeIntroAny,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            ConsultationLengthPicker(
              key: const Key('request-consultation-length'),
              selectedMinutes: _length,
              onChanged: _setLength,
            ),
            if (chosen)
              _SlotPicker(
                slots: widget.slots,
                fits: fits,
                lengthLabel: ConsultationDuration.labelOf(l10n, _length),
                selected: draft.scheduledAt,
                day: _day,
                today: manilaDay(widget.now ?? DateTime.now()),
                onDay: (DateTime day) => setState(() => _day = day),
                onStart: (DateTime start) =>
                    widget.onDraftChanged(draft.scheduledFor(start)),
                onRetry: widget.onRetry,
              )
            else
              ConsultationTimeField(
                value: draft.scheduledAt,
                onChanged: (DateTime when) =>
                    widget.onDraftChanged(draft.scheduledFor(when)),
              ),
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              key: const Key('request-time-continue'),
              label: l10n.commonContinue,
              icon: Icons.arrow_forward,
              iconAlignment: IconAlignment.end,
              fullWidth: true,
              onPressed: complete ? widget.onContinue : null,
              disabledReason: complete ? null : l10n.reqTimeNeeded,
              analyticsAction: 'request_time_chosen',
            ),
          ],
        ),
      ),
    );
  }
}

class _SlotPicker extends StatelessWidget {
  const _SlotPicker({
    required this.slots,
    required this.fits,
    required this.lengthLabel,
    required this.selected,
    required this.day,
    required this.today,
    required this.onDay,
    required this.onStart,
    required this.onRetry,
  });

  final AsyncValue<LawyerOpenSlots>? slots;
  final List<DateTime> fits;
  final String lengthLabel;
  final DateTime? selected;
  final DateTime? day;
  final DateTime today;
  final ValueChanged<DateTime> onDay;
  final ValueChanged<DateTime> onStart;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final AsyncValue<LawyerOpenSlots>? state = slots;
    final TextStyle? note = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );

    if (state == null || (state.isLoading && !state.hasValue)) {
      return Padding(
        padding: const EdgeInsets.only(top: AppSpacing.md),
        child: Row(
          children: <Widget>[
            const SizedBox.square(
              dimension: AppSpacing.md,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(child: Text(l10n.shellLoadingBody)),
          ],
        ),
      );
    }
    if (state.hasError && !state.hasValue) {
      return Padding(
        padding: const EdgeInsets.only(top: AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(l10n.reqTimeSlotsFailed, style: note),
            const SizedBox(height: AppSpacing.xs),
            QButton.secondary(
              key: const Key('request-time-retry'),
              label: l10n.shellRetryAction,
              onPressed: onRetry,
              fullWidth: false,
            ),
          ],
        ),
      );
    }

    final Map<DateTime, List<DateTime>> byDay = <DateTime, List<DateTime>>{};
    for (final DateTime start in fits) {
      (byDay[manilaDay(start)] ??= <DateTime>[]).add(start);
    }
    final List<DateTime> strip = <DateTime>[
      for (int i = 0; i < RequestTimeStep.days; i++)
        today.add(Duration(days: i)),
    ];
    final DateTime? firstWithTimes = strip
        .where((DateTime d) => byDay.containsKey(d))
        .firstOrNull;
    final DateTime shown =
        day ??
        (selected != null ? manilaDay(selected!) : null) ??
        firstWithTimes ??
        today;
    final List<DateTime> starts = byDay[shown] ?? const <DateTime>[];
    final DateTime? nextWithTimes = strip
        .where((DateTime d) => d.isAfter(shown) && byDay.containsKey(d))
        .firstOrNull;
    final String locale = Localizations.localeOf(context).languageCode;
    PhFormats.ensureLocaleData();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        const SizedBox(height: AppSpacing.md),
        Text(l10n.reqTimeDaysLabel, style: theme.textTheme.titleSmall),
        const SizedBox(height: AppSpacing.xs),
        _DayStrip(
          days: strip,
          shown: shown,
          dayLabel: (DateTime d) => DateFormat.MMMEd(locale).format(d),
          spokenLabel: (DateTime d) => l10n.reqTimeDaySpoken(
            DateFormat.MMMMEEEEd(locale).format(d),
            byDay[d]?.length ?? 0,
          ),
          onDay: onDay,
        ),
        const SizedBox(height: AppSpacing.sm),
        if (firstWithTimes == null)
          Text(
            l10n.reqTimeNoneInTwoWeeks(lengthLabel),
            key: const Key('request-time-none'),
            style: note,
          )
        else if (starts.isEmpty) ...<Widget>[
          Text(
            l10n.reqTimeDayNone(lengthLabel),
            key: const Key('request-time-day-none'),
            style: note,
          ),
          if (nextWithTimes != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            QButton.tertiary(
              key: const Key('request-time-next-day'),
              label: l10n.reqTimeNextDay(
                DateFormat.MMMEd(locale).format(nextWithTimes),
              ),
              onPressed: () => onDay(nextWithTimes),
            ),
          ],
        ] else ...<Widget>[
          Text(
            l10n.reqTimeStartsLabel(DateFormat.MMMMEEEEd(locale).format(shown)),
            key: const Key('request-time-starts-label'),
            style: theme.textTheme.titleSmall,
          ),
          const SizedBox(height: AppSpacing.xs),
          Wrap(
            key: const Key('request-time-starts'),
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: <Widget>[
              for (final DateTime start in starts)
                ChoiceChip(
                  key: Key('request-time-start-${start.toIso8601String()}'),
                  label: Text(PhFormats.time(start)),
                  selected:
                      selected?.millisecondsSinceEpoch ==
                      start.millisecondsSinceEpoch,
                  onSelected: (bool _) => onStart(start),
                ),
            ],
          ),
        ],
        const SizedBox(height: AppSpacing.xs),
        Text(l10n.reqTimeZoneNote, style: theme.textTheme.bodySmall),
      ],
    );
  }
}

/// The 14-day strip. Keeps the selected day in view (CON-22, device check 10/9): the
/// first day with times is often a few days out, and without this the strip opened on
/// three empty days while the times below belonged to one off-screen.
class _DayStrip extends StatefulWidget {
  const _DayStrip({
    required this.days,
    required this.shown,
    required this.dayLabel,
    required this.spokenLabel,
    required this.onDay,
  });

  final List<DateTime> days;
  final DateTime shown;
  final String Function(DateTime day) dayLabel;
  final String Function(DateTime day) spokenLabel;
  final ValueChanged<DateTime> onDay;

  @override
  State<_DayStrip> createState() => _DayStripState();
}

class _DayStripState extends State<_DayStrip> {
  final ScrollController _controller = ScrollController();
  final GlobalKey _selected = GlobalKey();

  @override
  void initState() {
    super.initState();
    _reveal();
  }

  @override
  void didUpdateWidget(_DayStrip old) {
    super.didUpdateWidget(old);
    if (old.shown != widget.shown) _reveal();
  }

  /// Scrolls this strip only. `Scrollable.ensureVisible` would also move the page.
  void _reveal() => WidgetsBinding.instance.addPostFrameCallback((_) {
    final RenderObject? chip = _selected.currentContext?.findRenderObject();
    if (!mounted || chip == null || !_controller.hasClients) return;
    final double offset = RenderAbstractViewport.of(
      chip,
    ).getOffsetToReveal(chip, 0.5).offset;
    _controller.jumpTo(
      offset.clamp(
        _controller.position.minScrollExtent,
        _controller.position.maxScrollExtent,
      ),
    );
  });

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    key: const Key('request-time-days'),
    controller: _controller,
    scrollDirection: Axis.horizontal,
    child: Row(
      children: <Widget>[
        for (final DateTime d in widget.days)
          Padding(
            key: d == widget.shown ? _selected : null,
            padding: const EdgeInsets.only(right: AppSpacing.xs),
            child: Semantics(
              label: widget.spokenLabel(d),
              selected: d == widget.shown,
              button: true,
              excludeSemantics: true,
              child: ChoiceChip(
                key: Key('request-time-day-${d.month}-${d.day}'),
                label: Text(widget.dayLabel(d)),
                selected: d == widget.shown,
                onSelected: (bool _) => widget.onDay(d),
              ),
            ),
          ),
      ],
    ),
  );
}
