import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';

/// What a [ClientFilterSheet] has selected: section id to the values picked in it.
typedef ClientFilterSelection = Map<String, Set<Object>>;

/// A deep copy, so the sheet never edits the page's selection until it is applied.
ClientFilterSelection copyFilterSelection(ClientFilterSelection selection) =>
    <String, Set<Object>>{
      for (final MapEntry<String, Set<Object>> e in selection.entries)
        if (e.value.isNotEmpty) e.key: <Object>{...e.value},
    };

/// How many values are picked across every section.
int filterSelectionCount(ClientFilterSelection selection) => selection.values
    .fold<int>(0, (int sum, Set<Object> values) => sum + values.length);

/// One chip in a [ClientFilterSection].
class ClientFilterOption {
  const ClientFilterOption({
    required this.value,
    required this.label,
    this.key,
  });

  final Object value;
  final String label;
  final Key? key;
}

/// A bold heading over wrapping chips. Every chip is shown.
class ClientFilterSection {
  const ClientFilterSection({
    required this.id,
    required this.title,
    required this.options,
    this.exclusive = false,
  });

  final String id;
  final String title;
  final List<ClientFilterOption> options;

  /// When true, selecting a chip clears every other value in this section
  /// (single-select). Default false keeps the client's multi-select behaviour.
  final bool exclusive;
}

/// Light blue behind a selected chip.
const Color kClientFilterSelectedFill = Color(0xFFE6EEFC);

/// Opens the filter sheet (client redesign, shared by Our ENPs and Requests).
///
/// Answers the applied selection from "Search", or null when the sheet is
/// closed with the X or dismissed, which leaves the page's filters as they were.
Future<ClientFilterSelection?> showClientFilterSheet(
  BuildContext context, {
  Key? key,
  required List<ClientFilterSection> sections,
  required ClientFilterSelection initial,
}) => showModalBottomSheet<ClientFilterSelection>(
  context: context,
  useRootNavigator: true,
  isScrollControlled: true,
  backgroundColor: AppPalette.white,
  clipBehavior: Clip.antiAlias,
  shape: const RoundedRectangleBorder(
    borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
  ),
  builder: (BuildContext _) =>
      ClientFilterSheet(key: key, sections: sections, initial: initial),
);

/// The filter sheet: an X and a centred "Filter" title; sections of multi-select pill
/// chips; and a bar pinned to the bottom with "Clear" and a pill "Search".
class ClientFilterSheet extends StatefulWidget {
  const ClientFilterSheet({
    super.key,
    required this.sections,
    required this.initial,
  });

  final List<ClientFilterSection> sections;
  final ClientFilterSelection initial;

  static const Key closeKey = Key('client-filter-close');
  static const Key clearKey = Key('client-filter-clear');
  static const Key applyKey = Key('client-filter-apply');
  static const Key barKey = Key('client-filter-bar');

  @override
  State<ClientFilterSheet> createState() => _ClientFilterSheetState();
}

class _ClientFilterSheetState extends State<ClientFilterSheet> {
  late final ClientFilterSelection _selection = copyFilterSelection(
    widget.initial,
  );

  bool _isOn(ClientFilterSection section, ClientFilterOption option) =>
      _selection[section.id]?.contains(option.value) ?? false;

  void _toggle(ClientFilterSection section, ClientFilterOption option) =>
      setState(() {
        if (section.exclusive) {
          final Set<Object> current = _selection[section.id] ?? <Object>{};
          if (current.contains(option.value)) {
            _selection.remove(section.id);
          } else {
            _selection[section.id] = <Object>{option.value};
          }
          return;
        }
        final Set<Object> values = _selection.putIfAbsent(
          section.id,
          () => <Object>{},
        );
        if (!values.remove(option.value)) values.add(option.value);
      });

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final MediaQueryData media = MediaQuery.of(context);
    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.88),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 10, 8, 6),
            child: SizedBox(
              height: 48,
              child: Stack(
                alignment: Alignment.center,
                children: <Widget>[
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: IconButton(
                      key: ClientFilterSheet.closeKey,
                      tooltip: l10n.clientFilterClose,
                      icon: const Icon(Icons.close, color: AppPalette.navy),
                      onPressed: () => Navigator.of(context).pop(),
                    ),
                  ),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.clientFilterTitle,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              key: const Key('client-filter-body'),
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  for (final ClientFilterSection section in widget.sections)
                    _section(context, section),
                ],
              ),
            ),
          ),
          // Pinned to the bottom: only the safe-area inset below it.
          DecoratedBox(
            key: ClientFilterSheet.barKey,
            decoration: const BoxDecoration(
              color: AppPalette.white,
              border: Border(
                top: BorderSide(color: AppSemanticColors.borderSubtle),
              ),
            ),
            child: Padding(
              // 20 on the right matches the body's right content inset, so the
              // Search pill's right edge lines up with the sheet's content edge.
              padding: EdgeInsets.fromLTRB(
                12,
                10,
                20,
                10 + media.padding.bottom,
              ),
              child: Row(
                children: <Widget>[
                  TextButton(
                    key: ClientFilterSheet.clearKey,
                    style: TextButton.styleFrom(
                      foregroundColor: AppPalette.navy,
                    ),
                    onPressed: () => setState(_selection.clear),
                    child: Text(
                      l10n.clientFilterClear,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                        decoration: TextDecoration.underline,
                      ),
                    ),
                  ),
                  // The pill takes the rest of the row and sits at its end. A Spacer
                  // plus a Flexible split the free space in two, which left the pill
                  // short of the right edge.
                  Expanded(
                    child: Align(
                      alignment: AlignmentDirectional.centerEnd,
                      child: FilledButton(
                        key: ClientFilterSheet.applyKey,
                        style: FilledButton.styleFrom(
                          backgroundColor: kClientHomeBrandBlue,
                          foregroundColor: AppPalette.white,
                          shape: const StadiumBorder(),
                          minimumSize: const Size(0, 48),
                          padding: const EdgeInsets.symmetric(horizontal: 24),
                        ),
                        onPressed: () => Navigator.of(
                          context,
                        ).pop(copyFilterSelection(_selection)),
                        child: Text(
                          l10n.clientFilterSearch,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.labelLarge?.copyWith(
                            color: AppPalette.white,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _section(BuildContext context, ClientFilterSection section) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 20),
      child: Column(
        key: Key('client-filter-section-${section.id}'),
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              section.title,
              style: theme.textTheme.titleSmall?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: <Widget>[
              for (final ClientFilterOption option in section.options)
                ClientFilterChip(
                  key: option.key,
                  label: option.label,
                  selected: _isOn(section, option),
                  onTap: () => _toggle(section, option),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// A pill chip: light grey with dark text, or, selected, light blue with a blue border
/// and blue text.
class ClientFilterChip extends StatelessWidget {
  const ClientFilterChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Color ink = selected
        ? kClientHomeBrandBlue
        : AppSemanticColors.textBody;
    final StadiumBorder shape = StadiumBorder(
      side: BorderSide(
        color: selected ? kClientHomeBrandBlue : kClientHomeRoundButton,
        width: 1.5,
      ),
    );
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? kClientFilterSelectedFill : kClientHomeRoundButton,
        shape: shape,
        child: InkWell(
          customBorder: shape,
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: Text(
              label,
              style: Theme.of(context).textTheme.labelLarge?.copyWith(
                color: ink,
                fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
