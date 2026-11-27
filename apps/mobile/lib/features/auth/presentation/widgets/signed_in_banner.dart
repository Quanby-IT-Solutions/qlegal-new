import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_icon.dart';

/// How long the sign-in confirmation stays before it closes itself.
const Duration signedInBannerDuration = Duration(seconds: 3);

/// The banner on screen now, so a second sign-in replaces it rather than stacking.
VoidCallback? _closeCurrent;

/// Confirms a successful sign-in with a banner lying over the top of the next screen.
///
/// **Over the header, never pushing the page** (`NPH-UI-2`). The confirmation began as a
/// floating snackbar that covered the Home content, then as a `MaterialBanner`, which
/// pushed Home down by its own height plus a second top inset and let it jump back up
/// when it closed. A page that moves by itself is what an older user trusts least. This
/// is an entry in the root overlay instead: it lies over the header row (the logo and
/// the settings button) for [signedInBannerDuration], can be closed sooner, and the
/// content under it never moves. The root overlay outlives the sign-in route, so the
/// banner survives the navigation to Home.
void showSignedInBanner(BuildContext context) {
  _closeCurrent?.call();

  final OverlayState overlay = Overlay.of(context, rootOverlay: true);
  late final OverlayEntry entry;
  bool removed = false;
  void close() {
    if (removed) return;
    removed = true;
    entry.remove();
    if (_closeCurrent == close) _closeCurrent = null;
  }

  entry = OverlayEntry(builder: (_) => _SignedInBanner(onClose: close));
  overlay.insert(entry);
  _closeCurrent = close;
  Future<void>.delayed(signedInBannerDuration, close);
}

class _SignedInBanner extends StatelessWidget {
  const _SignedInBanner({required this.onClose});

  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = theme.extension<QSemanticColors>()!;

    return Positioned(
      top: 0,
      left: 0,
      right: 0,
      child: SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppLayout.pageGutter,
            vertical: AppSpacing.xs,
          ),
          child: Material(
            key: const Key('signed-in-banner'),
            color: semantic.successContainer,
            elevation: 2,
            borderRadius: AppRadius.cardAll,
            child: Padding(
              padding: const EdgeInsetsDirectional.only(
                start: AppSpacing.md,
                end: AppSpacing.xxs,
              ),
              child: Row(
                children: <Widget>[
                  QIcon(QIcons.success, color: semantic.success),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    // A live region, so a screen reader announces the confirmation.
                    child: Semantics(
                      liveRegion: true,
                      child: Text(
                        context.l10n.signInSuccessTitle,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: semantic.success,
                        ),
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: MaterialLocalizations.of(
                      context,
                    ).closeButtonTooltip,
                    onPressed: onClose,
                    icon: QIcon(QIcons.close, color: semantic.success),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
