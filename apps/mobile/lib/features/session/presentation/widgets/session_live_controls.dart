import 'package:flutter/material.dart';
import 'session_exit_dialog.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Web's compact control bar: round icon toggles and a red End or Leave pill. Speaker
/// and Help live under the More tab, which web has no control for on the bar.
class SessionLiveControls extends StatelessWidget {
  const SessionLiveControls({
    super.key,
    required this.state,
    required this.onToggle,
    required this.onLeave,
    this.onEndSession,
    required this.hasCamera,
    required this.hasMicrophone,
    required this.canShareScreen,
    this.isConsultation = false,
  });

  final NotarialSessionState state;
  final void Function(SessionControl) onToggle;
  final VoidCallback onLeave;
  final Future<void> Function()? onEndSession;
  final bool hasCamera;
  final bool hasMicrophone;
  final bool canShareScreen;

  /// A consultation has no notarization to leave unfinished (CON-9).
  final bool isConsultation;

  Future<void> _leave(BuildContext context) async {
    if (onEndSession != null) {
      final bool? ended = await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (_) => SessionExitDialog(
          onEndSession: onEndSession!,
          isConsultation: isConsultation,
        ),
      );
      if (ended == true && context.mounted) onLeave();
      return;
    }
    await confirmLeaveSession(
      context,
      isConsultation: isConsultation,
      onLeave: onLeave,
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    Widget toggle(
      SessionControl control, {
      required bool available,
      required String unavailableLabel,
      required String asset,
    }) {
      final bool active = state.isControlActive(control);
      return _RoundControl(
        key: Key('session-control-${control.name}'),
        asset: asset,
        label: available
            ? control.labelOf(l10n, isActive: active)
            : unavailableLabel,
        // Red marks what the others cannot see or hear; sharing is the reverse.
        isOff: control == SessionControl.screenShare ? active : !active,
        onPressed: available ? () => onToggle(control) : null,
      );
    }

    final bool ends = onEndSession != null;
    final String endLabel = ends ? l10n.vidControlEnd : 'Leave';
    return Container(
      key: const Key('session-controls'),
      width: double.infinity,
      decoration: BoxDecoration(
        color: AppPalette.black,
        border: Border(
          top: BorderSide(color: AppPalette.white.withValues(alpha: 0.1)),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
        // Wraps only where large text leaves the pill no room beside the toggles.
        child: Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: AppSizing.minNeighbourSpacing,
          runSpacing: AppSizing.minNeighbourSpacing,
          children: <Widget>[
            toggle(
              SessionControl.microphone,
              available: hasMicrophone,
              unavailableLabel: l10n.vidControlMicUnavailable,
              asset: QIcons.microphone,
            ),
            toggle(
              SessionControl.camera,
              available: hasCamera,
              unavailableLabel: l10n.vidControlCameraUnavailable,
              asset: QIcons.camera,
            ),
            if (canShareScreen)
              toggle(
                SessionControl.screenShare,
                available: true,
                unavailableLabel: '',
                asset: QIcons.upload,
              ),
            // Ending a legal act is not to be reached for by accident (SF-11).
            Padding(
              padding: const EdgeInsets.only(
                left:
                    AppSizing.destructiveNeighbourSpacing -
                    AppSizing.minNeighbourSpacing,
              ),
              child: _EndPill(
                key: const Key('session-control-leave'),
                label: endLabel,
                onPressed: () => _leave(context),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The confirmation before this device leaves a session that carries on.
Future<void> confirmLeaveSession(
  BuildContext context, {
  required bool isConsultation,
  required VoidCallback onLeave,
}) async {
  final AppL10n l10n = context.l10n;
  final bool confirmed = await QConfirmationDialog.show(
    context,
    title: l10n.vidLeaveTitle,
    consequence: isConsultation
        ? l10n.vidLeaveConsequenceConsultation
        : l10n.vidLeaveConsequence,
    confirmLabel: l10n.vidLeaveConfirm,
    cancelLabel: l10n.vidLeaveStay,
  );
  if (confirmed) onLeave();
}

class _RoundControl extends StatelessWidget {
  const _RoundControl({
    super.key,
    required this.asset,
    required this.label,
    required this.isOff,
    required this.onPressed,
  });

  final String asset;
  final String label;
  final bool isOff;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final bool enabled = onPressed != null;
    return Semantics(
      label: label,
      button: true,
      enabled: enabled,
      excludeSemantics: true,
      onTap: onPressed,
      child: Tooltip(
        message: label,
        child: QTapTarget(
          child: Material(
            color: isOff && enabled
                ? scheme.error
                : AppPalette.white.withValues(alpha: enabled ? 0.1 : 0.05),
            shape: CircleBorder(
              side: BorderSide(
                color: isOff && enabled
                    ? scheme.error
                    : AppPalette.white.withValues(alpha: 0.15),
              ),
            ),
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: onPressed,
              child: SizedBox.square(
                dimension: AppSizing.minTouchTarget,
                child: Center(
                  child: QIcon(
                    asset,
                    size: AppSizing.iconMd,
                    color: enabled && isOff
                        ? scheme.onError
                        : AppPalette.white.withValues(alpha: enabled ? 1 : 0.4),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _EndPill extends StatelessWidget {
  const _EndPill({super.key, required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      label: label,
      button: true,
      excludeSemantics: true,
      onTap: onPressed,
      child: QTapTarget(
        child: Material(
          color: theme.colorScheme.error,
          shape: const StadiumBorder(),
          child: InkWell(
            customBorder: const StadiumBorder(),
            onTap: onPressed,
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                minHeight: AppSizing.minTouchTarget,
                minWidth: AppSizing.minTouchTarget + AppSpacing.xl,
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  spacing: AppSpacing.xs,
                  children: <Widget>[
                    Icon(
                      Icons.call_end,
                      size: AppSizing.iconSm,
                      color: theme.colorScheme.onError,
                    ),
                    Text(
                      label,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: theme.colorScheme.onError,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
