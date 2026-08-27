import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/auth/presentation/screens/otp_screen.dart';

/// Wires [OtpScreen] to the MFA client (AUTH-2).
///
/// **Requests the code on mount, once.** The challenge is per session and the server
/// refuses a second request inside the resend window, so asking again on every rebuild
/// would spend the user's resend allowance on widget churn they never asked for.
class OtpRoute extends ConsumerStatefulWidget {
  const OtpRoute({super.key, this.email});

  final String? email;

  @override
  ConsumerState<OtpRoute> createState() => _OtpRouteState();
}

class _OtpRouteState extends ConsumerState<OtpRoute> {
  MfaChallenge? _challenge;
  bool _available = true;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _request();
  }

  Future<void> _request() async {
    try {
      final MfaChallenge challenge = await ref
          .read(mfaClientProvider)
          .requestCode();
      if (!mounted) return;
      setState(() {
        _challenge = challenge;
        _loading = false;
      });
    } on Object {
      // The transport is missing (`R-01`), not broken. Drawing FND-6's error surface here
      // would offer a retry that cannot succeed; the screen's own unavailable state says
      // what is true and routes to support.
      if (!mounted) return;
      setState(() {
        _available = false;
        _loading = false;
      });
    }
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
      onSubmit: (String code) => ref.read(mfaClientProvider).verify(code),
      onResend: () => ref.read(mfaClientProvider).requestCode(),
      onBack: () => context.go(AppRoutes.login),
    );
  }
}
