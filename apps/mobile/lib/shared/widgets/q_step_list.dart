import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_card.dart';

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
            _Step(item: items[i]),
            if (i < items.length - 1) const _Connector(),
          ],
        ],
      ),
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({required this.item});

  final QStepListItem item;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      // One node, one sentence. `excludeSemantics` drops the two Texts beneath it so the
      // reader does not hear the words twice.
      label: item.spoken,
      excludeSemantics: true,
      child: QCard(
        tone: QCardTone.surface,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Container(
              padding: const EdgeInsets.all(AppSpacing.sm),
              decoration: BoxDecoration(
                color: context.semanticColors.successContainer,
                borderRadius: AppRadius.mdAll,
              ),
              child: Icon(
                item.icon,
                size: AppSizing.iconLg,
                color: theme.colorScheme.primary,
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
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(item.detail, style: theme.textTheme.bodyMedium),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The arrow between two steps. Decorative: the order already says "and then".
class _Connector extends StatelessWidget {
  const _Connector();

  @override
  Widget build(BuildContext context) {
    return ExcludeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
        child: Icon(
          Icons.arrow_downward,
          size: AppSizing.iconMd,
          color: Theme.of(context).colorScheme.primary,
        ),
      ),
    );
  }
}
