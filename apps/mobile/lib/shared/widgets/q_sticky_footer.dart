import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// The sticky bottom action region of forms and detail pages (spec §1.2 item 6): white,
/// a `#DCDCDC` hairline on top, buttons [AppSizing.actionHeight] (56) tall, lifted above
/// the keyboard and the home indicator.
///
/// Put it in `Scaffold.bottomNavigationBar`, or at the bottom of a `Column`.
class QStickyFooter extends StatelessWidget {
  const QStickyFooter({
    super.key,
    required this.children,
    this.axis = Axis.horizontal,
  });

  /// The footer's actions. In a horizontal footer each is given equal width.
  final List<Widget> children;
  final Axis axis;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      key: const Key('q-sticky-footer'),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        border: Border(
          top: BorderSide(color: theme.colorScheme.outlineVariant),
        ),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.sm,
            AppSpacing.md,
            AppSpacing.sm + MediaQuery.viewInsetsOf(context).bottom,
          ),
          child: axis == Axis.horizontal
              ? Row(
                  children: <Widget>[
                    for (final (int i, Widget c)
                        in children.indexed) ...<Widget>[
                      if (i > 0) const SizedBox(width: AppSpacing.sm),
                      Expanded(child: c),
                    ],
                  ],
                )
              : Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    for (final (int i, Widget c)
                        in children.indexed) ...<Widget>[
                      if (i > 0) const SizedBox(height: AppSpacing.xs),
                      c,
                    ],
                  ],
                ),
        ),
      ),
    );
  }
}
