import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/home/presentation/widgets/client_top_bar.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';

/// The client list search row (Requests redesign): a round filter button and a
/// white bordered search pill. Client keeps filter on the left; ENP opt-in puts
/// the filter after search (N-12 / clean-layout T5).
class ClientSearchFilterBar extends StatelessWidget {
  const ClientSearchFilterBar({
    super.key,
    required this.hint,
    required this.onChanged,
    this.controller,
    this.onFilter,
    this.filterEnabled = true,
    this.activeFilters = 0,
    this.filterTooltip,
    this.filterKey = const Key('client-search-filter-button'),
    this.searchKey = const Key('client-search-field'),
    this.badgeKey = const Key('client-search-filter-badge'),
    this.filterTrailing = false,
    this.trailing,
    this.softSearch = false,
  });

  /// VD-44: a borderless pill with a soft light cool-grey fill (the Requests top bar).
  final bool softSearch;

  /// An extra round button after the filter button (the Requests History button).
  final Widget? trailing;

  final String hint;
  final ValueChanged<String> onChanged;
  final TextEditingController? controller;

  /// Opens the filter sheet. Null hides the filter button.
  final VoidCallback? onFilter;

  /// When false, the filter button stays visible but does not accept taps.
  final bool filterEnabled;
  final int activeFilters;
  final String? filterTooltip;
  final Key filterKey;
  final Key searchKey;
  final Key badgeKey;

  /// When true, search is first and the filter button sits to its right (ENP).
  /// Default false keeps the client layout (filter left of search).
  final bool filterTrailing;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final Widget? filter = onFilter == null
        ? null
        : ClientRoundButton(
            key: filterKey,
            tooltip: filterTooltip ?? l10n.qFilterTitle,
            icon: Icons.tune,
            onPressed: filterEnabled ? onFilter : null,
            badgeCount: activeFilters,
            badgeKey: badgeKey,
          );
    final Widget search = Expanded(
      child: TextField(
        key: searchKey,
        controller: controller,
        onChanged: onChanged,
        textInputAction: TextInputAction.search,
        autocorrect: false,
        decoration: InputDecoration(
          hintText: hint,
          prefixIcon: Icon(
            Icons.search,
            color: softSearch ? AppSemanticColors.textSecondary : null,
          ),
          hintStyle: softSearch
              ? TextStyle(color: AppSemanticColors.textSecondary)
              : null,
          isDense: true,
          filled: true,
          fillColor: softSearch ? kClientHomeRoundButton : AppPalette.white,
          contentPadding: const EdgeInsets.symmetric(
            vertical: 12,
            horizontal: 16,
          ),
          border: softSearch ? _pill(null) : _pill(AppSemanticColors.borderSubtle),
          enabledBorder: softSearch
              ? _pill(null)
              : _pill(AppSemanticColors.borderSubtle),
          focusedBorder: softSearch ? _pill(null) : _pill(kClientHomeBrandBlue),
        ),
      ),
    );
    final Widget row = Row(
      children: filter == null
          ? <Widget>[search]
          : filterTrailing
          ? <Widget>[
              search,
              const SizedBox(width: 10),
              filter,
            ]
          : <Widget>[
              filter,
              const SizedBox(width: 10),
              search,
            ],
    );
    final Widget? extra = trailing;
    if (extra == null) return row;
    return Row(
      children: <Widget>[
        Expanded(child: row),
        const SizedBox(width: 10),
        extra,
      ],
    );
  }

  static OutlineInputBorder _pill(Color? colour) => OutlineInputBorder(
    borderRadius: BorderRadius.circular(999),
    borderSide: colour == null ? BorderSide.none : BorderSide(color: colour),
  );
}
