import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/step_back.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/http_email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/presentation/sign_up_hand_off.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_route.dart';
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

  /// **The email code step is back, in a new shape** (PAL-111; it was removed by
  /// CON-DEV-10 on 2026-10-10, when the server verified every new address on creation).
  ///
  /// A phone sign-up now starts with its address **unconfirmed** (`X-Qlegal-Client:
  /// mobile`), so a user who will go on to identity verification confirms it first: the
  /// server refuses an identity check to an unconfirmed address. The destination and the
  /// push-or-replace choice are still `resolveSignUpHandOff`'s:
  ///
  /// * **"I'm just exploring"** resolves to Home and skips the step. The account is left
  ///   unconfirmed and gets the limited Home, the same state "Verify later" leaves.
  /// * **Everyone else** resolves to identity verification, which is now reached *through*
  ///   Verify email (pushed, so Back still walks the signup screens). Verify email sends
  ///   the hand-off on to identity itself once the code is right.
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
      onAdvance: _handOff,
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
