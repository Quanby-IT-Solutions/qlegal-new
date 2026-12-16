import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The client top bar (client home redesign), shared by Home and Requests: the
/// notario.ph lockup on the left; the QR scanner and the notification bell on the right,
/// as round grey buttons. No avatar and no sidebar toggle.
class ClientTopBar extends StatelessWidget {
  const ClientTopBar({
    super.key,
    required this.onScanQr,
    required this.onOpenNotifications,
    required this.unread,
    this.title,
  });

  /// Shown in place of the notario.ph logo, as a page heading (the Requests page).
  /// Null keeps the logo (Home).
  final String? title;

  final QAction? onScanQr;
  final QAction? onOpenNotifications;

  /// Unread notifications; any draws the red dot on the bell.
  final int unread;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Row(
      key: const Key('home-header'),
      children: <Widget>[
        Expanded(
          child: Align(
            alignment: AlignmentDirectional.centerStart,
            child: title == null
                ? QBrandLockup(
                    key: const Key('home-logo'),
                    height: 36,
                    semantics: QImageSemantics.informative(l10n.appTitle),
                  )
                : Semantics(
                    header: true,
                    child: Text(
                      title!,
                      key: const Key('client-top-bar-title'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.headlineSmall
                          ?.copyWith(
                            color: AppPalette.navy,
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                  ),
          ),
        ),
        if (onScanQr != null)
          QSingleTap(
            action: onScanQr,
            builder: (BuildContext context, VoidCallback? activate) =>
                ClientRoundButton(
                  key: const Key('home-scan-action'),
                  tooltip: l10n.clientHomeScanQr,
                  icon: Icons.qr_code_scanner,
                  onPressed: activate,
                ),
          ),
        if (onOpenNotifications != null) ...<Widget>[
          const SizedBox(width: 10),
          QSingleTap(
            action: onOpenNotifications,
            builder: (BuildContext context, VoidCallback? activate) =>
                ClientRoundButton(
                  key: const Key('home-notifications'),
                  tooltip: unread > 0
                      ? '${l10n.navNotifications}, ${l10n.notUnread}'
                      : l10n.navNotifications,
                  icon: Icons.notifications_none,
                  onPressed: activate,
                  dot: unread > 0,
                ),
          ),
        ],
      ],
    );
  }
}

/// A round light-grey icon button: the top bar's scanner and bell, and the Requests
/// filter button. [dot] draws the red unread dot.
class ClientRoundButton extends StatelessWidget {
  const ClientRoundButton({
    super.key,
    required this.tooltip,
    required this.icon,
    required this.onPressed,
    this.dot = false,
    this.dotKey = const Key('home-notifications-dot'),
    this.badgeCount = 0,
    this.badgeKey,
  });

  final String tooltip;
  final IconData icon;
  final VoidCallback? onPressed;
  final bool dot;
  final Key dotKey;

  /// Shown in a small red circle with white text at the top right, instead of the dot.
  /// 0 shows nothing.
  final int badgeCount;
  final Key? badgeKey;

  @override
  Widget build(BuildContext context) => Stack(
    clipBehavior: Clip.none,
    children: <Widget>[
      Material(
        color: kClientHomeRoundButton,
        shape: const CircleBorder(),
        child: IconButton(
          tooltip: tooltip,
          onPressed: onPressed,
          icon: Icon(icon, color: AppPalette.navy),
        ),
      ),
      if (badgeCount > 0)
        Positioned(
          top: -2,
          right: -2,
          child: ClientCountBadge(key: badgeKey, count: badgeCount),
        )
      else if (dot)
        Positioned(
          top: 10,
          right: 11,
          child: Container(
            key: dotKey,
            width: AppSizing.unreadDot,
            height: AppSizing.unreadDot,
            decoration: BoxDecoration(
              color: AppPalette.accentRed,
              shape: BoxShape.circle,
              border: Border.all(color: kClientHomeRoundButton, width: 1.5),
            ),
          ),
        ),
    ],
  );
}

/// A small red circle with a white count: how many filters are active.
class ClientCountBadge extends StatelessWidget {
  const ClientCountBadge({super.key, required this.count});

  final int count;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minWidth: 18, minHeight: 18),
    padding: const EdgeInsets.symmetric(horizontal: 4),
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: AppPalette.accentRed,
      borderRadius: BorderRadius.circular(999),
      border: Border.all(color: AppPalette.white, width: 1.5),
    ),
    child: Text(
      count > 99 ? '99+' : count.toString(),
      textScaler: TextScaler.noScaling,
      style: Theme.of(context).textTheme.labelSmall?.copyWith(
        color: AppPalette.white,
        fontSize: 10,
        fontWeight: FontWeight.w700,
        height: 1,
      ),
    ),
  );
}
