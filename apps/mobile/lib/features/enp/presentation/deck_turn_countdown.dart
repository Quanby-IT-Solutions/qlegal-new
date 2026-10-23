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
  const DeckTurnCountdown({required this.expiresAt, super.key});

  final DateTime expiresAt;

  @override
  State<DeckTurnCountdown> createState() => _DeckTurnCountdownState();
}

class _DeckTurnCountdownState extends State<DeckTurnCountdown> {
  Timer? _ticker;

  @override
  void initState() {
    super.initState();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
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
