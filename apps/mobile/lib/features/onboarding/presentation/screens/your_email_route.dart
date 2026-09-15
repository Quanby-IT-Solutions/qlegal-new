import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/step_back.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut_provider.dart';
import 'package:mobile/features/onboarding/data/http_email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_route.dart';
import 'package:mobile/features/onboarding/presentation/sign_up_hand_off.dart';
import 'package:mobile/services/api/api_client.dart';

part 'your_email_route.g.dart';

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
  // The two calls `apps/web` makes immediately after sign-up, so an account made on a
  // phone arrives in the same shape as one made in a browser (`WN-100`).
  onAccountCreated: () => ref.read(profileClientProvider).ensureClientProfile(),
  onProfileNames: (RegistrationDetails details) => ref
      .read(profileClientProvider)
      .updateNameParts(
        firstName: details.firstName,
        middleName: details.middleName,
        lastName: details.profileLastName,
      ),
);

/// Wires [YourEmailScreen] to FND-6's draft store and the registrar.
class YourEmailRoute extends ConsumerStatefulWidget {
  const YourEmailRoute({super.key});

  static const String draftId = 'onb_your_email';
  static const String emailKey = 'email';

  @override
  ConsumerState<YourEmailRoute> createState() => _YourEmailRouteState();
}

class _YourEmailRouteState extends ConsumerState<YourEmailRoute> {
  Map<String, String>? _draft;
  bool _googleBusy = false;

  /// Takes the Google shortcut, which answers this screen and ONB-6 together.
  Future<void> _useGoogle() async {
    setState(() => _googleBusy = true);
    final ShortcutOutcome outcome = await ref
        .read(googleOnboardingShortcutProvider)
        .take();
    if (!mounted) return;
    setState(() => _googleBusy = false);

    switch (outcome) {
      case ShortcutTaken():
        // Screens 5 and 6 are answered: Google supplied the address and the proof that it
        // belongs to this user, which is the only thing screen 6 was ever asking.
        //
        // **But it may have signed an existing holder in, not signed a new one up.** This
        // went to the identity intro unconditionally, so a user whose ID the server has
        // already verified was sent back through verification. The server is asked rather
        // than assumed (`WN-130`).
        await _goAfterShortcut();
      case ShortcutCancelled():
        break;
      case ShortcutFailed():
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.signInWithGoogleUnavailable)),
        );
    }
  }

  /// Reads the server's verdict on this account, then routes on it.
  ///
  /// The profile is invalidated first: it is `keepAlive`, and the copy held from before
  /// this sign-in belongs to whoever was signed in then — which, on a fresh install, is
  /// nobody.
  Future<void> _goAfterShortcut() async {
    ref.invalidate(currentProfileProvider);
    bool verified = false;
    try {
      final UserProfile? profile = await ref.read(
        currentProfileProvider.future,
      );
      verified = profile?.identityStatus.isVerified ?? false;
    } on Object {
      // A profile we could not read is not a verification. Falls through to the identity
      // intro, which is the safe direction.
    }
    if (!mounted) return;
    // The intent is read here too, so the shortcut cannot disagree with screen 6 about
    // whether "just exploring" defers verification (`QA-ONB-2` AC 2).
    final String destination = await resolveSignUpHandOff(
      ref,
      isIdentityVerified: verified,
    );
    if (!mounted) return;
    // **`go`, not `push` — the stack is discarded on purpose.** Google has just created
    // the account: screens 4 to 6 are answered, so leaving them behind would let a
    // signed-in user walk back into a signup form for an account that exists. Screen 7's
    // back reads the session and returns them to the app instead.
    context.go(destination);
  }

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    final Map<String, String> values = await ref
        .read(draftStoreProvider)
        .read(YourEmailRoute.draftId);
    if (mounted) setState(() => _draft = values);
  }

  @override
  Widget build(BuildContext context) {
    final Map<String, String>? draft = _draft;
    if (draft == null) {
      return Scaffold(body: QLoadingView.standard(context));
    }

    return YourEmailScreen(
      initialEmail: draft[YourEmailRoute.emailKey] ?? '',
      onChanged: (String email) {
        ref.read(draftStoreProvider).save(
          YourEmailRoute.draftId,
          <String, String>{YourEmailRoute.emailKey: email},
        );
      },
      onUseGoogle: AppConfig.isGoogleSignInConfigured ? _useGoogle : null,
      isGoogleBusy: _googleBusy,
      onSubmit: (String email, String password) async {
        // The name parts ONB-4 collected. Read at submission rather than held in state,
        // because the user can go back and change them.
        final Map<String, String> name = await ref
            .read(draftStoreProvider)
            .read(YourNameRoute.draftId);
        return ref
            .read(emailRegistrarProvider)
            .submit(
              RegistrationDetails(
                firstName: name[YourNameRoute.firstNameKey] ?? '',
                middleName: name[YourNameRoute.middleNameKey] ?? '',
                lastName: name[YourNameRoute.lastNameKey] ?? '',
                suffix: name[YourNameRoute.suffixKey] ?? '',
                email: email,
              ),
              // Beside the details, not inside them: FR-AU-08 forbids a credential in a
              // field, and AUTH-1's storage audit checks.
              password,
            );
      },
      onAdvance: () => context.push(AppRoutes.verifyEmail),
      // AC 3: the address travels with the user. Retyping what you just typed, to be
      // told you had typed it before, is the part that makes a duplicate feel like a
      // telling-off.
      onSignInWith: (String email) => context.go(
        Uri(
          path: AppRoutes.login,
          queryParameters: <String, String>{'email': email},
        ).toString(),
      ),
      onBack: () => stepBack(context, AppRoutes.yourName),
    );
  }
}
