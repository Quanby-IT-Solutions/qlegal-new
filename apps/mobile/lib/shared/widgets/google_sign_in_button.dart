import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// Google's own "Sign in with Google" button, used as Google supplies it.
///
/// **Not our button with their logo in it.** That was the first attempt, and Google's
/// branding guidelines rule it out twice over: using "the Google icon or logo by itself
/// without the button boundary and without text" is listed among the things not to do, and
/// a custom button must be set in Google Sans Medium on a white, light, dark or neutral
/// background — neither of which our design system's secondary button is. The supplied
/// asset is pre-approved and settles all of it.
///
/// **The trade is our label for their compliance.** The wording is baked into the artwork,
/// so this control no longer reads from the LOC-1 catalogue. Google's guidelines permit
/// localising the text, but the pack they ship is English-only; when a localised pack
/// exists, it drops in here and nowhere else.
///
/// @see https://developers.google.com/identity/branding-guidelines
class GoogleSignInButton extends StatelessWidget {
  const GoogleSignInButton({
    super.key,
    required this.onPressed,
    required this.semanticLabel,
    this.isLoading = false,
    this.loadingLabel,
  });

  /// Null disables the control. Unlike `QButton` there is no disabled-reason contract to
  /// satisfy — this is an image, not a library control — but callers should still prefer
  /// [isLoading] so the state is announced rather than merely greyed.
  final VoidCallback? onPressed;

  /// What a screen reader announces. The artwork carries its own text, which assistive
  /// technology cannot read, so the label is supplied rather than inferred (SF-30).
  final String semanticLabel;

  final bool isLoading;

  /// Announced in place of [semanticLabel] while [isLoading].
  ///
  /// **A busy control has to say so** (SF-30). `QButton` enforces this with an assertion;
  /// this one cannot, because it is an image rather than a library control — so the
  /// obligation is met here instead of being lost with the component swap. Dimming alone
  /// tells a screen-reader user nothing.
  final String? loadingLabel;

  /// The supplied art is 180 x 40. Height drives the layout and the width follows, because
  /// Google's guidelines allow scaling only with the aspect ratio preserved.
  static const double _assetAspect = 180 / 40;

  @override
  Widget build(BuildContext context) {
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final bool enabled = onPressed != null && !isLoading;

    // Google ships a light and a dark button and says to pick by mode. Nothing here
    // recolours, crops or pads the artwork — every one of those is prohibited.
    final Widget button = Image.asset(
      dark ? BrandAssets.googleSignInDark : BrandAssets.googleSignInLight,
      height: AppSizing.controlHeight,
      // Contained so the ratio holds at any height, on any density.
      fit: BoxFit.contain,
      excludeFromSemantics: true,
    );

    return Semantics(
      button: true,
      enabled: enabled,
      label: isLoading ? loadingLabel ?? semanticLabel : semanticLabel,
      excludeSemantics: true,
      child: QTapTarget(
        child: Opacity(
          // Dimmed rather than recoloured while busy: the artwork itself is untouched, and
          // an inert control that looks live is the tap that appears to do nothing.
          opacity: enabled ? 1 : 0.5,
          child: SizedBox(
            height: AppSizing.controlHeight,
            width: AppSizing.controlHeight * _assetAspect,
            child: Material(
              type: MaterialType.transparency,
              child: InkWell(
                onTap: enabled
                    ? () {
                        // Reported the same way `QButton` reports its own taps, so this
                        // control appears in the OBS-1 funnel beside the others rather
                        // than as a gap where a sign-in used to be.
                        final AnalyticsStepContext? step =
                            AnalyticsScope.stepOf(context);
                        AnalyticsScope.serviceOf(context).log(
                          AnalyticsEvent.actionTapped,
                          parameters: <AnalyticsParam, AnalyticsValue>{
                            ...?step?.parameters,
                            AnalyticsParam.role: const AnalyticsValue.token(
                              'secondary',
                            ),
                            AnalyticsParam.action: const AnalyticsValue.token(
                              'sign_in_google',
                            ),
                          },
                        );
                        onPressed!();
                      }
                    : null,
                borderRadius: AppRadius.pillAll,
                child: Center(child: button),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
