import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The plain-language explanation SEC-10 requires *before* the OS prompt (ONB-7 AC 3).
///
/// **A separate screen, not a paragraph on screen 7.** The OS dialog appears the instant
/// the request is made, so the explanation has to be the thing the user was just reading —
/// not something they scrolled past two screens ago. This screen exists so that the
/// system prompt is expected rather than startling, which is the difference between a
/// considered "Allow" and a reflexive "Don't Allow".
///
/// A denied camera permission on iOS cannot be re-requested, so the tap that raises this
/// dialog is effectively one-shot. That is why it gets its own screen.
class CameraPrePermissionScreen extends StatelessWidget {
  const CameraPrePermissionScreen({
    super.key,
    required this.onRequest,
    required this.onBack,
  });

  final VoidCallback onRequest;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'camera_pre_permission',
      index: 7,
      count: 10,
      child: Scaffold(
        body: Column(
          children: <Widget>[
            Expanded(
              // Seals under every onboarding step, camera screens included (`NPH-UI-5`):
              // without the band the help pill floated alone over an empty corner.
              child: SafeArea(
                bottom: false,
                child: Column(
                  children: <Widget>[
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Padding(
                        // The page gutter, where every other Back starts (MQA-13).
                        padding: const EdgeInsetsDirectional.only(
                          start: AppLayout.pageGutter,
                        ),
                        child: QBackControl(
                          label: l10n.commonBack,
                          onPressed: onBack,
                        ),
                      ),
                    ),
                    Expanded(
                      child: QFormLayout(
                        primaryAction: QButton.primary(
                          label: l10n.onbCameraPrePermissionAction,
                          onPressed: onRequest,
                          icon: Icons.photo_camera_outlined,
                          analyticsAction: 'request_camera_permission',
                        ),
                        children: <Widget>[
                          Text(
                            l10n.onbCameraPrePermissionTitle,
                            style: theme.textTheme.headlineSmall,
                          ),
                          const SizedBox(height: AppSpacing.md),
                          Text(
                            l10n.onbCameraPrePermissionBody,
                            style: theme.textTheme.bodyMedium,
                          ),
                          const SizedBox(height: AppSpacing.lg),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const QTrustFooter(),
          ],
        ),
      ),
    );
  }
}

/// The denial recovery (ONB-7 AC 4, SF-26).
///
/// **Two forward paths, and the second is a person.** Settings is the obvious one and it
/// is not always enough: a managed device can restrict the camera outright, and a user who
/// cannot grant the permission needs someone who can arrange an alternative rather than a
/// button that takes them to a screen where nothing is togglable.
///
/// The human path is FND-4's affordance, already on this route and every other. Drawing a
/// second one here would breach the rule that keeps it reliable — so the copy names it and
/// the audit stays clean.
class CameraDeniedScreen extends StatelessWidget {
  const CameraDeniedScreen({
    super.key,
    required this.onOpenSettings,
    required this.onBack,
  });

  final Future<void> Function() onOpenSettings;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'camera_denied',
      index: 7,
      count: 10,
      child: Scaffold(
        body: Column(
          children: <Widget>[
            Expanded(
              // Seals under every onboarding step, camera screens included (`NPH-UI-5`):
              // without the band the help pill floated alone over an empty corner.
              child: SafeArea(
                bottom: false,
                child: Column(
                  children: <Widget>[
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Padding(
                        // The page gutter, where every other Back starts (MQA-13).
                        padding: const EdgeInsetsDirectional.only(
                          start: AppLayout.pageGutter,
                        ),
                        child: QBackControl(
                          label: l10n.commonBack,
                          onPressed: onBack,
                        ),
                      ),
                    ),
                    Expanded(
                      child: QFormLayout(
                        primaryAction: QButton.primary(
                          label: l10n.onbCameraOpenSettings,
                          onPressed: () => onOpenSettings(),
                          icon: Icons.settings_outlined,
                          analyticsAction: 'open_settings_after_camera_denial',
                        ),
                        children: <Widget>[
                          Semantics(
                            container: true,
                            liveRegion: true,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: <Widget>[
                                Text(
                                  l10n.onbCameraDeniedTitle,
                                  style: theme.textTheme.headlineSmall,
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Text(
                                  l10n.onbCameraDeniedBody,
                                  style: theme.textTheme.bodyMedium,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: AppSpacing.lg),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const QTrustFooter(),
          ],
        ),
      ),
    );
  }
}
