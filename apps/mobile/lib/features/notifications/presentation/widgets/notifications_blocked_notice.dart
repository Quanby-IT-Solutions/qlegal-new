import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The phone is refusing this app's notifications, and the way back (NTF-4, FR-NOT-02).
///
/// **The user's setting, not ours**, so it is a different notice from "We can't send you
/// messages yet" (INT-08, the app cannot). On both platforms a refused OS prompt cannot be
/// asked again; the system settings screen is the only route back, and this is the one
/// place the app offers it. Shared by the notification centre and the preferences screen
/// so the two cannot word the same state differently.
class NotificationsBlockedNotice extends StatelessWidget {
  const NotificationsBlockedNotice({super.key, required this.onOpenSettings});

  final VoidCallback onOpenSettings;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return QGuidanceSlot(
      key: const Key('notifications-blocked-notice'),
      title: l10n.notBlockedTitle,
      message: l10n.notBlockedBody,
      action: QButton.primary(
        label: l10n.notOpenSystemSettings,
        onPressed: onOpenSettings,
        analyticsAction: 'notification_open_system_settings',
      ),
    );
  }
}
