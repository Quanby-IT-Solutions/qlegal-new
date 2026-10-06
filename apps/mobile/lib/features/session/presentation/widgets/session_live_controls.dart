import 'package:flutter/material.dart';
import 'session_exit_dialog.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The five labelled controls approved for the live-session footer.
class SessionLiveControls extends StatelessWidget {
  const SessionLiveControls({
    super.key,
    required this.state,
    required this.onToggle,
    required this.onHelp,
    required this.onLeave,
    this.onEndSession,
    required this.hasCamera,
    required this.hasMicrophone,
    required this.canShareScreen,
  });

  final NotarialSessionState state;
  final void Function(SessionControl) onToggle;
  final VoidCallback onHelp;
  final VoidCallback onLeave;
  final Future<void> Function()? onEndSession;
  final bool hasCamera;
  final bool hasMicrophone;
  final bool canShareScreen;

  Future<void> _leave(BuildContext context) async {
    final AppL10n l10n = context.l10n;
    if (onEndSession != null) {
      final leave = await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (_) => SessionExitDialog(onEndSession: onEndSession!),
      );
      if (leave == true && context.mounted) onLeave();
      return;
    }
    final bool confirmed = await QConfirmationDialog.show(
      context,
      title: l10n.vidLeaveTitle,
      consequence: l10n.vidLeaveConsequence,
      confirmLabel: l10n.vidLeaveConfirm,
      cancelLabel: l10n.vidLeaveStay,
    );
    if (confirmed) onLeave();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool shouldReflow =
        MediaQuery.textScalerOf(context).scale(AppSizing.iconMd) >=
        AppSizing.iconLg + AppSpacing.xxs;
    final List<Widget> controls = <Widget>[
      for (final SessionControl control in SessionControl.values)
        if (control != SessionControl.screenShare || canShareScreen)
          _SessionControlButton(
            key: Key('session-control-${control.name}'),
            control: control,
            isActive: state.isControlActive(control),
            isReflowed: shouldReflow,
            label: switch (control) {
              SessionControl.camera when !hasCamera =>
                l10n.vidControlCameraUnavailable,
              SessionControl.microphone when !hasMicrophone =>
                l10n.vidControlMicUnavailable,
              _ => control.labelOf(
                l10n,
                isActive: state.isControlActive(control),
              ),
            },
            onPressed: switch (control) {
              SessionControl.camera when !hasCamera => null,
              SessionControl.microphone when !hasMicrophone => null,
              SessionControl.help => onHelp,
              SessionControl.leave => () => _leave(context),
              _ => () => onToggle(control),
            },
          ),
    ];

    return ColoredBox(
      key: const Key('session-controls'),
      color: Theme.of(context).colorScheme.inverseSurface,
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.md,
        ),
        child: shouldReflow
            ? SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    for (final Widget control in controls)
                      Padding(
                        padding: const EdgeInsets.only(
                          right: AppSizing.destructiveNeighbourSpacing,
                        ),
                        child: SizedBox(
                          width: AppSizing.iconLg * 4,
                          child: control,
                        ),
                      ),
                  ],
                ),
              )
            : Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  for (final Widget control in controls)
                    Expanded(child: control),
                ],
              ),
      ),
    );
  }
}

class _SessionControlButton extends StatelessWidget {
  const _SessionControlButton({
    super.key,
    required this.control,
    required this.isActive,
    required this.isReflowed,
    required this.label,
    required this.onPressed,
  });

  final SessionControl control;
  final bool isActive;
  final bool isReflowed;
  final String label;
  final VoidCallback? onPressed;

  String get _asset => switch (control) {
    SessionControl.microphone => QIcons.microphone,
    SessionControl.camera => QIcons.camera,
    SessionControl.speaker => QIcons.speaker,
    SessionControl.screenShare => QIcons.upload,
    SessionControl.help => QIcons.help,
    SessionControl.leave => QIcons.endCall,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool enabled = onPressed != null;
    final Color iconColor = !enabled
        ? theme.disabledColor
        : control.isDestructive
        ? theme.colorScheme.error
        : isActive
        ? theme.colorScheme.secondary
        : theme.colorScheme.onInverseSurface;
    final Widget icon = QIcon(
      _asset,
      size: isReflowed ? AppSizing.iconSm : AppSizing.iconMd,
      color: iconColor,
    );
    final Widget text = Text(
      label,
      textAlign: isReflowed ? TextAlign.start : TextAlign.center,
      style: theme.textTheme.labelMedium?.copyWith(
        color: enabled
            ? theme.colorScheme.onInverseSurface
            : theme.disabledColor,
      ),
    );
    return Semantics(
      label: label,
      button: true,
      enabled: enabled,
      excludeSemantics: true,
      child: QTapTarget(
        child: InkWell(
          onTap: onPressed,
          borderRadius: AppRadius.mdAll,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
            child: isReflowed
                ? Row(
                    children: <Widget>[
                      icon,
                      const SizedBox(width: AppSpacing.xxs),
                      Expanded(child: text),
                    ],
                  )
                : Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      icon,
                      const SizedBox(height: AppSpacing.xxs),
                      text,
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}
