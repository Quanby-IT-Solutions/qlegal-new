import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The plain-language pre-prompt that precedes the OS dialog (NOT-1, FR-NOT-02, SEC-10).
///
/// **A widget of its own, used at every [PermissionMoment].** The criterion applies
/// wherever the app asks, and four screens each drawing their own version is four chances
/// to word it badly, forget the decline path, or reach the system dialog without asking
/// first. This is the only route to `NotificationPermission.request()` in the app, which
/// is what makes "never on first launch" checkable rather than hoped for.
class NotificationPrePrompt extends StatelessWidget {
  const NotificationPrePrompt({
    super.key,
    required this.moment,
    required this.onAllow,
    required this.onDecline,
    this.rationale,
    this.isConsultation = false,
    this.isLawyer = false,
  });

  final PermissionMoment moment;

  /// The category named above the title, when the caller knows a more specific one than
  /// [PermissionMoment.rationale] — the Settings switch the user just turned on (NTF-3).
  final NotificationCategory? rationale;

  /// Proceeds to the **system** dialog. Only this path may reach it.
  /// Asked after a consultation request (CON-DEV-16): the category and body name the
  /// lawyer, where the default promises a notary and a document.
  final bool isConsultation;

  /// Shown on a lawyer (ENP) account: the default promises a notary and a document, which
  /// is what a client waits for. A lawyer is told about requests, bookings and messages.
  final bool isLawyer;

  final VoidCallback onAllow;

  /// "Not now" — never reaches the OS, so the one system prompt is not spent.
  final VoidCallback onDecline;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          // The category that explains why we are asking *now*, so the request is tied to
          // the thing the user has just done rather than arriving out of nowhere.
          // **Above the title, as a label** (`NPH-UI-5`): set small and grey between the
          // sentence and the buttons, "Your documents" read as a stray leftover.
          Text(
            isLawyer
                ? l10n.notCategoryLawyer
                : isConsultation
                ? l10n.notCategoryConsultation
                : (rationale ?? moment.rationale).labelOf(l10n),
            style: theme.textTheme.labelLarge?.copyWith(
              color: theme.colorScheme.primary,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Semantics(
            header: true,
            child: Text(
              l10n.notPrePromptTitle,
              style: theme.textTheme.titleMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            isLawyer
                ? l10n.notPrePromptBodyLawyer
                : isConsultation
                ? l10n.notPrePromptBodyConsultation
                : l10n.notPrePromptBody,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          // Decline first in the source, second on screen: both are ordinary buttons of
          // equal weight. A pre-prompt whose "no" is a grey link is a dark pattern, and
          // SF-24's reasoning about labelled choices applies to consent as much as to
          // destruction.
          QButton.primary(
            label: l10n.notPrePromptAllow,
            onPressed: onAllow,
            analyticsAction: 'notification_pre_prompt_allow',
          ),
          const SizedBox(height: AppSpacing.xs),
          QButton.secondary(
            label: l10n.notPrePromptDecline,
            onPressed: onDecline,
            analyticsAction: 'notification_pre_prompt_decline',
          ),
        ],
      ),
    );
  }
}
