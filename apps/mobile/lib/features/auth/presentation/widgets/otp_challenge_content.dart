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
    required this.resendLabel,
    required this.onSubmit,
    required this.onResend,
  });

  final String? email;
  final TextEditingController controller;
  final String? error;
  final bool isBusy;
  final String resendLabel;
  final VoidCallback onSubmit;
  final VoidCallback? onResend;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return QFormLayout(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xl,
        AppSpacing.xl,
        AppSpacing.xl,
        AppSpacing.xxl,
      ),
      primaryAction: QButton.primary(
        key: const Key('otp-primary'),
        label: l10n.commonContinue,
        onPressed: isBusy ? null : onSubmit,
        isLoading: isBusy,
        loadingLabel: l10n.mfaSubmitting,
        disabledReason: isBusy ? l10n.mfaSubmitting : null,
        analyticsAction: 'submit_mfa_code',
      ),
      children: <Widget>[
        Text(
          l10n.mfaTitle,
          key: const Key('otp-title'),
          style: theme.textTheme.headlineMedium,
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          email == null ? l10n.mfaSentToUnknown : l10n.mfaSentTo(email!),
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.xl),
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
        if (error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          _ErrorNotice(message: error!),
        ],
        const SizedBox(height: AppSpacing.md),
        _ResendControl(label: resendLabel, onPressed: onResend),
        const SizedBox(height: AppSpacing.xl),
        QGuidanceSlot(
          key: const Key('otp-last-content'),
          message: l10n.mfaReassurance,
          tone: QCardTone.tinted,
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

class _ErrorNotice extends StatelessWidget {
  const _ErrorNotice({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      liveRegion: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(Icons.error_outline, color: theme.colorScheme.error, size: 20),
          const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: Text(
              message,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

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
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      );
    }
    return Align(
      alignment: Alignment.centerLeft,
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
