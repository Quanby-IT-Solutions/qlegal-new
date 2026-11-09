import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// The email code step for an account that is **already signed in** (PAL-111).
///
/// Reached from Home's "Confirm your email" card, the Documents and Messages locked state,
/// Start a request and Verify my identity (through `confirmEmailFirst`), the Profile email
/// row, and the interceptor that notices a 403 "Email verification required". It is the
/// same [VerifyEmailScreen] the sign-up flow uses, with three differences that follow from
/// where the user is:
///
/// * **The address comes from the profile**, not the sign-up draft, which is gone by now.
/// * **No "Change email" and no "Verify later"**: there is no sign-up form behind this and
///   the user is already inside; Back is the way out.
/// * **It leaves by popping**, `true` once the address is confirmed and `false` otherwise,
///   so the caller (a request, an identity check) carries on or does not. Opened with
///   nothing beneath it (a deep link), it falls back to Home.
///
/// A confirmed address refreshes everything that was held back while it was not: the
/// profile (so Home leaves its limited state), the document list and the unread count.
class ConfirmEmailRoute extends ConsumerWidget {
  const ConfirmEmailRoute({super.key});

  void _leave(BuildContext context, {required bool confirmed}) {
    if (context.canPop()) {
      context.pop(confirmed);
    } else {
      context.go(AppRoutes.home);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<UserProfile?> profile = ref.watch(currentProfileProvider);
    final UserProfile? held = profile.value;
    if (held == null) {
      return Scaffold(body: QLoadingView.standard(context));
    }

    return VerifyEmailScreen(
      email: held.email,
      verifier: ref.watch(onboardingEmailVerifierProvider)(held.email),
      onOpenEmailApp: ref.watch(openEmailAppProvider),
      requestOnEntry: true,
      onVerified: () {
        ref
          ..invalidate(currentProfileProvider)
          ..invalidate(documentListControllerProvider)
          ..invalidate(unreadConversationsProvider);
        _leave(context, confirmed: true);
      },
      onBack: () => _leave(context, confirmed: false),
    );
  }
}
