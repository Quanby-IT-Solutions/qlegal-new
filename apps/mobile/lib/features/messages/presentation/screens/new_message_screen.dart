import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/qchat_strings.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Choosing who to write to (QC-1, PAL-112), as a FORM RULE bottom sheet (spec §4.10).
///
/// Two sections: support contacts first, then the notaries and lawyers on the user's own
/// requests, with a search field over both. Empty and failed support sections stay distinct.
class NewMessageSheet extends StatefulWidget {
  const NewMessageSheet({
    super.key,
    required this.supportPeers,
    required this.supportFailed,
    required this.notaries,
    required this.onPick,
    required this.onRetrySupport,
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

  /// A conversation is being opened. Every row stops taking taps.
  final bool isOpening;

  @override
  State<NewMessageSheet> createState() => _NewMessageSheetState();
}

class _NewMessageSheetState extends State<NewMessageSheet> {
  AppL10n get l10n => context.l10n;

  String _query = '';

  bool _matches(DmPeer peer) {
    final String q = _query.trim().toLowerCase();
    if (q.isEmpty) return true;
    final String tag = peer.supportTag?.toLowerCase() ?? '';
    return peer.name.toLowerCase().contains(q) || tag.contains(q);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final double inset = MediaQuery.viewInsetsOf(context).bottom;
    final List<DmPeer> notaries = widget.notaries.where(_matches).toList();

    return QAnalyticsStep(
      flow: 'messages',
      step: 'new_message',
      index: 1,
      count: 1,
      child: Material(
        color: theme.colorScheme.surface,
        child: Padding(
          padding: EdgeInsets.fromLTRB(
            AppLayout.compactPageGutter,
            0,
            AppLayout.compactPageGutter,
            AppSpacing.md + inset,
          ),
          child: Column(
            key: const Key('qchat-new-message-sheet'),
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Semantics(
                header: true,
                child: Text(
                  QChatStrings.newMessageTitle(l10n),
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (widget.isOpening) ...<Widget>[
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
              QSearchFilterBar(
                hint: QChatStrings.newMessageSearchHint(l10n),
                onChanged: (String v) => setState(() => _query = v),
              ),
              const SizedBox(height: AppSpacing.md),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  children: <Widget>[
                    _Heading(l10n.msgPickerSupportHeading),
                    ..._support(context, l10n),
                    const SizedBox(height: AppSpacing.lg),
                    _Heading(l10n.msgPickerNotariesHeading),
                    if (notaries.isEmpty)
                      QGuidanceSlot(
                        message: _query.trim().isEmpty
                            ? l10n.msgPickerNotariesEmpty
                            : QChatStrings.noMatch(l10n),
                      )
                    else
                      for (final DmPeer peer in notaries) _row(peer),
                    const SizedBox(height: AppSpacing.md),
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
    final List<DmPeer>? peers = widget.supportPeers;
    if (widget.supportFailed) {
      return <Widget>[
        QGuidanceSlot(
          message: l10n.msgPickerSupportFailed,
          action: QButton.secondary(
            label: l10n.shellRetryAction,
            onPressed: widget.onRetrySupport,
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
    final List<DmPeer> matched = peers.where(_matches).toList();
    if (matched.isEmpty) {
      return <Widget>[
        QGuidanceSlot(
          message: _query.trim().isEmpty
              ? l10n.msgPickerSupportEmpty
              : QChatStrings.noMatch(l10n),
        ),
      ];
    }
    return <Widget>[for (final DmPeer peer in matched) _row(peer)];
  }

  Widget _row(DmPeer peer) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.xs),
    child: _PeerRow(
      peer: peer,
      onTap: widget.isOpening ? null : () => widget.onPick(peer),
    ),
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
                color: theme.colorScheme.surfaceContainer,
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

/// Alias for tests and older call sites that still look up the picker by this name.
typedef NewMessageScreen = NewMessageSheet;
