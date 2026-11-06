import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support_contact.dart';
import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/core/support/support_controller.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// What the sheet does when the user chooses a channel.
///
/// Injected rather than called directly so the chat vendor stays behind an abstraction:
/// INT-09 is Annex E open item **#5**, and the ticket puts vendor selection out of scope.
/// The same reasoning `open-items.md` records for OBS-1 — selection must not force
/// re-instrumentation.
typedef SupportChatOpener = Future<void> Function(SupportContext context);

/// Opens the dialler. Injected so the tests can prove the `tel:` intent without a device.
typedef SupportDialler = Future<bool> Function(Uri uri);

/// The support sheet — Annex A screen 11's approved treatment (SF-27, FR-SUP-01..03).
///
/// Reproduces the binding "Need help? We're here for you" panel: the heading, the body,
/// and the two channel cards — Chat with us, Call us — with the hours beneath the number.
///
/// **Call, while open item #9 is unanswered.** The card stays, and says plainly that the
/// line is not configured yet, with chat as the forward path (SF-26, FR-GEN-05). It does
/// not disappear — a channel that vanishes leaves the user wondering whether they missed
/// it — and it does not dial a number nobody has given us.
class SupportSheet extends ConsumerWidget {
  const SupportSheet({
    super.key,
    required this.onOpenChat,
    required this.onDial,
    required this.isOffline,
    required this.onDismiss,
    this.onLeaveMessage,
  });

  final SupportChatOpener? onOpenChat;

  /// Opens the support message form, which needs no sign-in (MQA-13 V).
  ///
  /// Offered only when there is no chat: signed out, the sheet otherwise had nothing to
  /// act on (no hotline while open item #9 is unanswered, chat needs a session), and the
  /// user SF-29 shows it to is the one who cannot sign in. The server takes a message
  /// without a session (`POST /tickets`) and answers with a reference.
  final VoidCallback? onLeaveMessage;
  final SupportDialler onDial;

  /// NFR-OFF-04: offline changes what is said, never whether the number is dialable.
  final bool isOffline;

  /// Closes the sheet.
  ///
  /// **Not a `Navigator.pop`.** The sheet is rendered by [SupportScope] inside its own
  /// stack rather than pushed as a route, because `MaterialApp.builder`'s context sits
  /// *above* the Navigator and has none to push onto. Rendering it in the stack is also
  /// the stronger reading of FR-SUP-01: a route can be covered by the next route, and
  /// this cannot.
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ThemeData theme = Theme.of(context);
    final SupportContact contact = ref.watch(supportContactProvider);
    final SupportContext supportContext = ref.watch(
      supportContextControllerProvider,
    );
    final SupportChatOpener? chat = onOpenChat;

    return QModalScope(
      dismissLabel: context.l10n.supportCloseLabel,
      onDismiss: onDismiss,
      child: Align(
        alignment: Alignment.bottomCenter,
        child: QCard(
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  context.l10n.supportTitle,
                  style: theme.textTheme.headlineSmall,
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  context.l10n.supportSubtitle,
                  style: theme.textTheme.titleMedium,
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  context.l10n.supportBody,
                  style: theme.textTheme.bodyMedium,
                ),
                const SizedBox(height: AppSpacing.lg),

                // MQA-8 F3: no opener means no session to chat from, so no tile. A tile
                // that does nothing is the dead end SF-26 forbids.
                if (chat != null) ...<Widget>[
                  QOptionTile(
                    title: context.l10n.supportChatTitle,
                    description: context.l10n.supportChatSubtitle,
                    icon: Icons.forum_outlined,
                    semanticLabel:
                        '${context.l10n.supportChatTitle}. '
                        '${context.l10n.supportChatSubtitle}',
                    onTap: () => chat(supportContext),
                  ),
                  const SizedBox(height: AppSizing.minNeighbourSpacing),
                ],

                // MQA-13 V: signed out, a message is the channel that works.
                if (chat == null && onLeaveMessage != null) ...<Widget>[
                  QOptionTile(
                    title: context.l10n.supTicketTitle,
                    description: context.l10n.supTicketBody,
                    icon: Icons.mail_outline,
                    semanticLabel:
                        '${context.l10n.supTicketTitle}. '
                        '${context.l10n.supTicketBody}',
                    onTap: onLeaveMessage!,
                  ),
                  const SizedBox(height: AppSizing.minNeighbourSpacing),
                ],

                if (isOffline) ...<Widget>[
                  Text(
                    context.l10n.supportOfflineNote,
                    style: theme.textTheme.bodySmall,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                ],

                if (contact.isConfigured)
                  QOptionTile(
                    title: context.l10n.supportCallTitle,
                    description: contact.hasHours
                        ? '${context.l10n.supportCallNumber(contact.hotline)}\n'
                              '${context.l10n.supportCallHours(contact.hours)}'
                        : context.l10n.supportCallNumber(contact.hotline),
                    icon: Icons.call_outlined,
                    semanticLabel:
                        '${context.l10n.supportCallTitle}. '
                        '${context.l10n.supportCallNumber(contact.hotline)}',
                    onTap: () async {
                      final Uri? uri = contact.dialUri;
                      if (uri != null) await onDial(uri);
                    },
                  )
                else
                  // Open item #9. The card stays and explains; it never dials nothing.
                  QCard(
                    tone: QCardTone.tinted,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        Text(
                          context.l10n.supportCallTitle,
                          style: theme.textTheme.titleMedium,
                        ),
                        const SizedBox(height: AppSpacing.xxs),
                        Text(
                          // Only point at chat when chat is on this sheet.
                          chat != null
                              ? context.l10n.supportCallUnavailable
                              : context.l10n.supportCallAndChatUnavailable,
                          style: theme.textTheme.bodyMedium,
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
