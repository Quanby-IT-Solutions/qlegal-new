import 'package:flutter/material.dart';

import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/auth/apple_sign_in.dart';
import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/auth/presentation/widgets/login_form_content.dart';
import 'package:mobile/features/auth/presentation/widgets/signed_in_banner.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.initialEmail = ''});

  /// The address to open with, carried from ONB-5's duplicate routing.
  ///
  /// **ONB-5 AC 3 has always passed this and this screen has always ignored it.**
  /// `YourEmailRoute.onSignInWith` navigates to `/login?email=…` so the user is not asked to
  /// retype what they just typed in order to be told they had typed it before — which is the
  /// part that makes a duplicate feel like a telling-off (`WN-089`).
  final String initialEmail;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  late final _emailController = TextEditingController(
    text: widget.initialEmail,
  );
  final _passwordController = TextEditingController();
  final _emailFocus = FocusNode();
  final _passwordFocus = FocusNode();
  bool _obscurePassword = true;
  bool _busyWithGoogle = false;
  bool _busyWithApple = false;

  /// Signs in with Google, or says nothing at all when the user backs out.
  ///
  /// **Cancelling is silent by design.** Opening the account sheet and changing your mind
  /// is an ordinary thing to do; reporting it as an error would tell the user something
  /// went wrong when nothing did.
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
          // Signing in is proof this device has an account holder (`WN-121`).
          await ref
              .read(onboardingStateProvider.notifier)
              .markAccountEstablished();
          if (!mounted) return;
          setState(() => _busyWithGoogle = false);
          context.go(AppRoutes.home);
        } on Object catch (error) {
          // Google minted a token and **our server** refused it — a different failure from
          // Google refusing to mint one, and until `WN-168` both said the same sentence to
          // the user and nothing to the log. Usually GOOGLE_CLIENT_ID on the backend not
          // matching the Web client the app sends as serverClientId.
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

  /// Signs in with Apple, or says nothing at all when the user backs out.
  ///
  /// Every failure shows the one fixed sentence; the cause goes to the debug log only.
  Future<void> _handleAppleSignIn() async {
    setState(() => _busyWithApple = true);
    final AppleSignInOutcome outcome = await ref
        .read(appleSignInProvider)
        .run();
    if (!mounted) return;
    setState(() => _busyWithApple = false);

    switch (outcome) {
      case AppleSignInCancelled():
        break;
      case AppleSignInFailed():
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.signInWithAppleUnavailable)),
        );
      case AppleSignedIn():
        // Signing in is proof this device has an account holder (`WN-121`).
        await ref
            .read(onboardingStateProvider.notifier)
            .markAccountEstablished();
        if (!mounted) return;
        context.go(AppRoutes.home);
    }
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

  /// Signs in through **AUTH-1**, which is the app's only session (`WN-107`).
  ///
  /// This used to call the template's `AuthState`, which kept a second, cookie-backed
  /// record of being signed in. The router then had two sources of truth to reconcile, and
  /// every operation that had to keep them in step became its own defect: `WN-094` locked
  /// users out by reading the wrong one, `WN-106` failed to sign them out by clearing the
  /// other. There is one now, and D-02 always said which it should be.
  /// The last refusal, shown **on the form** rather than in a passing overlay.
  ///
  /// A `SnackBar` was the only report of a failed sign-in, and three separate reports said
  /// no error appeared at all (`WN-125`). It renders correctly in a widget test, which is
  /// exactly why the tests never caught this: `find.text` sees a widget in the tree whether
  /// or not the user could ever have seen it. On a phone the overlay is transient, floats
  /// at the bottom where the keyboard and FND-4's help affordance both sit, and is gone
  /// before a user who was looking at the password field looks down.
  ///
  /// SF-08 and FR-GEN-05 both already asked for this: the explanation belongs beside the
  /// control that caused it, not in something the user has to catch.
  String? _failureTitle;
  String? _failureBody;

  /// The step SF-29 counts failures of (MQA-8 F4).
  static const String _step = 'sign_in';

  Future<void> _handleSignIn() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _busy = true;
      _failureTitle = null;
      _failureBody = null;
    });
    Object? failed;
    try {
      final Session session = await ref
          .read(authClientProvider)
          .issue(
            email: _emailController.text.trim(),
            password: _passwordController.text,
          );
      await ref.read(sessionControllerProvider).adopt(session);
      // Signing in is proof this device has an account holder (`WN-121`).
      await ref.read(onboardingStateProvider.notifier).markAccountEstablished();
    } on Object catch (error) {
      failed = error;
    }
    if (!mounted) return;
    setState(() => _busy = false);

    if (failed != null) {
      if (!context.mounted) return;

      // FND-6. This screen previously showed the server's own `message` field, then the
      // HTTP status line, then a stringified exception — all three of the things
      // FR-GEN-05 prohibits, on the app's sign-in screen. The shell now types the failure
      // once and the words come from the catalogue.
      final QFailure failure = FailureMapper.map(failed);
      final FailureCopy copy = FailureCopy.of(context.l10n, failure);

      // **A 401 here is a wrong password, not an expired session** (`WN-122`).
      //
      // The shell maps 401 to `unauthorized`, whose copy is "we signed you out after a
      // while away — your progress is saved". That is right almost everywhere and wrong on
      // the one call that *creates* a session: nothing can have expired, and a user who
      // mistyped their password was told something that had not happened, about a session
      // they did not have. Three attempts read as no error handling at all.
      //
      // Decided by the call, not by the server's code: any 401 from sign-in means the
      // credentials were refused.
      //
      // **And it cannot say which credential was wrong** (`WN-123`). Verified against the
      // running server: a wrong password, an address with no account, and an address whose
      // account has no password all answer the identical `401 INVALID_EMAIL_OR_PASSWORD`.
      // That is deliberate on Better Auth's part and right for this product — an app that
      // said "no account with that email" would let anyone test addresses to learn who
      // holds one, and for a notarisation service that discloses who is using legal
      // services. The message covers both without choosing.
      final bool wrongCredentials = failure.kind == FailureKind.unauthorized;

      // A 429 is not an outage. FND-6 carries it as `server` **with a `retryAfter`**, which
      // is the only thing separating "we are busy" from "we are broken" — the same test
      // AUTH-3's recovery screen makes. Without it a rate limit read as the server being at
      // fault, and offered a retry that would fail again.
      final bool throttled = failure.retryAfter != null;

      final String title = switch ((throttled, wrongCredentials)) {
        (true, _) => context.l10n.signInThrottledTitle,
        (_, true) => context.l10n.signInWrongCredentialsTitle,
        _ => copy.title,
      };
      final String message = switch ((throttled, wrongCredentials)) {
        (true, _) => context.l10n.signInThrottledBody,
        (_, true) => context.l10n.signInWrongCredentialsBody,
        // Everything else is FND-6's to describe, support code and all, because those
        // failures genuinely are about the server.
        _ => '${copy.body}\n${copy.supportCode}',
      };

      setState(() {
        _failureTitle = title;
        _failureBody = message;
      });
      // MQA-13 finding A: on iOS the keyboard stayed open over the reason and the Sign in
      // button. Close it so the reason drawn on the form is actually in view.
      FocusScope.of(context).unfocus();
      // SF-29: the second failure of the same step brings help without being asked for.
      ref.read(supportContextControllerProvider.notifier).recordFailure(_step);
    } else {
      ref.read(supportContextControllerProvider.notifier).recordSuccess(_step);
      showSignedInBanner(context);
    }
  }

  Future<void> _createAccount() async {
    await ref.read(onboardingStateProvider.notifier).resetOnboarding();
    await ref.read(onboardingProgressStoreProvider).clearAll();
    if (mounted) context.push(AppRoutes.chooseOption);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: LoginFormContent(
          formKey: _formKey,
          fields: LoginFields(
            emailController: _emailController,
            passwordController: _passwordController,
            emailFocus: _emailFocus,
            passwordFocus: _passwordFocus,
          ),
          state: LoginFormState(
            isBusy: _busy,
            isGoogleBusy: _busyWithGoogle,
            isAppleBusy: _busyWithApple,
            obscurePassword: _obscurePassword,
            failureTitle: _failureTitle,
            failureBody: _failureBody,
          ),
          actions: LoginFormActions(
            onSubmit: _handleSignIn,
            onGoogle: _handleGoogleSignIn,
            onApple: _handleAppleSignIn,
            onTogglePassword: () =>
                setState(() => _obscurePassword = !_obscurePassword),
            onRecovery: () => context.push(AppRoutes.recovery),
            onCreateAccount: _createAccount,
          ),
        ),
      ),
    );
  }
}
