import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_soft_card.dart';

/// One cell of a [QKpiCard]: a big tabular value over a small label.
class QKpiCell {
  const QKpiCell({
    required this.label,
    required this.value,
    this.onTap,
    this.semanticLabel,
  });

  final String label;
  final String value;
  final VoidCallback? onTap;

  /// Announced instead of "value, label" when the default reads badly.
  final String? semanticLabel;
}

/// A single soft card of KPI cells split by hairlines (spec §4.1 item 5, §4.2 stat strip).
///
/// [columns] 2 draws the 2x2 grid of four cells; 3 draws the one-row strip.
class QKpiCard extends StatelessWidget {
  const QKpiCard({
    super.key,
    required this.cells,
    this.columns = 2,
    this.labelOnTop = false,
  }) : assert(columns >= 1);

  final List<QKpiCell> cells;
  final int columns;

  /// Mockup 02 / KPI kickers: uppercase-feeling label above the value.
  final bool labelOnTop;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color hairline = theme.colorScheme.outlineVariant;
    final List<List<QKpiCell>> rows = <List<QKpiCell>>[
      for (int i = 0; i < cells.length; i += columns)
        cells.sublist(
          i,
          i + columns > cells.length ? cells.length : i + columns,
        ),
    ];
    return QSoftCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: <Widget>[
          for (final (int r, List<QKpiCell> row) in rows.indexed) ...<Widget>[
            if (r > 0) Divider(height: 1, thickness: 1, color: hairline),
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  for (int c = 0; c < columns; c++) ...<Widget>[
                    if (c > 0)
                      VerticalDivider(width: 1, thickness: 1, color: hairline),
                    Expanded(
                      child: c < row.length
                          ? _Cell(cell: row[c], labelOnTop: labelOnTop)
                          : const SizedBox.shrink(),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _Cell extends StatelessWidget {
  const _Cell({required this.cell, this.labelOnTop = false});

  final QKpiCell cell;
  final bool labelOnTop;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Widget value = FittedBox(
      fit: BoxFit.scaleDown,
      alignment: AlignmentDirectional.centerStart,
      child: Text(
        cell.value,
        style: theme.textTheme.titleLarge?.copyWith(
          color: AppPalette.navy,
          fontWeight: FontWeight.w700,
          fontFeatures: const <FontFeature>[FontFeature.tabularFigures()],
        ),
      ),
    );
    final Widget label = Text(
      labelOnTop ? cell.label.toUpperCase() : cell.label,
      style: theme.textTheme.bodySmall?.copyWith(
        color: AppSemanticColors.textSecondary,
        fontWeight: labelOnTop ? FontWeight.w600 : null,
        letterSpacing: labelOnTop ? 0.66 : null,
        fontSize: labelOnTop ? 11 : null,
      ),
    );
    final Widget body = Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.sm,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: labelOnTop
            ? <Widget>[
                label,
                const SizedBox(height: 2),
                value,
              ]
            : <Widget>[
                value,
                const SizedBox(height: 2),
                label,
              ],
      ),
    );
    return Semantics(
      container: true,
      button: cell.onTap != null,
      label: cell.semanticLabel ?? '${cell.value}, ${cell.label}',
      excludeSemantics: true,
      child: cell.onTap == null
          ? body
          : InkWell(
              onTap: cell.onTap,
              child: ConstrainedBox(
                constraints: const BoxConstraints(
                  minHeight: AppSizing.minTouchTarget,
                ),
                child: body,
              ),
            ),
    );
  }
}
