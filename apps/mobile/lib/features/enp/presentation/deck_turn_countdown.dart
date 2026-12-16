import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// Pool-open time line: "Open for {time left}".
///
/// Replaces the old deck "Your turn · m:ss left" slot. Shown only while the
/// remaining open-pool window is ≤ 24 h (and still open). Updates once a
/// minute — the open pool has no per-ENP second timer (spec §4.3 / §12).
class DeckTurnCountdown extends StatefulWidget {
  const DeckTurnCountdown({
    required this.expiresAt,
    this.onExpired,
    this.maxVisible = const Duration(hours: 24),
    this.tick = const Duration(minutes: 1),
    this.showIcon = true,
    super.key,
  });

  final DateTime expiresAt;

  /// Fired once when the window hits zero, so the owner can reload the list.
  final VoidCallback? onExpired;

  /// Hide the line when more than this remains (open pool is up to 24 h).
  final Duration maxVisible;

  /// How often to rebuild the label. Minute ticks match the open-pool copy.
  final Duration tick;

  final bool showIcon;

  /// Human-readable remaining time ("23 h 40 m", "40 m", "1 h").
  static String formatRemaining(Duration remaining) {
    final Duration clamped = remaining.isNegative ? Duration.zero : remaining;
    final int hours = clamped.inHours;
    final int minutes = clamped.inMinutes % 60;
    if (hours > 0 && minutes > 0) return '$hours h $minutes m';
    if (hours > 0) return '$hours h';
    return '$minutes m';
  }

  /// Whether [expiresAt] should show the pool-open line right now.
  static bool isVisible(
    DateTime expiresAt, {
    DateTime? now,
    Duration maxVisible = const Duration(hours: 24),
  }) {
    final Duration left = expiresAt.difference(now ?? DateTime.now());
    return left > Duration.zero && left <= maxVisible;
  }

  @override
  State<DeckTurnCountdown> createState() => _DeckTurnCountdownState();
}

class _DeckTurnCountdownState extends State<DeckTurnCountdown> {
  Timer? _ticker;
  bool _expiredFired = false;

  @override
  void initState() {
    super.initState();
    _ticker = Timer.periodic(widget.tick, (_) {
      if (!mounted) return;
      setState(() {});
      if (!_expiredFired && !widget.expiresAt.isAfter(DateTime.now())) {
        _expiredFired = true;
        widget.onExpired?.call();
      }
    });
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!DeckTurnCountdown.isVisible(
      widget.expiresAt,
      maxVisible: widget.maxVisible,
    )) {
      return const SizedBox.shrink();
    }
    final Duration remaining = widget.expiresAt.difference(DateTime.now());
    final String time = DeckTurnCountdown.formatRemaining(remaining);
    final theme = Theme.of(context);
    final TextStyle? style = theme.textTheme.bodySmall?.copyWith(
      color: AppSemanticColors.textSecondary,
      fontWeight: FontWeight.w600,
    );
    final String label = context.l10n.enpDeckOpenFor(time);
    if (!widget.showIcon) {
      return Text(label, style: style);
    }
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          Icons.schedule,
          size: AppSizing.iconSm,
          color: AppSemanticColors.textSecondary,
        ),
        const SizedBox(width: AppSpacing.xxs),
        Text(label, style: style),
      ],
    );
  }
}
