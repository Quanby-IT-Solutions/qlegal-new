import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_form_parts.dart';
import 'package:mobile/features/auth/presentation/widgets/auth_hero.dart';
import 'package:mobile/features/auth/presentation/widgets/login_problem.dart';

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
    this.rememberMe = false,
    this.emailError,
    this.passwordError,
    this.shakeTrigger = 0,
  });

  final bool isBusy;
  final bool isGoogleBusy;
  final bool obscurePassword;
  final String? failureTitle;
  final String? failureBody;
  final bool rememberMe;

  /// Set only after a Login tap: the login form validates on submit.
  final String? emailError;
  final String? passwordError;

  /// Bumped on every submit that finds a problem, so the fields in error shake once.
  final int shakeTrigger;
}

@immutable
class LoginFormActions {
  const LoginFormActions({
    required this.onSubmit,
    required this.onGoogle,
    required this.onTogglePassword,
    required this.onRecovery,
    required this.onCreateAccount,
    required this.onRememberMeChanged,
  });

  final VoidCallback onSubmit;

  /// Null in a build without a Google client id: the option is then not drawn at all
  /// (WIR26-T02: absent rather than present and broken).
  final VoidCallback? onGoogle;
  final VoidCallback onTogglePassword;
  final VoidCallback onRecovery;
  final VoidCallback onCreateAccount;
  final ValueChanged<bool> onRememberMeChanged;
}

/// The Login screen's content: the deep blue hero and the white sheet with the form.
///
/// Google is the only third-party option; Apple was removed in the auth redesign.
class LoginFormContent extends StatelessWidget {
  const LoginFormContent({
    super.key,
    required this.fields,
    required this.state,
    required this.actions,
  });

  final LoginFields fields;
  final LoginFormState state;
  final LoginFormActions actions;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return AuthScaffold(
      fitViewport: true,
      hero: AuthHero(
        lineOne: l10n.authLoginHeroLineOne,
        lineTwo: l10n.authLoginHeroLineTwo,
        highlight: l10n.authLoginHeroHighlight,
        heightFraction: 0.45,
        illustrationHeight: 170,
        fitParent: true,
      ),
      sheet: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              l10n.authLoginTitle,
              key: const Key('login-title'),
              style: theme.textTheme.headlineMedium?.copyWith(
                fontWeight: FontWeight.w800,
                color: AuthPalette.ink,
              ),
            ),
            const SizedBox(height: 4),
            AuthPromptLink(
              key: const Key('login-sign-up-link'),
              prompt: l10n.authNoAccountPrompt,
              action: l10n.authSignUpLink,
              onTap: actions.onCreateAccount,
            ),
            const SizedBox(height: 12),
            AuthPillField(
              key: const Key('login-email-field'),
              controller: fields.emailController,
              focusNode: fields.emailFocus,
              semanticsIdentifier: 'login-email-input',
              hint: l10n.authEmailHint,
              icon: Icons.mail_outline,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              autofillHints: const <String>[AutofillHints.email],
              error: state.emailError,
              shakeTrigger: state.emailError == null ? 0 : state.shakeTrigger,
              onSubmitted: (_) => fields.passwordFocus.requestFocus(),
              reserveHelperSpace: false,
            ),
            const SizedBox(height: 12),
            AuthPillField(
              key: const Key('login-password-field'),
              controller: fields.passwordController,
              focusNode: fields.passwordFocus,
              semanticsIdentifier: 'login-password-input',
              hint: l10n.authPasswordHint,
              icon: Icons.lock_outline,
              obscureText: state.obscurePassword,
              onToggleObscure: actions.onTogglePassword,
              showTooltip: l10n.onbPasswordShow,
              hideTooltip: l10n.onbPasswordHide,
              textInputAction: TextInputAction.done,
              autofillHints: const <String>[AutofillHints.password],
              error: state.passwordError,
              shakeTrigger: state.passwordError == null
                  ? 0
                  : state.shakeTrigger,
              onSubmitted: (_) => actions.onSubmit(),
              reserveHelperSpace: false,
            ),
            // Side by side when they fit, stacked when they do not (large text).
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: <Widget>[
                AuthCheckbox(
                  key: const Key('login-remember-me'),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  value: state.rememberMe,
                  onChanged: actions.onRememberMeChanged,
                  label: Text(
                    l10n.authRememberMe,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: AuthPalette.ink,
                    ),
                  ),
                ),
                TextButton(
                  key: const Key('login-forgot-password'),
                  onPressed: actions.onRecovery,
                  style: TextButton.styleFrom(
                    foregroundColor: AuthPalette.action,
                    padding: EdgeInsets.zero,
                  ),
                  child: Text(
                    l10n.authForgotPassword,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
            if (state.failureTitle != null &&
                state.failureBody != null) ...<Widget>[
              const SizedBox(height: 8),
              LoginProblem(
                title: state.failureTitle!,
                body: state.failureBody!,
              ),
            ],
            const SizedBox(height: 8),
            AuthPrimaryButton(
              key: const Key('login-primary'),
              label: l10n.authLoginAction,
              onPressed: actions.onSubmit,
              isBusy: state.isBusy,
              busyLabel: l10n.shellLoadingLabel,
            ),
            if (actions.onGoogle != null) ...<Widget>[
              const SizedBox(height: 16),
              AuthOrDivider(label: l10n.authOrContinueWith),
              const SizedBox(height: 12),
              GoogleContinueButton(
                key: const Key('login-google'),
                label: l10n.authContinueWithGoogle,
                onPressed: actions.onGoogle,
                isBusy: state.isGoogleBusy,
              ),
            ],
            const SizedBox(key: Key('login-last-content'), height: 8),
          ],
        ),
      ),
    );
  }
}
