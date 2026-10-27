import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/sign_out_confirmation.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/terms_acceptance_client.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/onboarding/presentation/screens/terms_acceptance_screen.dart';
import 'package:mobile/features/onboarding/presentation/terms_acceptance.dart';
import 'package:mobile/features/settings/domain/legal_document.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/identity_review.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// Wires [TermsAcceptanceScreen] to the acceptance request (SHIP-13).
///
/// Three outcomes, in the order the web's platform entry step has them:
///
/// * **Accepted.** The profile is re-read so `termsAcceptedAt` is set before the router
///   looks again, then the user goes to Home. The redirect that brought them here sees an
///   account that no longer owes the step and lets them through.
/// * **Identity not verified yet.** The server refuses to record the acceptance until it is
///   (`PLATFORM_ENTRY_KYC_DETAIL`). The user is sent to the existing identity check, behind
///   the email code step it needs (as Settings' "Verify my identity" does), and the router
///   brings them back here afterwards, because they still owe the step.
/// * **Anything else.** The app's own words for the failure, on the step, with the button
///   live again.
class TermsAcceptanceRoute extends ConsumerStatefulWidget {
  const TermsAcceptanceRoute({super.key});

  @override
  ConsumerState<TermsAcceptanceRoute> createState() =>
      _TermsAcceptanceRouteState();
}

class _TermsAcceptanceRouteState extends ConsumerState<TermsAcceptanceRoute> {
  bool _submitting = false;
  bool _checking = false;
  String? _error;

  Future<void> _accept() async {
    if (_submitting) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    final AppL10n l10n = context.l10n;
    try {
      final TermsAcceptance result = await ref
          .read(termsAcceptanceClientProvider)
          .accept();
      if (!mounted) return;
      switch (result) {
        case TermsAcceptance.identityRequired:
          setState(() => _submitting = false);
          // **Not while a person is reviewing it** (MQA-2). The server refuses this until
          // the review ends, and verifying again is refused too; sending the user back
          // through the steps ended at the same pending screen, whose way out led here.
          // Re-read, so a review that started a moment ago counts; the step then waits.
          ref.invalidate(currentProfileProvider);
          final UserProfile? profile = await ref.read(
            currentProfileProvider.future,
          );
          if (!mounted || profile?.identityStatus.isUnderReview == true) return;
          if (!await confirmEmailFirst(context) || !mounted) return;
          context.push(AppRoutes.identityIntro);
        case TermsAcceptance.accepted:
          // Awaited, so the router's next look at the profile sees the acceptance. A
          // refresh that fails reads as "no profile", which owes nothing, so Home is still
          // reached and the server's guard remains the authority.
          ref.invalidate(currentProfileProvider);
          await ref.read(currentProfileProvider.future);
          if (!mounted) return;
          context.go(AppRoutes.home);
      }
    } on Object catch (error) {
      if (!mounted) return;
      final QFailure failure =
          failureOf(error) ?? FailureMapper.of(FailureKind.unknown);
      setState(() {
        _submitting = false;
        _error = FailureCopy.of(l10n, failure).body;
      });
    }
  }

  /// The shared "Check again" (PAL-92), so this step cannot disagree with Settings and Home
  /// about what it does. A passed review re-renders the step without the notice.
  Future<void> _checkAgain() async {
    if (_checking) return;
    setState(() => _checking = true);
    await checkIdentityAgain(context, ref);
    if (mounted) setState(() => _checking = false);
  }

  @override
  Widget build(BuildContext context) {
    return TermsAcceptanceScreen(
      isSubmitting: _submitting,
      errorMessage: _error,
      isUnderReview:
          ref
              .watch(currentProfileProvider)
              .value
              ?.identityStatus
              .isUnderReview ??
          false,
      onCheckAgain: _checkAgain,
      isCheckingAgain: _checking,
      onReadTerms: () => context.push(
        AppRoutes.settingsLegalDocumentFor(LegalDocumentKind.termsOfUse.slug),
      ),
      onReadPrivacy: () => context.push(
        AppRoutes.settingsLegalDocumentFor(
          LegalDocumentKind.privacyPolicy.slug,
        ),
      ),
      onAccept: _accept,
      onSignOut: () => confirmAndSignOut(context, ref),
    );
  }
}
