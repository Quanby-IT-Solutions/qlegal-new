import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

@immutable
class VerifyEmailContentData {
  const VerifyEmailContentData({
    required this.email,
    required this.codeError,
    required this.isExpired,
    required this.isBusy,
    required this.resendWait,
  });

  final String email;
  final String? codeError;
  final bool isExpired;
  final bool isBusy;
  final Duration resendWait;
}

@immutable
class VerifyEmailActions {
  const VerifyEmailActions({
    required this.onBack,
    required this.onChangeEmail,
    required this.onOpenEmailApp,
    required this.onResend,
    required this.onSubmit,
  });

  final VoidCallback onBack;
  final VoidCallback onChangeEmail;
  final VoidCallback? onOpenEmailApp;
  final VoidCallback? onResend;
  final VoidCallback onSubmit;
}

class VerifyEmailContent extends StatelessWidget {
  const VerifyEmailContent({
    super.key,
    required this.data,
    required this.actions,
    required this.controller,
    required this.focusNode,
  });

  final VerifyEmailContentData data;
  final VerifyEmailActions actions;
  final TextEditingController controller;
  final FocusNode focusNode;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool canResend = actions.onResend != null;
    return Column(
      children: <Widget>[
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.sm,
            AppSpacing.md,
            AppSpacing.xl,
            0,
          ),
          child: RepaintBoundary(
            child: Row(
              key: const Key('verify-email-header'),
              children: <Widget>[
                QBackControl(label: l10n.commonBack, onPressed: actions.onBack),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: QStepProgressBar(
                    currentStep: 6,
                    totalSteps: 10,
                    stepLabel: l10n.onbStepVerifyEmail,
                    showStepLabel: false,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.xl),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
          child: Row(
            key: const Key('verify-email-recovery-actions'),
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              Flexible(
                child: QButton.tertiary(
                  label: canResend
                      ? l10n.onbVerifyResend
                      : l10n.onbVerifyResendIn(data.resendWait.inSeconds),
                  onPressed: actions.onResend,
                  disabledReason: canResend
                      ? null
                      : l10n.onbVerifyResendIn(data.resendWait.inSeconds),
                  analyticsAction: 'resend_verification_code',
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Flexible(
                child: QButton.tertiary(
                  label: l10n.onbVerifyChangeEmail,
                  onPressed: actions.onChangeEmail,
                  analyticsAction: 'change_email_from_verify',
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Expanded(
          child: QFormLayout(
            primaryAction: QButton.primary(
              key: const Key('verify-email-primary'),
              label: l10n.onbVerifySubmitCode,
              onPressed: data.isBusy ? null : actions.onSubmit,
              isLoading: data.isBusy,
              loadingLabel: l10n.shellLoadingLabel,
              disabledReason: data.isBusy ? l10n.shellLoadingBody : null,
              analyticsAction: 'submit_verification_code',
            ),
            secondaryAction: ColoredBox(
              color: theme.colorScheme.surface,
              child: QButton.secondary(
                key: const Key('verify-email-open-action'),
                label: l10n.onbVerifyOpenEmail,
                onPressed: actions.onOpenEmailApp,
                icon: Icons.open_in_new,
                disabledReason: actions.onOpenEmailApp == null
                    ? l10n.onbVerifyInstruction
                    : null,
                analyticsAction: 'open_email_app',
              ),
            ),
            children: <Widget>[
              Text(
                key: const Key('verify-email-title'),
                l10n.onbVerifyEmailTitle,
                style: theme.textTheme.headlineSmall,
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                l10n.onbVerifyNotReceived,
                style: theme.textTheme.bodySmall,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpacing.xs),
              Semantics(
                container: true,
                label: '${l10n.onbVerifySentTo} ${data.email}',
                excludeSemantics: true,
                child: Column(
                  children: <Widget>[
                    Text(
                      l10n.onbVerifySentTo,
                      style: theme.textTheme.bodyMedium,
                      textAlign: TextAlign.center,
                    ),
                    Text(
                      data.email,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: theme.colorScheme.primary,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              QTextField(
                label: l10n.onbVerifyCodeLabel,
                hintText: l10n.onbVerifyCodeHint,
                controller: controller,
                focusNode: focusNode,
                errorText: data.codeError,
                keyboardType: TextInputType.number,
                textCapitalization: TextCapitalization.none,
                autocorrect: false,
                autofillHints: const <String>[AutofillHints.oneTimeCode],
                textInputAction: TextInputAction.done,
                inputFormatters: <TextInputFormatter>[
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(VerificationCode.length),
                ],
                onSubmitted: (_) => actions.onSubmit(),
              ),
              const SizedBox(height: AppSpacing.xs),
              if (data.isExpired)
                _ExpiredCode(onSendNew: actions.onResend)
              else
                QCard(
                  key: const Key('verify-email-last-content'),
                  tone: QCardTone.tinted,
                  child: Text(
                    l10n.onbVerifySpamReminder,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurface,
                    ),
                  ),
                ),
              const SizedBox(height: AppSpacing.sm),
            ],
          ),
        ),
      ],
    );
  }
}

class _ExpiredCode extends StatelessWidget {
  const _ExpiredCode({required this.onSendNew});

  final VoidCallback? onSendNew;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Semantics(
      container: true,
      liveRegion: true,
      explicitChildNodes: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              l10n.onbVerifyExpiredTitle,
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.onbVerifyExpiredBody, style: theme.textTheme.bodyMedium),
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              label: l10n.onbVerifySendNewCode,
              onPressed: onSendNew,
              disabledReason: onSendNew == null ? l10n.shellLoadingBody : null,
              analyticsAction: 'send_new_code_after_expiry',
            ),
          ],
        ),
      ),
    );
  }
}
