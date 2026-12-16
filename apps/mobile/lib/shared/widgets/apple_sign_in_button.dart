import 'package:flutter/material.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// Apple's "Sign in with Apple" button, drawn by the SDK in Apple's Human Interface
/// Guidelines style (black on light, white on dark, Apple logo, system proportions).
///
/// **Not our button with their logo in it**, for the same reason as `GoogleSignInButton`:
/// the guidelines govern the artwork. It is sized to match the Google control beside it,
/// as App Store Guideline 4.8 expects an equivalent option.
class AppleSignInButton extends StatelessWidget {
  const AppleSignInButton({
    super.key,
    required this.onPressed,
    required this.label,
    this.isLoading = false,
    this.loadingLabel,
  });

  /// Null disables the control.
  final VoidCallback? onPressed;

  /// The visible and announced wording — "Sign in with Apple".
  final String label;

  final bool isLoading;

  /// Announced in place of [label] while [isLoading] (SF-30).
  final String? loadingLabel;

  @override
  Widget build(BuildContext context) {
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    final bool enabled = onPressed != null && !isLoading;

    return Semantics(
      button: true,
      enabled: enabled,
      label: isLoading ? loadingLabel ?? label : label,
      excludeSemantics: true,
      child: QTapTarget(
        child: Opacity(
          opacity: enabled ? 1 : 0.5,
          child: SizedBox(
            width: AppSizing.controlHeight * 4.5,
            child: SignInWithAppleButton(
              text: label,
              height: AppSizing.controlHeight,
              style: dark
                  ? SignInWithAppleButtonStyle.white
                  : SignInWithAppleButtonStyle.black,
              onPressed: enabled
                  ? () {
                      final AnalyticsStepContext? step = AnalyticsScope.stepOf(
                        context,
                      );
                      AnalyticsScope.serviceOf(context).log(
                        AnalyticsEvent.actionTapped,
                        parameters: <AnalyticsParam, AnalyticsValue>{
                          ...?step?.parameters,
                          AnalyticsParam.role: const AnalyticsValue.token(
                            'secondary',
                          ),
                          AnalyticsParam.action: const AnalyticsValue.token(
                            'sign_in_apple',
                          ),
                        },
                      );
                      onPressed!();
                    }
                  : null,
            ),
          ),
        ),
      ),
    );
  }
}
