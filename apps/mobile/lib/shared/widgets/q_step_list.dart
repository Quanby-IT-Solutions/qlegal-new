import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// One step in a [QStepList].
@immutable
class QStepListItem {
  const QStepListItem({
    required this.icon,
    required this.title,
    required this.detail,
  }) : assert(title != '', 'A step with no title is a gap in the list.'),
       assert(detail != '', 'A step with no detail is half a sentence.');

  /// Decorative by definition (DES-11): the words beside it say the same thing, so
  /// announcing the icon as well would read every step twice.
  final IconData icon;

  /// The verb — "Upload", "Verify". Emphasised, because it is what the user will do.
  final String title;

  /// The object — "your document", "your identity".
  final String detail;

  /// How a screen reader hears the step: one sentence, not two fragments.
  String get spoken => '$title $detail';
}

/// An ordered list of illustrated steps (FR-ON-02, SF-20, SF-21).
///
/// **The steps are content, not controls.** ONB-2's technical note is explicit — "keep
/// them out of the tab/focus order except as readable content" — so nothing here is
/// tappable, focusable or announced as a button. A screen reader walks them as four
/// sentences; a switch-control user tabs straight past them to the action, which is the
/// only thing on the screen they can act on.
///
/// **Each step is one semantic node.** Splitting "Upload" and "your document" into two
/// nodes is what the layout does and the opposite of what should be heard: the pause
/// between them turns one instruction into two half-instructions.
///
/// The connecting arrows are decorative and excluded outright. They say "and then", which
/// the order already says.
class QStepList extends StatelessWidget {
  const QStepList({super.key, required this.items, required this.semanticsLabel})
    : assert(
        items.length > 0,
        'An empty step list is a layout gap, not a list.',
      ),
      assert(
        semanticsLabel != '',
        'SF-30: the group needs a name, or the screen reader reads four loose sentences '
        'with no idea what they are a list of.',
      );

  final List<QStepListItem> items;

  /// Announced before the list — "Here is how it works: …".
  final String semanticsLabel;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label: semanticsLabel,
      explicitChildNodes: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          for (int i = 0; i < items.length; i++) ...<Widget>[
            _Step(item: items[i], number: i + 1),
            if (i < items.length - 1) const SizedBox(height: AppSpacing.xs),
          ],
        ],
      ),
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({required this.item, required this.number});

  final QStepListItem item;
  final int number;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      // One node, one sentence. `excludeSemantics` drops the two Texts beneath it so the
      // reader does not hear the words twice.
      label: item.spoken,
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: <Widget>[
            SizedBox(
              width: AppSizing.minTouchTarget,
              height: AppSizing.minTouchTarget,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  shape: BoxShape.circle,
                ),
                child: Stack(
                  alignment: Alignment.center,
                  children: <Widget>[
                    Icon(
                      item.icon,
                      size: AppSizing.iconMd,
                      color: theme.colorScheme.primary,
                    ),
                    PositionedDirectional(
                      end: 0,
                      bottom: 0,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: theme.colorScheme.primary,
                          shape: BoxShape.circle,
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(AppSpacing.xxs),
                          child: Text(
                            '$number',
                            style: theme.textTheme.labelSmall?.copyWith(
                              color: theme.colorScheme.onPrimary,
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
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    item.title,
                    style: theme.textTheme.labelLarge?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(item.detail, style: theme.textTheme.bodySmall),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
