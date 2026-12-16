import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';

/// VD-29 mockup v4: three full-width service rows stack in the vertical middle of
/// the screen, over the blurred page. They animate out from the nav's centre button
/// into their stacked positions. [progress] runs 0 (at the button) to 1 (settled);
/// closing runs it back to 0.
class ServiceFanOverlay extends StatelessWidget {
  const ServiceFanOverlay({
    super.key,
    required this.progress,
    required this.onDismiss,
    required this.onNotarize,
    required this.onConsultation,
    this.onUploadForClient,
  });

  /// ENP fan (ENP spec §2): when set, the fan shows "Upload for client" and "Upload for
  /// yourself" instead of the client's three service rows. [onNotarize] is then the
  /// existing upload-for-yourself flow.
  final VoidCallback? onUploadForClient;

  final Animation<double> progress;
  final VoidCallback onDismiss;
  final VoidCallback onNotarize;
  final VoidCallback onConsultation;

  static const Color cardFill = Color(0xFFE3EEFF);
  static const Color cardBorder = Color(0xFFBFD6FF);
  static const double cardHeight = 56;
  static const double sideMargin = 24;
  static const double gap = 12;
  static const double radius = 16;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints box) {
        final Size size = box.biggest;
        final double rowWidth = size.width - 2 * sideMargin;
        // The centre button sits at the horizontal middle, just above the nav.
        final Offset origin = Offset(
          (size.width - rowWidth) / 2,
          size.height - cardHeight + 8,
        );
        const double step = cardHeight + gap;
        final bool enp = onUploadForClient != null;
        final double top =
            (size.height - ((enp ? 2 : 3) * cardHeight + (enp ? 1 : 2) * gap)) /
            2;
        final List<_FanCard> cards = enp
            ? <_FanCard>[
                _FanCard(
                  keyName: 'service-fan-upload-client',
                  label: l10n.enpFanUploadForClient,
                  icon: Icons.person_add_alt_1_outlined,
                  target: Offset(sideMargin, top),
                  origin: origin,
                  delay: 0.0,
                  onTap: onUploadForClient,
                ),
                _FanCard(
                  keyName: 'service-fan-notarize',
                  label: l10n.enpFanUploadForYourself,
                  icon: Icons.upload_file_outlined,
                  target: Offset(sideMargin, top + step),
                  origin: origin,
                  delay: 0.08,
                  onTap: onNotarize,
                ),
              ]
            : <_FanCard>[
                _FanCard(
                  keyName: 'service-fan-notarize',
                  label: l10n.serviceFanNotarize,
                  icon: Icons.approval_outlined,
                  target: Offset(sideMargin, top),
                  origin: origin,
                  delay: 0.0,
                  onTap: onNotarize,
                ),
                _FanCard(
                  keyName: 'service-fan-consultation',
                  label: l10n.reqPurposeConsultation,
                  icon: Icons.balance_outlined,
                  target: Offset(sideMargin, top + step),
                  origin: origin,
                  delay: 0.08,
                  onTap: onConsultation,
                ),
                _FanCard(
                  keyName: 'service-fan-notarial-request',
                  label: l10n.serviceFanNotarialRequest,
                  icon: Icons.task_outlined,
                  target: Offset(sideMargin, top + 2 * step),
                  origin: origin,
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
                for (final _FanCard card in cards)
                  _positioned(card, rowWidth, t),
              ],
            );
          },
        );
      },
    );
  }

  Widget _positioned(_FanCard card, double rowWidth, double t) {
    final double local = ((t - card.delay) / (1 - card.delay)).clamp(0.0, 1.0);
    final double eased = Curves.easeOutBack.transform(local);
    final Offset at = Offset.lerp(card.origin, card.target, eased)!;
    return Positioned(
      left: at.dx,
      top: at.dy,
      width: rowWidth,
      child: Opacity(
        opacity: local,
        child: Transform.scale(
          scale: 0.3 + 0.7 * eased,
          child: _FanCardView(card: card),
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
    required this.origin,
    required this.delay,
    this.onTap,
    this.disabled = false,
    this.caption,
  });

  final String keyName;
  final String label;
  final IconData icon;
  final Offset target;
  final Offset origin;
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
            borderRadius: BorderRadius.circular(ServiceFanOverlay.radius),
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
              borderRadius: BorderRadius.circular(ServiceFanOverlay.radius),
              side: const BorderSide(color: ServiceFanOverlay.cardBorder),
            ),
            child: InkWell(
              borderRadius: BorderRadius.circular(ServiceFanOverlay.radius),
              onTap: card.disabled ? null : card.onTap,
              child: SizedBox(
                height: ServiceFanOverlay.cardHeight,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                  child: Row(
                    children: <Widget>[
                      Container(
                        width: 36,
                        height: 36,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: card.disabled
                              ? const Color(0xFFD5DAE1)
                              : const Color(0xFFC7DBFF),
                        ),
                        child: Icon(
                          card.icon,
                          size: 20,
                          color: card.disabled
                              ? const Color(0xFF6B7280)
                              : theme.colorScheme.primary,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              card.label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.titleSmall?.copyWith(
                                color: ink,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            if (card.caption != null)
                              Text(
                                card.caption!,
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
                      if (!card.disabled)
                        Icon(
                          Icons.chevron_right,
                          key: Key('${card.keyName}-chevron'),
                          color: ink,
                        ),
                    ],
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
