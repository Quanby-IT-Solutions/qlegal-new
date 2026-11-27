import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/features/help/presentation/widgets/chat_opening_sheet.dart';
import 'package:mobile/features/messages/data/qchat.dart';

/// Opens the support conversation: [ChatOpeningSheet] while it starts, then the thread.
///
/// **One way into support chat** (MQA-8 F3). The Help tab built this flow inline, and the
/// support sheet's "Chat with us" fell back to a no-op because nothing supplied it, so the
/// same words did something on one screen and nothing on every other. Both now call this.
///
/// [context] must sit under the app's Navigator: the opening sheet is a modal route and
/// the thread is pushed on the router. The caller owns any re-entrancy guard.
Future<void> openSupportChat(
  BuildContext context, {
  required QChat chat,
  required SupportContext supportContext,
  VoidCallback? onCall,
}) async {
  // Captured before the await, so the navigation does not reach for a context across an
  // async gap.
  final GoRouter router = GoRouter.of(context);
  final DmConversation? conversation = await ChatOpeningSheet.show(
    context,
    open: () => PlatformSupportChat(chat).start(supportContext),
    onCall: onCall,
  );
  // Null is every ending the sheet has already explained, including the user leaving it.
  if (conversation == null) return;
  // **One thread surface** (`WN-269`): Messages is where a conversation lives.
  await router.push<void>(messagesConversationRoute(conversation.id));
}
