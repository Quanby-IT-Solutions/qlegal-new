import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// "Still stuck?", with the channels that exist (SUP-1, FR-SUP-04).
///
/// FR-SUP-04 puts escalation one tap away **on the answer screen**, not only on the list:
/// the moment a person decides the written answer is not enough is the moment they are
/// reading it. Every screen that shows an answer needs it, so it lives here rather than
/// being written out again beside each one — the second copy is the one that drifts.
class HelpEscalation extends StatelessWidget {
  const HelpEscalation({
    super.key,
    required this.fallbackTitle,
    this.onChat,
    this.onCall,
    this.isOffline = false,
  });

  /// Null where chat cannot be reached — nobody on the roster, or the desk is closed. A
  /// control that would fail is worse than one that is not drawn (`WN` — an assert took a
  /// whole screen down over this).
  /// A [QAction], so the button holds the second tap while the first is still opening the
  /// conversation (`WN-297`).
  final QAction? onChat;

  /// Null where no hotline is configured, for the same reason.
  final VoidCallback? onCall;

  /// Named in the fallback line, so a screen with no live channel still names one that works.
  final String fallbackTitle;

  final bool isOffline;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(l10n.helpStillStuck, style: theme.textTheme.titleMedium),
        ),
        const SizedBox(height: AppSpacing.xs),
        if (onChat != null) ...<Widget>[
          QButton.primary(
            label: l10n.helpChat,
            icon: Icons.chat_bubble_outline,
            // Chat needs a connection; calling does not. Disabling with a reason beats a
            // control that opens a chat which can never connect (SF-08).
            onPressed: isOffline ? null : onChat,
            disabledReason: isOffline ? l10n.helpOfflineNotice : null,
            // The wait itself is [ChatOpeningSheet], which stands in front of this
            // screen; the button underneath neither spins nor takes another tap
            // (`WN-297`).
            analyticsAction: 'help_escalate_chat',
          ),
          if (onCall != null) const SizedBox(height: AppSpacing.xs),
        ],
        if (onCall case final VoidCallback call?)
          QButton.secondary(
            label: l10n.helpCall,
            icon: Icons.call_outlined,
            onPressed: call,
            analyticsAction: 'help_escalate_call',
          ),

        // **The heading above needs an answer even when there is no channel.** FR-SUP-04
        // asks for escalation one tap away; where there is none to offer, "Still stuck?"
        // over empty space is the one outcome worse than a disabled button. This names the
        // path that does work.
        if (onChat == null && onCall == null)
          Text(
            l10n.helpNoEscalation(fallbackTitle),
            style: theme.textTheme.bodyLarge?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
      ],
    );
  }
}
