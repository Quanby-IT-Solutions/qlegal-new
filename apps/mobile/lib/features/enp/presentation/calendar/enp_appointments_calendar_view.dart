import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/calendar/calendar_appointment_opener.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The month calendar behind the Appointments list/calendar toggle (spec §3.2). Embedded,
/// so it has no Scaffold of its own.
///
/// Reads every `GET /appointments` page the list would (20 per page, until
/// `page >= totalPages`), groups the sessions that have a `scheduledAt` by local day,
/// marks days that have one and lists the picked day's sessions underneath. [onOpen]
/// opens a session; without it the calendar opens the appointment detail itself.
class EnpAppointmentsCalendarView extends ConsumerStatefulWidget {
  const EnpAppointmentsCalendarView({
    super.key,
    this.onOpen,
    @visibleForTesting this.loadPage,
    @visibleForTesting this.today,
  });

  /// Opens the tapped session. Null opens the appointment detail screen.
  final Future<void> Function(EnpRecord record)? onOpen;

  /// Replaces the network read in tests.
  final Future<EnpSessionPage> Function(int page)? loadPage;

  /// Replaces the clock in tests.
  final DateTime? today;

  @override
  ConsumerState<EnpAppointmentsCalendarView> createState() =>
      _EnpAppointmentsCalendarViewState();
}

class _EnpAppointmentsCalendarViewState
    extends ConsumerState<EnpAppointmentsCalendarView> {
  late DateTime _month;
  late DateTime _selected;
  final Map<DateTime, List<EnpRecord>> _byDay = <DateTime, List<EnpRecord>>{};
  bool _loading = true;
  String? _error;

  DateTime get _now => widget.today ?? DateTime.now();

  static DateTime _day(DateTime t) => DateTime(t.year, t.month, t.day);

  @override
  void initState() {
    super.initState();
    _selected = _day(_now);
    _month = DateTime(_now.year, _now.month);
    unawaited(_load());
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final Future<EnpSessionPage> Function(int) read =
          widget.loadPage ??
          (int page) =>
              ref.read(enpAppointmentsClientProvider).sessions(page: page);
      final Map<DateTime, List<EnpRecord>> grouped =
          <DateTime, List<EnpRecord>>{};
      int page = 1;
      // Walk every page — no hard session cap (was 5 × 20 = 100).
      while (true) {
        final EnpSessionPage result = await read(page);
        for (final EnpRecord r in result.items) {
          final DateTime? at = DateTime.tryParse(
            r.text('scheduledAt'),
          )?.toLocal();
          if (at == null) continue;
          grouped.putIfAbsent(_day(at), () => <EnpRecord>[]).add(r);
        }
        if (page >= result.totalPages || result.items.isEmpty) break;
        page++;
      }
      for (final List<EnpRecord> list in grouped.values) {
        list.sort(
          (EnpRecord a, EnpRecord b) =>
              a.text('scheduledAt').compareTo(b.text('scheduledAt')),
        );
      }
      if (!mounted) return;
      setState(() {
        _byDay
          ..clear()
          ..addAll(grouped);
        _loading = false;
      });
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = enpError(error);
      });
    }
  }

  void _shift(int months) =>
      setState(() => _month = DateTime(_month.year, _month.month + months));

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    if (_loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
        child: QSkeletonBlock(height: 280),
      );
    }
    if (_error != null) {
      return Column(
        children: <Widget>[
          Text(
            _error!,
            key: const Key('enp-calendar-error'),
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppSurfaces.formError,
            ),
          ),
          TextButton(onPressed: _load, child: Text(l10n.enpCalRetry)),
        ],
      );
    }
    final List<EnpRecord> agenda = _byDay[_selected] ?? const <EnpRecord>[];
    return Column(
      key: const Key('enp-calendar'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        QSoftCard(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Column(
            children: <Widget>[
              Row(
                children: <Widget>[
                  QTapTarget(
                    child: IconButton(
                      key: const Key('enp-calendar-prev'),
                      tooltip: l10n.enpCalPrevMonth,
                      constraints: const BoxConstraints(
                        minWidth: AppSizing.minTouchTarget,
                        minHeight: AppSizing.minTouchTarget,
                      ),
                      icon: const Icon(Icons.chevron_left),
                      onPressed: () => _shift(-1),
                    ),
                  ),
                  Expanded(
                    child: Semantics(
                      header: true,
                      liveRegion: true,
                      child: Text(
                        DateFormat.yMMMM().format(_month),
                        key: const Key('enp-calendar-month'),
                        textAlign: TextAlign.center,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  QTapTarget(
                    child: IconButton(
                      key: const Key('enp-calendar-next'),
                      tooltip: l10n.enpCalNextMonth,
                      constraints: const BoxConstraints(
                        minWidth: AppSizing.minTouchTarget,
                        minHeight: AppSizing.minTouchTarget,
                      ),
                      icon: const Icon(Icons.chevron_right),
                      onPressed: () => _shift(1),
                    ),
                  ),
                ],
              ),
              _Grid(
                month: _month,
                selected: _selected,
                today: _day(_now),
                marked: _byDay.keys.toSet(),
                counts: <DateTime, int>{
                  for (final MapEntry<DateTime, List<EnpRecord>> e
                      in _byDay.entries)
                    e.key: e.value.length,
                },
                onPick: (DateTime d) => setState(() => _selected = d),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        Semantics(
          header: true,
          child: Text(
            DateFormat.yMMMMEEEEd().format(_selected),
            style: theme.textTheme.titleMedium?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        if (agenda.isEmpty)
          Padding(
            key: const Key('enp-calendar-empty'),
            padding: const EdgeInsets.symmetric(vertical: AppSpacing.md),
            child: Text(
              l10n.enpCalEmptyDay,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
          )
        else
          QSoftGroup(
            children: <Widget>[
              for (final EnpRecord r in agenda)
                QEntityRow(
                  key: Key('enp-calendar-row-${r.id}'),
                  embedded: true,
                  title: r.displayTitle(
                    documentFallback: l10n.enpApptsDocument,
                  ),
                  titleMaxLines: 1,
                  detail: <String>[
                    if (r.clientName.isNotEmpty) r.clientName,
                  ].join(' · '),
                  pills: <Widget>[
                    QStatusBadge.enp(
                      // N-15: display-capitalise only (statusLabel / Ended).
                      label: r.displayStatusLabel(),
                      status: r.isEffectivelyEnded() ? 'ended' : r.status,
                    ),
                  ],
                  stamp: DateFormat.jm().format(
                    DateTime.parse(r.text('scheduledAt')).toLocal(),
                  ),
                  leadingIcon: Icons.event_outlined,
                  semanticLabel:
                      '${r.displayTitle(documentFallback: l10n.enpApptsDocument)}, ${r.displayStatusLabel()}',
                  onTap: () => widget.onOpen != null
                      ? widget.onOpen!(r)
                      : openAppointmentFromCalendar(context, ref, r),
                ),
            ],
          ),
      ],
    );
  }
}

class _Grid extends StatelessWidget {
  const _Grid({
    required this.month,
    required this.selected,
    required this.today,
    required this.marked,
    required this.counts,
    required this.onPick,
  });

  final DateTime month;
  final DateTime selected;
  final DateTime today;
  final Set<DateTime> marked;
  final Map<DateTime, int> counts;
  final ValueChanged<DateTime> onPick;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    // Weeks start on Sunday.
    final int lead = DateTime(month.year, month.month).weekday % 7;
    final int days = DateUtils.getDaysInMonth(month.year, month.month);
    final int cells = ((lead + days + 6) ~/ 7) * 7;
    final List<String> heads = <String>[
      for (int i = 0; i < 7; i++)
        DateFormat.E().format(DateTime(2024, 1, 7 + i)).substring(0, 1),
    ];
    return Column(
      children: <Widget>[
        Row(
          children: <Widget>[
            for (final String h in heads)
              Expanded(
                child: ExcludeSemantics(
                  child: Text(
                    h,
                    textAlign: TextAlign.center,
                    style: theme.textTheme.labelSmall?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                ),
              ),
          ],
        ),
        for (int row = 0; row < cells ~/ 7; row++)
          Row(
            children: <Widget>[
              for (int col = 0; col < 7; col++)
                Expanded(child: _cell(context, row * 7 + col - lead + 1, days)),
            ],
          ),
      ],
    );
  }

  Widget _cell(BuildContext context, int dayNumber, int days) {
    if (dayNumber < 1 || dayNumber > days) {
      return const SizedBox(height: AppSizing.minTouchTarget);
    }
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final DateTime date = DateTime(month.year, month.month, dayNumber);
    final bool isSelected = date == selected;
    final bool isToday = date == today;
    final int count = counts[date] ?? 0;
    final String label =
        '${DateFormat.MMMMd().format(date)}'
        '${count > 0 ? ', ${count == 1 ? l10n.enpCalSessionOne(count) : l10n.enpCalSessionOther(count)}' : ''}';
    return Semantics(
      button: true,
      selected: isSelected,
      label: label,
      excludeSemantics: true,
      child: InkWell(
        key: Key('enp-calendar-day-$dayNumber'),
        borderRadius: BorderRadius.circular(AppRadius.field),
        onTap: () => onPick(date),
        child: SizedBox(
          height: AppSizing.minTouchTarget,
          child: Center(
            child: Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: isSelected ? AppPalette.royalBlue : null,
                shape: BoxShape.circle,
                border: isToday && !isSelected
                    ? Border.all(color: AppPalette.royalBlue)
                    : null,
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  Text(
                    '$dayNumber',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: isSelected ? Colors.white : null,
                      fontWeight: isToday ? FontWeight.w700 : null,
                    ),
                  ),
                  if (marked.contains(date))
                    Container(
                      width: 5,
                      height: 5,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: isSelected ? Colors.white : AppPalette.royalBlue,
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
