import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/presentation/widgets/help_escalation.dart';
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
  final QAction? onChat;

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
            padding: AppLayout.behindBottomBar(context, AppLayout.pagePadding),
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

                  // FR-SUP-04 — escalation one tap away, from the shared block every
                  // answer screen draws (`HelpEscalation`).
                  HelpEscalation(
                    onChat: onChat,
                    onCall: onCall,
                    isOffline: isOffline,
                    fallbackTitle: l10n.supSiteTitle,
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
