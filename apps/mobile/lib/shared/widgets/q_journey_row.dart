import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_card.dart';
import 'package:mobile/shared/widgets/q_icon.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// One row of the notarisation journey, as the approved onboarding references draw it:
/// a tinted icon tile, an optional step number, a title, one line of detail, and — when
/// the row leads somewhere — a forward chevron.
///
/// **Shared rather than copied.** Annex A screens 1 and 2 draw the same row with different
/// content and different interactivity, and the clone-fidelity review's standing note is
/// that a repeated composition belongs in one widget. Two private copies would drift the
/// first time one of them was tuned.
///
/// **The chevron follows [onTap], and cannot be asked for separately.** A chevron is a
/// promise that tapping goes somewhere; a decorative one is a lie told to the user most
/// likely to trust it. So a row with no destination draws no chevron, is not a button, and
/// is not in the focus order — which is also what ONB-2's technical note requires of the
/// four steps on screen 2, where they are readable content rather than controls.
class QJourneyRow extends StatelessWidget {
  const QJourneyRow({
    super.key,
    required this.icon,
    required this.title,
    required this.detail,
    this.number,
    this.badge,
    this.onTap,
    this.hint,
    this.tone = QCardTone.surface,
    this.showDivider = false,
    this.selected,
  }) : assert(
         hint == null || onTap != null,
         'A hint describes where the row leads. A row that leads nowhere has none.',
       );

  /// A [QIcons] asset path.
  final String icon;

  final String title;

  /// One short line. Two sentences of explanation per row is a wall of text on the first
  /// screens a nervous user sees; the screens that explain are further in.
  final String detail;

  /// The step's position, drawn in a tinted disc between the tile and the copy. Omitted on
  /// rows that are not part of the numbered sequence — the help row.
  final int? number;

  /// A short pill beside the title — "Recommended" on the reference's first recovery
  /// route. Wraps below the title rather than squeezing it: a badge that costs the row's
  /// name its last word has taken more than it gives.
  final String? badge;

  /// Where the row leads. `null` makes the row readable content: no chevron, no button
  /// role, not focusable.
  final VoidCallback? onTap;

  /// Spoken after the row, because the chevron is the only *visual* cue that it leads
  /// somewhere and a chevron says nothing out loud.
  final String? hint;

  /// [QCardTone.surface] for a step, [QCardTone.tinted] for the help row — which the
  /// reference sets apart from the steps above it by its fill rather than by its position.
  final QCardTone tone;

  /// The hairline between the tile and the copy that the reference draws on the help row.
  final bool showDivider;

  /// Whether this row is a **choice**, and whether it is the chosen one.
  ///
  /// `null` means the row is not part of a single-choice set and draws no control. A
  /// non-null value draws the reference's radio, and `true` also rings the card — two
  /// channels, so selection survives a greyscale render (SF-07).
  ///
  /// A selectable row shows a radio **instead of** a chevron even when it has an
  /// [onTap]: tapping records a choice, it does not go anywhere, and a chevron would say
  /// otherwise.
  final bool? selected;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool isChoice = selected != null;
    final bool leadsSomewhere = onTap != null && !isChoice;

    // The fill the card will actually draw: a chosen row turns tinted whatever its tone.
    final QCardTone drawnTone = selected ?? false ? QCardTone.tinted : tone;

    // **Room inside the card, not 4dp** (`NPH-OB-2` AC4). The tile touching the card edge
    // made four options read as one block to the users who most need them told apart.
    // 12 above and below rather than 16, so all four choices on screen 3 still fit a
    // 390x844 phone without scrolling (ONB3-T06).
    final Widget row = Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.sm,
      ),
      child: Row(
        children: <Widget>[
          SizedBox.square(
            dimension: AppSizing.stepTile,
            child: DecoratedBox(
              decoration: BoxDecoration(
                // Follows the card's drawn fill, not its resting tone: on a chosen row the
                // card turns tinted, and a tinted tile on it vanished (`NPH-OB-2` AC5).
                color: drawnTone == QCardTone.tinted
                    ? theme.colorScheme.surfaceContainerLowest
                    : theme.colorScheme.primaryContainer,
                borderRadius: AppRadius.controlAll,
              ),
              child: Center(
                // A step above the row-icon size: these sit alone in a tile rather than
                // beside text, and at `iconMd` the glyph floated in the tint instead of
                // filling it the way the reference draws it.
                child: QIcon(
                  icon,
                  size: AppSizing.iconLg,
                  color: theme.colorScheme.onPrimaryContainer,
                ),
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.xxs),
          if (showDivider) ...<Widget>[
            SizedBox(
              height: AppSizing.iconLg,
              child: VerticalDivider(
                width: AppSizing.borderWidth,
                thickness: AppSizing.borderWidth,
                color: theme.colorScheme.outlineVariant,
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
          ],
          if (number != null) ...<Widget>[
            SizedBox.square(
              dimension: AppSizing.iconMd,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  shape: BoxShape.circle,
                ),
                child: Center(
                  child: Text(
                    '$number',
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: theme.colorScheme.onPrimaryContainer,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: AppSpacing.xs,
                  runSpacing: AppSpacing.xxs,
                  children: <Widget>[
                    Text(
                      title,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: theme.colorScheme.secondary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (badge != null) _Badge(label: badge!),
                  ],
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  detail,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          if (isChoice) ...<Widget>[
            const SizedBox(width: AppSpacing.xxs),
            _Radio(isSelected: selected!),
          ] else if (leadsSomewhere) ...<Widget>[
            const SizedBox(width: AppSpacing.xxs),
            Icon(
              Icons.chevron_right,
              size: AppSizing.iconSm,
              color: theme.colorScheme.primary,
            ),
          ],
        ],
      ),
    );

    // One node, one sentence. A row read as four fragments — title, detail, number,
    // "button" — is four pauses where the screen shows one step.
    final String spoken = <String>[title, ?badge, detail, ?hint].join(' ');

    return QCard(
      padding: EdgeInsets.zero,
      tone: drawnTone,
      isSelected: selected,
      onTap: onTap,
      semanticLabel: onTap != null ? spoken : null,
      child: onTap != null
          ? row
          : Semantics(label: spoken, excludeSemantics: true, child: row),
    );
  }
}

/// The reference's single-choice control: an outlined disc, filled when chosen.
///
/// Drawn rather than a Material `Radio` because the row is the target — a real radio would
/// be a second, smaller tap target inside one the user is already pressing, and would take
/// its own turn in the focus order for a choice the row already announces.
class _Radio extends StatelessWidget {
  const _Radio({required this.isSelected});

  final bool isSelected;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final double size = MediaQuery.textScalerOf(
      context,
    ).scale(AppSizing.iconMd);

    return SizedBox.square(
      dimension: size,
      child: DecoratedBox(
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: theme.colorScheme.surfaceContainerLowest,
          border: Border.all(
            color: isSelected
                ? theme.colorScheme.primary
                : theme.colorScheme.outline,
            width: isSelected
                ? AppSizing.borderWidthSelected
                : AppSizing.borderWidth,
          ),
        ),
        child: isSelected
            ? Padding(
                padding: const EdgeInsets.all(AppSpacing.xxs),
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: theme.colorScheme.primary,
                  ),
                ),
              )
            : null,
      ),
    );
  }
}

/// The pill beside a row's title.
class _Badge extends StatelessWidget {
  const _Badge({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.xs,
        vertical: AppSpacing.xxs,
      ),
      decoration: BoxDecoration(
        color: theme.colorScheme.primaryContainer,
        borderRadius: AppRadius.pillAll,
      ),
      // A badge is one short word, and at 200% on a small phone it can be wider than the
      // row ("Recommende" / "d", MQA-13 G). QWordSafeText keeps it whole.
      child: QWordSafeText(
        label,
        style: theme.textTheme.labelSmall?.copyWith(
          color: theme.colorScheme.onPrimaryContainer,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
