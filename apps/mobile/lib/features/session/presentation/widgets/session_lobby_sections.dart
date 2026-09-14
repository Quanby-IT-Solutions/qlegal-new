import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class SessionLobbyIconLine extends StatelessWidget {
  const SessionLobbyIconLine({
    super.key,
    required this.icon,
    required this.text,
  });

  final String icon;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: <Widget>[
      QIcon(icon, size: AppSizing.iconSm),
      const SizedBox(width: AppSpacing.xs),
      Flexible(
        child: Text(text, style: Theme.of(context).textTheme.titleSmall),
      ),
    ],
  );
}

/// One readiness result with its state in words and an actionable recovery.
class SessionLobbyCheckRow extends StatelessWidget {
  const SessionLobbyCheckRow({
    super.key,
    required this.result,
    required this.onOpenSettings,
    required this.onVerifyIdentity,
    required this.isVerifying,
    required this.stacksContent,
  });

  final CheckResult result;
  final VoidCallback? onOpenSettings;
  final VoidCallback? onVerifyIdentity;
  final bool isVerifying;
  final bool stacksContent;

  static String _iconFor(ReadinessCheck check) => switch (check) {
    ReadinessCheck.camera => QIcons.camera,
    ReadinessCheck.microphone => QIcons.microphone,
    ReadinessCheck.connection => QIcons.trackStatus,
    ReadinessCheck.battery => QIcons.warning,
    ReadinessCheck.location => QIcons.notary,
    ReadinessCheck.liveness => QIcons.liveness,
  };

  static QStatusTone _toneFor(CheckState state) => switch (state) {
    CheckState.checking => QStatusTone.inProgress,
    CheckState.passed => QStatusTone.success,
    CheckState.failed => QStatusTone.error,
    CheckState.unknown => QStatusTone.warning,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String name = result.check.labelOf(l10n);
    final String state = result.stateLabelOf(l10n);
    final String? fix = result.fixOf(l10n);

    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(
          bottom: BorderSide(color: theme.colorScheme.outlineVariant),
        ),
      ),
      child: Semantics(
        label: <String>[name, state, ?fix].join('. '),
        excludeSemantics: true,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              if (stacksContent) ...<Widget>[
                Row(
                  children: <Widget>[
                    QIcon(_iconFor(result.check), size: AppSizing.iconMd),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(name, style: theme.textTheme.titleMedium),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xs),
                QStatusBadge(label: state, tone: _toneFor(result.state)),
              ] else
                Row(
                  children: <Widget>[
                    QIcon(_iconFor(result.check), size: AppSizing.iconMd),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(name, style: theme.textTheme.titleMedium),
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    QStatusBadge(label: state, tone: _toneFor(result.state)),
                  ],
                ),
              if (fix != null) ...<Widget>[
                const SizedBox(height: AppSpacing.xs),
                Text(fix, style: theme.textTheme.bodyMedium),
              ],
              if (result.needsSettings && onOpenSettings != null) ...<Widget>[
                const SizedBox(height: AppSpacing.xs),
                Align(
                  alignment: Alignment.centerLeft,
                  child: QTapTarget(
                    child: TextButton.icon(
                      onPressed: onOpenSettings,
                      icon: const Icon(
                        Icons.settings_outlined,
                        size: AppSizing.iconSm,
                      ),
                      label: Text(l10n.vidOpenSettings),
                    ),
                  ),
                ),
              ],
              if (result.needsVerification &&
                  onVerifyIdentity != null) ...<Widget>[
                const SizedBox(height: AppSpacing.xs),
                Align(
                  alignment: Alignment.centerLeft,
                  child: QTapTarget(
                    child: TextButton.icon(
                      onPressed: isVerifying ? null : onVerifyIdentity,
                      icon: const Icon(
                        Icons.badge_outlined,
                        size: AppSizing.iconSm,
                      ),
                      label: Text(
                        isVerifying
                            ? l10n.vidLivenessOpening
                            : l10n.vidLivenessVerify,
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// A readiness confirmation explicitly supplied by the user.
class SessionLobbyConfirmation extends StatelessWidget {
  const SessionLobbyConfirmation({
    super.key,
    required this.title,
    required this.confirmLabel,
    required this.isConfirmed,
    required this.onConfirm,
    required this.analyticsAction,
  });

  final String title;
  final String confirmLabel;
  final bool isConfirmed;
  final VoidCallback onConfirm;
  final String analyticsAction;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(title, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.sm),
          if (isConfirmed)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: QStatusBadge(
                label: confirmLabel,
                tone: QStatusTone.success,
              ),
            )
          else
            QButton.secondary(
              label: confirmLabel,
              onPressed: onConfirm,
              analyticsAction: analyticsAction,
            ),
        ],
      ),
    );
  }
}
