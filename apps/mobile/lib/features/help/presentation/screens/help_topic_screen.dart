import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One help answer, with escalation one tap away (SUP-1, FR-SUP-04).
///
/// Used for both a contextual topic and an FAQ item: the shape is identical — a question
/// and its answer — and two screens would mean two places for the escalation to go missing.
class HelpTopicScreen extends StatelessWidget {
  const HelpTopicScreen({
    super.key,
    required this.title,
    required this.body,
    this.onChat,
    this.onCall,
    required this.onBack,
    this.isOffline = false,
  });

  final String title;
  final String body;

  /// Null where chat cannot be reached — nobody on the roster, or the desk is closed.
  /// A control that would fail is worse than one that is not drawn.
  final VoidCallback? onChat;

  /// Null where no hotline is configured, for the same reason.
  ///
  /// **Both of these say "not drawn", and neither was.** The two controls below were built
  /// unconditionally and handed these straight to `onPressed`, so a null one produced a
  /// `QButton` that was neither enabled nor explained — which is precisely what SF-08
  /// asserts against, and the assertion took the whole screen down rather than the button.
  /// Staging has no hotline configured, so opening any help answer crashed.
  final VoidCallback? onCall;
  final VoidCallback onBack;
  final bool isOffline;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'help',
      step: 'help_topic',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    header: true,
                    child: Text(title, style: theme.textTheme.headlineMedium),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Text(body, style: theme.textTheme.bodyLarge),
                  const SizedBox(height: AppSpacing.xl),

                  // FR-SUP-04 — "escalation to chat/call one tap away". On the answer
                  // screen, not only on the list: the moment a person decides the written
                  // answer is not enough is the moment they are reading it.
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.helpStillStuck,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),

                  // **Drawn only where the channel can actually be reached**, which is
                  // what both callbacks' docs have always claimed and what the help list
                  // already does with its own `if (isChatAvailable)`. A disabled control
                  // is for a channel that exists and is momentarily unusable — chat while
                  // offline — not for one there is no route to at all.
                  if (onChat != null) ...<Widget>[
                    QButton.primary(
                      label: l10n.helpChat,
                      icon: Icons.chat_bubble_outline,
                      // Chat needs a connection; calling does not. Disabling with a reason
                      // beats a control that opens a chat which can never connect (SF-08).
                      onPressed: isOffline ? null : onChat,
                      disabledReason: isOffline ? l10n.helpOfflineNotice : null,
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

                  // **The heading above needs an answer even when there is no channel.**
                  // FR-SUP-04 asks for escalation one tap away; where there is none to
                  // offer, "Still stuck?" over empty space is the one outcome worse than a
                  // disabled button. This names the path that does work.
                  if (onChat == null && onCall == null)
                    Text(
                      l10n.helpNoEscalation(l10n.supTicketTitle),
                      style: theme.textTheme.bodyLarge?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
