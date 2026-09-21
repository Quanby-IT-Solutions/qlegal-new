import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// The reassurance footer carried across the onboarding flow (DES-21, SF-18).
///
/// Two short statements, each beside a glyph: who holds the user's information, and what
/// the product is like to deal with. It sits at the foot of a step rather than inside its
/// reading column, because it is context for the whole flow rather than instruction for
/// the step the user is on.
///
/// **Says what is true of every step it appears on.** Footer copy is written once and then
/// shown on eight screens, so anything step-specific in it would be wrong on seven of them
/// — which is why this takes no parameters. A screen with something particular to promise
/// says it in its own body copy, where it can be accurate.
///
/// **Not a substitute for the security notice.** FND-5 owns the real data-handling
/// disclosure; this is a reassurance line. Anything a user must actually read before
/// deciding belongs there, not here.
class QTrustFooter extends StatelessWidget {
  const QTrustFooter({super.key, this.showPersonality = true});

  /// Whether the brand-personality half is drawn.
  ///
  /// Several annex screens carry the security line alone. On a step whose content already
  /// runs to the bottom of the screen, the second statement is the one to drop: the first
  /// is the one that answers a question the user is actually asking.
  final bool showPersonality;

  /// The scale past which the footer gives its space back to the screen's content.
  ///
  /// **2.0 because that is where the contract stops.** The flow is required to hold at
  /// 100%, 150% and 200%; above that sit iOS's Larger Accessibility Sizes, which reach
  /// roughly 310%. At those sizes this footer's two sentences alone are taller than the
  /// task they sit beneath, and page chrome that crowds out the step a user is trying to
  /// complete has stopped reassuring them.
  ///
  /// SF-03 says to reflow and scroll rather than shrink text, and nothing here shrinks:
  /// the copy is dropped whole rather than set smaller, and it says nothing the user needs
  /// in order to act. Anything they must read before deciding lives in FND-5's security
  /// notice, which is content and never yields.
  static const double _yieldTextScale = 2;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    if (MediaQuery.textScalerOf(context).scale(1) > _yieldTextScale) {
      return const SizedBox.shrink();
    }

    // Muted on purpose: this is the quietest text on the screen, and it competes with the
    // primary action directly above it if it is not.
    final TextStyle? style = theme.textTheme.labelSmall?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );

    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppLayout.pageGutter,
        vertical: AppSpacing.sm,
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        crossAxisAlignment: CrossAxisAlignment.center,
        children: <Widget>[
          Flexible(
            child: _Statement(
              icon: Icons.shield_outlined,
              text: l10n.onbTrustSecurity,
              style: style,
            ),
          ),
          if (showPersonality) ...<Widget>[
            const SizedBox(width: AppSpacing.sm),
            Flexible(
              child: _Statement(
                icon: Icons.favorite_outline,
                text: l10n.onbTrustPersonality,
                style: style,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// One glyph-and-sentence pair.
class _Statement extends StatelessWidget {
  const _Statement({required this.icon, required this.text, this.style});

  final IconData icon;
  final String text;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        // Decorative: the sentence beside it already says what it means, and announcing
        // both says it twice (DES-11, SF-30).
        ExcludeSemantics(
          child: Icon(
            icon,
            size: AppSizing.iconSm,
            color: theme.colorScheme.primary,
          ),
        ),
        const SizedBox(width: AppSpacing.xs),
        Flexible(child: Text(text, style: style)),
      ],
    );
  }
}
