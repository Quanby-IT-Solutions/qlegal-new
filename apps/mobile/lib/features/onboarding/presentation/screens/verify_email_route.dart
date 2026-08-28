import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/data/http_email_verifier.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/onboarding/domain/verify_email_route_state.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_route.dart';

part 'verify_email_route.g.dart';

/// The verification transport. Refuses until AUTH-1's lands (`R-01`).
@Riverpod(keepAlive: true)
EmailVerifier emailVerifier(Ref ref) =>
    // WIR-8 — reachable because of BEN-1. Verification issues the first session, which is
    // why AUTH-1 precedes ONB-6 in the build order.
    HttpEmailVerifier(ref.watch(dioProvider));

/// Opens the device's mail app.
///
/// `mailto:` with no recipient is what asks the platform for "the mail app" without
/// composing anything. Injected as a provider so the intent is assertable in a test and
/// swappable if a better platform affordance appears.
@Riverpod(keepAlive: true)
Future<void> Function() openEmailApp(Ref ref) =>
    () => launchUrl(Uri(scheme: 'mailto'));

/// Wires [VerifyEmailScreen] to the address ONB-5 stored and the verifier.
///
/// **The address comes from the draft, not from a route parameter.** AC 6 requires the
/// flow to resume here across backgrounding, force-close and relaunch — and a route
/// parameter does not survive a process death. FND-6's store does.
class VerifyEmailRoute extends ConsumerStatefulWidget {
  const VerifyEmailRoute({super.key});

  @override
  ConsumerState<VerifyEmailRoute> createState() => _VerifyEmailRouteState();
}

class _VerifyEmailRouteState extends ConsumerState<VerifyEmailRoute> {
  VerifyEmailRouteState _state = const VerifyEmailRouteState.loading();

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    final Map<String, String> draft = await ref
        .read(draftStoreProvider)
        .read(YourEmailRoute.draftId);
    if (!mounted) return;
    final String email = draft[YourEmailRoute.emailKey] ?? '';
    setState(
      () => _state = email.isEmpty
          ? const VerifyEmailRouteState.noAddress()
          : VerifyEmailRouteState.ready(email),
    );
  }

  @override
  Widget build(BuildContext context) {
    return switch (_state) {
      VerifyEmailLoading() => Scaffold(body: QLoadingView.standard(context)),

      // No address means the user reached this screen without screen 5 — a deep link, a
      // stale route, a purge. Sending them back is the only honest thing: there is
      // nothing to verify and nothing to resend to.
      VerifyEmailNoAddress() => _Redirect(to: AppRoutes.yourEmail),

      VerifyEmailReady(:final String email) => VerifyEmailScreen(
        email: email,
        verifier: ref.watch(emailVerifierProvider),
        onOpenEmailApp: ref.watch(openEmailAppProvider),
        onVerified: () => context.go(AppRoutes.onboarding),
        // AC 4: screen 5 reopens with the value editable and prior data intact — the
        // draft is untouched, so "intact" is the absence of an action rather than a
        // restore.
        onChangeEmail: () => context.go(AppRoutes.yourEmail),
        onBack: () => context.go(AppRoutes.yourEmail),
      ),
    };
  }
}

/// Navigates once, after the frame. A `go` during `build` throws.
class _Redirect extends StatefulWidget {
  const _Redirect({required this.to});

  final String to;

  @override
  State<_Redirect> createState() => _RedirectState();
}

class _RedirectState extends State<_Redirect> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.go(widget.to);
    });
  }

  @override
  Widget build(BuildContext context) =>
      Scaffold(body: QLoadingView.standard(context));
}
