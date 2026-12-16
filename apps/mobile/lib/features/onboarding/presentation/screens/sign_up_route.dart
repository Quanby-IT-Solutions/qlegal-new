import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut_provider.dart';
import 'package:mobile/features/onboarding/data/http_email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/screens/sign_up_screen.dart';
import 'package:mobile/features/onboarding/presentation/sign_up_hand_off.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/domain/legal_document.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';

part 'sign_up_route.g.dart';

/// The registrar, against BEN-6's route (`WN-088`).
///
/// This was the last refusing seam on the critical path: it returned `FailureKind.unknown`
/// for every address, so no user had ever reached Annex A screen 6.
@Riverpod(keepAlive: true)
EmailRegistrar emailRegistrar(Ref ref) => HttpEmailRegistrar(
  dio: ref.watch(dioProvider),
  authClient: ref.watch(authClientProvider),
  onSession: (Session session) =>
      ref.read(sessionControllerProvider).adopt(session),
  onAccountCreated: () => ref.read(profileClientProvider).ensureClientProfile(),
  onProfileNames: (RegistrationDetails details) => ref
      .read(profileClientProvider)
      .updateNameParts(
        firstName: details.firstName,
        middleName: details.middleName,
        lastName: details.profileLastName,
      ),
);

/// The single sign-up page, wired: registration, the Google shortcut, the legal links
/// and the hand-off to email verification or the app.
class SignUpRoute extends ConsumerStatefulWidget {
  const SignUpRoute({super.key});

  /// Where the address is kept for "Verify your email" to read. The id predates the
  /// redesign (it was the old email step's draft) and is kept so an in-flight sign-up
  /// on an updated install still finds it.
  static const String draftId = 'onb_your_email';
  static const String emailKey = 'email';

  @override
  ConsumerState<SignUpRoute> createState() => _SignUpRouteState();
}

class _SignUpRouteState extends ConsumerState<SignUpRoute> {
  bool _googleBusy = false;
  String? _initialEmail;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    final Map<String, String> draft = await ref
        .read(draftStoreProvider)
        .read(SignUpRoute.draftId);
    if (mounted) {
      setState(() => _initialEmail = draft[SignUpRoute.emailKey] ?? '');
    }
  }

  Future<void> _handOff() async {
    final String destination = await resolveSignUpHandOff(
      ref,
      isIdentityVerified: false,
    );
    if (!mounted) return;
    if (destination == AppRoutes.identityIntro) {
      context.push(AppRoutes.verifyEmail);
      return;
    }
    context.go(destination);
  }

  Future<void> _useGoogle() async {
    setState(() => _googleBusy = true);
    final ShortcutOutcome outcome = await ref
        .read(googleOnboardingShortcutProvider)
        .take();
    if (!mounted) return;
    setState(() => _googleBusy = false);
    switch (outcome) {
      case ShortcutTaken():
        await _goAfterShortcut();
      case ShortcutCancelled():
        break;
      case ShortcutFailed():
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.signInWithGoogleUnavailable)),
        );
    }
  }

  Future<void> _goAfterShortcut() async {
    ref.invalidate(currentProfileProvider);
    bool verified = false;
    try {
      final UserProfile? profile = await ref.read(
        currentProfileProvider.future,
      );
      verified = profile?.identityStatus.isVerified ?? false;
    } on Object {
      // Unknown is treated as unverified: the identity step will say if it is done.
    }
    if (!mounted) return;
    final String destination = await resolveSignUpHandOff(
      ref,
      isIdentityVerified: verified,
    );
    if (!mounted) return;
    context.go(destination);
  }

  void _openLegal(LegalDocumentKind kind) =>
      context.push(AppRoutes.settingsLegalDocumentFor(kind.slug));

  @override
  Widget build(BuildContext context) {
    final String? initialEmail = _initialEmail;
    if (initialEmail == null) {
      return Scaffold(body: QLoadingView.standard(context));
    }
    return SignUpScreen(
      initialEmail: initialEmail,
      onEmailChanged: (String email) => ref.read(draftStoreProvider).save(
        SignUpRoute.draftId,
        <String, String>{SignUpRoute.emailKey: email},
      ),
      onSubmit: (RegistrationDetails details, String password) async {
        await ref.read(draftStoreProvider).save(
          SignUpRoute.draftId,
          <String, String>{SignUpRoute.emailKey: details.email},
        );
        return ref.read(emailRegistrarProvider).submit(details, password);
      },
      onAdvance: _handOff,
      onSignInWith: (String email) => context.go(
        Uri(
          path: AppRoutes.login,
          queryParameters: <String, String>{'email': email},
        ).toString(),
      ),
      onLogin: () =>
          context.canPop() ? context.pop() : context.go(AppRoutes.login),
      onGoogle: AppConfig.isGoogleSignInConfigured ? _useGoogle : null,
      isGoogleBusy: _googleBusy,
      onOpenTerms: () => _openLegal(LegalDocumentKind.termsOfUse),
      onOpenPrivacy: () => _openLegal(LegalDocumentKind.privacyPolicy),
    );
  }
}
