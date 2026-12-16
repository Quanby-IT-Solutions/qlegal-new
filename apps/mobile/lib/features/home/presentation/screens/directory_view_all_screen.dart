import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/home/data/client_directory.dart';
import 'package:mobile/features/home/presentation/widgets/book_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/legal_field.dart';

/// The people a View all list shows for [query] and [selected].
///
/// The query matches the name, the city or the province, ignoring case. With
/// specializations selected, a person shows when they practise any of them (matched on
/// the contract's wording, ignoring case).
List<NotaryOption> filterDirectory(
  List<NotaryOption> people, {
  String query = '',
  Set<LegalField> selected = const <LegalField>{},
}) {
  final String q = query.trim().toLowerCase();
  final Set<String> wanted = <String>{
    for (final LegalField f in selected) f.wireName.toLowerCase(),
  };
  return <NotaryOption>[
    for (final NotaryOption p in people)
      if ((q.isEmpty ||
              p.fullName.toLowerCase().contains(q) ||
              p.city.toLowerCase().contains(q) ||
              p.province.toLowerCase().contains(q)) &&
          (wanted.isEmpty ||
              p.legalSpecializations.any(
                (String s) => wanted.contains(s.trim().toLowerCase()),
              )))
        p,
  ];
}

/// Client home redesign: every ENP and lawyer, by purpose, with search and the
/// specialization filter.
class DirectoryViewAllScreen extends ConsumerStatefulWidget {
  const DirectoryViewAllScreen({super.key, this.onBook});

  /// Replaces opening the Book sheet (tests).
  final void Function(NotaryOption person, AppointmentPurpose purpose)? onBook;

  @override
  ConsumerState<DirectoryViewAllScreen> createState() =>
      _DirectoryViewAllScreenState();
}

class _DirectoryViewAllScreenState
    extends ConsumerState<DirectoryViewAllScreen> {
  AppointmentPurpose _purpose = AppointmentPurpose.notarization;
  final TextEditingController _search = TextEditingController();
  String _query = '';

  /// In the order the client picked them.
  final List<LegalField> _selected = <LegalField>[];
  bool _bubble = false;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _toggle(LegalField field) => setState(() {
    if (!_selected.remove(field)) _selected.add(field);
    if (_selected.isEmpty) _bubble = false;
  });

  void _clearAll() => setState(() {
    _selected.clear();
    _bubble = false;
  });

  Future<void> _openFilter() async {
    await showModalBottomSheet<void>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      backgroundColor: AppPalette.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (BuildContext sheet) => StatefulBuilder(
        builder: (BuildContext context, StateSetter setSheet) {
          final AppL10n l10n = context.l10n;
          return SafeArea(
            child: Column(
              key: const Key('directory-filter-sheet'),
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 18, 20, 6),
                  child: Text(
                    l10n.directoryFilterTitle,
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                Flexible(
                  child: ListView(
                    shrinkWrap: true,
                    children: <Widget>[
                      for (final LegalField field in LegalField.values)
                        CheckboxListTile(
                          key: Key('directory-filter-${field.name}'),
                          value: _selected.contains(field),
                          title: Text(field.labelOf(l10n)),
                          onChanged: (_) {
                            _toggle(field);
                            setSheet(() {});
                          },
                        ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                  child: FilledButton(
                    key: const Key('directory-filter-done'),
                    style: FilledButton.styleFrom(
                      shape: const StadiumBorder(),
                      minimumSize: const Size(0, 48),
                    ),
                    onPressed: () => Navigator.of(sheet).pop(),
                    child: Text(l10n.directoryFilterDone),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  void _book(NotaryOption person) {
    final void Function(NotaryOption, AppointmentPurpose)? custom =
        widget.onBook;
    if (custom != null) {
      custom(person, _purpose);
      return;
    }
    showBookSheet(context, person, initialPurpose: _purpose);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final AsyncValue<List<NotaryOption>> listing = ref.watch(
      directoryListingProvider(_purpose),
    );
    final List<LegalField> unselected = <LegalField>[
      for (final LegalField f in LegalField.values)
        if (!_selected.contains(f)) f,
    ];

    return Scaffold(
      key: const Key('directory-view-all'),
      backgroundColor: const Color(0xFFF6F8FC),
      appBar: AppBar(
        backgroundColor: AppPalette.white,
        surfaceTintColor: AppPalette.white,
        title: Text(
          l10n.clientHomeOurEnps,
          style: theme.textTheme.titleMedium?.copyWith(
            color: AppPalette.navy,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Container(
            color: AppPalette.white,
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                DirectoryPurposeTabs(
                  tabs: AppointmentPurpose.values,
                  selected: _purpose,
                  onSelected: (AppointmentPurpose p) =>
                      setState(() => _purpose = p),
                ),
                const SizedBox(height: 12),
                Row(
                  children: <Widget>[
                    Material(
                      color: AppPalette.lightBlue,
                      shape: const CircleBorder(),
                      child: IconButton(
                        key: const Key('directory-filter-button'),
                        tooltip: l10n.directoryFilter,
                        onPressed: _openFilter,
                        icon: const Icon(
                          Icons.tune,
                          color: AppPalette.royalBlue,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        key: const Key('directory-search'),
                        controller: _search,
                        onChanged: (String v) => setState(() => _query = v),
                        textInputAction: TextInputAction.search,
                        decoration: InputDecoration(
                          hintText: l10n.directorySearchHint,
                          prefixIcon: const Icon(Icons.search),
                          isDense: true,
                          filled: true,
                          fillColor: AppPalette.white,
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 12,
                            horizontal: 16,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(999),
                            borderSide: const BorderSide(
                              color: AppSemanticColors.borderSubtle,
                            ),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(999),
                            borderSide: const BorderSide(
                              color: AppSemanticColors.borderSubtle,
                            ),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(999),
                            borderSide: const BorderSide(
                              color: AppPalette.royalBlue,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                // One row that scrolls sideways, as tall as its chips at any text scale.
                SingleChildScrollView(
                  key: const Key('directory-chip-row'),
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: <Widget>[
                      if (_selected.isNotEmpty)
                        _OutlineChip(
                          key: const Key('directory-selected-count'),
                          label: l10n.directorySelectedCount(_selected.length),
                          selected: true,
                          onTap: () => setState(() => _bubble = !_bubble),
                          onRemove: _clearAll,
                          removeKey: const Key('directory-selected-clear'),
                          removeLabel: l10n.directoryClearAll,
                        ),
                      for (final LegalField f in _selected)
                        _OutlineChip(
                          key: Key('directory-chip-${f.name}'),
                          label: f.labelOf(l10n),
                          selected: true,
                          onTap: () => _toggle(f),
                          onRemove: () => _toggle(f),
                          removeKey: Key('directory-chip-remove-${f.name}'),
                          removeLabel: l10n.directoryRemoveChip(
                            f.labelOf(l10n),
                          ),
                        ),
                      for (final LegalField f in unselected)
                        _OutlineChip(
                          key: Key('directory-chip-${f.name}'),
                          label: f.labelOf(l10n),
                          selected: false,
                          onTap: () => _toggle(f),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: Stack(
              children: <Widget>[
                Positioned.fill(
                  child: listing.when(
                    loading: () =>
                        const Center(child: CircularProgressIndicator()),
                    error: (_, _) => _Message(
                      text: l10n.clientHomeDirectoryFailed,
                      action: l10n.clientHomeRetry,
                      onAction: () =>
                          ref.invalidate(directoryListingProvider(_purpose)),
                    ),
                    data: (List<NotaryOption> people) {
                      final List<NotaryOption> shown = filterDirectory(
                        onlineFirst(people),
                        query: _query,
                        selected: _selected.toSet(),
                      );
                      if (shown.isEmpty) {
                        return _Message(
                          key: const Key('directory-no-results'),
                          text: people.isEmpty
                              ? l10n.clientHomeDirectoryEmpty
                              : l10n.directoryNoResults,
                        );
                      }
                      return ListView.separated(
                        key: const Key('directory-list'),
                        padding: EdgeInsets.fromLTRB(
                          16,
                          14,
                          16,
                          16 + MediaQuery.paddingOf(context).bottom,
                        ),
                        itemCount: shown.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 12),
                        itemBuilder: (BuildContext context, int i) =>
                            DirectoryRowCard(
                              key: Key('directory-row-${shown[i].id}'),
                              person: shown[i],
                              onBook: () => _book(shown[i]),
                            ),
                      );
                    },
                  ),
                ),
                if (_bubble && _selected.isNotEmpty)
                  Positioned(
                    top: 8,
                    left: 12,
                    right: 12,
                    child: Material(
                      key: const Key('directory-selected-bubble'),
                      color: AppPalette.white,
                      elevation: 6,
                      shadowColor: const Color(0x330B2A68),
                      borderRadius: BorderRadius.circular(18),
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 12, 8, 14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          mainAxisSize: MainAxisSize.min,
                          children: <Widget>[
                            Row(
                              children: <Widget>[
                                Expanded(
                                  child: Text(
                                    l10n.directorySelectedTitle,
                                    style: theme.textTheme.titleSmall?.copyWith(
                                      color: AppPalette.navy,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                                TextButton(
                                  key: const Key('directory-bubble-clear-all'),
                                  onPressed: _clearAll,
                                  child: Text(l10n.directoryClearAll),
                                ),
                              ],
                            ),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: <Widget>[
                                for (final LegalField f in _selected)
                                  _OutlineChip(
                                    key: Key('directory-bubble-${f.name}'),
                                    label: f.labelOf(l10n),
                                    selected: true,
                                    wraps: true,
                                    onTap: () => _toggle(f),
                                    onRemove: () => _toggle(f),
                                    removeLabel: l10n.directoryRemoveChip(
                                      f.labelOf(l10n),
                                    ),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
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

/// An outline-only chip (border, no fill). Selected chips get a blue border and their
/// own x on the right.
class _OutlineChip extends StatelessWidget {
  const _OutlineChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.onRemove,
    this.removeKey,
    this.removeLabel,
    this.wraps = false,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final VoidCallback? onRemove;
  final Key? removeKey;
  final String? removeLabel;

  /// In the bubble, where the width is bounded, a long name wraps; the chip row scrolls
  /// sideways instead, so there it keeps one line.
  final bool wraps;

  @override
  Widget build(BuildContext context) {
    final Color ink = selected
        ? AppPalette.royalBlue
        : AppSemanticColors.textBody;
    final Widget text = Text(
      label,
      style: Theme.of(context).textTheme.labelMedium?.copyWith(
        color: ink,
        fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
      ),
    );
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 8),
      child: Semantics(
        button: true,
        selected: selected,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(999),
          child: Container(
            padding: EdgeInsetsDirectional.only(
              start: 12,
              end: onRemove == null ? 12 : 4,
            ),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(999),
              border: Border.all(
                color: selected
                    ? AppPalette.royalBlue
                    : AppSemanticColors.borderSubtle,
                width: selected ? 1.5 : 1,
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                if (wraps) Flexible(child: text) else text,
                if (onRemove != null)
                  Semantics(
                    button: true,
                    label: removeLabel,
                    excludeSemantics: true,
                    child: InkResponse(
                      key: removeKey,
                      onTap: onRemove,
                      radius: 14,
                      child: Padding(
                        padding: const EdgeInsets.all(4),
                        child: Icon(Icons.close, size: 14, color: ink),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Message extends StatelessWidget {
  const _Message({super.key, required this.text, this.action, this.onAction});

  final String text;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Text(text, textAlign: TextAlign.center),
          if (action != null && onAction != null)
            TextButton(onPressed: onAction, child: Text(action!)),
        ],
      ),
    ),
  );
}
