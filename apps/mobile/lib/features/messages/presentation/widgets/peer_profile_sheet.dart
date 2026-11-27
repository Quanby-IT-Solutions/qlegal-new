import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Who the user is talking to (QC-7, PAL-118): name, role, whether their identity is
/// verified, a bio and a join date.
///
/// **A message claiming to come from a notary is one a user may act on**, and a name is
/// the one thing an impersonator chooses freely. This is where the rest is checked.
///
/// **Every state says something.** Loading is announced, a failed fetch says so and
/// offers a retry, and a profile the server will not show says that too: a sheet that
/// opens empty reads as broken, and one that silently closes reads as nothing happened.
class PeerProfileSheet extends StatefulWidget {
  const PeerProfileSheet({
    super.key,
    required this.load,
    required this.onClose,
  });

  /// Fetches the profile; called again by the retry.
  final Future<DmPeerProfile?> Function() load;
  final VoidCallback onClose;

  /// Opens the sheet over [context].
  static Future<void> show(
    BuildContext context, {
    required Future<DmPeerProfile?> Function() load,
  }) => showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (BuildContext sheet) =>
        PeerProfileSheet(load: load, onClose: () => Navigator.of(sheet).pop()),
  );

  @override
  State<PeerProfileSheet> createState() => _PeerProfileSheetState();
}

class _PeerProfileSheetState extends State<PeerProfileSheet> {
  late Future<DmPeerProfile?> _profile = widget.load();

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: QReadableWidth(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              FutureBuilder<DmPeerProfile?>(
                future: _profile,
                builder: (BuildContext context, AsyncSnapshot<DmPeerProfile?> shot) {
                  if (shot.connectionState != ConnectionState.done) {
                    return Semantics(
                      liveRegion: true,
                      label: l10n.msgProfileLoading,
                      child: const Padding(
                        padding: EdgeInsets.all(AppSpacing.lg),
                        child: Center(child: CircularProgressIndicator()),
                      ),
                    );
                  }
                  if (shot.hasError) {
                    return QGuidanceSlot(
                      message: l10n.msgProfileFailed,
                      action: QButton.secondary(
                        label: l10n.shellRetryAction,
                        // A block, not an arrow: an arrow would hand the Future
                        // back to setState, which asserts and retries nothing.
                        onPressed: () => setState(() {
                          _profile = widget.load();
                        }),
                      ),
                    );
                  }
                  final DmPeerProfile? profile = shot.data;
                  if (profile == null) {
                    return QGuidanceSlot(message: l10n.msgProfileUnavailable);
                  }
                  return _Profile(profile: profile);
                },
              ),
              const SizedBox(height: AppSpacing.lg),
              QButton.secondary(
                label: l10n.msgProfileClose,
                onPressed: widget.onClose,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Profile extends StatelessWidget {
  const _Profile({required this.profile});

  final DmPeerProfile profile;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String? bio = profile.bio;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: QWordSafeText(
            profile.name,
            style: theme.textTheme.headlineSmall,
          ),
        ),
        if (profile.isVerified) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          const PeerVerifiedBadge(),
        ],
        const SizedBox(height: AppSpacing.md),
        _Field(label: l10n.msgProfileRole, value: roleLabel(l10n, profile)),
        if (profile.hasJoinDate)
          _Field(
            label: l10n.msgProfileJoined,
            value: PhFormats.dateLong(profile.joinedAt!.toLocal()),
          ),
        if (bio != null) _Field(label: l10n.msgProfileAbout, value: bio),
      ],
    );
  }
}

class _Field extends StatelessWidget {
  const _Field({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      // One node: "Role. Electronic Notary Public", not two items to swipe through.
      child: MergeSemantics(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              label,
              style: theme.textTheme.labelMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            QWordSafeText(value, style: theme.textTheme.bodyLarge),
          ],
        ),
      ),
    );
  }
}

/// "Verified", with its icon: a word, not a colour (SF-07). Shared by the conversation
/// list, the thread heading and the profile sheet so the three never disagree.
class PeerVerifiedBadge extends StatelessWidget {
  const PeerVerifiedBadge({super.key});

  @override
  Widget build(BuildContext context) => QStatusBadge(
    label: context.l10n.msgPeerVerified,
    tone: QStatusTone.success,
    wordSafe: true,
  );
}

/// What the sheet calls [profile]'s role.
///
/// **The support team's label wins**, as on web (`supportTag ?? role`): "Tech issues"
/// tells a user what to bring to that person, and "Admin" does not.
String roleLabel(AppL10n l10n, DmPeerProfile profile) {
  final String? tag = profile.supportTag;
  if (tag != null) return tag;
  return switch (profile.role) {
    'ENP' => l10n.msgRoleNotary,
    'Client' => l10n.msgRoleClient,
    'Admin' => l10n.msgRoleAdmin,
    'Sales' || 'Accounting' || 'Warehouse' => l10n.msgRoleSupport,
    'System' => l10n.msgRoleSystem,
    _ => l10n.msgRoleOther,
  };
}
