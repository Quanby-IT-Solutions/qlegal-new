import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';

/// The Help tab, wired (SUP-1).
///
/// **Reads FND-4's providers rather than owning a second channel.** The hotline, the chat
/// opener and the dialler all come from `SupportScope`'s providers, so the number shown
/// here and the number the support sheet dials cannot diverge.
class HelpRoute extends ConsumerStatefulWidget {
  const HelpRoute({super.key, required this.onRefresher, this.fromPath});

  /// FR-SUP-05's How-it-works refresher — ONB-2's screen, not a second copy of it.
  final VoidCallback onRefresher;

  /// The screen the user came from, for FR-SUP-04's contextual entry.
  final String? fromPath;

  @override
  ConsumerState<HelpRoute> createState() => _HelpRouteState();
}

class _HelpRouteState extends ConsumerState<HelpRoute> {
  ({String title, String body})? _open;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool isOffline = ref.watch(connectivityMonitorProvider).isOffline;
    final SupportContact contact = ref.watch(supportContactProvider);

    Future<void> chat() async {
      final SupportChatOpener? opener = ref.read(supportChatOpenerProvider);
      // INT-09 is unselected (open item #5). A null opener is a deliberate no-op, exactly
      // as `SupportScope` treats it — the hotline is the channel that works, and it is on
      // this screen too.
      if (opener == null) return;
      await opener(ref.read(supportContextControllerProvider));
    }

    void dial() {
      // A hotline that is not configured has no URI to dial. Calling the dialler with a
      // null target would open the phone app on nothing, which reads as the app failing.
      final Uri? target = contact.dialUri;
      if (target != null) ref.read(supportDiallerProvider)(target);
    }

    final ({String title, String body})? open = _open;
    if (open != null) {
      return HelpTopicScreen(
        title: open.title,
        body: open.body,
        isOffline: isOffline,
        onChat: chat,
        onCall: dial,
        onBack: () => setState(() => _open = null),
      );
    }

    return HelpScreen(
      contact: contact,
      isOffline: isOffline,
      onChat: chat,
      onCall: dial,
      onRefresher: widget.onRefresher,
      contextualEntry: widget.fromPath == null
          ? null
          : HelpCatalogue.forPath(l10n, widget.fromPath!),
      onOpenTopic: (HelpEntry entry) =>
          setState(() => _open = (title: entry.title, body: entry.body)),
      onOpenFaq: (FaqItem item) =>
          setState(() => _open = (title: item.question, body: item.answer)),
    );
  }
}
