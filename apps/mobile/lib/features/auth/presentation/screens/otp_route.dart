import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/mfa_challenge.dart';
import 'package:mobile/core/auth/mfa_preference.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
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
      onSubmit: (String code) async {
        final MfaFailure? failure = await ref
            .read(mfaClientProvider)
            .verify(code);
        if (failure == null && mounted) await _verified();
        return failure;
      },
      onResend: () => ref.read(mfaClientProvider).requestCode(resend: true),
      onBack: _back,
    );
  }

  /// WIR-7 — the challenge is answered: go back to where it was raised.
  ///
  /// The screens the user left are holding the 403 they were given, so the user-scoped
  /// data is refreshed before returning; without that Home would still read "offline" on
  /// arrival (`QA-AUTH-2` F3). The destination is taken exactly once (`resolve`). A
  /// challenge raised while the sign-in screen was still up names an auth route, and an
  /// auth route is not somewhere to go back to, so that case goes Home like a sign-in.
  Future<void> _verified() async {
    final String? destination = ref.read(mfaChallengeProvider).resolve();
    ref.invalidate(currentProfileProvider);
    ref.invalidate(documentListControllerProvider);
    // SET-1's switch reports `mfaVerified` for this sign-in, and it was read before this
    // code was entered — so without this the Settings row would still say a code is
    // needed by someone who had just supplied one (`WN-279`).
    ref.invalidate(mfaPreferenceControllerProvider);
    if (!mounted) return;
    context.go(
      destination == null || RouteRules.isAuthRoute(destination)
          ? AppRoutes.home
          : destination,
    );
  }

  /// Leaving without a code.
  ///
  /// A session that has not passed its challenge can do nothing: every protected request
  /// answers 403 and raises the challenge again, so "back to Home" would be a loop. The
  /// session is ended the way an expiry ends it — token cleared, device **not** purged,
  /// return path kept — because backing out of a code prompt is not the deliberate
  /// sign-out that SF-24 confirms and SEC-05 purges for. Reached by the sign-in flow with
  /// nothing pending, it is the plain way back it always was.
  Future<void> _back() async {
    final MfaChallengeNotifier challenge = ref.read(mfaChallengeProvider);
    if (!challenge.isPending) {
      context.go(AppRoutes.login);
      return;
    }
    challenge.clear();
    await ref.read(sessionControllerProvider).expire();
  }
}
