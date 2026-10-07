import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_icon.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// The four things a first-time user needs to believe, as the web hero states them.
///
/// **Tiles, not cards.** They look like cards and are deliberately not `QCard`: a card in
/// this app is a thing you can open, and ONB-1 holds the entry screen to "no card promises
/// a destination, because none has one". These promise nothing and lead nowhere — they are
/// four statements of fact, and giving them a card's affordance would be the fifth time
/// this screen has had to be talked out of implying a tap.
///
/// **Two by two, until the words need more room.** At a large OS text size four tiles in
/// two columns stop fitting side by side long before the text stops being readable, so the
/// grid becomes one column rather than shrinking the type — SF-03's "reflow and scroll
/// rather than shrink text", the same threshold `DocumentPreviewScreen` uses for its
/// actions.
class QTrustGrid extends StatelessWidget {
  const QTrustGrid({super.key});

  /// Past this scale the pair of columns becomes one.
  static const double _stackAbove = 1.3;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(1) > _stackAbove;

    final List<_Claim> claims = <_Claim>[
      _Claim(
        icon: QIcons.lawyer,
        title: l10n.trustCourtTitle,
        body: l10n.trustCourtBody,
      ),
      _Claim(
        icon: QIcons.notary,
        title: l10n.trustVerifiedTitle,
        body: l10n.trustVerifiedBody,
      ),
      _Claim(
        icon: QIcons.shieldCheck,
        title: l10n.trustIdentityTitle,
        body: l10n.trustIdentityBody,
      ),
      _Claim(
        icon: QIcons.secureData,
        title: l10n.trustRecordsTitle,
        body: l10n.trustRecordsBody,
      ),
    ];

    if (stacked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          for (final (int index, _Claim claim) in claims.indexed) ...<Widget>[
            if (index > 0) const SizedBox(height: AppSpacing.xs),
            _Tile(claim: claim, wordSafe: true),
          ],
        ],
      );
    }

    return Column(
      children: <Widget>[
        _Row(first: claims[0], second: claims[1]),
        const SizedBox(height: AppSpacing.xs),
        _Row(first: claims[2], second: claims[3]),
      ],
    );
  }
}

class _Claim {
  const _Claim({required this.icon, required this.title, required this.body});

  final String icon;
  final String title;
  final String body;
}

class _Row extends StatelessWidget {
  const _Row({required this.first, required this.second});

  final _Claim first;
  final _Claim second;

  @override
  Widget build(BuildContext context) => IntrinsicHeight(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Expanded(child: _Tile(claim: first)),
        const SizedBox(width: AppSpacing.xs),
        Expanded(child: _Tile(claim: second)),
      ],
    ),
  );
}

class _Tile extends StatelessWidget {
  const _Tile({required this.claim, this.wordSafe = false});

  final _Claim claim;

  /// Whether the text may not break inside a word. Only the stacked layout (large text)
  /// asks for it: the side-by-side rows sit in an `IntrinsicHeight`, which a
  /// `LayoutBuilder` (inside [QWordSafeText]) cannot be measured by.
  final bool wordSafe;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final TextStyle? titleStyle = theme.textTheme.labelLarge?.copyWith(
      color: theme.colorScheme.onSurface,
    );
    final TextStyle? bodyStyle = theme.textTheme.bodyMedium?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );

    // One node per tile: the title and the body are one claim, and hearing them as two
    // sibling labels makes a screen reader read a list of eight fragments.
    return MergeSemantics(
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerLowest,
          borderRadius: AppRadius.cardAll,
          border: Border.all(
            color: theme.colorScheme.outlineVariant,
            width: AppSizing.borderWidth,
          ),
        ),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              QIcon(
                claim.icon,
                size: AppSizing.iconMd,
                color: theme.colorScheme.primary,
              ),
              const SizedBox(height: AppSpacing.xs),
              if (wordSafe)
                QWordSafeText(claim.title, style: titleStyle)
              else
                Text(claim.title, style: titleStyle),
              const SizedBox(height: AppSpacing.xxs),
              if (wordSafe)
                QWordSafeText(claim.body, style: bodyStyle)
              else
                Text(claim.body, style: bodyStyle),
            ],
          ),
        ),
      ),
    );
  }
}
