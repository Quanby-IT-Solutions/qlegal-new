import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/shared/widgets/q_client_nav_bar.dart';

/// Vencent's speed dial for the client + button: a full-screen blur and dim over the
/// page and the 4-tab capsule, with three options stacked above the + (now an X).
/// Only the X and the options stay sharp; the X itself is the nav bar's own button,
/// seen through a round hole in the scrim, so it keeps its spot, size and semantics.
///
/// [progress] runs 0 (closed) to 1 (open); closing runs it back to 0.
class ClientServiceSpeedDial extends StatelessWidget {
  const ClientServiceSpeedDial({
    super.key,
    required this.progress,
    required this.onDismiss,
    required this.onNotarize,
    required this.onConsultation,
    this.onUploadForClient,
  });

  final Animation<double> progress;
  final VoidCallback onDismiss;
  final VoidCallback onNotarize;
  final VoidCallback onConsultation;

  /// ENP + menu (spec §2): when set, the dial shows "Upload for client" and
  /// "Upload for yourself" ([onNotarize]) instead of the client's three rows.
  final VoidCallback? onUploadForClient;

  static const double blurSigma = 10;
  static const double dimOpacity = 0.28;

  /// Diameter of an option's round icon button.
  static const double optionSize = 48;

  /// Gap between stacked options, and between the last option and the X.
  static const double gap = 14;

  /// How far each option rises into place.
  static const double rise = 32;

  static const Key scrimKey = Key('service-fan-scrim');
  static const Key holeKey = Key('service-speed-dial-hole');

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final double bottomInset = MediaQuery.paddingOf(context).bottom;
    // The + circle: sideMargin from the right, floatGap above the safe-area inset.
    const double button = QClientNavBar.capsuleHeight;
    final double xCentreFromRight = QClientNavBar.sideMargin + button / 2;
    final double xBottom = QClientNavBar.floatGap + bottomInset;

    // Top to bottom; the one closest to the X is last.
    final bool enp = onUploadForClient != null;
    final List<_DialOption> options = enp
        ? <_DialOption>[
            _DialOption(
              keyName: 'service-fan-upload-client',
              label: l10n.enpFanUploadForClient,
              icon: Icons.person_add_alt_1_outlined,
              onTap: onUploadForClient,
            ),
            _DialOption(
              keyName: 'service-fan-notarize',
              label: l10n.enpFanUploadForYourself,
              icon: Icons.upload_file_outlined,
              onTap: onNotarize,
            ),
          ]
        : <_DialOption>[
            _DialOption(
              keyName: 'service-fan-notarize',
              label: l10n.serviceFanNotarize,
              icon: Icons.approval_outlined,
              onTap: onNotarize,
            ),
            _DialOption(
              keyName: 'service-fan-consultation',
              label: l10n.reqPurposeConsultation,
              icon: Icons.balance_outlined,
              onTap: onConsultation,
            ),
            _DialOption(
              keyName: 'service-fan-notarial-request',
              label: l10n.serviceFanNotarialRequest,
              icon: Icons.task_outlined,
              disabled: true,
              caption: l10n.serviceFanComingSoon,
            ),
          ];

    return Stack(
      children: <Widget>[
        Positioned.fill(
          child: _DialScrim(
            progress: progress,
            onDismiss: onDismiss,
            fromRight: xCentreFromRight,
            fromBottom: xBottom + button / 2,
            radius: button / 2,
          ),
        ),
        Positioned(
          // Bounded on the left so a long label (large text, pseudo-locale)
          // scales down instead of running off the screen.
          left: QClientNavBar.sideMargin,
          right: xCentreFromRight - optionSize / 2,
          bottom: xBottom + button + gap,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.end,
            children: <Widget>[
              for (int i = 0; i < options.length; i++) ...<Widget>[
                if (i > 0) const SizedBox(height: gap),
                _DialOptionView(
                  option: options[i],
                  // Closest to the X first, then upwards.
                  progress: optionAnimation(progress, options.length - 1 - i),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  /// One interval per option on the shared controller: 320 ms in all, the bottom option
  /// (closest to the X) starts at once, the next 70 ms later, the top 140 ms later, and
  /// each takes 180 ms. Reversed, the top option leaves first.
  static Animation<double> optionAnimation(
    Animation<double> progress,
    int order,
  ) {
    const double total = 320;
    final double start = order * 70 / total;
    final double end = (order * 70 + 180) / total;
    return CurvedAnimation(
      parent: progress,
      curve: Interval(start, end, curve: Curves.easeOut),
      reverseCurve: Interval(start, end, curve: Curves.easeIn),
    );
  }
}

/// The blurred, dimmed scrim. Rebuilds only itself on each frame.
class _DialScrim extends StatelessWidget {
  const _DialScrim({
    required this.progress,
    required this.onDismiss,
    required this.fromRight,
    required this.fromBottom,
    required this.radius,
  });

  final Animation<double> progress;
  final VoidCallback onDismiss;
  final double fromRight;
  final double fromBottom;
  final double radius;

  @override
  Widget build(BuildContext context) {
    final Animation<double> eased = CurvedAnimation(
      parent: progress,
      curve: Curves.easeOut,
      reverseCurve: Curves.easeIn,
    );
    return RepaintBoundary(
      child: ClipPath(
        key: ClientServiceSpeedDial.holeKey,
        clipper: _HoleClipper(
          fromRight: fromRight,
          fromBottom: fromBottom,
          radius: radius,
        ),
        child: GestureDetector(
          key: ClientServiceSpeedDial.scrimKey,
          behavior: HitTestBehavior.opaque,
          onTap: onDismiss,
          child: AnimatedBuilder(
            animation: eased,
            builder: (BuildContext context, Widget? _) {
              final double t = eased.value.clamp(0.0, 1.0);
              return BackdropFilter(
                filter: ImageFilter.blur(
                  sigmaX: ClientServiceSpeedDial.blurSigma * t,
                  sigmaY: ClientServiceSpeedDial.blurSigma * t,
                ),
                child: ColoredBox(
                  color: Colors.black.withValues(
                    alpha: ClientServiceSpeedDial.dimOpacity * t,
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

/// Everything but a circle around the X, so the X stays sharp and tappable.
class _HoleClipper extends CustomClipper<Path> {
  const _HoleClipper({
    required this.fromRight,
    required this.fromBottom,
    required this.radius,
  });

  final double fromRight;
  final double fromBottom;
  final double radius;

  @override
  Path getClip(Size size) {
    final Offset centre = Offset(
      size.width - fromRight,
      size.height - fromBottom,
    );
    return Path()
      ..fillType = PathFillType.evenOdd
      ..addRect(Offset.zero & size)
      ..addOval(Rect.fromCircle(center: centre, radius: radius));
  }

  @override
  bool shouldReclip(_HoleClipper oldClipper) =>
      oldClipper.fromRight != fromRight ||
      oldClipper.fromBottom != fromBottom ||
      oldClipper.radius != radius;
}

class _DialOption {
  const _DialOption({
    required this.keyName,
    required this.label,
    required this.icon,
    this.onTap,
    this.disabled = false,
    this.caption,
  });

  final String keyName;
  final String label;
  final IconData icon;
  final VoidCallback? onTap;
  final bool disabled;
  final String? caption;
}

class _DialOptionView extends StatelessWidget {
  const _DialOptionView({required this.option, required this.progress});

  final _DialOption option;
  final Animation<double> progress;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color ink = option.disabled ? AppPalette.darkGray : AppPalette.navy;
    final String spoken = option.caption == null
        ? option.label
        : '${option.label}, ${option.caption}';
    return AnimatedBuilder(
      animation: progress,
      builder: (BuildContext context, Widget? child) {
        final double eased = progress.value.clamp(0.0, 1.0);
        return Opacity(
          opacity: eased,
          child: Transform.translate(
            offset: Offset(0, ClientServiceSpeedDial.rise * (1 - eased)),
            child: Semantics(
              button: !option.disabled,
              enabled: !option.disabled,
              label: spoken,
              excludeSemantics: true,
              child: Opacity(
                key: Key(option.keyName),
                opacity: option.disabled ? 0.6 : 1,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: <Widget>[
                    Flexible(
                      child: GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: option.disabled ? null : option.onTap,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: AppPalette.white.withValues(alpha: 0.78),
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: <Widget>[
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: AlignmentDirectional.centerEnd,
                                child: Text(
                                  option.label,
                                  maxLines: 1,
                                  softWrap: false,
                                  style: theme.textTheme.titleSmall?.copyWith(
                                    color: ink,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                              if (option.caption != null)
                                Text(
                                  option.caption!,
                                  key: const Key('service-fan-coming-soon'),
                                  maxLines: 1,
                                  style: theme.textTheme.labelSmall?.copyWith(
                                    color: ink,
                                    fontSize: 10,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    DecoratedBox(
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        boxShadow: <BoxShadow>[
                          BoxShadow(
                            color: AppPalette.navy.withValues(alpha: 0.16),
                            blurRadius: 14,
                            offset: const Offset(0, 6),
                          ),
                        ],
                      ),
                      child: Material(
                        color: option.disabled
                            ? const Color(0xFFE6E9EE)
                            : AppPalette.white,
                        shape: const CircleBorder(),
                        child: InkWell(
                          customBorder: const CircleBorder(),
                          onTap: option.disabled ? null : option.onTap,
                          child: SizedBox.square(
                            dimension: ClientServiceSpeedDial.optionSize,
                            child: Icon(
                              option.icon,
                              size: 22,
                              color: option.disabled
                                  ? const Color(0xFF6B7280)
                                  : theme.colorScheme.primary,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
