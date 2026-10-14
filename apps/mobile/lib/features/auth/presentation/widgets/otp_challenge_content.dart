import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class OtpChallengeContent extends StatelessWidget {
  const OtpChallengeContent({
    super.key,
    required this.email,
    required this.controller,
    required this.error,
    required this.isBusy,
    required this.expiryLabel,
    required this.resendLabel,
    required this.onSubmit,
    required this.onResend,
    this.onTryAnotherMethod,
  });

  final String? email;
  final TextEditingController controller;
  final String? error;
  final bool isBusy;

  /// How long the code is good for, or that it has expired. Its own line, because the
  /// code's life and the resend cooldown are different clocks.
  final String expiryLabel;

  /// Either the wait for a new code or the offer of one — see [onResend].
  final String resendLabel;

  final VoidCallback onSubmit;

  /// Sends a new code. Null during the resend cooldown, which is when [resendLabel] is the
  /// wait rather than the offer.
  final VoidCallback? onResend;

  /// The reference's second action.
  ///
  /// **Null on every build that ships today, and drawn only when it is not.** There is one
  /// factor — the emailed code — so "try another method" would lead to the method the user
  /// is already on. The parameter exists so the control appears the moment a second factor
  /// does, rather than being drawn now and going nowhere.
  final VoidCallback? onTryAnotherMethod;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return QFormLayout(
      padding: const EdgeInsets.fromLTRB(
        AppLayout.pageGutter,
        AppSpacing.xs,
        AppLayout.pageGutter,
        AppSpacing.md,
      ),
      primaryAction: QButton.primary(
        key: const Key('otp-primary'),
        label: l10n.mfaVerifyAction,
        onPressed: isBusy ? null : onSubmit,
        isLoading: isBusy,
        icon: Icons.arrow_forward,
        iconAlignment: IconAlignment.end,
        loadingLabel: l10n.mfaSubmitting,
        disabledReason: isBusy ? l10n.mfaSubmitting : null,
        analyticsAction: 'submit_mfa_code',
      ),
      secondaryAction: onTryAnotherMethod == null
          ? null
          : QButton.secondary(
              key: const Key('otp-another-method'),
              label: l10n.mfaTryAnotherMethod,
              onPressed: onTryAnotherMethod,
              fullWidth: true,
              analyticsAction: 'mfa_try_another_method',
            ),
      children: <Widget>[
        Text(
          l10n.authEyebrow,
          textAlign: TextAlign.center,
          style: theme.textTheme.labelLarge?.copyWith(
            color: theme.colorScheme.primary,
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          l10n.mfaTitle,
          key: const Key('otp-title'),
          style: theme.textTheme.headlineLarge,
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          // **The address, not "your authenticator app".** The reference names an
          // authenticator; this app's only factor is a code emailed by
          // `email-mfa.service.ts`, and telling someone to open an app they were never
          // asked to install sends them looking for a code that is sitting in their inbox.
          email == null ? l10n.mfaSentToUnknown : l10n.mfaSentTo(email!),
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Center(
          child: QOtpField(
            key: const Key('otp-code-field'),
            controller: controller,
            label: l10n.mfaCodeFieldLabel,
            hasError: error != null,
            enabled: !isBusy,
            autofocus: false,
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        _ExpiryLine(label: expiryLabel),
        const SizedBox(height: AppSpacing.xs),
        _ResendControl(label: resendLabel, onPressed: onResend),
        if (error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          _ErrorNotice(title: l10n.mfaErrorWrongCodeTitle, message: error!),
        ],
        const SizedBox(height: AppSpacing.md),
        QJourneyRow(
          key: const Key('otp-last-content'),
          icon: QIcons.lock,
          title: l10n.mfaProtectedTitle,
          detail: l10n.mfaProtectedDetail,
        ),
      ],
    );
  }
}

class OtpUnavailableContent extends StatelessWidget {
  const OtpUnavailableContent({super.key, required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final TextTheme textTheme = Theme.of(context).textTheme;
    return QFormLayout(
      primaryAction: QButton.primary(
        label: l10n.commonBack,
        onPressed: onBack,
        analyticsAction: 'leave_mfa_unavailable',
      ),
      children: <Widget>[
        Text(l10n.mfaUnavailableTitle, style: textTheme.headlineMedium),
        const SizedBox(height: AppSpacing.sm),
        Text(l10n.mfaUnavailableBody, style: textTheme.bodyLarge),
      ],
    );
  }
}

/// The refusal, as the reference draws it: a tinted card with the claim and what to do.
///
/// **No dismiss control, though the reference draws one.** The message clears the moment
/// the code is edited, which is the only action that can make it untrue — a × would hide a
/// statement that still applies and leave the user to rediscover it by pressing Verify.
class _ErrorNotice extends StatelessWidget {
  const _ErrorNotice({required this.title, required this.message});

  final String title;
  final String message;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      container: true,
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.sm),
        decoration: BoxDecoration(
          color: theme.colorScheme.errorContainer,
          borderRadius: AppRadius.cardAll,
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            // SF-06/SF-07: the mark carries the state as well as the colour, so the
            // refusal survives a greyscale render.
            Icon(
              Icons.error_outline,
              color: theme.colorScheme.error,
              size: AppSizing.iconMd,
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: theme.colorScheme.error,
                    ),
                  ),
                  Text(
                    message,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onErrorContainer,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// How long the code is good for, as the reference draws it: "Code expires in 4:59" beside
/// a clock. Counts to `expiresAt`, which is not the resend time (5 min against 60 s).
class _ExpiryLine extends StatelessWidget {
  const _ExpiryLine({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      liveRegion: true,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: <Widget>[
          Icon(
            Icons.schedule,
            size: AppSizing.iconSm,
            color: theme.colorScheme.primary,
          ),
          const SizedBox(width: AppSpacing.xs),
          Flexible(
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The wait for a new code, and the offer of one once the cooldown is over.
///
/// A code that has expired with no way to get another is a dead end (SF-26), so the slot
/// becomes the resend action at `resendAvailableAt`, which the server now sets 60 seconds
/// out while the code lives five minutes.
class _ResendControl extends StatelessWidget {
  const _ResendControl({required this.label, this.onPressed});

  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    if (onPressed == null) {
      return Semantics(
        liveRegion: true,
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      );
    }
    return Center(
      child: QTapTarget(
        child: TextButton(
          onPressed: onPressed,
          child: Text(
            label,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.primary,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ),
    );
  }
}
