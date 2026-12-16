import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:qr_flutter/qr_flutter.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/home/data/client_directory.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart'
    show startRequest;
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/open_slots.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/session_mode_sheet.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// What the Book sheet hands on: who, for what, and when.
class BookSelection {
  const BookSelection({
    required this.person,
    required this.purpose,
    required this.slot,
  });

  final NotaryOption person;
  final AppointmentPurpose purpose;

  /// The picked start, as an instant.
  final DateTime slot;
}

/// The address a person's public page lives at, which is what their profile QR encodes.
/// Web serves it at `/u/{userId}` (`publicProfilePath`).
String profileQrData(String userId) =>
    '${AppConfig.webPortalUrl}/u/${Uri.encodeComponent(userId)}';

/// Opens the full-height Book sheet for [person].
Future<void> showBookSheet(
  BuildContext context,
  NotaryOption person, {
  AppointmentPurpose? initialPurpose,
}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  useRootNavigator: true,
  backgroundColor: Colors.transparent,
  builder: (BuildContext _) =>
      BookSheet(person: person, initialPurpose: initialPurpose),
);

/// The client home redesign's Book sheet: the person, their profile QR and bio, and a
/// date and time picker for the purpose they offer.
class BookSheet extends ConsumerStatefulWidget {
  const BookSheet({
    super.key,
    required this.person,
    this.initialPurpose,
    this.onContinue,
    this.onClose,
  });

  final NotaryOption person;
  final AppointmentPurpose? initialPurpose;

  /// Replaces the default hand-off into the booking flow (tests).
  final Future<void> Function(BookSelection selection)? onContinue;

  /// Replaces popping the sheet (tests).
  final VoidCallback? onClose;

  /// Space between the status bar / notch and the back button.
  static const double _backTopGap = 28;

  /// How many days ahead can be booked: the open-slots window is two weeks.
  static const int windowDays = 14;

  @override
  ConsumerState<BookSheet> createState() => _BookSheetState();
}

class _BookSheetState extends ConsumerState<BookSheet> {
  AppointmentPurpose? _purpose;
  DateTime? _slot;
  int _monthOffset = 0;
  DateTime? _selectedDay;
  bool _continuing = false;

  NotaryOption get _person => widget.person;

  /// The purposes this person can be booked for. A lawyer never notarizes; consultation
  /// only when the server lists them for it.
  List<AppointmentPurpose> _offered(bool? consults) => <AppointmentPurpose>[
    if (!_person.isLawyer) AppointmentPurpose.notarization,
    if (consults ?? false) AppointmentPurpose.consultation,
  ];

  void _pickPurpose(AppointmentPurpose purpose) {
    if (purpose == _purpose) return;
    setState(() {
      _purpose = purpose;
      _slot = null;
      _selectedDay = null;
      _monthOffset = 0;
    });
  }

  void _close() {
    final VoidCallback? close = widget.onClose;
    if (close != null) {
      close();
      return;
    }
    Navigator.of(context).maybePop();
  }

  /// Opens the day's times; a picked time becomes the selection.
  Future<void> _pickDay(DateTime day, List<DateTime> times) async {
    setState(() => _selectedDay = day);
    final DateTime? picked = await showModalBottomSheet<DateTime>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (BuildContext _) =>
          _DayTimesSheet(day: day, times: times, selected: _slot),
    );
    if (picked != null && mounted) setState(() => _slot = picked);
  }

  Future<void> _continue() async {
    final AppointmentPurpose? purpose = _purpose;
    final DateTime? slot = _slot;
    if (purpose == null || slot == null || _continuing) return;
    final BookSelection selection = BookSelection(
      person: _person,
      purpose: purpose,
      slot: slot,
    );
    setState(() => _continuing = true);
    try {
      final Future<void> Function(BookSelection)? custom = widget.onContinue;
      if (custom != null) {
        await custom(selection);
      } else {
        await continueBooking(context, ref, selection);
      }
    } finally {
      if (mounted) setState(() => _continuing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final MediaQueryData media = MediaQuery.of(context);
    final AsyncValue<List<NotaryOption>> consultation = ref.watch(
      directoryListingProvider(AppointmentPurpose.consultation),
    );
    final bool? consults = consultation.whenOrNull(
      data: (List<NotaryOption> list) =>
          list.any((NotaryOption n) => n.id == _person.id),
      error: (_, _) => false,
    );
    final List<AppointmentPurpose> offered = _offered(consults);
    AppointmentPurpose? purpose = _purpose;
    if (purpose == null || !offered.contains(purpose)) {
      purpose = offered.contains(widget.initialPurpose)
          ? widget.initialPurpose
          : (offered.isEmpty ? null : offered.first);
      if (purpose != null) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted && _purpose != purpose) {
            setState(() => _purpose = purpose);
          }
        });
      }
    }

    const double photo = 96;
    // The status bar / notch inset, read from the window itself. A modal bottom sheet
    // with useSafeArea false (the default) wraps its content in
    // MediaQuery.removePadding(removeTop: true), which zeroes both padding.top and
    // viewPadding.top here, so the sheet's own MediaQuery cannot be trusted.
    final double viewInset = MediaQueryData.fromView(
      View.of(context),
    ).viewPadding.top;
    final double topInset = <double>[
      viewInset,
      media.padding.top,
      media.viewPadding.top,
    ].reduce((double a, double b) => a > b ? a : b);
    // Back button: below the inset plus clear spacing, and clear of the photo, whose top
    // is cover - photo / 2. The button is 48 tall and starts at topInset + 28.
    final double cover = topInset + BookSheet._backTopGap + 48 + 16 + photo / 2;

    return Container(
      key: const Key('book-sheet'),
      height: media.size.height,
      color: const Color(0xFFF6F8FC),
      child: Column(
        children: <Widget>[
          Expanded(
            child: SingleChildScrollView(
              padding: EdgeInsets.zero,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  SizedBox(
                    height: cover + photo / 2 + 8,
                    child: Stack(
                      clipBehavior: Clip.none,
                      children: <Widget>[
                        Positioned(
                          top: 0,
                          left: 0,
                          right: 0,
                          height: cover,
                          child: const ColoredBox(
                            key: Key('book-sheet-cover'),
                            color: kClientHomeBrandBlue,
                          ),
                        ),
                        Positioned(
                          top: topInset + BookSheet._backTopGap,
                          left: 12,
                          child: Material(
                            color: AppPalette.white,
                            shape: const CircleBorder(),
                            child: IconButton(
                              key: const Key('book-sheet-back'),
                              tooltip: MaterialLocalizations.of(
                                context,
                              ).backButtonTooltip,
                              onPressed: _close,
                              icon: const Icon(
                                Icons.arrow_back,
                                color: AppPalette.navy,
                              ),
                            ),
                          ),
                        ),
                        Positioned(
                          left: 20,
                          top: cover - photo / 2,
                          child: DirectoryAvatar(
                            person: _person,
                            size: photo,
                            ring: true,
                          ),
                        ),
                        Positioned(
                          left: 20 + photo + 12,
                          right: 16,
                          top: cover + 6,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                _person.fullName,
                                key: const Key('book-sheet-name'),
                                style: theme.textTheme.titleMedium?.copyWith(
                                  color: AppPalette.navy,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(height: 4),
                              // No email: the directory and the public profile never
                              // carry one (NotaryDirectoryEntrySchema, PublicProfileSchema).
                              DirectoryRoleChip(person: _person),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        if (_person
                            .legalSpecializations
                            .isNotEmpty) ...<Widget>[
                          DirectorySpecializationChips(
                            key: const Key('book-sheet-specializations'),
                            specializations: _person.legalSpecializations,
                            max: 3,
                            outlined: true,
                          ),
                          const SizedBox(height: 14),
                        ],
                        _BioCard(person: _person),
                        const SizedBox(height: 14),
                        _AppointmentCard(
                          person: _person,
                          offered: offered,
                          purpose: purpose,
                          slot: _slot,
                          selectedDay: _selectedDay,
                          monthOffset: _monthOffset,
                          onPurpose: _pickPurpose,
                          onMonth: (int offset) =>
                              setState(() => _monthOffset = offset),
                          onPick: _pickDay,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          Container(
            decoration: const BoxDecoration(
              color: AppPalette.white,
              border: Border(
                top: BorderSide(color: AppSemanticColors.borderSubtle),
              ),
            ),
            padding: EdgeInsets.fromLTRB(16, 12, 16, 8 + media.padding.bottom),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    key: const Key('book-sheet-continue'),
                    onPressed: _slot == null || _continuing
                        ? null
                        : () => unawaited(_continue()),
                    style: FilledButton.styleFrom(
                      shape: const StadiumBorder(),
                      minimumSize: const Size(0, 50),
                      disabledBackgroundColor: AppPalette.lightBlue,
                      disabledForegroundColor: AppPalette.royalBlue.withValues(
                        alpha: 0.6,
                      ),
                    ),
                    child: Text(
                      _slot == null
                          ? l10n.bookSheetSelectTime
                          : l10n.bookSheetContinue,
                    ),
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  l10n.bookSheetConfirmNext,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The profile QR on the left and the bio on the right.
class _BioCard extends StatelessWidget {
  const _BioCard({required this.person});

  final NotaryOption person;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final String? bio = person.bionote?.trim();
    return Container(
      key: const Key('book-sheet-bio-card'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppSemanticColors.borderSubtle),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            label: context.l10n.bookSheetProfileQr,
            image: true,
            child: QrImageView(
              key: const Key('book-sheet-qr'),
              data: profileQrData(person.id),
              size: 88,
              padding: EdgeInsets.zero,
            ),
          ),
          const SizedBox(width: 14),
          if (bio != null && bio.isNotEmpty)
            Expanded(
              child: Text(
                bio,
                key: const Key('book-sheet-bio'),
                style: theme.textTheme.bodySmall?.copyWith(
                  color: AppSemanticColors.textBody,
                  height: 1.4,
                ),
              ),
            )
          else
            Expanded(
              child: Text(
                context.l10n.bookSheetNoBionote,
                key: const Key('book-sheet-no-bionote'),
                style: theme.textTheme.bodySmall?.copyWith(
                  color: AppSemanticColors.textSecondary,
                  fontStyle: FontStyle.italic,
                  height: 1.4,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _AppointmentCard extends ConsumerWidget {
  const _AppointmentCard({
    required this.person,
    required this.offered,
    required this.purpose,
    required this.slot,
    required this.selectedDay,
    required this.monthOffset,
    required this.onPurpose,
    required this.onMonth,
    required this.onPick,
  });

  final NotaryOption person;
  final List<AppointmentPurpose> offered;
  final AppointmentPurpose? purpose;
  final DateTime? slot;
  final DateTime? selectedDay;
  final int monthOffset;
  final ValueChanged<AppointmentPurpose> onPurpose;
  final ValueChanged<int> onMonth;
  final void Function(DateTime day, List<DateTime> times) onPick;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final AppointmentPurpose? current = purpose;
    return Container(
      key: const Key('book-sheet-appointment'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppSemanticColors.borderSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              const Icon(
                Icons.calendar_month_outlined,
                color: AppPalette.royalBlue,
                size: 20,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  l10n.bookSheetSelectAppointment,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          if (offered.isNotEmpty) ...<Widget>[
            const SizedBox(height: 12),
            DirectoryPurposeTabs(
              keyPrefix: 'book-sheet-tab',
              tabs: offered,
              selected: current,
              onSelected: onPurpose,
            ),
          ],
          const SizedBox(height: 12),
          if (current != null)
            _SlotPicker(
              person: person,
              purpose: current,
              slot: slot,
              selectedDay: selectedDay,
              monthOffset: monthOffset,
              onMonth: onMonth,
              onPick: onPick,
            ),
        ],
      ),
    );
  }
}

/// Fully rounded segmented tabs: Notarization and Consultation.
class DirectoryPurposeTabs extends StatelessWidget {
  const DirectoryPurposeTabs({
    super.key,
    required this.tabs,
    required this.selected,
    required this.onSelected,
    this.keyPrefix = 'directory-tab',
  });

  final List<AppointmentPurpose> tabs;
  final AppointmentPurpose? selected;
  final ValueChanged<AppointmentPurpose> onSelected;
  final String keyPrefix;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: AppPalette.warmGray,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        children: <Widget>[
          for (final AppointmentPurpose tab in tabs)
            Expanded(
              child: Semantics(
                selected: tab == selected,
                button: true,
                child: GestureDetector(
                  key: Key('$keyPrefix-${tab.wireName}'),
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onSelected(tab),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    height: 40,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: tab == selected
                          ? AppPalette.white
                          : Colors.transparent,
                      borderRadius: BorderRadius.circular(999),
                      boxShadow: tab == selected
                          ? const <BoxShadow>[
                              BoxShadow(
                                color: Color(0x140B2A68),
                                blurRadius: 6,
                                offset: Offset(0, 2),
                              ),
                            ]
                          : null,
                    ),
                    child: Text(
                      tab == AppointmentPurpose.notarization
                          ? l10n.directoryTabNotarization
                          : l10n.directoryTabConsultation,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: tab == selected
                            ? AppPalette.royalBlue
                            : AppSemanticColors.textSecondary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// The month calendar: days with an open slot carry a green dot, and tapping one opens
/// that day's times. Only days from today to the end of the open-slots window can be
/// picked, as the date strip before it.
class _SlotPicker extends ConsumerWidget {
  const _SlotPicker({
    required this.person,
    required this.purpose,
    required this.slot,
    required this.selectedDay,
    required this.monthOffset,
    required this.onMonth,
    required this.onPick,
  });

  final NotaryOption person;
  final AppointmentPurpose purpose;
  final DateTime? slot;

  /// The day tapped last, highlighted even before a time is picked.
  final DateTime? selectedDay;

  /// Months after the current one.
  final int monthOffset;
  final ValueChanged<int> onMonth;
  final void Function(DateTime day, List<DateTime> times) onPick;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppL10n l10n = context.l10n;
    final AsyncValue<LawyerOpenSlots> slots = ref.watch(
      openSlotsForProvider((enpId: person.id, purpose: purpose)),
    );
    return slots.when(
      loading: () => const Padding(
        padding: EdgeInsets.all(24),
        child: Center(child: CircularProgressIndicator()),
      ),
      error: (_, _) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Column(
          children: <Widget>[
            Text(
              l10n.bookSheetSlotsFailed,
              key: const Key('book-sheet-slots-failed'),
              textAlign: TextAlign.center,
            ),
            TextButton(
              onPressed: () => ref.invalidate(
                openSlotsForProvider((enpId: person.id, purpose: purpose)),
              ),
              child: Text(l10n.clientHomeRetry),
            ),
          ],
        ),
      ),
      data: (LawyerOpenSlots open) {
        final DateTime now = DateTime.now().toUtc();
        final Map<DateTime, List<DateTime>> byDay =
            <DateTime, List<DateTime>>{};
        for (final DateTime at in open.slots) {
          if (at.isBefore(now)) continue;
          byDay.putIfAbsent(manilaDay(at), () => <DateTime>[]).add(at);
        }
        final DateTime today = manilaDay(now);
        return _MonthCalendar(
          byDay: byDay,
          today: today,
          lastDay: today.add(const Duration(days: BookSheet.windowDays - 1)),
          selectedDay: selectedDay ?? (slot == null ? null : manilaDay(slot!)),
          monthOffset: monthOffset,
          onMonth: onMonth,
          onPick: onPick,
        );
      },
    );
  }
}

class _MonthCalendar extends StatelessWidget {
  const _MonthCalendar({
    required this.byDay,
    required this.today,
    required this.lastDay,
    required this.selectedDay,
    required this.monthOffset,
    required this.onMonth,
    required this.onPick,
  });

  final Map<DateTime, List<DateTime>> byDay;
  final DateTime today;
  final DateTime lastDay;
  final DateTime? selectedDay;
  final int monthOffset;
  final ValueChanged<int> onMonth;
  final void Function(DateTime day, List<DateTime> times) onPick;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String locale = Localizations.localeOf(context).toLanguageTag();
    final DateTime month = DateTime.utc(today.year, today.month + monthOffset);
    final DateTime nextMonth = DateTime.utc(month.year, month.month + 1);
    final int daysInMonth = nextMonth.subtract(const Duration(days: 1)).day;
    // Sunday first.
    final int lead = month.weekday % 7;
    final bool canPrev = monthOffset > 0;
    final bool canNext = !nextMonth.isAfter(lastDay);
    final DateTime sunday = DateTime.utc(2023, 1, 1);
    return Column(
      key: const Key('book-sheet-calendar'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Row(
          children: <Widget>[
            IconButton(
              key: const Key('book-sheet-month-prev'),
              tooltip: l10n.bookSheetEarlierDates,
              onPressed: canPrev ? () => onMonth(monthOffset - 1) : null,
              icon: const Icon(Icons.chevron_left),
            ),
            Expanded(
              child: Text(
                DateFormat.yMMMM(locale).format(month),
                key: const Key('book-sheet-month'),
                textAlign: TextAlign.center,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            IconButton(
              key: const Key('book-sheet-month-next'),
              tooltip: l10n.bookSheetLaterDates,
              onPressed: canNext ? () => onMonth(monthOffset + 1) : null,
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
        Row(
          children: <Widget>[
            for (int i = 0; i < 7; i++)
              Expanded(
                child: Text(
                  DateFormat.E(locale).format(sunday.add(Duration(days: i))),
                  textAlign: TextAlign.center,
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 4),
        for (int row = 0; row * 7 < lead + daysInMonth; row++)
          Row(
            children: <Widget>[
              for (int col = 0; col < 7; col++)
                Expanded(
                  child: switch (row * 7 + col - lead + 1) {
                    final int d when d >= 1 && d <= daysInMonth => _DayCell(
                      day: DateTime.utc(month.year, month.month, d),
                      byDay: byDay,
                      today: today,
                      selectedDay: selectedDay,
                      onPick: onPick,
                    ),
                    _ => const SizedBox(height: 44),
                  },
                ),
            ],
          ),
        if (byDay.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Text(
              l10n.bookSheetNoTimes,
              key: const Key('book-sheet-no-times'),
              style: theme.textTheme.bodySmall?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
          ),
      ],
    );
  }
}

const Duration _selectionAnim = Duration(milliseconds: 200);

class _DayCell extends StatelessWidget {
  const _DayCell({
    required this.day,
    required this.byDay,
    required this.today,
    required this.selectedDay,
    required this.onPick,
  });

  /// A Manila calendar day (UTC-tagged wall date, see [manilaDay]).
  final DateTime day;
  final Map<DateTime, List<DateTime>> byDay;
  final DateTime today;
  final DateTime? selectedDay;
  final void Function(DateTime day, List<DateTime> times) onPick;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final List<DateTime> times = byDay[day] ?? const <DateTime>[];
    final bool open = times.isNotEmpty;
    final bool selected = day == selectedDay;
    final String key = DateFormat('yyyy-MM-dd').format(day);
    final Color ink = selected
        ? AppPalette.white
        : open
        ? AppPalette.navy
        : AppSemanticColors.disabledForeground;
    return Semantics(
      button: open,
      selected: selected,
      enabled: open,
      child: InkWell(
        key: Key('book-sheet-day-$key'),
        onTap: open ? () => onPick(day, times) : null,
        customBorder: const CircleBorder(),
        child: SizedBox(
          height: 44,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              SizedBox(
                width: 32,
                height: 32,
                child: Stack(
                  alignment: Alignment.center,
                  children: <Widget>[
                    // The selection circle scales and fades in; when the selection moves
                    // on, the old day's circle scales and fades out.
                    AnimatedScale(
                      scale: selected ? 1 : 0.4,
                      duration: _selectionAnim,
                      curve: Curves.easeOut,
                      child: AnimatedOpacity(
                        opacity: selected ? 1 : 0,
                        duration: _selectionAnim,
                        curve: Curves.easeOut,
                        child: Container(
                          key: selected
                              ? Key('book-sheet-day-selected-$key')
                              : null,
                          width: 32,
                          height: 32,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            color: kClientHomeBrandBlue,
                          ),
                        ),
                      ),
                    ),
                    Container(
                      width: 32,
                      height: 32,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: day == today && !selected
                            ? Border.all(color: kClientHomeBrandBlue)
                            : null,
                      ),
                      child: AnimatedDefaultTextStyle(
                        duration: _selectionAnim,
                        curve: Curves.easeOut,
                        style:
                            theme.textTheme.bodyMedium?.copyWith(
                              color: ink,
                              fontWeight: open
                                  ? FontWeight.w700
                                  : FontWeight.w400,
                            ) ??
                            const TextStyle(),
                        child: Text(day.day.toString()),
                      ),
                    ),
                  ],
                ),
              ),
              SizedBox(
                height: 6,
                child: open
                    ? Container(
                        key: Key('book-sheet-day-dot-$key'),
                        width: 5,
                        height: 5,
                        decoration: const BoxDecoration(
                          shape: BoxShape.circle,
                          color: AppSemanticColors.success,
                        ),
                      )
                    : null,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// One day's open times, picked as the time grid picked them before. Every time is
/// shown; the grid scrolls when the day has many.
class _DayTimesSheet extends StatelessWidget {
  const _DayTimesSheet({
    required this.day,
    required this.times,
    required this.selected,
  });

  final DateTime day;
  final List<DateTime> times;
  final DateTime? selected;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String locale = Localizations.localeOf(context).toLanguageTag();
    return SafeArea(
      top: false,
      child: ConstrainedBox(
        key: const Key('book-sheet-day-sheet'),
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * 0.7,
        ),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Center(
                child: Container(
                  key: const Key('book-sheet-day-pill'),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: kClientHomeBrandBlue,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    DateFormat.MMMEd(locale).format(day),
                    style: theme.textTheme.labelLarge?.copyWith(
                      color: AppPalette.white,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Text(
                l10n.bookSheetAvailableTimes,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: AppSemanticColors.textSecondary,
                ),
              ),
              const SizedBox(height: 8),
              Flexible(
                child: GridView.count(
                  key: const Key('book-sheet-times'),
                  crossAxisCount: 4,
                  shrinkWrap: true,
                  mainAxisSpacing: 8,
                  crossAxisSpacing: 8,
                  childAspectRatio: 2.1,
                  children: <Widget>[
                    for (final (int i, DateTime at) in times.indexed)
                      _TimePill(
                        key: Key('book-sheet-time-$i'),
                        label: PhFormats.time(at),
                        selected: at == selected,
                        onTap: () => Navigator.of(context).pop(at),
                      ),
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

class _TimePill extends StatelessWidget {
  const _TimePill({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: selected,
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: selected ? kClientHomeBrandBlue : AppPalette.lightBlue,
          borderRadius: BorderRadius.circular(999),
        ),
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6),
            child: Text(
              label,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: selected ? AppPalette.white : AppPalette.royalBlue,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

/// Hands a Book sheet selection to the existing booking flow, with the person and the
/// slot already on the request draft.
///
/// - **Consultation**: the draft carries the lawyer and `scheduledAt`, and the request
///   wizard opens on its lawyer step (as the + flow's Consultation does), with both
///   already chosen.
/// - **Notarization**: the session mode sheet first (Online or In person), then the + flow's
///   documents step, with the ENP (`enpId`) and the preferred appointment
///   (`scheduledNotarizationAt`) already on the draft.
///
/// A client who is not verified, or whose email is unconfirmed, gets the same explanation
/// the + button gives instead.
Future<void> continueBooking(
  BuildContext context,
  WidgetRef ref,
  BookSelection selection,
) async {
  final bool verified =
      ref.read(currentProfileProvider).value?.identityStatus.isVerified ??
      false;
  if (!verified || ref.read(isEmailUnconfirmedProvider)) {
    final NavigatorState navigator = Navigator.of(context);
    navigator.pop();
    await startRequest(navigator.context, ref, isVerified: verified);
    return;
  }
  final RequestDraft draft =
      ref.read(requestDraftControllerProvider).value ?? const RequestDraft();
  final bool consultation =
      selection.purpose == AppointmentPurpose.consultation;
  final RequestDraft next = draft
      .withPurpose(selection.purpose)
      .copyWith(
        notaryId: selection.person.id,
        notaryName: selection.person.fullName,
        scheduledAt: consultation ? selection.slot.toUtc() : null,
        preferredNotarizationAt: consultation ? null : selection.slot.toUtc(),
      );
  await ref.read(requestDraftControllerProvider.notifier).record(next);
  if (!context.mounted) return;
  final GoRouter router = GoRouter.of(context);
  if (consultation) {
    ref.read(serviceSelectEntryProvider.notifier).mark();
    Navigator.of(context).pop();
    router.go(AppRoutes.requestWizard);
    return;
  }
  final SessionMode? mode = await showSessionModeSheet(context);
  if (mode == null || !context.mounted) return;
  Navigator.of(context).pop();
  ref.read(serviceSheetDocumentsDoneProvider.notifier).clear();
  ref.read(serviceSheetModeDoneProvider.notifier).mark();
  ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
  ref.read(serviceSelectSheetVisibilityProvider.notifier).open();
  router.go(AppRoutes.home);
}
