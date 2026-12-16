import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/auth/presentation/widgets/login_problem.dart';
import 'package:mobile/features/onboarding/domain/password_policy.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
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
    this.isAppleBusy = false,
  });

  final bool isBusy;
  final bool isGoogleBusy;
  final bool isAppleBusy;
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
    this.onApple,
  });

  final VoidCallback onSubmit;
  final VoidCallback onGoogle;

  /// Null where Sign in with Apple is not wired; the control is then not drawn.
  final VoidCallback? onApple;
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

    // **A scrolling page rather than [QFormLayout]'s pinned action, and the reference is
    // why.** Every other form on the app puts its primary last, so pinning it costs
    // nothing; this one sets the OR divider and the sign-up prompt *after* Sign in.
    // Pinned, those land visually above a button that comes after them in the tree, and
    // focus then runs bottom-to-top through them — SF-30's traversal order broken by the
    // layout rather than by the markup. The whole screen fits a phone without scrolling,
    // so the action is on screen anyway.
    //
    // The campaign band is pinned below the scroll view so FND-4's pill floats over
    // artwork rather than over a control. See [QTrustFooter].
    return Column(
      children: <Widget>[
        Expanded(
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(
              AppLayout.pageGutter,
              AppSpacing.xxs,
              AppLayout.pageGutter,
              AppSpacing.md,
            ),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: QBrandLockup(
                      height: AppSizing.brandLockupHeight,
                      semantics: QImageSemantics.informative(l10n.appTitle),
                    ),
                  ),
                  // No letter-spaced eyebrow here (`NPH-OB-7`): the heading says where
                  // the user is, and the line cost the height the sign-up action needs.
                  const SizedBox(height: AppSpacing.sm),
                  QWordSafeText(
                    l10n.signInTitle,
                    key: const Key('login-title'),
                    style: theme.textTheme.displayLarge,
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    l10n.signInSubtitle,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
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
                          hintText: l10n.onbEmailHint,
                          leadingIcon: const Icon(Icons.email_outlined),
                          validator: (String? value) {
                            if (value == null || value.trim().isEmpty) {
                              return l10n.onbEmailErrorEmpty;
                            }
                            return value.contains('@')
                                ? null
                                : l10n.onbEmailErrorIncomplete;
                          },
                          onFieldSubmitted: (_) =>
                              fields.passwordFocus.requestFocus(),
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
                          leadingIcon: const Icon(Icons.lock_outlined),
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
                            return value.length < PasswordPolicy.minLength
                                ? l10n.signInPasswordTooShort(
                                    PasswordPolicy.minLength,
                                  )
                                : null;
                          },
                          onFieldSubmitted: (_) => actions.onSubmit(),
                        ),
                      ],
                    ),
                  ),
                  Align(
                    alignment: AlignmentDirectional.centerEnd,
                    child: QButton.tertiary(
                      label: l10n.signInForgotPassword,
                      onPressed: actions.onRecovery,
                      analyticsAction: 'open_account_recovery',
                    ),
                  ),
                  if (state.failureTitle != null &&
                      state.failureBody != null) ...<Widget>[
                    const SizedBox(height: AppSpacing.xs),
                    LoginProblem(
                      title: state.failureTitle!,
                      body: state.failureBody!,
                    ),
                  ],
                  const SizedBox(height: AppSpacing.xs),
                  QButton.primary(
                    key: const Key('login-primary'),
                    label: l10n.signInAction,
                    onPressed: state.isBusy ? null : actions.onSubmit,
                    isLoading: state.isBusy,
                    icon: Icons.arrow_forward,
                    iconAlignment: IconAlignment.end,
                    fullWidth: true,
                    loadingLabel: l10n.shellLoadingLabel,
                    disabledReason: state.isBusy ? l10n.shellLoadingBody : null,
                    analyticsAction: 'sign_in',
                  ),
                  if (AppConfig.isGoogleSignInConfigured) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    QOrDivider(label: l10n.signInOrDivider.toUpperCase()),
                    const SizedBox(height: AppSpacing.sm),
                    Center(
                      child: GoogleSignInButton(
                        onPressed: state.isGoogleBusy ? null : actions.onGoogle,
                        isLoading: state.isGoogleBusy,
                        semanticLabel: l10n.signInWithGoogle,
                        loadingLabel: l10n.shellLoadingLabel,
                      ),
                    ),
                    if (AppConfig.isAppleSignInOffered &&
                        actions.onApple != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xs),
                      Center(
                        child: AppleSignInButton(
                          onPressed: state.isAppleBusy ? null : actions.onApple,
                          isLoading: state.isAppleBusy,
                          label: l10n.signInWithApple,
                          loadingLabel: l10n.shellLoadingLabel,
                        ),
                      ),
                    ],
                  ] else
                    QOrDivider(label: l10n.signInOrDivider.toUpperCase()),
                  const SizedBox(height: AppSpacing.md),
                  // "New here? Create an account" on one line (`NPH-OB-7`). With the
                  // longer "Don't have an account?" the wider Montserrat wrapped the action
                  // under the trust footer on a 402x874 phone.
                  QPromptLine(
                    key: const Key('login-last-content'),
                    prompt: l10n.signInNoAccountPrompt,
                    actionLabel: l10n.signInCreateAccountAction,
                    onPressed: actions.onCreateAccount,
                    analyticsAction: 'sign_up_from_sign_in',
                  ),
                ],
              ),
            ),
          ),
        ),
        const QTrustFooter(),
      ],
    );
  }
}
