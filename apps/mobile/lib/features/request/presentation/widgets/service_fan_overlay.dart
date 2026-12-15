import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';

/// VD-29 mockup v3: the three service cards fan out from the nav's centre button and
/// settle on an arch over the blurred page. [progress] runs 0 (at the button) to 1
/// (settled); closing runs it back to 0.
class ServiceFanOverlay extends StatelessWidget {
  const ServiceFanOverlay({
    super.key,
    required this.progress,
    required this.onDismiss,
    required this.onNotarize,
    required this.onConsultation,
  });

  final Animation<double> progress;
  final VoidCallback onDismiss;
  final VoidCallback onNotarize;
  final VoidCallback onConsultation;

  static const Color cardFill = Color(0xFFE3EEFF);
  static const Color cardBorder = Color(0xFFBFD6FF);
  static const double cardWidth = 112;
  static const double cardHeight = 124;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints box) {
        final Size size = box.biggest;
        // The centre button sits at the horizontal middle, just above the nav.
        final Offset origin = Offset(
          size.width / 2 - cardWidth / 2,
          size.height - cardHeight + 8,
        );
        final double middleY = size.height * 0.40;
        final double sideInset = (size.width - 3 * cardWidth - 24) / 2;
        final List<_FanCard> cards = <_FanCard>[
          _FanCard(
            keyName: 'service-fan-notarize',
            label: l10n.serviceFanNotarize,
            icon: Icons.approval_outlined,
            target: Offset(sideInset.clamp(8.0, 40.0), middleY + 36),
            tilt: -0.14,
            delay: 0.0,
            onTap: onNotarize,
          ),
          _FanCard(
            keyName: 'service-fan-consultation',
            label: l10n.reqPurposeConsultation,
            icon: Icons.balance_outlined,
            target: Offset(size.width / 2 - cardWidth / 2, middleY),
            tilt: 0,
            delay: 0.08,
            onTap: onConsultation,
          ),
          _FanCard(
            keyName: 'service-fan-notarial-request',
            label: l10n.serviceFanNotarialRequest,
            icon: Icons.task_outlined,
            target: Offset(
              size.width - sideInset.clamp(8.0, 40.0) - cardWidth,
              middleY + 36,
            ),
            tilt: 0.14,
            delay: 0.16,
            disabled: true,
            caption: l10n.serviceFanComingSoon,
          ),
        ];
        return AnimatedBuilder(
          animation: progress,
          builder: (BuildContext context, Widget? _) {
            final double t = progress.value.clamp(0.0, 1.0);
            return Stack(
              children: <Widget>[
                Positioned.fill(
                  child: GestureDetector(
                    key: const Key('service-fan-scrim'),
                    behavior: HitTestBehavior.opaque,
                    onTap: onDismiss,
                    child: BackdropFilter(
                      filter: ImageFilter.blur(sigmaX: 8 * t, sigmaY: 8 * t),
                      child: ColoredBox(
                        color: Colors.black.withValues(alpha: 0.28 * t),
                      ),
                    ),
                  ),
                ),
                for (final _FanCard card in cards) _positioned(card, origin, t),
              ],
            );
          },
        );
      },
    );
  }

  Widget _positioned(_FanCard card, Offset origin, double t) {
    final double local = ((t - card.delay) / (1 - card.delay)).clamp(0.0, 1.0);
    final double eased = Curves.easeOutBack.transform(local);
    final Offset at = Offset.lerp(origin, card.target, eased)!;
    return Positioned(
      left: at.dx,
      top: at.dy,
      width: cardWidth,
      child: Opacity(
        opacity: local,
        child: Transform.rotate(
          angle: card.tilt * eased,
          child: Transform.scale(
            scale: 0.3 + 0.7 * eased,
            child: _FanCardView(card: card),
          ),
        ),
      ),
    );
  }
}

class _FanCard {
  const _FanCard({
    required this.keyName,
    required this.label,
    required this.icon,
    required this.target,
    required this.tilt,
    required this.delay,
    this.onTap,
    this.disabled = false,
    this.caption,
  });

  final String keyName;
  final String label;
  final IconData icon;
  final Offset target;
  final double tilt;
  final double delay;
  final VoidCallback? onTap;
  final bool disabled;
  final String? caption;
}

class _FanCardView extends StatelessWidget {
  const _FanCardView({required this.card});

  final _FanCard card;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color ink = card.disabled ? AppPalette.darkGray : AppPalette.navy;
    return Semantics(
      button: !card.disabled,
      enabled: !card.disabled,
      label: card.caption == null
          ? card.label
          : '${card.label}, ${card.caption}',
      excludeSemantics: true,
      child: Opacity(
        key: Key(card.keyName),
        opacity: card.disabled ? 0.45 : 1,
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            boxShadow: <BoxShadow>[
              BoxShadow(
                color: AppPalette.navy.withValues(alpha: 0.14),
                blurRadius: 18,
                offset: const Offset(0, 8),
              ),
            ],
          ),
          child: Material(
            color: ServiceFanOverlay.cardFill,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(20),
              side: const BorderSide(color: ServiceFanOverlay.cardBorder),
            ),
            child: InkWell(
              borderRadius: BorderRadius.circular(20),
              onTap: card.disabled ? null : card.onTap,
              child: SizedBox(
                height: ServiceFanOverlay.cardHeight,
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: <Widget>[
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: card.disabled
                            ? const Color(0xFFD5DAE1)
                            : const Color(0xFFC7DBFF),
                      ),
                      child: Icon(
                        card.icon,
                        size: 26,
                        color: card.disabled
                            ? const Color(0xFF6B7280)
                            : theme.colorScheme.primary,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(
                          card.label,
                          maxLines: 1,
                          softWrap: false,
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: ink,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                    if (card.caption != null)
                      Text(
                        card.caption!,
                        key: const Key('service-fan-coming-soon'),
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
        ),
      ),
    );
  }
}
