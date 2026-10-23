import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';

/// Live "Your turn · m:ss left" line for a deck-reserved pool upload.
///
/// Decking offers each open upload to one notary at a time; when this window
/// lapses the rotation advances, so the remaining time is the whole message.
/// Self-contained one-second ticker — the list rebuilds on its own 20s poll,
/// far too coarse for a two-minute window.
class DeckTurnCountdown extends StatefulWidget {
  const DeckTurnCountdown({required this.expiresAt, this.onExpired, super.key});

  final DateTime expiresAt;

  /// Fired once when the window hits zero, so the owner can reload the list.
  final VoidCallback? onExpired;

  @override
  State<DeckTurnCountdown> createState() => _DeckTurnCountdownState();
}

class _DeckTurnCountdownState extends State<DeckTurnCountdown> {
  Timer? _ticker;
  bool _expiredFired = false;

  @override
  void initState() {
    super.initState();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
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
    final remaining = widget.expiresAt.difference(DateTime.now());
    // Expired: the next poll removes the reservation; showing 0:00 until then
    // is more truthful than a negative count.
    final clamped = remaining.isNegative ? Duration.zero : remaining;
    final minutes = clamped.inMinutes;
    final seconds = clamped.inSeconds % 60;
    final label = '$minutes:${seconds.toString().padLeft(2, '0')}';
    final theme = Theme.of(context);
    return Text(
      context.l10n.enpApptsYourTurnLeft(label),
      style: theme.textTheme.bodySmall?.copyWith(
        color: theme.colorScheme.primary,
        fontWeight: FontWeight.w600,
      ),
    );
  }
}
