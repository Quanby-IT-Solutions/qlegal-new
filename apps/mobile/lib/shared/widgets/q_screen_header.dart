import 'package:flutter/material.dart';

import 'package:mobile/core/navigation/nav_drawer.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_single_tap.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// The app header the reference sheets draw above every tabbed screen (`WN-257`).
///
/// **One header, built once.** It was written privately inside the documents list and the
/// notification centre needs the same one — lockup, unread bell, avatar, in that order and
/// at those sizes. A second copy is how two screens end up with headers that disagree by
/// four points, which is exactly what D-02 §2 calls a defect rather than a shortcut.
///
/// Every element is optional and absent when its callback is: a bell that opens the screen
/// you are already standing on is a control whose only outcome is nothing happening, and
/// this library does not draw those.
class QScreenHeader extends StatelessWidget {
  const QScreenHeader({
    super.key,
    this.onOpenNotifications,
    this.unread = 0,
    this.onOpenNotificationPreferences,
    this.onOpenProfile,
    this.initials,
    this.onOpenQchat,
    this.qchatUnread = 0,
  });

  /// Opens QChat. When set, the header is the ENP Home header: QChat and the bell are
  /// 48 dp round grey buttons (ENP spec §4.1), and QChat carries an unread count.
  final QAction? onOpenQchat;

  /// Unread QChat conversations, capped at "9+" on the badge.
  final int qchatUnread;

  /// Opens the notification centre. Null on the centre itself.
  ///
  /// A [QAction] like every other control here — see [onOpenProfile].
  final QAction? onOpenNotifications;

  /// How many notifications are unread. Drawn as a marker, never as a number.
  final int unread;

  /// Opens the notification preferences (NTF-14). Set on the notification centre, where
  /// the bell is not, so the two never share the header: someone looking at their
  /// notifications who wants fewer of them is one tap from the switches.
  final QAction? onOpenNotificationPreferences;

  /// Opens the account's settings.
  ///
  /// **A [QAction], and run through [QSingleTap].** This header is on Home, Documents, the
  /// notification centre, Help and the ENP tabs, and the avatar `push`es Settings — so
  /// three fast taps stacked three Settings screens, each needing its own Back. Measured,
  /// not supposed: `home_spam_guard_test` ran the action three times on three taps inside
  /// one frame before the guard was added.
  final QAction? onOpenProfile;

  /// The signed-in account's initials, or null to draw the generic figure.
  final String? initials;

  /// The initials to draw for [name], or null when there is nothing to draw.
  ///
  /// **Two letters at most, and never from an email.** "maria@example.ph" reduces to "M",
  /// which is a letter the user does not recognise as themselves; the same rule
  /// `UserProfile.greetingName` already applies to the greeting. A single-word name gives
  /// one initial rather than two arbitrary letters from it.
  static String? initialsFrom(String? name) {
    final List<String> words = (name ?? '')
        .trim()
        .split(RegExp(r'\s+'))
        .where((String w) => w.isNotEmpty && !w.contains('@'))
        .toList();
    if (words.isEmpty) return null;
    final String first = words.first.characters.first.toUpperCase();
    if (words.length == 1) return first;
    return '$first${words.last.characters.first.toUpperCase()}';
  }

  /// The avatar's diameter. At [AppSizing.minTouchTarget] it is its own tap target
  /// without needing to be padded into one.
  static const double _avatarSize = AppSizing.minTouchTarget;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final QNavDrawerScope? drawer = QNavDrawerScope.maybeOf(context);

    return Row(
      children: <Widget>[
        if (drawer != null)
          IconButton(
            key: const Key('screen-header-menu'),
            tooltip: l10n.navDrawerOpen,
            onPressed: drawer.open,
            icon: const Icon(Icons.view_sidebar_outlined),
          ),
        Expanded(
          child: Align(
            alignment: AlignmentDirectional.centerStart,
            // DES-11: the lockup names the product, so it is not decorative. The name
            // comes from `appTitle`, as every other lockup's does, so the white-label
            // announces its own brand rather than the parent product's.
            child: QBrandLockup(
              height: AppSizing.brandLockupHeight,
              semantics: QImageSemantics.informative(l10n.appTitle),
            ),
          ),
        ),
        if (onOpenQchat != null)
          QSingleTap(
            action: onOpenQchat,
            builder: (BuildContext context, VoidCallback? activate) =>
                Semantics(
                  container: true,
                  button: true,
                  excludeSemantics: true,
                  label: qchatUnread > 0
                      ? l10n.enpHeaderQchatUnread(qchatUnread)
                      : l10n.enpHeaderQchat,
                  child: Badge(
                    key: const Key('screen-header-qchat-badge'),
                    isLabelVisible: qchatUnread > 0,
                    label: Text(
                      qchatUnread > 9 ? '9+' : '$qchatUnread',
                      textScaler: TextScaler.noScaling,
                    ),
                    child: Material(
                      key: const Key('screen-header-qchat'),
                      color: theme.colorScheme.surfaceContainer,
                      shape: const CircleBorder(),
                      child: IconButton(
                        onPressed: activate,
                        tooltip: l10n.enpHeaderQchat,
                        icon: const Icon(Icons.chat_bubble_outline),
                      ),
                    ),
                  ),
                ),
          ),
        if (onOpenQchat != null && onOpenNotifications != null)
          const SizedBox(width: AppSpacing.xs),
        if (onOpenNotifications != null)
          QTapTarget(
            child: QSingleTap(
              action: onOpenNotifications,
              builder: (BuildContext context, VoidCallback? activate) => IconButton(
                style: onOpenQchat == null
                    ? null
                    : IconButton.styleFrom(
                        backgroundColor: theme.colorScheme.surfaceContainer,
                      ),
                onPressed: activate,
                tooltip: l10n.navNotifications,
                icon: Stack(
                  clipBehavior: Clip.none,
                  children: <Widget>[
                    const Icon(Icons.notifications_outlined),
                    if (unread > 0)
                      PositionedDirectional(
                        top: -AppSpacing.xxs,
                        end: -AppSpacing.xxs,
                        // **A marker, not a count.** The exact number lives in the
                        // notification centre; here it would be a two-digit label inside a
                        // ten-point dot. It is announced rather than drawn, so a
                        // screen-reader user is told there is something unread (SF-07,
                        // SF-30) — the dot alone would tell them nothing.
                        child: Semantics(
                          label: l10n.notUnread,
                          child: Container(
                            height: AppSizing.unreadDot,
                            width: AppSizing.unreadDot,
                            decoration: BoxDecoration(
                              color: theme.colorScheme.error,
                              shape: BoxShape.circle,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        if (onOpenNotificationPreferences != null)
          QTapTarget(
            child: QSingleTap(
              action: onOpenNotificationPreferences,
              builder: (BuildContext context, VoidCallback? activate) =>
                  IconButton(
                    key: const Key('screen-header-notification-preferences'),
                    onPressed: activate,
                    tooltip: l10n.notOpenPreferences,
                    icon: const Icon(Icons.settings_outlined),
                  ),
            ),
          ),
        if (onOpenProfile != null) ...<Widget>[
          const SizedBox(width: AppSpacing.xxs),
          QTapTarget(
            child: Semantics(
              // A container, so inside a `ListView` (Appointments) the avatar stays its own
              // node. Without it the list folds the whole header row into ONE node,
              // "NotarioPH, Your profile", and a screen reader cannot reach the button.
              container: true,
              button: true,
              label: l10n.docListOpenProfile,
              excludeSemantics: true,
              // Its own ink surface, so the ripple does not depend on a Scaffold above
              // the header: Home's dashboard is built without one in its tests.
              child: Material(
                type: MaterialType.transparency,
                shape: const CircleBorder(),
                child: QSingleTap(
                  action: onOpenProfile,
                  builder: (BuildContext context, VoidCallback? activate) => InkWell(
                    onTap: activate,
                    customBorder: const CircleBorder(),
                    child: Container(
                      height: _avatarSize,
                      width: _avatarSize,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: theme.colorScheme.primaryContainer,
                        shape: BoxShape.circle,
                      ),
                      child: initials == null
                          ? Icon(
                              Icons.person_outline,
                              color: theme.colorScheme.primary,
                            )
                          // The circle is a fixed size and the letters scale with the
                          // OS text setting, so at 310% "MI" wrapped and showed only "M".
                          // Shrink to fit rather than grow the circle into the title.
                          : Padding(
                              padding: const EdgeInsets.all(AppSpacing.xxs),
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Text(
                                  initials!,
                                  maxLines: 1,
                                  style: theme.textTheme.labelMedium?.copyWith(
                                    color: theme.colorScheme.primary,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}
