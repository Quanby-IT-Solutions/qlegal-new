import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/step_back.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/data/http_email_verifier.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart'
    show currentProfileProvider;
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/onboarding/domain/verify_email_route_state.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/sign_up_hand_off.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_route.dart';

part 'verify_email_route.g.dart';

/// The verification transport for a user who **already has a session**.
///
/// This is the route the merged backend exposes: verifying the address of someone who is
/// signed in. Email signup adopts the session before the user reaches the verification
/// screen, so onboarding now uses the same transport too.
@Riverpod(keepAlive: true)
EmailVerifier emailVerifier(Ref ref) =>
    // WIR-8 — reachable because of BEN-1.
    HttpEmailVerifier(ref.watch(dioProvider));

/// ONB-6's transport after account creation.
///
/// Email signup now adopts the session returned by Better Auth before this screen is shown,
/// so the merged backend's session-bound `/email/verification/*` routes are the source of
/// truth. The email is still accepted by the factory because the route state needs it for
/// display and for the "change email" path, but the transport no longer posts it to an
/// anonymous auth plugin route that the merged backend does not expose.
@Riverpod(keepAlive: true)
EmailVerifier Function(String email) onboardingEmailVerifier(Ref ref) =>
    (String _) => HttpEmailVerifier(ref.watch(dioProvider));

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

  /// Where a verified address leads (`QA-ONB-2` AC 2).
  ///
  /// **This was `push(identityIntro)` unconditionally**, for all four screen-3 intents. So
  /// "just exploring" — the option whose entire promise is looking around without a
  /// government ID — put the camera in front of the user exactly like the other three, and
  /// there was no way past it. [RouteRules.afterSignUp] owns the choice now.
  Future<void> _handOff() async {
    // The address is confirmed now (PAL-111). Home, Documents and Messages read the
    // profile's flag, so a copy fetched before the code was entered must not outlive it.
    ref.invalidate(currentProfileProvider);
    // The account was created minutes ago and nothing has looked at an ID, so the server's
    // verdict is not in doubt here. It is passed rather than left implicit so the rule
    // reads identically at all three of its call sites.
    final String destination = await resolveSignUpHandOff(
      ref,
      isIdentityVerified: false,
    );
    if (!mounted) return;

    if (destination == AppRoutes.identityIntro) {
      // **ONB-7, not the `/onboarding` host.** That path served the Flutter template's
      // "Welcome to Turbo" carousel, so verifying a code dropped the user into a different
      // product's onboarding and out of Annex A entirely (`WN-096`).
      //
      // Pushed, so screens 7 to 9 keep Annex A beneath them and Back still walks it.
      context.push(destination);
      return;
    }

    // A deferred check hands the user out of the flow, and the stack goes with it: Back
    // from Home must not walk into a signup form for an account that already exists.
    context.go(destination);
  }

  /// **Verify later** (PAL-111): the address stays unconfirmed and the user goes to a
  /// limited Home, the same state "I'm just exploring" leaves.
  ///
  /// Not [_handOff]: that leads to identity verification, and the server refuses an
  /// identity check to an unconfirmed address with a 403. Completion is marked for the
  /// reason `resolveSignUpHandOff` records: without it the next launch's resume jump pulls
  /// the user back into Annex A. `go`, not `push`, so Back from Home cannot walk into a
  /// signup form for an account that already exists.
  Future<void> _verifyLater() async {
    await ref.read(onboardingStateProvider.notifier).completeOnboarding();
    if (!mounted) return;
    context.go(AppRoutes.home);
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
        verifier: ref.watch(onboardingEmailVerifierProvider)(email),
        onOpenEmailApp: ref.watch(openEmailAppProvider),
        onVerified: _handOff,
        // PAL-111: a phone sign-up starts unconfirmed and nothing has been sent yet.
        requestOnEntry: true,
        onVerifyLater: _verifyLater,
        // AC 4: screen 5 reopens with the value editable and prior data intact — the
        // draft is untouched, so "intact" is the absence of an action rather than a
        // restore.
        onChangeEmail: () => context.go(AppRoutes.yourEmail),
        onBack: () => stepBack(context, AppRoutes.yourEmail),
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
