import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Choosing who to write to (QC-1, PAL-112).
///
/// Two sections: support contacts first, since they need nothing from the user, then the
/// notaries and lawyers on the user's own requests. There is deliberately no search field:
/// decision D-1 and what it ruled out are recorded on `workedWithPeers`.
///
/// **An empty section and a failed one say different things.** "Nobody is available" is a
/// real answer and points at the hotline; "we could not load them" is a fault and offers a
/// retry. Saying one in the other's words sends the user to the wrong recovery.
class NewMessageScreen extends StatelessWidget {
  const NewMessageScreen({
    super.key,
    required this.supportPeers,
    required this.supportFailed,
    required this.notaries,
    required this.onPick,
    required this.onRetrySupport,
    required this.onBack,
    this.isOpening = false,
  });

  /// Null while the support contacts are loading.
  final List<DmPeer>? supportPeers;

  /// The support contacts could not be fetched.
  final bool supportFailed;

  /// From `workedWithPeers`. Never fetched here, so it is never loading or failed.
  final List<DmPeer> notaries;

  final void Function(DmPeer peer) onPick;
  final VoidCallback onRetrySupport;
  final VoidCallback onBack;

  /// A conversation is being opened. Every row stops taking taps, so a second tap cannot
  /// open a second conversation.
  final bool isOpening;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'messages',
      step: 'new_message',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: ListView(
            padding: AppLayout.pagePadding,
            children: <Widget>[
              QReadableWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    QBackControl(label: l10n.commonBack, onPressed: onBack),
                    const SizedBox(height: AppSpacing.xs),
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.msgNewMessage,
                        style: theme.textTheme.headlineMedium,
                      ),
                    ),
                    if (isOpening) ...<Widget>[
                      const SizedBox(height: AppSpacing.sm),
                      Semantics(
                        liveRegion: true,
                        child: Row(
                          children: <Widget>[
                            const SizedBox.square(
                              dimension: AppSizing.iconMd,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Expanded(
                              child: Text(
                                l10n.msgPickerOpening,
                                style: theme.textTheme.bodyMedium,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.md),
                    _Heading(l10n.msgPickerSupportHeading),
                    ..._support(context, l10n),
                    const SizedBox(height: AppSpacing.lg),
                    _Heading(l10n.msgPickerNotariesHeading),
                    if (notaries.isEmpty)
                      QGuidanceSlot(message: l10n.msgPickerNotariesEmpty)
                    else
                      for (final DmPeer peer in notaries) _row(peer),
                    const SizedBox(height: AppSpacing.xl),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _support(BuildContext context, AppL10n l10n) {
    final List<DmPeer>? peers = supportPeers;
    if (supportFailed) {
      return <Widget>[
        QGuidanceSlot(
          message: l10n.msgPickerSupportFailed,
          action: QButton.secondary(
            label: l10n.shellRetryAction,
            onPressed: onRetrySupport,
          ),
        ),
      ];
    }
    if (peers == null) {
      return <Widget>[
        const Padding(
          padding: EdgeInsets.symmetric(vertical: AppSpacing.sm),
          child: Center(child: CircularProgressIndicator()),
        ),
      ];
    }
    if (peers.isEmpty) {
      return <Widget>[QGuidanceSlot(message: l10n.msgPickerSupportEmpty)];
    }
    return <Widget>[for (final DmPeer peer in peers) _row(peer)];
  }

  Widget _row(DmPeer peer) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.xs),
    child: _PeerRow(peer: peer, onTap: isOpening ? null : () => onPick(peer)),
  );
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.xs),
    child: Semantics(
      header: true,
      child: Text(text, style: Theme.of(context).textTheme.titleMedium),
    ),
  );
}

class _PeerRow extends StatelessWidget {
  const _PeerRow({required this.peer, required this.onTap});

  final DmPeer peer;

  /// Null while a conversation is opening.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    // The support tag is the platform's own label, shown as it arrives (see `DmPeer`).
    final String? tag = peer.supportTag?.trim();
    final bool hasTag = tag != null && tag.isNotEmpty;

    return QSoftCard(
      onTap: onTap,
      semanticLabel: hasTag ? '${peer.name}. $tag' : peer.name,
      child: Row(
        children: <Widget>[
          ExcludeSemantics(
            child: Container(
              width: AppSizing.minTouchTarget,
              height: AppSizing.minTouchTarget,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainerLowest,
                borderRadius: AppRadius.mdAll,
              ),
              child: Icon(
                Icons.person_outline,
                color: theme.colorScheme.primary,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                QWordSafeText(peer.name, style: theme.textTheme.titleMedium),
                if (hasTag) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  QWordSafeText(tag, style: theme.textTheme.bodyMedium),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
