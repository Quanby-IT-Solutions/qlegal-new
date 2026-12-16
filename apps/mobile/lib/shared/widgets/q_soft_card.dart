import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// The grey grouping surface (spec §1.1): `surfaceContainer`, radius 22, no border, no
/// shadow. For lists, summaries and browse screens only: never around form fields (§1.2).
class QSoftCard extends StatelessWidget {
  const QSoftCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(AppSpacing.md),
    this.onTap,
    this.semanticLabel,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final Widget content = Padding(padding: padding, child: child);
    return Material(
      color: scheme.surfaceContainer,
      borderRadius: AppRadius.cardAll,
      clipBehavior: Clip.antiAlias,
      child: onTap == null
          ? content
          : Semantics(
              button: true,
              label: semanticLabel,
              child: InkWell(onTap: onTap, child: content),
            ),
    );
  }
}

/// A [QSoftCard] holding rows split by inset hairlines, the grouped-list look of More.
class QSoftGroup extends StatelessWidget {
  const QSoftGroup({super.key, required this.children, this.dividerInset = 72});

  final List<Widget> children;

  /// Left inset of the hairline: 72 with a tile, 16 without.
  final double dividerInset;

  @override
  Widget build(BuildContext context) {
    final Color hairline = Theme.of(context).colorScheme.outlineVariant;
    return QSoftCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: <Widget>[
          for (final (int i, Widget row) in children.indexed) ...<Widget>[
            if (i > 0)
              Padding(
                padding: EdgeInsetsDirectional.only(start: dividerInset),
                child: Divider(height: 1, thickness: 1, color: hairline),
              ),
            row,
          ],
        ],
      ),
    );
  }
}
