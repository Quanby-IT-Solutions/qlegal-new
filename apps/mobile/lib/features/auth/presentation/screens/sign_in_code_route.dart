import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/auth/presentation/screens/otp_screen.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/data/otp_email_verifier.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/services/api/api_client.dart';

/// Signing in with a one-time code (`WN-089`).
///
/// **This closes a dead end.** BEN-6 creates accounts with no password, because AUTH-1
/// specifies onboarding as passwordless and FR-AU-08 forbids a credential on the device. On
/// a reinstall such a user reaches Annex A screen 5, is correctly told they already have an
/// account, and — before this route existed — was sent to a password field they had never
/// set. SF-26 prohibits dead ends, and that was one.
///
/// It is not a new mechanism: it is the same `sign-in/email-otp` path onboarding already
/// uses, behind the same [OtpScreen] AUTH-2 built for MFA. A user with a password keeps
/// theirs and may still use it; this is a second door, not a replacement.
class SignInCodeRoute extends ConsumerStatefulWidget {
  const SignInCodeRoute({super.key, required this.email});

  /// The address the code goes to, carried from sign-in.
  final String email;

  @override
  ConsumerState<SignInCodeRoute> createState() => _SignInCodeRouteState();
}

class _SignInCodeRouteState extends ConsumerState<SignInCodeRoute> {
  MfaChallenge? _challenge;
  bool _available = true;
  bool _loading = true;
  late final EmailVerifier _verifier = OtpEmailVerifier(
    dio: ref.read(dioProvider),
    email: widget.email,
    authClient: ref.read(authClientProvider),
    // AUTH-1 owns what a session is and where it is kept; this screen only hands it over.
    onSession: (Session session) async {
      await ref.read(sessionControllerProvider).adopt(session);
      // Signing in is proof this device has an account holder (`WN-121`).
      await ref.read(onboardingStateProvider.notifier).markAccountEstablished();
    },
  );

  @override
  void initState() {
    super.initState();
    _request();
  }

  /// Turns the verifier's status into the challenge [OtpScreen] draws.
  ///
  /// The two types say the same thing in different vocabularies — AUTH-2's screen predates
  /// this transport. Translating here keeps the screen untouched rather than teaching a
  /// tested widget a second shape.
  MfaChallenge _challengeFrom(EmailVerificationStatus status) => MfaChallenge(
    expiresAt:
        status.expiresAt ?? DateTime.now().add(OtpEmailVerifier.codeLifetime),
    resendAvailableAt: status.resendAvailableAt ?? DateTime.now(),
  );

  /// Sends the code on mount, **once**.
  ///
  /// Asking again on every rebuild would spend the user's resend allowance on widget churn
  /// they never asked for, and the server answers 429 inside its window.
  Future<void> _request() async {
    try {
      final EmailVerificationStatus status = await _verifier.requestCode();
      if (!mounted) return;
      setState(() {
        _challenge = _challengeFrom(status);
        _loading = false;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _available = false;
        _loading = false;
      });
    }
  }

  Future<MfaFailure?> _submit(String code) async {
    final bool ok = await _verifier.submitCode(code);
    if (!ok) return MfaFailure.wrongCode;
    if (!mounted) return null;
    // The session is already adopted by the time this returns, so the shell's guards let
    // the user through.
    context.go(AppRoutes.home);
    return null;
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      // FR-GEN-09: never an unexplained blank screen, even for the moment a request takes.
      return Scaffold(body: QLoadingView.standard(context));
    }

    return OtpScreen(
      email: widget.email,
      challenge: _challenge,
      isAvailable: _available,
      onSubmit: _submit,
      onResend: () async => _challengeFrom(await _verifier.requestCode()),
      onBack: () => context.go(AppRoutes.login),
    );
  }
}
