import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The time left to pay a quote, as a ticking `m:ss` (`h:mm:ss` from an hour up) and a
/// shrinking bar (FLOW-3).
///
/// The server cancels a priced quote at its deadline; nothing on the phone said so, and a proof sent at the deadline met a screen that did not change.
/// Miguel's call: a card in the page, like web's countdown card. [onExpired] is called
/// once, when the time runs out while the card is on screen.
class QuoteExpiryCard extends StatefulWidget {
  const QuoteExpiryCard({
    super.key,
    required this.expiresAt,
    this.onExpired,
    this.clock = DateTime.now,
  });

  final DateTime expiresAt;
  final VoidCallback? onExpired;

  /// Injected so a test can move time without waiting thirty minutes.
  final DateTime Function() clock;

  @override
  State<QuoteExpiryCard> createState() => _QuoteExpiryCardState();
}

class _QuoteExpiryCardState extends State<QuoteExpiryCard> {
  Timer? _tick;
  bool _told = false;

  Duration get _left {
    final Duration left = widget.expiresAt.difference(widget.clock());
    return left.isNegative ? Duration.zero : left;
  }

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() {});
      if (_left == Duration.zero && !_told) {
        _told = true;
        widget.onExpired?.call();
      }
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Duration left = _left;
    final bool over = left == Duration.zero;
    final String seconds = (left.inSeconds % 60).toString().padLeft(2, '0');
    final String clock = left.inHours > 0
        ? '${left.inHours}:${(left.inMinutes % 60).toString().padLeft(2, '0')}:$seconds'
        : '${left.inMinutes}:$seconds';
    // A longer deadline keeps a full bar until its last [quotePaymentWindow].
    final double share = (left.inSeconds / quotePaymentWindow.inSeconds).clamp(
      0,
      1,
    );
    // Red for the last five minutes, as a deadline close enough to act on now.
    final bool late = left <= const Duration(minutes: 5);

    return Semantics(
      container: true,
      // Spoken in words rather than "24:31", and once rather than every second.
      label: over
          ? l10n.reqQuoteExpiredTitle
          : left.inHours > 0
          ? l10n.reqQuoteTimeLeftSpokenHours(left.inHours)
          : l10n.reqQuoteTimeLeftSpoken(left.inMinutes + 1),
      excludeSemantics: true,
      child: QCard(
        key: const Key('quote-expiry-card'),
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Text(
                    over ? l10n.reqQuoteExpiredTitle : l10n.reqQuoteTimeLeft,
                    style: theme.textTheme.titleSmall,
                  ),
                ),
                if (!over)
                  Text(
                    clock,
                    key: const Key('quote-expiry-clock'),
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontFeatures: const <FontFeature>[
                        FontFeature.tabularFigures(),
                      ],
                      color: late ? theme.colorScheme.error : null,
                    ),
                  ),
              ],
            ),
            const SizedBox(height: AppSpacing.xs),
            ClipRRect(
              borderRadius: BorderRadius.circular(AppSpacing.xxs),
              child: LinearProgressIndicator(
                value: share,
                minHeight: AppSpacing.xs,
                color: late ? theme.colorScheme.error : null,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              over ? l10n.reqQuoteExpiredBody : l10n.reqQuoteTimeLeftBody,
              style: theme.textTheme.bodySmall,
            ),
          ],
        ),
      ),
    );
  }
}
