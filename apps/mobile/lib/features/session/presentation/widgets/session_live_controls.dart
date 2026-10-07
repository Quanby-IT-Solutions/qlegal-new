import 'package:flutter/material.dart';
import 'session_exit_dialog.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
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
    this.isConsultation = false,
  });

  final NotarialSessionState state;
  final void Function(SessionControl) onToggle;
  final VoidCallback onHelp;
  final VoidCallback onLeave;
  final Future<void> Function()? onEndSession;
  final bool hasCamera;
  final bool hasMicrophone;
  final bool canShareScreen;

  /// A consultation has no notarization to leave unfinished (CON-9).
  final bool isConsultation;

  Future<void> _leave(BuildContext context) async {
    final AppL10n l10n = context.l10n;
    if (onEndSession != null) {
      final leave = await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (_) => SessionExitDialog(
          onEndSession: onEndSession!,
          isConsultation: isConsultation,
        ),
      );
      if (leave == true && context.mounted) onLeave();
      return;
    }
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

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool shouldReflow =
        MediaQuery.textScalerOf(context).scale(AppSizing.iconMd) >=
        AppSizing.iconLg + AppSpacing.xxs;
    final List<({SessionControl control, Widget widget})> controls =
        <({SessionControl control, Widget widget})>[
          for (final SessionControl control in SessionControl.values)
            if (control != SessionControl.screenShare || canShareScreen)
              (
                control: control,
                widget: _SessionControlButton(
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
              ),
        ];

    /// The gap that precedes each control (`WN-246`).
    ///
    /// **SF-11's two numbers, applied.** The row used to put six `Expanded` controls edge
    /// to edge with no space between any of them, which is the arrangement the rule exists
    /// to forbid: 8 dp between neighbours, and 16 around a destructive action so End is
    /// not caught by a thumb aiming at Help.
    double gapBefore(int index) => index == 0
        ? 0
        : controls[index].control.isDestructive
        ? AppSizing.destructiveNeighbourSpacing
        : AppSizing.minNeighbourSpacing;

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
                    for (final (
                          int index,
                          ({SessionControl control, Widget widget}) item,
                        )
                        in controls.indexed)
                      Padding(
                        padding: EdgeInsets.only(left: gapBefore(index)),
                        child: SizedBox(
                          width: AppSizing.iconLg * 4,
                          child: item.widget,
                        ),
                      ),
                  ],
                ),
              )
            : LayoutBuilder(
                builder: (BuildContext context, BoxConstraints constraints) {
                  /// How many controls fit on a line before the words break (`WN-246`).
                  ///
                  /// **Six across a 390 pt phone is 53 pt a column, and "Unmute" needs
                  /// more.** Rendering it showed the labels breaking mid-word — "Unmut /
                  /// e", "Camer / a", "Speak / er" — which is the state the bar shipped in
                  /// wherever the platform can publish a screen. A word broken in half is
                  /// not a label anyone reads at arm's length, and this cohort is the
                  /// reason the words are there at all (FR-VID-04, SF-07).
                  ///
                  /// So the line breaks before the words do: five or fewer keep one row,
                  /// six go to two rows of three. Width decides it rather than the count,
                  /// so a wider screen keeps them together.
                  /// The width at which the longest label still sets on one line.
                  ///
                  /// Measured against the real type rather than guessed: "Unmute" breaks
                  /// at the 53 pt a sixth column leaves and sets cleanly at the 67 pt a
                  /// fifth does, so the threshold sits between them. Set wider and the
                  /// approved five would wrap for nothing, which costs the video the
                  /// height it is required to keep (VID2-T01).
                  const double comfortable =
                      AppSizing.minTouchTarget + AppSpacing.md;
                  final int count = controls.length;
                  final double available =
                      constraints.maxWidth -
                      AppSizing.minNeighbourSpacing * (count - 1);
                  final int columns = available / count >= comfortable
                      ? count
                      : (count / 2).ceil();
                  final List<List<({SessionControl control, Widget widget})>>
                  rows = <List<({SessionControl control, Widget widget})>>[
                    for (int start = 0; start < count; start += columns)
                      controls.sublist(
                        start,
                        start + columns > count ? count : start + columns,
                      ),
                  ];

                  return Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      for (final (
                            int rowIndex,
                            List<({SessionControl control, Widget widget})> row,
                          )
                          in rows.indexed) ...<Widget>[
                        if (rowIndex > 0)
                          const SizedBox(height: AppSizing.minNeighbourSpacing),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            for (final (
                                  int index,
                                  ({SessionControl control, Widget widget})
                                  item,
                                )
                                in row.indexed) ...<Widget>[
                              if (index > 0)
                                SizedBox(
                                  width: item.control.isDestructive
                                      ? AppSizing.destructiveNeighbourSpacing
                                      : AppSizing.minNeighbourSpacing,
                                ),
                              Expanded(child: item.widget),
                            ],
                            // A short last row keeps its controls the width of the row
                            // above rather than stretching them across the gap.
                            for (
                              int pad = row.length;
                              pad < columns;
                              pad++
                            ) ...<Widget>[
                              const SizedBox(
                                width: AppSizing.minNeighbourSpacing,
                              ),
                              const Spacer(),
                            ],
                          ],
                        ),
                      ],
                    ],
                  );
                },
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

  /// Whether this control's current state is the one worth noticing (`WN-246`).
  ///
  /// **The loud plate is spent on the exception, not on the norm.** The first version
  /// filled the plate when a control was *active*, which lit up three of the five in an
  /// ordinary call and left the muted microphone — the only state anyone scans this bar
  /// for — as the quiet one. Rendering the two side by side made it plain: a warm-grey
  /// "on" disc and a translucent-white "off" disc are the same pale circle at arm's
  /// length.
  ///
  /// Exceptional is per control rather than a single polarity, because the controls do not
  /// share one: a microphone that is off is exceptional, a screen that is *on* is. Help
  /// has no state to report, and `leave` is handled by its own destructive treatment.
  bool get _isExceptional => switch (control) {
    SessionControl.microphone ||
    SessionControl.camera ||
    SessionControl.speaker => !isActive,
    SessionControl.screenShare => isActive,
    SessionControl.help || SessionControl.leave => false,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool enabled = onPressed != null;

    /// The filled target behind the glyph, and the glyph's colour on it (`WN-246`).
    ///
    /// **A control with no shape is not visibly a control.** These were bare glyphs on the
    /// dark bar with a word underneath: nothing said where the button was, how big it was,
    /// or that it had been pressed — and the only mark of an active state was the glyph's
    /// own colour, which SF-07 will not accept as the single carrier and which a frozen
    /// screenshot cannot distinguish at all.
    ///
    /// The treatment is Material 3's own navigation idiom — a filled indicator behind the
    /// icon with the label beneath it — because the convention already exists for exactly
    /// this bar and inventing a second one would make this screen the odd one out.
    ///
    /// Three carriers for the state, not one: the fill, the glyph colour, and the label,
    /// which already says what the tap will do rather than what is true ("Mute" when live,
    /// "Unmute" when muted).
    final (Color fill, Color glyph) = switch ((
      enabled,
      control.isDestructive,
      _isExceptional,
    )) {
      // Ending a legal act mid-session is the one control that must not be reached for by
      // accident, so it is the one control that does not look like its neighbours.
      (true, true, _) => (
        theme.colorScheme.errorContainer,
        theme.colorScheme.onErrorContainer,
      ),
      // **Loud, because something is not as it should be**: the microphone is muted, the
      // camera is off, or this device is publishing its screen. Solid white on the navy
      // bar is the highest contrast the palette has here, and it is spent on the one
      // question a person actually asks mid-call — "is my mic off?".
      (true, false, true) => (
        theme.colorScheme.onInverseSurface,
        theme.colorScheme.inverseSurface,
      ),
      // Working normally. Quiet, and still unmistakably a button.
      (true, false, false) => (
        theme.colorScheme.onInverseSurface.withValues(alpha: 0.16),
        theme.colorScheme.onInverseSurface,
      ),
      // No device behind it. Still drawn, still labelled ("No microphone"), never usable.
      (false, _, _) => (
        theme.colorScheme.onInverseSurface.withValues(alpha: 0.08),
        theme.colorScheme.onInverseSurface.withValues(alpha: 0.38),
      ),
    };

    final Widget target = DecoratedBox(
      decoration: BoxDecoration(color: fill, shape: BoxShape.circle),
      child: SizedBox.square(
        // The touch floor is the visual size here, so the plate cannot be smaller than
        // the target it stands for (SF-10).
        dimension: AppSizing.minTouchTarget,
        child: Center(
          child: QIcon(_asset, size: AppSizing.iconMd, color: glyph),
        ),
      ),
    );

    // Word-safe (PAL-86): the reflowed cell leaves the label about 60 dp, and at the
    // largest text a plain Text split "Mute" into "Mut" / "e". The NTF-22 widget wraps
    // between words and shrinks only a word that cannot fit at all.
    final Widget text = QWordSafeText(
      label,
      textAlign: isReflowed ? TextAlign.start : TextAlign.center,
      style: theme.textTheme.labelMedium?.copyWith(
        // Full strength on the dark bar, including for a control that cannot be used: the
        // plate carries the unavailability, and greying the word as well is how a label
        // stops being readable at arm's length.
        color: theme.colorScheme.onInverseSurface,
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
          borderRadius: AppRadius.controlAll,
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.xxs,
              vertical: AppSpacing.xxs,
            ),
            child: isReflowed
                ? Row(
                    children: <Widget>[
                      target,
                      const SizedBox(width: AppSpacing.xs),
                      Expanded(child: text),
                    ],
                  )
                : Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      target,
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
