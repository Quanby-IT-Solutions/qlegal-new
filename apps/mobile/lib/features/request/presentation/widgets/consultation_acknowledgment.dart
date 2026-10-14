import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// A consultation's legal text and the tick that records agreement to it.
///
/// Two callers, one shape: the client's Online Consultation Disclaimer on the review step,
/// and the lawyer's Professional Acknowledgment on a consultation quote. Both mirror the web
/// components of the same names word for word, and the server refuses the request or the
/// quote without the tick, so the text is the contract and the box is the evidence.
///
/// **Drawn in full, not in a nested scroll region** as the web does: the screen around it
/// already scrolls, and a scroll inside a scroll is the one place a screen reader and a
/// large-text user both lose their place. Every line is [QWordSafeText]: at the largest
/// text the card is narrow enough that "Acknowledgment" and "attorney-client" broke
/// mid-word, which is also why each point's heading sits on its own line rather than
/// running into its body.
class ConsultationAcknowledgment extends StatelessWidget {
  const ConsultationAcknowledgment({
    super.key,
    required this.title,
    required this.intro,
    required this.points,
    required this.closing,
    required this.agreeLabel,
    required this.accepted,
    required this.onChanged,
  });

  /// The client's disclaimer, in the web's words.
  factory ConsultationAcknowledgment.client(
    AppL10n l10n, {
    Key? key,
    required bool accepted,
    required ValueChanged<bool>? onChanged,
  }) => ConsultationAcknowledgment(
    key: key,
    title: l10n.consultDisclaimerTitle,
    intro: l10n.consultDisclaimerIntro,
    points: <(String, String)>[
      (l10n.consultDisclaimerPoint1Title, l10n.consultDisclaimerPoint1Body),
      (l10n.consultDisclaimerPoint2Title, l10n.consultDisclaimerPoint2Body),
      (l10n.consultDisclaimerPoint3Title, l10n.consultDisclaimerPoint3Body),
      (l10n.consultDisclaimerPoint4Title, l10n.consultDisclaimerPoint4Body),
    ],
    closing: l10n.consultDisclaimerClosing,
    agreeLabel: l10n.consultDisclaimerAgree,
    accepted: accepted,
    onChanged: onChanged,
  );

  /// The lawyer's acknowledgment, in the web's words.
  factory ConsultationAcknowledgment.lawyer(
    AppL10n l10n, {
    Key? key,
    required bool accepted,
    required ValueChanged<bool>? onChanged,
  }) => ConsultationAcknowledgment(
    key: key,
    title: l10n.consultLawyerAckTitle,
    intro: l10n.consultLawyerAckIntro,
    points: <(String, String)>[
      (l10n.consultLawyerAckPoint1Title, l10n.consultLawyerAckPoint1Body),
      (l10n.consultLawyerAckPoint2Title, l10n.consultLawyerAckPoint2Body),
      (l10n.consultLawyerAckPoint3Title, l10n.consultLawyerAckPoint3Body),
      (l10n.consultLawyerAckPoint4Title, l10n.consultLawyerAckPoint4Body),
      (l10n.consultLawyerAckPoint5Title, l10n.consultLawyerAckPoint5Body),
      (l10n.consultLawyerAckPoint6Title, l10n.consultLawyerAckPoint6Body),
      (l10n.consultLawyerAckPoint7Title, l10n.consultLawyerAckPoint7Body),
      (l10n.consultLawyerAckPoint8Title, l10n.consultLawyerAckPoint8Body),
    ],
    closing: l10n.consultLawyerAckClosing,
    agreeLabel: l10n.consultLawyerAckAgree,
    accepted: accepted,
    onChanged: onChanged,
  );

  final String title;
  final String intro;

  /// Heading and body of each point, in order.
  final List<(String, String)> points;
  final String closing;
  final String agreeLabel;
  final bool accepted;

  /// Null draws the box disabled (while a send is in flight).
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final TextStyle? body = theme.textTheme.bodyMedium;
    return QCard(
      tone: QCardTone.neutral,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              QIcon(QIcons.warning, color: theme.colorScheme.primary),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Semantics(
                  header: true,
                  child: QWordSafeText(
                    title,
                    style: theme.textTheme.titleMedium,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          QWordSafeText(intro, style: body),
          for (final (String heading, String text) in points) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            MergeSemantics(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QWordSafeText(
                    heading,
                    style: body?.copyWith(fontWeight: FontWeight.w600),
                  ),
                  QWordSafeText(text, style: body),
                ],
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          QWordSafeText(closing, style: body),
          const SizedBox(height: AppSpacing.xs),
          Material(
            type: MaterialType.transparency,
            child: CheckboxListTile(
              key: const Key('consultation-acknowledgment-accept'),
              value: accepted,
              onChanged: onChanged == null
                  ? null
                  : (bool? next) => onChanged!(next ?? false),
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              title: QWordSafeText(
                agreeLabel,
                style: theme.textTheme.bodyLarge,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
