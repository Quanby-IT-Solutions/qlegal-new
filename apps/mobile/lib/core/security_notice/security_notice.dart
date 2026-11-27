import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The data-security notice (Annex A, FR-ON-07, SEC-07).
///
/// Reproduces the approved treatment exactly: the navy trust surface, the shield, "Your
/// data is safe with us." above the body line, and "Learn more about security" with its
/// circled arrow at the trailing edge.
///
/// **Every string is a required parameter.** The notice's own copy is Annex A verbatim and
/// LOC-1 has it in the catalogue, but nothing in this library defaults display copy
/// (NFR-LOC-01) — and for a data-security statement in particular, a default would be a
/// Developer-authored regulatory claim (DES-32).
///
/// **Reflows by available width, not by text scale.** Annex A shows the action to the
/// right of the copy — but the annex renders this element as a full-sheet-width strip
/// spanning all five onboarding columns, which is roughly three times a phone's width. It
/// depicts the *treatment*, not a phone layout: side by side, the copy and "Learn more
/// about security" overflow a 375 dp screen at **100%** scale, before any accessibility
/// setting is involved.
///
/// So the arrangement is chosen by measured width — side by side where the annex's own
/// proportions hold, stacked where they cannot. Adapting is required rather than a
/// deviation; the alternative is truncating a security statement, which is the one place
/// truncation is least acceptable. Text scale is still consulted, because a wide screen at
/// 200% runs out of room too.
class QSecurityNotice extends StatelessWidget {
  const QSecurityNotice({
    super.key,
    required this.title,
    required this.body,
    this.learnMoreLabel,
    this.onLearnMore,
  }) : assert(title != '', 'The notice must say something.'),
       assert(
         (learnMoreLabel == null) == (onLearnMore == null),
         'The action needs both its label and somewhere to go.',
       ),
       assert(body != '', 'A title with no body reassures nobody.');

  /// "Your data is safe with us." — Annex A, verbatim.
  final String title;

  /// "We use industry-standard security to protect your information and documents."
  final String body;

  /// "Learn more about security".
  final String? learnMoreLabel;

  /// Opens the explainer. **Null draws no action at all:** SF-26 forbids an action that
  /// leads nowhere, and until the security explainer exists there is nowhere for it to go
  /// (the tap was an empty callback). Annex A's action comes back by passing both.
  final VoidCallback? onLearnMore;

  /// Past this scale the action moves below the copy even on a wide screen.
  static const double _reflowTextScale = 1.3;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    final Widget text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(
          title,
          style: theme.textTheme.titleMedium?.copyWith(
            color: AppTextColors.onBrand,
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        QWordSafeText(
          body,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: AppTextColors.onBrand,
          ),
        ),
      ],
    );

    return Semantics(
      container: true,
      // Without this the container merges its descendants, and "Learn more about
      // security" stops being a node a screen reader can move focus to — the action
      // becomes part of a paragraph instead of a control (SF-30, FR-SUP-06's reasoning
      // applied here).
      explicitChildNodes: true,
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) {
          final bool stacked =
              constraints.maxWidth < AppLayout.maxContentWidth ||
              MediaQuery.textScalerOf(context).scale(1) > _reflowTextScale;

          return _build(context, theme, text, stacked);
        },
      ),
    );
  }

  Widget _build(
    BuildContext context,
    ThemeData theme,
    Widget text,
    bool stacked,
  ) {
    final VoidCallback? onLearnMore = this.onLearnMore;
    final Widget? action = onLearnMore == null
        ? null
        : _LearnMoreAction(label: learnMoreLabel!, onPressed: onLearnMore);

    return QCard(
      tone: QCardTone.hero,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          // Decorative: the shield repeats what the title says, and a screen reader
          // announcing "image" before it is noise (DES-11, FND-3's rule).
          ExcludeSemantics(
            child: Icon(
              Icons.verified_user_outlined,
              size: AppSizing.iconLg,
              color: AppTextColors.onBrand,
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: action == null
                ? text
                : stacked
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      text,
                      const SizedBox(height: AppSpacing.sm),
                      Align(alignment: Alignment.centerLeft, child: action),
                    ],
                  )
                : Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: <Widget>[
                      Expanded(child: text),
                      const SizedBox(width: AppSpacing.md),
                      Flexible(child: action),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

class _LearnMoreAction extends StatelessWidget {
  const _LearnMoreAction({required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      child: QTapTarget(
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onPressed,
            borderRadius: AppRadius.pillAll,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.xxs),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Flexible(
                    child: Text(
                      label,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: AppTextColors.onBrand,
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  // The circled arrow from Annex A. Outlined rather than filled so it
                  // reads as an affordance on the deep surface in greyscale too (SF-07).
                  DecoratedBox(
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: AppTextColors.onBrand,
                        width: AppSizing.borderWidth,
                      ),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxs),
                      child: Icon(
                        Icons.arrow_forward,
                        size: AppSizing.iconSm,
                        color: AppTextColors.onBrand,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
