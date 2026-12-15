import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// VD-29 — the instant for a Manila wall-clock date and time, in UTC.
DateTime manilaWallClockToUtc(DateTime day, TimeOfDay time) => DateTime.utc(
  day.year,
  day.month,
  day.day,
  time.hour,
  time.minute,
).subtract(PhFormats.manilaOffset);

/// VD-29 — web's `validateNotarizationAppointment`: required, and not earlier than the
/// current Manila minute (`isPastDateTimeLocal`).
bool isPreferredAppointmentValid(DateTime? instant, {DateTime? now}) {
  if (instant == null) return false;
  final DateTime nowManila = PhFormats.toManila(now ?? DateTime.now());
  final DateTime minute = DateTime.utc(
    nowManila.year,
    nowManila.month,
    nowManila.day,
    nowManila.hour,
    nowManila.minute,
  );
  return !PhFormats.toManila(instant).isBefore(minute);
}

/// Opens the "Preferred appointment" bottom sheet. Resolves true when Continue was
/// pressed with a valid date and time, which is saved on the draft.
Future<bool> showPreferredAppointmentSheet(BuildContext context) async {
  final bool? result = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useRootNavigator: true,
    useSafeArea: true,
    backgroundColor: AppPalette.white,
    barrierColor: Colors.black.withValues(alpha: 0.45),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const PreferredAppointmentSheet(),
  );
  return result ?? false;
}

class PreferredAppointmentSheet extends ConsumerStatefulWidget {
  const PreferredAppointmentSheet({super.key, this.now});

  /// Injectable clock for tests.
  final DateTime Function()? now;

  @override
  ConsumerState<PreferredAppointmentSheet> createState() =>
      _PreferredAppointmentSheetState();
}

class _PreferredAppointmentSheetState
    extends ConsumerState<PreferredAppointmentSheet> {
  DateTime? _day;
  TimeOfDay? _time;
  late DateTime _month;
  bool _loaded = false;

  DateTime Function() get _clock => widget.now ?? DateTime.now;

  DateTime get _nowManila => PhFormats.toManila(_clock());

  DateTime get _today =>
      DateTime(_nowManila.year, _nowManila.month, _nowManila.day);

  @override
  void initState() {
    super.initState();
    _month = DateTime(_today.year, _today.month);
    unawaited(_restore());
  }

  Future<void> _restore() async {
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    final DateTime? saved = draft.preferredNotarizationAt;
    if (!mounted) return;
    setState(() {
      if (saved != null && isPreferredAppointmentValid(saved, now: _clock())) {
        final DateTime m = PhFormats.toManila(saved);
        _day = DateTime(m.year, m.month, m.day);
        _time = TimeOfDay(hour: m.hour, minute: m.minute);
        _month = DateTime(m.year, m.month);
      }
      _loaded = true;
    });
  }

  DateTime? get _pick => _day == null || _time == null
      ? null
      : manilaWallClockToUtc(_day!, _time!);

  bool get _canContinue =>
      _loaded && isPreferredAppointmentValid(_pick, now: _clock());

  Future<void> _pickTime() async {
    final TimeOfDay? picked = await showTimePicker(
      context: context,
      initialTime: _time ?? TimeOfDay.fromDateTime(_nowManila),
    );
    if (picked != null && mounted) setState(() => _time = picked);
  }

  Future<void> _continue() async {
    final DateTime? pick = _pick;
    if (pick == null || !_canContinue) return;
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    await ref
        .read(requestDraftControllerProvider.notifier)
        .record(draft.copyWith(preferredNotarizationAt: pick));
    if (mounted) Navigator.of(context).pop(true);
  }

  List<String> _weekdayLetters(String locale) {
    // 2023-01-01 was a Sunday.
    return <String>[
      for (int i = 0; i < 7; i++)
        DateFormat.E(locale).format(DateTime(2023, 1, 1 + i)).substring(0, 1),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final String locale = Localizations.localeOf(context).toString();
    final double bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    final bool canGoBack = _month.isAfter(DateTime(_today.year, _today.month));

    return AnimatedPadding(
      duration: const Duration(milliseconds: 150),
      padding: EdgeInsets.only(bottom: bottomInset),
      child: ConstrainedBox(
        // Never taller than the space the modal gives, so nothing overflows.
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * 0.92,
        ),
        child: Column(
          key: const Key('preferred-appointment-sheet'),
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            const SizedBox(height: 8),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: AppSemanticColors.borderSubtle,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    Text(
                      l10n.preferredAppointmentTitle,
                      key: const Key('preferred-appointment-title'),
                      textAlign: TextAlign.center,
                      style: theme.textTheme.titleLarge?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: <Widget>[
                        IconButton(
                          key: const Key('preferred-appointment-prev'),
                          icon: const Icon(Icons.chevron_left),
                          color: AppPalette.navy,
                          onPressed: canGoBack
                              ? () => setState(
                                  () => _month = DateTime(
                                    _month.year,
                                    _month.month - 1,
                                  ),
                                )
                              : null,
                        ),
                        Expanded(
                          child: Text(
                            DateFormat.yMMMM(locale).format(_month),
                            key: const Key('preferred-appointment-month'),
                            textAlign: TextAlign.center,
                            style: theme.textTheme.titleMedium?.copyWith(
                              color: AppPalette.navy,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        IconButton(
                          key: const Key('preferred-appointment-next'),
                          icon: const Icon(Icons.chevron_right),
                          color: AppPalette.navy,
                          onPressed: () => setState(
                            () => _month = DateTime(
                              _month.year,
                              _month.month + 1,
                            ),
                          ),
                        ),
                      ],
                    ),
                    Row(
                      children: <Widget>[
                        for (final String d in _weekdayLetters(locale))
                          Expanded(
                            child: Center(
                              child: Text(
                                d,
                                style: theme.textTheme.labelMedium?.copyWith(
                                  color: AppPalette.darkGray.withValues(
                                    alpha: 0.7,
                                  ),
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    _MonthGrid(
                      month: _month,
                      today: _today,
                      selected: _day,
                      onSelect: (DateTime d) => setState(() => _day = d),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      l10n.preferredAppointmentTime,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 8),
                    InkWell(
                      key: const Key('preferred-appointment-time'),
                      borderRadius: BorderRadius.circular(12),
                      onTap: () => unawaited(_pickTime()),
                      child: InputDecorator(
                        decoration: InputDecoration(
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 14,
                          ),
                          suffixIcon: const Icon(Icons.schedule),
                        ),
                        child: Text(
                          _time == null
                              ? l10n.preferredAppointmentPickTime
                              : MaterialLocalizations.of(
                                  context,
                                ).formatTimeOfDay(_time!),
                          style: theme.textTheme.bodyLarge?.copyWith(
                            color: _time == null
                                ? AppPalette.darkGray.withValues(alpha: 0.6)
                                : AppPalette.navy,
                          ),
                        ),
                      ),
                    ),
                    if (_day != null &&
                        _time != null &&
                        !_canContinue) ...<Widget>[
                      const SizedBox(height: 8),
                      Text(
                        l10n.preferredAppointmentPast,
                        key: const Key('preferred-appointment-past'),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.error,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
              child: SizedBox(
                height: 56,
                width: double.infinity,
                child: FilledButton(
                  key: const Key('preferred-appointment-continue'),
                  onPressed: _canContinue ? () => unawaited(_continue()) : null,
                  style: FilledButton.styleFrom(
                    backgroundColor: brand,
                    foregroundColor: AppPalette.white,
                    disabledBackgroundColor: brand.withValues(alpha: 0.45),
                    disabledForegroundColor: AppPalette.white,
                    shape: const StadiumBorder(),
                    textStyle: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  child: Text(l10n.commonContinue),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MonthGrid extends StatelessWidget {
  const _MonthGrid({
    required this.month,
    required this.today,
    required this.selected,
    required this.onSelect,
  });

  final DateTime month;
  final DateTime today;
  final DateTime? selected;
  final ValueChanged<DateTime> onSelect;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color brand = theme.colorScheme.primary;
    final int days = DateTime(month.year, month.month + 1, 0).day;
    final int lead = DateTime(month.year, month.month, 1).weekday % 7;
    final int cells = ((lead + days + 6) ~/ 7) * 7;
    return GridView.builder(
      key: const Key('preferred-appointment-grid'),
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 7,
        mainAxisExtent: 44,
      ),
      itemCount: cells,
      itemBuilder: (BuildContext context, int index) {
        final int dayNum = index - lead + 1;
        if (dayNum < 1 || dayNum > days) return const SizedBox.shrink();
        final DateTime day = DateTime(month.year, month.month, dayNum);
        final bool past = day.isBefore(today);
        final bool isToday = day == today;
        final bool isSelected = selected == day;
        return Center(
          child: InkWell(
            key: Key('preferred-appointment-day-$dayNum'),
            customBorder: const CircleBorder(),
            onTap: past ? null : () => onSelect(day),
            child: Container(
              width: 38,
              height: 38,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: isSelected ? brand : null,
                border: isToday && !isSelected
                    ? Border.all(color: brand, width: 1.5)
                    : null,
              ),
              child: Text(
                '$dayNum',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: isSelected
                      ? AppPalette.white
                      : past
                      ? AppPalette.darkGray.withValues(alpha: 0.3)
                      : AppPalette.navy,
                  fontWeight: isSelected || isToday
                      ? FontWeight.w700
                      : FontWeight.w500,
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
