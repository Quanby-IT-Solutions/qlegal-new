import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';

/// Top-edge 4 dp timer bar that FILLS left to right from 0.0 to 1.0 over 60 s.
///
/// Track is `#E4E7EC`, fill is `#2455CE`, and switches to `#B00020` in the
/// final 10 seconds ([urgent]). When [reduceMotion] is true, [progress] is
/// stepped once per second rather than continuously animated.
class IncomingTimerBar extends StatelessWidget {
  const IncomingTimerBar({
    super.key,
    required this.progress,
    required this.urgent,
  });

  /// Fraction elapsed in `[0.0, 1.0]` (0.0 = empty at 60 s, 1.0 = full at 0 s).
  final double progress;

  /// True during the final 10 seconds (`remainingSeconds <= 10`).
  final bool urgent;

  @override
  Widget build(BuildContext context) {
    final double clamped = progress.clamp(0.0, 1.0);
    final Color fillColor =
        urgent ? AppSurfaces.formError : AppPalette.royalBlue;

    return ExcludeSemantics(
      child: SizedBox(
        height: 4,
        width: double.infinity,
        child: ColoredBox(
          color: AppSemanticColors.disabledSurface,
          child: Align(
            alignment: Alignment.centerLeft,
            child: FractionallySizedBox(
              widthFactor: clamped,
              heightFactor: 1,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: fillColor,
                  borderRadius: const BorderRadius.horizontal(
                    right: Radius.circular(2),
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

/// Compact timer label row beneath the Why disclosure (no pool hours text).
///
/// Shows `"{seconds} s"` normally and `"{seconds} s · closing soon"` with a
/// warning icon in `#B00020` during the final 10 seconds (not colour alone).
class IncomingTimerLine extends StatelessWidget {
  const IncomingTimerLine({
    super.key,
    required this.remainingSeconds,
    required this.urgent,
  });

  final int remainingSeconds;
  final bool urgent;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final Color color = urgent ? AppSurfaces.formError : AppPalette.navy;
    final String label = urgent
        ? l10n.enpIncomingTimerClosingSoon(remainingSeconds)
        : l10n.enpIncomingTimerSeconds(remainingSeconds);

    return Row(
      children: <Widget>[
        Icon(
          urgent ? Icons.warning_amber_rounded : Icons.schedule,
          size: 16,
          color: color,
        ),
        const SizedBox(width: 5),
        Flexible(
          child: Text(
            label,
            style: Theme.of(context).textTheme.labelLarge?.copyWith(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: color,
              fontFeatures: const <FontFeature>[FontFeature.tabularFigures()],
            ),
          ),
        ),
      ],
    );
  }
}
