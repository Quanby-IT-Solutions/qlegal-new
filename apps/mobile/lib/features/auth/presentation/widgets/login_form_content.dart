import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/auth/presentation/widgets/login_problem.dart';
import 'package:mobile/shared/widgets/widgets.dart';

@immutable
class LoginFields {
  const LoginFields({
    required this.emailController,
    required this.passwordController,
    required this.emailFocus,
    required this.passwordFocus,
  });

  final TextEditingController emailController;
  final TextEditingController passwordController;
  final FocusNode emailFocus;
  final FocusNode passwordFocus;
}

@immutable
class LoginFormState {
  const LoginFormState({
    required this.isBusy,
    required this.isGoogleBusy,
    required this.obscurePassword,
    required this.failureTitle,
    required this.failureBody,
  });

  final bool isBusy;
  final bool isGoogleBusy;
  final bool obscurePassword;
  final String? failureTitle;
  final String? failureBody;
}

@immutable
class LoginFormActions {
  const LoginFormActions({
    required this.onSubmit,
    required this.onGoogle,
    required this.onTogglePassword,
    required this.onRecovery,
    required this.onCreateAccount,
  });

  final VoidCallback onSubmit;
  final VoidCallback onGoogle;
  final VoidCallback onTogglePassword;
  final VoidCallback onRecovery;
  final VoidCallback onCreateAccount;
}

class LoginFormContent extends StatelessWidget {
  const LoginFormContent({
    super.key,
    required this.formKey,
    required this.fields,
    required this.state,
    required this.actions,
  });

  final GlobalKey<FormState> formKey;
  final LoginFields fields;
  final LoginFormState state;
  final LoginFormActions actions;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return QFormLayout(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xl,
        AppSpacing.xxs,
        AppSpacing.xl,
        AppSpacing.xl,
      ),
      primaryAction: QButton.primary(
        key: const Key('login-primary'),
        label: l10n.signInAction,
        onPressed: state.isBusy ? null : actions.onSubmit,
        isLoading: state.isBusy,
        loadingLabel: l10n.shellLoadingLabel,
        disabledReason: state.isBusy ? l10n.shellLoadingBody : null,
        analyticsAction: 'sign_in',
      ),
      children: <Widget>[
        QBrandLockup(
          height: AppSizing.iconMd,
          semantics: QImageSemantics.informative(l10n.appTitle),
        ),
        Text(
          l10n.signInTitle,
          key: const Key('login-title'),
          style: theme.textTheme.headlineLarge,
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          l10n.signInSubtitle,
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        Form(
          key: formKey,
          child: Column(
            children: <Widget>[
              QTextField(
                key: const Key('login-email-field'),
                controller: fields.emailController,
                focusNode: fields.emailFocus,
                semanticsIdentifier: 'login-email-input',
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                autofillHints: const <String>[AutofillHints.email],
                label: l10n.onbEmailLabel,
                prefixIcon: const Icon(Icons.email_outlined),
                validator: (String? value) {
                  if (value == null || value.trim().isEmpty) {
                    return l10n.onbEmailErrorEmpty;
                  }
                  return value.contains('@')
                      ? null
                      : l10n.onbEmailErrorIncomplete;
                },
                onFieldSubmitted: (_) => fields.passwordFocus.requestFocus(),
              ),
              const SizedBox(height: AppSpacing.xs),
              QTextField(
                key: const Key('login-password-field'),
                controller: fields.passwordController,
                focusNode: fields.passwordFocus,
                semanticsIdentifier: 'login-password-input',
                obscureText: state.obscurePassword,
                textInputAction: TextInputAction.done,
                autofillHints: const <String>[AutofillHints.password],
                label: l10n.signInPasswordLabel,
                prefixIcon: const Icon(Icons.lock_outlined),
                suffixIcon: IconButton(
                  tooltip: state.obscurePassword
                      ? l10n.onbPasswordShow
                      : l10n.onbPasswordHide,
                  icon: Icon(
                    state.obscurePassword
                        ? Icons.visibility_off
                        : Icons.visibility,
                  ),
                  onPressed: actions.onTogglePassword,
                ),
                validator: (String? value) {
                  if (value == null || value.isEmpty) {
                    return l10n.signInPasswordRequired;
                  }
                  return value.length < 8 ? l10n.signInPasswordTooShort : null;
                },
                onFieldSubmitted: (_) => actions.onSubmit(),
              ),
            ],
          ),
        ),
        if (state.failureTitle != null && state.failureBody != null) ...[
          const SizedBox(height: AppSpacing.md),
          LoginProblem(title: state.failureTitle!, body: state.failureBody!),
        ],
        if (AppConfig.isGoogleSignInConfigured) ...<Widget>[
          const SizedBox(height: AppSpacing.lg),
          _OrDivider(label: l10n.signInOrDivider),
          const SizedBox(height: AppSpacing.md),
          Center(
            child: GoogleSignInButton(
              onPressed: state.isGoogleBusy ? null : actions.onGoogle,
              isLoading: state.isGoogleBusy,
              semanticLabel: l10n.signInWithGoogle,
              loadingLabel: l10n.shellLoadingLabel,
            ),
          ),
        ],
        const SizedBox(height: AppSpacing.xxs),
        Center(
          child: QButton.tertiary(
            label: l10n.recoveryEntry,
            onPressed: actions.onRecovery,
            analyticsAction: 'open_account_recovery',
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          key: const Key('login-last-content'),
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: <Widget>[
            Text(
              l10n.signInNoAccountPrompt,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            QButton.tertiary(
              onPressed: actions.onCreateAccount,
              label: l10n.signInCreateAccountAction,
              analyticsAction: 'sign_up_from_sign_in',
            ),
          ],
        ),
      ],
    );
  }
}

class _OrDivider extends StatelessWidget {
  const _OrDivider({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return ExcludeSemantics(
      child: Row(
        children: <Widget>[
          Expanded(child: Divider(color: theme.colorScheme.outlineVariant)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
            child: Text(label, style: theme.textTheme.bodyMedium),
          ),
          Expanded(child: Divider(color: theme.colorScheme.outlineVariant)),
        ],
      ),
    );
  }
}
