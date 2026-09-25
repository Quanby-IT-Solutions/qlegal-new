import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_icon.dart';

/// How long the sign-in confirmation stays before it closes itself.
const Duration signedInBannerDuration = Duration(seconds: 3);

/// Confirms a successful sign-in with a banner along the top of the next screen.
///
/// **Top, brief, dismissible** (`NPH-UI-2`). The confirmation used to be a floating
/// snackbar, which landed over the Home content the user had just signed in to read. A
/// `MaterialBanner` sits above the body and pushes it down rather than covering it,
/// closes itself after [signedInBannerDuration], and can be closed sooner. It is shown
/// through the root messenger, so it survives the navigation to Home.
void showSignedInBanner(BuildContext context) {
  final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
  final ThemeData theme = Theme.of(context);
  final QSemanticColors semantic = theme.extension<QSemanticColors>()!;
  final String closeLabel = MaterialLocalizations.of(
    context,
  ).closeButtonTooltip;

  messenger
    ..hideCurrentSnackBar()
    ..hideCurrentMaterialBanner();

  final ScaffoldFeatureController<MaterialBanner, MaterialBannerClosedReason>
  banner = messenger.showMaterialBanner(
    MaterialBanner(
      key: const Key('signed-in-banner'),
      backgroundColor: semantic.successContainer,
      dividerColor: Colors.transparent,
      padding: const EdgeInsetsDirectional.only(
        start: AppSpacing.md,
        top: AppSpacing.xs,
        end: AppSpacing.xs,
      ),
      leading: QIcon(QIcons.success, color: semantic.success),
      // A live region, so a screen reader announces the confirmation as the snackbar did.
      content: Semantics(
        liveRegion: true,
        child: Text(
          context.l10n.signInSuccessTitle,
          style: theme.textTheme.titleMedium?.copyWith(color: semantic.success),
        ),
      ),
      actions: <Widget>[
        IconButton(
          tooltip: closeLabel,
          onPressed: messenger.hideCurrentMaterialBanner,
          icon: QIcon(QIcons.close, color: semantic.success),
        ),
      ],
    ),
  );

  // Close only this banner, and only if it is still up: a banner shown after it, or one
  // the user already closed, is not this timer's to remove.
  bool open = true;
  banner.closed.then((_) => open = false);
  Future<void>.delayed(signedInBannerDuration, () {
    if (open) banner.close();
  });
}
