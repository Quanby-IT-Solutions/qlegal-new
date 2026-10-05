import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_card.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// The Qee guidance slot (DES-10, DES-26).
///
/// **This library bundles no Qee artwork.** DES-10 forbids redrawing, re-posing or
/// animating Qee beyond the Client-approved asset set, and that set is Annex E open item
/// **#13** — unsupplied. Drawing a placeholder owl would be exactly the prohibited act.
///
/// So the slot takes the mascot as a caller-supplied [mascot] widget and renders
/// correctly without one. When #13 lands, screens pass the approved asset in; until then
/// the guidance copy still has its surface, and no screen is blocked waiting for art.
///
/// Whether a given Qee instance is decorative or informative is **FND-3's** call
/// (DES-11). This widget exposes [isMascotDecorative] so FND-3's policy has a hook, and
/// defaults to decorative — the safe default, since a decorative image announced as
/// content is noise, whereas the guidance text beside it is always read either way.
class QGuidanceSlot extends StatelessWidget {
  const QGuidanceSlot({
    super.key,
    required this.message,
    this.title,
    this.mascot,
    this.isMascotDecorative = true,
    this.mascotSemanticLabel,
    this.action,
    this.tone = QCardTone.tinted,
  }) : assert(
         message != '',
         'A guidance slot with no guidance is a decoration.',
       ),
       assert(
         isMascotDecorative || mascotSemanticLabel != null,
         'DES-11/SF-30: an informative image must be described. Pass mascotSemanticLabel, '
         'or mark the mascot decorative.',
       );

  /// The guidance copy, from the LOC-1 catalogue.
  final String message;

  /// Optional heading above [message].
  final String? title;

  /// The approved Qee asset, supplied by the caller. `null` renders text only.
  final Widget? mascot;

  final bool isMascotDecorative;

  /// Required when the mascot is informative (DES-11).
  final String? mascotSemanticLabel;

  /// An optional action beneath the guidance — "Learn more about security".
  final Widget? action;

  final QCardTone tone;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    final Widget? art = mascot == null
        ? null
        : isMascotDecorative
        ? ExcludeSemantics(child: mascot)
        : Semantics(image: true, label: mascotSemanticLabel, child: mascot);

    return QCard(
      tone: tone,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (art != null) ...<Widget>[
            art,
            const SizedBox(width: AppSpacing.md),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                if (title != null) ...<Widget>[
                  // NTF-22: at 310% a long first word broke mid-word ("Notificatio" /
                  // "ns are turned off" on the blocked notice).
                  QWordSafeText(title!, style: theme.textTheme.titleMedium),
                  const SizedBox(height: AppSpacing.xxs),
                ],
                Text(message, style: theme.textTheme.bodyMedium),
                if (action != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  action!,
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
