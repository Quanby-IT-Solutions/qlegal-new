import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/shared/widgets/q_form_field.dart';
import 'package:mobile/shared/widgets/q_sticky_footer.dart';

/// `PUT /appointments/{id}/consultation-schedule` (web `rescheduleConsultation`). The
/// REN reschedule keeps using `EnpAppointmentsClient.reschedule`.
Future<void> rescheduleConsultation(Dio dio, String id, DateTime when) async {
  await dio.put<Object?>(
    '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(id)}/consultation-schedule',
    data: {'scheduledAt': when.toUtc().toIso8601String()},
  );
}

/// The appointment a reschedule is saved against: a split child row edits its parent
/// (web `renRescheduleTargetAppointmentId`).
String rescheduleTargetId(String id, String parentAppointmentId) =>
    parentAppointmentId.trim().isEmpty ? id : parentAppointmentId.trim();

/// One signer (or the consultation) whose time the sheet edits.
class RescheduleEntry {
  RescheduleEntry({required this.label, required this.current});

  /// The section heading: role and name.
  final String label;
  final DateTime? current;
}

/// A full-height white bottom sheet following the FORM RULE (spec §4.2.1): each signer a
/// plain section with Date and Time outlined fields, a sticky Cancel / Save footer and an
/// inline error for a past time. Returns the chosen times by entry index, or null.
Future<Map<int, DateTime>?> showRescheduleSheet(
  BuildContext context, {
  required String title,
  required List<RescheduleEntry> entries,
  String? liveWarning,
}) => showModalBottomSheet<Map<int, DateTime>>(
  context: context,
  useRootNavigator: true,
  useSafeArea: true,
  isScrollControlled: true,
  showDragHandle: true,
  backgroundColor: Theme.of(context).colorScheme.surface,
  shape: const RoundedRectangleBorder(
    borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.sheet)),
  ),
  builder: (BuildContext sheet) => FractionallySizedBox(
    heightFactor: .92,
    child: _RescheduleSheet(
      title: title,
      entries: entries,
      liveWarning: liveWarning,
    ),
  ),
);

class _RescheduleSheet extends StatefulWidget {
  const _RescheduleSheet({
    required this.title,
    required this.entries,
    this.liveWarning,
  });

  final String title;
  final List<RescheduleEntry> entries;
  final String? liveWarning;

  @override
  State<_RescheduleSheet> createState() => _RescheduleSheetState();
}

class _RescheduleSheetState extends State<_RescheduleSheet> {
  AppL10n get l10n => context.l10n;

  late final List<DateTime?> _dates = [
    for (final e in widget.entries) e.current?.toLocal(),
  ];
  final Set<int> _changed = {};
  final Set<int> _pastError = {};

  Future<void> _pickDate(int i) async {
    final DateTime now = DateTime.now();
    final DateTime initial = (_dates[i] != null && _dates[i]!.isAfter(now))
        ? _dates[i]!
        : now;
    final DateTime? picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(now.year, now.month, now.day),
      // Never earlier than the date it already has (an assertion otherwise).
      lastDate: DateTime(
        initial.year > now.year + 1 ? initial.year + 1 : now.year + 2,
      ),
    );
    if (picked == null || !mounted) return;
    final DateTime base = _dates[i] ?? now;
    _set(
      i,
      DateTime(picked.year, picked.month, picked.day, base.hour, base.minute),
    );
  }

  Future<void> _pickTime(int i) async {
    final DateTime base = _dates[i] ?? DateTime.now();
    final TimeOfDay? picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: base.hour, minute: base.minute),
    );
    if (picked == null || !mounted) return;
    _set(
      i,
      DateTime(base.year, base.month, base.day, picked.hour, picked.minute),
    );
  }

  void _set(int i, DateTime value) => setState(() {
    _dates[i] = value;
    // Picking the time it already has is not a change, so nothing is charged for it.
    final DateTime? before = widget.entries[i].current?.toLocal();
    if (before != null &&
        DateTime(
              before.year,
              before.month,
              before.day,
              before.hour,
              before.minute,
            ) ==
            DateTime(
              value.year,
              value.month,
              value.day,
              value.hour,
              value.minute,
            )) {
      _changed.remove(i);
      _pastError.remove(i);
      return;
    }
    _changed.add(i);
    if (value.isBefore(DateTime.now())) {
      _pastError.add(i);
    } else {
      _pastError.remove(i);
    }
  });

  Widget _field(int i, {required bool isDate}) {
    final DateTime? d = _dates[i];
    final String text = d == null
        ? ''
        : isDate
        ? DateFormat('MMM d, yyyy').format(d)
        : DateFormat('h:mm a').format(d);
    return QFormField(
      label: isDate ? DailyStrings.date(l10n) : DailyStrings.time(l10n),
      required: true,
      error: !isDate && _pastError.contains(i) ? DailyStrings.pastTime(l10n) : null,
      child: TextFormField(
        key: Key('reschedule-${isDate ? 'date' : 'time'}-$i'),
        readOnly: true,
        controller: TextEditingController(text: text),
        onTap: () => isDate ? _pickDate(i) : _pickTime(i),
        decoration: QFormField.decoration(
          context,
          hint: isDate ? DailyStrings.pickDate(l10n) : DailyStrings.pickTime(l10n),
          hasError: !isDate && _pastError.contains(i),
          suffixIcon: Icon(
            isDate ? Icons.calendar_today_outlined : Icons.schedule,
          ),
        ),
      ),
    );
  }

  bool get _canSave =>
      _changed.isNotEmpty &&
      _pastError.isEmpty &&
      _changed.every((i) => _dates[i] != null);

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
          child: Semantics(
            header: true,
            child: Text(
              widget.title,
              style: theme.textTheme.titleLarge?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.md),
            children: [
              Text(
                DailyStrings.reschedulePolicy(l10n),
                key: const Key('reschedule-policy'),
                style: theme.textTheme.bodyMedium,
              ),
              if (widget.liveWarning != null) ...[
                const SizedBox(height: AppSpacing.sm),
                Text(
                  widget.liveWarning!,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: AppSemanticColors.warning,
                  ),
                ),
              ],
              for (final (int i, RescheduleEntry e)
                  in widget.entries.indexed) ...[
                const SizedBox(height: AppSpacing.xl),
                if (i > 0) ...[
                  Divider(color: theme.colorScheme.outlineVariant, height: 1),
                  const SizedBox(height: AppSpacing.xl),
                ],
                Text(
                  e.label,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                _field(i, isDate: true),
                const SizedBox(height: AppSpacing.md),
                _field(i, isDate: false),
              ],
            ],
          ),
        ),
        QStickyFooter(
          children: [
            OutlinedButton(
              onPressed: () => Navigator.of(context).pop(),
              child: Text(DailyStrings.cancel(l10n)),
            ),
            FilledButton(
              key: const Key('reschedule-save'),
              onPressed: _canSave
                  ? () => Navigator.of(
                      context,
                    ).pop({for (final i in _changed) i: _dates[i]!})
                  : null,
              child: Text(DailyStrings.saveSchedules(l10n)),
            ),
          ],
        ),
      ],
    );
  }
}
