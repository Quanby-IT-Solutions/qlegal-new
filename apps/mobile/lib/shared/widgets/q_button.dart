import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_single_tap.dart';

part 'q_button_rendering.dart';

/// The button variants the approved design uses (DES-28).
enum QButtonVariant {
  /// Royal blue, white label, full width. **At most one per screen** (DES-28) —
  /// asserted by the measurement check, not by review.
  primary,

  /// Outlined; the alternative action beside a primary.
  secondary,

  /// Label only; the lowest-weight action ("Change email", "I'll sign later").
  tertiary,

  /// Confirms an irreversible action. Only ever reached from a
  /// [QConfirmationDialog] — a destructive verb never sits unguarded on a screen
  /// (FR-GEN-06, SF-24).
  destructive,
}

/// The variant, as the OBS-1 funnel names it.
extension QButtonVariantAnalytics on QButtonVariant {
  /// A vocabulary token, not the enum's Dart name — renaming `QButtonVariant.primary`
  /// must not silently rename a column in the Client's dashboard.
  String get analyticsRole => switch (this) {
    QButtonVariant.primary => 'primary',
    QButtonVariant.secondary => 'secondary',
    QButtonVariant.tertiary => 'tertiary',
    QButtonVariant.destructive => 'destructive',
  };
}

/// The library's button (DES-28, SF-10, SF-08).
///
/// Every user-visible string is a required parameter. Nothing here defaults copy, so
/// LOC-1 lands into a surface with zero embedded strings to retrofit (NFR-LOC-01).
class QButton extends StatelessWidget {
  const QButton._({
    super.key,
    required this.label,
    required this.onPressed,
    required this.variant,
    this.icon,
    this.iconAlignment = IconAlignment.start,
    this.leading,
    this.disabledReason,
    this.isLoading = false,
    this.fullWidth = true,
    this.loadingLabel,
    this.analyticsAction,
  }) : assert(
         onPressed != null || disabledReason != null,
         'SF-08: a disabled control must explain why it is unavailable and what to do. '
         'Pass disabledReason, or keep the control enabled and explain on activation.',
       ),
       assert(
         !isLoading || loadingLabel != null,
         'SF-30: a busy control must announce what it is doing. Pass loadingLabel.',
       );

  /// The primary action. Full width, royal blue, white label (DES-28).
  const QButton.primary({
    Key? key,
    required String label,
    required QAction? onPressed,
    IconData? icon,
    IconAlignment iconAlignment = IconAlignment.start,
    String? disabledReason,
    bool isLoading = false,
    String? loadingLabel,
    bool fullWidth = true,
    String? analyticsAction,
  }) : this._(
         key: key,
         label: label,
         onPressed: onPressed,
         variant: QButtonVariant.primary,
         icon: icon,
         iconAlignment: iconAlignment,
         disabledReason: disabledReason,
         isLoading: isLoading,
         loadingLabel: loadingLabel,
         fullWidth: fullWidth,
         analyticsAction: analyticsAction,
       );

  /// The alternative action beside a primary.
  const QButton.secondary({
    Key? key,
    required String label,
    required QAction? onPressed,
    IconData? icon,
    Widget? leading,
    String? disabledReason,
    bool isLoading = false,
    String? loadingLabel,
    bool fullWidth = true,
    String? analyticsAction,
  }) : this._(
         key: key,
         label: label,
         onPressed: onPressed,
         variant: QButtonVariant.secondary,
         icon: icon,
         leading: leading,
         disabledReason: disabledReason,
         isLoading: isLoading,
         loadingLabel: loadingLabel,
         fullWidth: fullWidth,
         analyticsAction: analyticsAction,
       );

  /// The lowest-weight action.
  const QButton.tertiary({
    Key? key,
    required String label,
    required QAction? onPressed,
    IconData? icon,
    String? disabledReason,
    bool fullWidth = false,
    String? analyticsAction,
  }) : this._(
         key: key,
         label: label,
         onPressed: onPressed,
         variant: QButtonVariant.tertiary,
         icon: icon,
         disabledReason: disabledReason,
         fullWidth: fullWidth,
         analyticsAction: analyticsAction,
       );

  /// Confirms an irreversible action.
  ///
  /// [label] must name the verb and its object — "Delete document", not "OK" — because
  /// SF-24 requires the destructive option to be labelled with the action it performs.
  /// The assertion below refuses the generic labels SF-24 names.
  const QButton.destructive({
    Key? key,
    required String label,
    required QAction? onPressed,
    IconData? icon,
    String? disabledReason,
    bool isLoading = false,
    String? loadingLabel,
    bool fullWidth = true,
    String? analyticsAction,
  }) : this._(
         key: key,
         label: label,
         onPressed: onPressed,
         variant: QButtonVariant.destructive,
         icon: icon,
         disabledReason: disabledReason,
         isLoading: isLoading,
         loadingLabel: loadingLabel,
         fullWidth: fullWidth,
         analyticsAction: analyticsAction,
       );

  /// The visible label. Sentence case (DES-18); supplied from the LOC-1 catalogue.
  final String label;

  /// `null` disables the button, which then requires [disabledReason] (SF-08).
  ///
  /// A [QAction] rather than a `VoidCallback`: an action that answers a `Future` is one
  /// the library can keep a second tap out of while it runs ([QSingleTap]). Every
  /// synchronous callback already written is a `QAction`, so nothing changed for them.
  final QAction? onPressed;

  final QButtonVariant variant;

  /// Optional icon. DES-27 requires icons to be paired with a text label —
  /// which [label] always is, so an icon can never stand alone here.
  final IconData? icon;

  /// Which side of the label [icon] sits on. Leading by default, which is where every
  /// existing caller puts it.
  ///
  /// `IconAlignment.end` is for a **directional** glyph only — the forward arrow on an
  /// entry screen's "Get started", where the arrow restates the direction of travel the
  /// label already gives. An icon that names the action (a lock, a camera) stays leading,
  /// because a reader who scans the label first should not have to come back for it.
  ///
  /// Purely visual: [label] is the accessible name either way, and the icon is never
  /// announced.
  final IconAlignment iconAlignment;

  /// Why the control is unavailable and what to do about it (SF-08). Rendered beneath
  /// the button as live text, not as a tooltip: a tooltip is unreachable by touch.
  final String? disabledReason;

  final bool isLoading;

  /// An image that stands in front of the label, where a glyph cannot say it.
  ///
  /// **Separate from [icon], because it is not one.** `icon` is an `IconData` painted in
  /// the button's foreground colour, which is right for the platform glyphs this library
  /// uses. A third-party mark — Google's, on the sign-in button — is multi-coloured
  /// artwork whose whole value is being recognisable, and recolouring it to the button's
  /// foreground would both destroy that and breach the terms it is supplied under.
  ///
  /// Decorative by construction: [label] already names the action, so the mark is wrapped
  /// in `ExcludeSemantics` rather than announced a second time (SF-30).
  final Widget? leading;

  /// Announced while [isLoading] — "Sending your code", not a bare spinner (SF-30).
  final String? loadingLabel;

  /// DES-28 describes primary buttons as "full-width or near-full-width per the
  /// approved design", which is the default.
  final bool fullWidth;

  /// Distinguishes two controls of the same role on one step, for the OBS-1 funnel.
  ///
  /// Usually unnecessary: `action_tapped` already carries the flow, the step and the
  /// role, and DES-28 permits at most one primary per screen — so on most steps the role
  /// identifies the control by itself. Supply a vocabulary token (`resend_code`) when it
  /// does not.
  ///
  /// **Never the label.** A label is display copy: translated, rewritten by the Copy Deck
  /// and capable of carrying interpolated user data ("Resend to juan@example.ph"), which
  /// SEC-09 forbids transmitting. `AnalyticsValue.token` would refuse it, and this
  /// comment exists so nobody tries.
  final String? analyticsAction;

  static const Set<String> _genericLabels = <String>{
    'ok',
    'yes',
    'no',
    'confirm',
    'continue',
    'submit',
    'done',
  };

  bool get _enabled => onPressed != null && !isLoading;

  @override
  Widget build(BuildContext context) {
    assert(
      variant != QButtonVariant.destructive ||
          !_genericLabels.contains(label.trim().toLowerCase()),
      'SF-24: a destructive action must be labelled with the action it performs '
      '("Delete document"), never a generic "$label".',
    );

    final ThemeData theme = Theme.of(context);
    final Widget button = _buildButton(context, theme);

    final Widget sized = fullWidth
        ? SizedBox(width: double.infinity, child: button)
        : button;

    if (_enabled || disabledReason == null) {
      return sized;
    }

    // SF-08: the explanation travels with the control, and the screen reader reads the
    // two as one node so the reason is never orphaned from the button it explains.
    return Semantics(
      container: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          sized,
          const SizedBox(height: AppSpacing.xs),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            child: Text(
              disabledReason!,
              style: theme.textTheme.bodySmall?.copyWith(
                color: context.semanticColors.disabledForeground,
              ),
              textAlign: TextAlign.start,
            ),
          ),
        ],
      ),
    );
  }
}
