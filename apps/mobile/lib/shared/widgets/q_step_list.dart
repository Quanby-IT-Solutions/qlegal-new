import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_card.dart';
import 'package:mobile/shared/widgets/q_icon.dart';

/// One step in a [QStepList].
@immutable
class QStepListItem {
  const QStepListItem({
    required this.icon,
    required this.title,
    required this.detail,
  }) : assert(title != '', 'A step with no title is a gap in the list.'),
       assert(detail != '', 'A step with no detail is half a sentence.');

  /// One of the [QIcons] assets.
  ///
  /// Decorative by definition (DES-11): the words beside it say the same thing, so
  /// announcing the icon as well would read every step twice.
  final String icon;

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
  const QStepList({
    super.key,
    required this.items,
    required this.semanticsLabel,
    this.numbered = true,
    this.connected = true,
  }) : assert(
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

  /// Whether each row carries its 1-based position in a badge.
  ///
  /// **Off for a list whose order does not matter.** The badges say "first this, then
  /// that", which is true of the four onboarding steps and false of a set of assurances —
  /// numbering "Secure & private" as step 1 of 3 invites the user to look for step 2.
  final bool numbered;

  /// Whether an arrow is drawn between rows.
  ///
  /// Follows the same distinction as [numbered]: the arrow means "and then".
  final bool connected;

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
            _Step(item: items[i], number: numbered ? i + 1 : null),
            if (connected && i < items.length - 1) const _Connector(),
            if (!connected && i < items.length - 1)
              const SizedBox(height: AppSpacing.xs),
          ],
        ],
      ),
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({required this.item, this.number});

  final QStepListItem item;

  /// The step's 1-based position, drawn in a badge. Null draws no badge.
  final int? number;

  /// The diameter of the tinted disc the step's icon sits on.
  ///
  /// Derived from the icon rather than set independently, so the ring of colour around the
  /// glyph stays even when the icon token changes.
  static const double _discSize = AppSizing.iconLg + AppSpacing.lg;

  /// The diameter of the numbered badge.
  static const double _badgeSize = AppSpacing.xl;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      // One node, one sentence. `excludeSemantics` drops the two Texts beneath it so the
      // reader does not hear the words twice — the badge's numeral included, which is why
      // it needs no classification of its own.
      label: item.spoken,
      excludeSemantics: true,
      child: QCard(
        tone: QCardTone.surface,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            // The badge overhangs the disc, so the stack is allowed to paint outside its
            // own bounds on the leading side.
            Stack(
              clipBehavior: Clip.none,
              children: <Widget>[
                Container(
                  height: _discSize,
                  width: _discSize,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    // The page's own lavender, not the success tint that used to be here:
                    // a green disc behind a purple glyph read as a completed step on a
                    // screen where nothing has been done yet.
                    color: theme.colorScheme.secondaryContainer,
                    shape: BoxShape.circle,
                  ),
                  child: QIcon(
                    item.icon,
                    size: AppSizing.iconLg,
                    color: theme.colorScheme.primary,
                  ),
                ),
                if (number != null)
                  PositionedDirectional(
                    top: -AppSpacing.xxs,
                    start: -AppSpacing.xxs,
                    child: Container(
                      height: _badgeSize,
                      width: _badgeSize,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: theme.colorScheme.primary,
                        shape: BoxShape.circle,
                      ),
                      child: Text(
                        // Through the locale's own formatter: several of the locales this
                        // app is built for do not draw a "2" for two.
                        MaterialLocalizations.of(
                          context,
                        ).formatDecimal(number!),
                        style: theme.textTheme.labelMedium?.copyWith(
                          color: theme.colorScheme.onPrimary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
              ],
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
