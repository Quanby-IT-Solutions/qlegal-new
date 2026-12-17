import 'package:flutter/material.dart';

import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/auth/data/remembered_login.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
import 'package:mobile/features/onboarding/domain/password_policy.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/auth/presentation/widgets/login_form_content.dart';
import 'package:mobile/features/auth/presentation/widgets/signed_in_banner.dart';

/// Login: where a signed-out app lands (the landing/onboarding pages were removed in
/// the auth redesign). Email and password, "Remember me", "Forgot password?", and
/// Google as the one third-party option.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.initialEmail = ''});

  final String initialEmail;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  late final _emailController = TextEditingController(
    text: widget.initialEmail,
  );
  final _passwordController = TextEditingController();
  final _emailFocus = FocusNode();
  final _passwordFocus = FocusNode();
  bool _obscurePassword = true;
  bool _busyWithGoogle = false;
  bool _rememberMe = false;
  String? _emailError;
  String? _passwordError;
  int _shake = 0;

  @override
  void initState() {
    super.initState();
    _restoreRemembered();
  }

  Future<void> _restoreRemembered() async {
    final String? remembered = await ref.read(rememberedLoginProvider).read();
    if (!mounted || remembered == null) return;
    setState(() {
      _rememberMe = true;
      if (_emailController.text.isEmpty) _emailController.text = remembered;
    });
  }

  Future<void> _handleGoogleSignIn() async {
    setState(() => _busyWithGoogle = true);
    final GoogleIdentity identity = await ref
        .read(googleIdentityProviderProvider)
        .identify();
    if (!mounted) return;

    switch (identity) {
      case GoogleIdentityCancelled():
        setState(() => _busyWithGoogle = false);
      case GoogleIdentityUnavailable():
        setState(() => _busyWithGoogle = false);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.signInWithGoogleUnavailable)),
        );
      case GoogleIdentityToken(:final String idToken):
        try {
          final Session session = await ref
              .read(authClientProvider)
              .exchangeGoogleIdToken(idToken);
          await ref.read(sessionControllerProvider).adopt(session);
          await _enterApp();
        } on Object catch (error) {
          QDiagnostics.debugPrint(
            '[google] Google issued a token and the server rejected it: $error',
          );
          if (!mounted) return;
          setState(() => _busyWithGoogle = false);
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(context.l10n.signInWithGoogleUnavailable)),
          );
        }
    }
  }

  Future<void> _enterApp() async {
    await ref.read(onboardingStateProvider.notifier).markAccountEstablished();
    if (!mounted) return;
    setState(() => _busyWithGoogle = false);
    context.go(AppRoutes.home);
  }

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _emailFocus.dispose();
    _passwordFocus.dispose();
    super.dispose();
  }

  bool _busy = false;

  String? _failureTitle;
  String? _failureBody;

  static const String _step = 'sign_in';

  /// Checks on submit only; returns whether the form may be sent.
  bool _validate() {
    final AppL10n l10n = context.l10n;
    final String email = _emailController.text;
    final String password = _passwordController.text;
    final String? emailError = switch (EmailValidator.validate(email)) {
      EmailProblem.empty => l10n.authEmailRequired,
      EmailProblem.incomplete => l10n.authEmailInvalid,
      null => null,
    };
    final String? passwordError = password.isEmpty
        ? l10n.authPasswordRequired
        : password.length < PasswordPolicy.minLength
        ? l10n.signInPasswordTooShort(PasswordPolicy.minLength)
        : null;
    setState(() {
      _emailError = emailError;
      _passwordError = passwordError;
      if (emailError != null || passwordError != null) _shake++;
    });
    return emailError == null && passwordError == null;
  }

  Future<void> _handleSignIn() async {
    if (!_validate()) return;

    setState(() {
      _busy = true;
      _failureTitle = null;
      _failureBody = null;
    });
    final String email = _emailController.text.trim();
    Object? failed;
    try {
      final Session session = await ref
          .read(authClientProvider)
          .issue(email: email, password: _passwordController.text);
      await ref.read(sessionControllerProvider).adopt(session);
      await ref.read(onboardingStateProvider.notifier).markAccountEstablished();
    } on Object catch (error) {
      failed = error;
    }
    if (!mounted) return;
    setState(() => _busy = false);

    if (failed != null) {
      if (!context.mounted) return;

      final QFailure failure = FailureMapper.map(failed);
      final FailureCopy copy = FailureCopy.of(context.l10n, failure);

      final bool wrongCredentials = failure.kind == FailureKind.unauthorized;

      final bool throttled = failure.retryAfter != null;

      final String title = switch ((throttled, wrongCredentials)) {
        (true, _) => context.l10n.signInThrottledTitle,
        (_, true) => context.l10n.signInWrongCredentialsTitle,
        _ => copy.title,
      };
      final String message = switch ((throttled, wrongCredentials)) {
        (true, _) => context.l10n.signInThrottledBody,
        (_, true) => context.l10n.signInWrongCredentialsBody,
        _ => '${copy.body}\n${copy.supportCode}',
      };

      setState(() {
        _failureTitle = title;
        _failureBody = message;
      });
      FocusScope.of(context).unfocus();
      ref.read(supportContextControllerProvider.notifier).recordFailure(_step);
    } else {
      final RememberedLogin remembered = ref.read(rememberedLoginProvider);
      await (_rememberMe ? remembered.remember(email) : remembered.forget());
      if (!mounted) return;
      ref.read(supportContextControllerProvider.notifier).recordSuccess(_step);
      showSignedInBanner(context);
    }
  }

  Future<void> _createAccount() async {
    // Sign-up is an onboarding screen: reset so a finished device is not swept off it.
    await ref.read(onboardingStateProvider.notifier).resetOnboarding();
    await ref.read(onboardingProgressStoreProvider).clearAll();
    if (mounted) context.push(AppRoutes.signUp);
  }

  @override
  Widget build(BuildContext context) {
    return LoginFormContent(
      fields: LoginFields(
        emailController: _emailController,
        passwordController: _passwordController,
        emailFocus: _emailFocus,
        passwordFocus: _passwordFocus,
      ),
      state: LoginFormState(
        isBusy: _busy,
        isGoogleBusy: _busyWithGoogle,
        obscurePassword: _obscurePassword,
        failureTitle: _failureTitle,
        failureBody: _failureBody,
        rememberMe: _rememberMe,
        emailError: _emailError,
        passwordError: _passwordError,
        shakeTrigger: _shake,
      ),
      actions: LoginFormActions(
        onSubmit: _handleSignIn,
        onGoogle: AppConfig.isGoogleSignInConfigured
            ? _handleGoogleSignIn
            : null,
        onTogglePassword: () =>
            setState(() => _obscurePassword = !_obscurePassword),
        onRecovery: () => context.push(AppRoutes.recovery),
        onCreateAccount: _createAccount,
        onRememberMeChanged: (bool value) =>
            setState(() => _rememberMe = value),
      ),
    );
  }
}
