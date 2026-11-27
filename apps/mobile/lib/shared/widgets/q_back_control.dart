import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// The Back control (FR-GEN-04, SF-21).
///
/// FR-GEN-04 requires "a clearly labelled, large Back control that returns the user to
/// the previous step without data loss"; SF-21 adds that it is present on every step
/// after the first and never discards entered data.
///
/// Built once here rather than per screen, because a per-screen back button is how the
/// "without data loss" half quietly stops being true on one screen out of thirty.
///
/// **The no-data-loss guarantee is the caller's to honour**, and this widget makes that
/// explicit: [onPressed] is required and there is no default `Navigator.pop`. A component
/// that popped by itself would discard whatever the screen had not yet persisted.
class QBackControl extends StatelessWidget {
  const QBackControl({
    super.key,
    required this.label,
    required this.onPressed,
    this.showLabel = true,
  }) : assert(
         label != '',
         'FR-GEN-04/SF-21: Back is "clearly labelled". Even when the label is not drawn '
         'it is announced, so it is always required.',
       );

  /// "Back", or something more specific — "Back to your name". From LOC-1.
  final String label;

  /// Returns to the previous step. The screen is responsible for preserving entered
  /// data before or during this call (SF-21).
  final VoidCallback onPressed;

  /// Whether the label is drawn beside the arrow. Always announced regardless.
  final bool showLabel;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    // **At the start, always** (MQA-6 F3, MQA-3). Under a parent that stretches its
    // children — Scan, Verify — the tap target's `Center` filled the row and Back sat in
    // the middle of the screen. With a width factor of 1 this changes nothing where Back
    // already gets a loose width, and pins it to the start where it does not.
    return Align(
      alignment: AlignmentDirectional.centerStart,
      widthFactor: 1,
      heightFactor: 1,
      child: Semantics(
        button: true,
        label: label,
        // **The action, not only the role.** `excludeSemantics` drops everything beneath
        // this node — including the `InkWell`'s tap action — so without handing the action
        // up, the node announced itself as a button that assistive technology could not
        // activate: VoiceOver and TalkBack would say "Back, button" and do nothing when
        // double-tapped. Every screen in the app draws this control.
        onTap: onPressed,
        excludeSemantics: true,
        child: QTapTarget(
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              onTap: onPressed,
              borderRadius: AppRadius.pillAll,
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.xs,
                  vertical: AppSpacing.xs,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Icon(
                      Icons.arrow_back,
                      size: AppSizing.iconMd,
                      color: theme.colorScheme.onSurface,
                    ),
                    if (showLabel) ...<Widget>[
                      const SizedBox(width: AppSpacing.xs),
                      Flexible(
                        child: Text(
                          label,
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: theme.colorScheme.onSurface,
                          ),
                        ),
                      ),
                    ],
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
