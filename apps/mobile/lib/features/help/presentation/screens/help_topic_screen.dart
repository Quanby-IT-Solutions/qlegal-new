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
    required this.onChat,
    required this.onCall,
    required this.onBack,
    this.isOffline = false,
  });

  final String title;
  final String body;

  /// Null when nobody is on chat; the button is then not drawn, the same rule as the
  /// Help screen's chat card (`WIR-19`).
  final VoidCallback? onChat;

  /// Null when no hotline is configured; the button is then not drawn.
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
                  if (onChat != null || onCall != null) ...<Widget>[
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.helpStillStuck,
                        style: theme.textTheme.titleMedium,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                  ],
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
                    const SizedBox(height: AppSpacing.xs),
                  ],
                  if (onCall != null)
                    QButton.secondary(
                      label: l10n.helpCall,
                      icon: Icons.call_outlined,
                      onPressed: onCall,
                      analyticsAction: 'help_escalate_call',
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
