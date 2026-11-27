import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/auth/sign_out_confirmation.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/invitation/data/invitation_client.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_screen.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';

part 'invitation_route.g.dart';

/// Resolves invitation tokens. Proposed rather than transcribed — no such endpoint exists
/// (INT-07, `WN-048`).
@Riverpod(keepAlive: true)
InvitationClient invitationClient(Ref ref) =>
    const UnavailableInvitationClient();

/// The invited signer's entry point (INV-1, FR-INV-01, FR-INV-03).
///
/// **The invitation is captured before anything else happens** — before resolution, before
/// onboarding, before the user has an account. ONB-11 built the persistence
/// (`InvitationContext`, in the encrypted vault, surviving termination and reinstall) and
/// ONB-10 built the hand-off that spends it; what was missing was the thing that *puts one
/// there*. That is this.
///
/// Intent (c) is pre-set at the same moment, so a signed-out invitee who goes through
/// onboarding is not asked at screen 3 what brought them — they already told us by opening
/// the link, and asking again is the app forgetting.
class InvitationRoute extends ConsumerStatefulWidget {
  const InvitationRoute({super.key, required this.token});

  final String token;

  @override
  ConsumerState<InvitationRoute> createState() => _InvitationRouteState();
}

class _InvitationRouteState extends ConsumerState<InvitationRoute> {
  ResolvedInvitation? _invitation;
  bool _resolving = true;
  bool _available = true;

  @override
  void initState() {
    super.initState();
    _capture();
  }

  Future<void> _capture() async {
    // **Captured first, resolved second.** If resolution fails — no contract, no
    // connection, a slow server — the invitation must still survive, because the user may
    // close the app and come back. Resolving first and storing on success would lose
    // exactly the invitations that most need keeping.
    await ref
        .read(invitationContextControllerProvider.notifier)
        .capture(
          InvitationContext(
            reference: widget.token,
            receivedAt: DateTime.now(),
            source: 'deep_link',
          ),
        );

    // FR-INV-03 — intent (c) pre-set. The user told us by opening the link; asking again
    // at screen 3 is the app forgetting.
    await ref
        .read(onboardingIntentControllerProvider.notifier)
        .choose(OnboardingIntent.invited);

    try {
      final ResolvedInvitation resolved = await ref
          .read(invitationClientProvider)
          .resolve(widget.token);
      if (!mounted) return;

      // **FR-INV-06's comparison belongs on the server, and this is why.** AUTH-1's
      // `Session` deliberately holds no email address — only an opaque
      // `accountReference`, so support can identify an account without the user reciting
      // their address and so OBS-1 never sees one. The client therefore *cannot* compare
      // the invited address to the signed-in one without undoing that decision.
      //
      // The resolver knows both — it authenticates the caller and reads the invitation —
      // so it returns `emailMismatch` and the client renders it. The invited address
      // comes back with that outcome purely so the screen can name it. `WN-048`.
      setState(() {
        _invitation = resolved;
        _resolving = false;
      });
    } on Object {
      if (!mounted) return;
      // Not `invalid`. The link may be perfectly good; saying otherwise sends the user
      // back to the sender for a replacement that will fail identically.
      setState(() {
        _available = false;
        _resolving = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: InvitationScreen(
      invitation: _invitation,
      isResolving: _resolving,
      isAvailable: _available,
      // Unknown by design (see `_capture`). The mismatch screen names the **invited**
      // address, which is the one the user needs; naming the signed-in one would require
      // holding it, and AUTH-1 chose not to.
      signedInEmail: null,
      // SGN-1 owns the signing act, and is blocked on open item #24. Until then the
      // invitation resolves to the document in the list rather than to a flow that does
      // not exist.
      onOpen: () => context.go(AppRoutes.documents),
      onGetHelp: () => context.go(AppRoutes.help),
      // The mismatch state only exists while signed in (see `InvitationScreen`), so
      // sending the user to `/login` without signing out first goes nowhere: rule 4 in
      // `route_decision.dart` never lets a signed-in user linger on a sign-in screen, and
      // it bounced this one straight back to Home — the router redirect, not the button,
      // was the bug.
      //
      // **Sign out through `confirmAndSignOut`**, the same confirm-and-clear sequence
      // Settings' "Sign out" runs (SF-24), then record a return path back to *this*
      // invitation before leaving. **After sign-out, not before**: `SessionController
      // .signOut` clears any recorded return path on purpose, so marking the location
      // first would be wiped the instant sign-out finished. `RouteRules.isSignInRoute`
      // (not the broader `isAuthRoute`) is what lets the user actually land back here
      // once the invited account signs in, rather than being bounced a second time.
      onSwitchAccount: () async {
        final bool signedOut = await confirmAndSignOut(context, ref);
        if (!signedOut) return;
        ref
            .read(sessionControllerProvider)
            .markLocation(
              ReturnPath(route: AppRoutes.invitationFor(widget.token)),
            );
        if (context.mounted) context.go(AppRoutes.login);
      },
      onBack: () => context.go(AppRoutes.home),
    ),
  );
}
