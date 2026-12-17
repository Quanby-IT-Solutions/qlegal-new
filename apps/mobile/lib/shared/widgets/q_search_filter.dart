import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// One row: a grey search pill (48 dp, radius 16) and a 48 dp filter button whose badge
/// is the number of active filters (spec §4, common to every list).
class QSearchFilterBar extends StatelessWidget {
  const QSearchFilterBar({
    super.key,
    required this.hint,
    required this.onChanged,
    this.onFilter,
    this.activeFilters = 0,
    this.controller,
    this.filterLabel,
  });

  final String hint;
  final ValueChanged<String> onChanged;

  /// Opens the filter sheet. Null hides the filter button.
  final VoidCallback? onFilter;
  final int activeFilters;
  final TextEditingController? controller;
  final String? filterLabel;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final ColorScheme scheme = theme.colorScheme;
    return Row(
      children: <Widget>[
        Expanded(
          child: SizedBox(
            height: AppSizing.minTouchTarget,
            child: TextField(
              key: const Key('q-search-field'),
              controller: controller,
              onChanged: onChanged,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: hint,
                filled: true,
                fillColor: scheme.surfaceContainer,
                prefixIcon: const Icon(Icons.search),
                contentPadding: EdgeInsets.zero,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppRadius.search),
                  borderSide: BorderSide.none,
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppRadius.search),
                  borderSide: BorderSide.none,
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppRadius.search),
                  borderSide: BorderSide(
                    color: scheme.primary,
                    width: AppSizing.borderWidthSelected,
                  ),
                ),
              ),
            ),
          ),
        ),
        if (onFilter != null) ...<Widget>[
          const SizedBox(width: AppSpacing.xs),
          Semantics(
            button: true,
            label: activeFilters > 0
                ? '${filterLabel ?? context.l10n.qFilterTitle}, $activeFilters'
                : (filterLabel ?? context.l10n.qFilterTitle),
            excludeSemantics: true,
            child: Badge(
              isLabelVisible: activeFilters > 0,
              label: Text('$activeFilters'),
              child: Material(
                key: const Key('q-filter-button'),
                color: activeFilters > 0
                    ? scheme.primaryContainer
                    : scheme.surfaceContainer,
                borderRadius: BorderRadius.circular(AppRadius.search),
                child: InkWell(
                  borderRadius: BorderRadius.circular(AppRadius.search),
                  onTap: onFilter,
                  child: SizedBox.square(
                    dimension: AppSizing.minTouchTarget,
                    child: Icon(
                      Icons.tune,
                      color: activeFilters > 0
                          ? scheme.primary
                          : AppPalette.navy,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

/// A removable active-filter chip, with an optional "Clear all" at the end.
class QFilterChips extends StatelessWidget {
  const QFilterChips({
    super.key,
    required this.labels,
    required this.onRemove,
    this.onClearAll,
  });

  final List<String> labels;
  final ValueChanged<int> onRemove;
  final VoidCallback? onClearAll;

  @override
  Widget build(BuildContext context) {
    if (labels.isEmpty) return const SizedBox.shrink();
    final ColorScheme scheme = Theme.of(context).colorScheme;
    return Wrap(
      spacing: AppSpacing.xs,
      runSpacing: AppSpacing.xs,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: <Widget>[
        for (final (int i, String label) in labels.indexed)
          InputChip(
            label: Text(label),
            backgroundColor: scheme.primaryContainer,
            side: BorderSide.none,
            labelStyle: TextStyle(color: scheme.primary),
            deleteIconColor: scheme.primary,
            // R-23: padded material target meets 48 dp without growing the chip visual.
            materialTapTargetSize: MaterialTapTargetSize.padded,
            onDeleted: () => onRemove(i),
          ),
        if (onClearAll != null)
          TextButton(
            style: TextButton.styleFrom(
              minimumSize: const Size(
                AppSizing.minTouchTarget,
                AppSizing.minTouchTarget,
              ),
            ),
            onPressed: onClearAll,
            child: Text(context.l10n.qFilterClearAll),
          ),
      ],
    );
  }
}

/// Opens the shared filter sheet: drag handle, title, [builder]'s sections and a sticky
/// Reset (outlined) + Apply (primary) footer. Covers the nav bar (`useRootNavigator`).
///
/// Returns true when Apply was pressed; [onReset] runs on Reset, then the sheet stays.
Future<bool?> showQFilterSheet({
  required BuildContext context,
  required String title,
  required WidgetBuilder builder,
  VoidCallback? onReset,
  VoidCallback? onApply,
}) => showModalBottomSheet<bool>(
  context: context,
  useRootNavigator: true,
  useSafeArea: true,
  isScrollControlled: true,
  showDragHandle: true,
  backgroundColor: Theme.of(context).colorScheme.surface,
  shape: const RoundedRectangleBorder(
    borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.sheet)),
  ),
  builder: (BuildContext sheet) => QFilterSheet(
    title: title,
    onReset: onReset,
    onApply: onApply,
    child: Builder(builder: builder),
  ),
);

class QFilterSheet extends StatelessWidget {
  const QFilterSheet({
    super.key,
    required this.title,
    required this.child,
    this.onReset,
    this.onApply,
  });

  final String title;
  final Widget child;
  final VoidCallback? onReset;
  final VoidCallback? onApply;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return ConstrainedBox(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.sizeOf(context).height * 0.85,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            child: Semantics(
              header: true,
              child: Text(
                title,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: child,
            ),
          ),
          DecoratedBox(
            decoration: BoxDecoration(
              color: theme.colorScheme.surface,
              border: Border(
                top: BorderSide(color: theme.colorScheme.outlineVariant),
              ),
            ),
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: OutlinedButton(
                      key: const Key('q-filter-reset'),
                      onPressed: onReset,
                      child: Text(l10n.qFilterReset),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: FilledButton(
                      key: const Key('q-filter-apply'),
                      onPressed: () {
                        onApply?.call();
                        Navigator.of(context).pop(true);
                      },
                      child: Text(l10n.qFilterApply),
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
}

/// Debounces a search box: calls [onSettled] [delay] after the last keystroke.
class QSearchDebouncer {
  QSearchDebouncer(
    this.onSettled, {
    this.delay = const Duration(milliseconds: 300),
  });

  final ValueChanged<String> onSettled;
  final Duration delay;
  Timer? _timer;

  void call(String value) {
    _timer?.cancel();
    _timer = Timer(delay, () => onSettled(value));
  }

  void dispose() => _timer?.cancel();
}
