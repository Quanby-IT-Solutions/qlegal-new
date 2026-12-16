import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/apple_sign_in.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/step_back.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_screen.dart';
import 'package:mobile/features/onboarding/presentation/sign_up_hand_off.dart';

/// Wires [YourNameScreen] to FND-6's draft store (FR-ON-RES-02).
///
/// A separate widget rather than a closure in the router, because restoring a draft is
/// asynchronous — the store is Keychain-backed — and the screen must not be built with
/// empty fields and then repopulated underneath the user's cursor.
///
/// **The draft is written on every edit, not on leaving.** "Back" is not the only way off
/// a screen: the app can be backgrounded and killed, and a draft saved only on a
/// deliberate exit is a draft that survives exactly the case where it was not needed.
class YourNameRoute extends ConsumerStatefulWidget {
  const YourNameRoute({super.key});

  /// The FND-6 draft key for this step.
  static const String draftId = 'onb_your_name';

  static const String firstNameKey = 'firstName';
  static const String middleNameKey = 'middleName';
  static const String lastNameKey = 'lastName';
  static const String suffixKey = 'suffix';

  @override
  ConsumerState<YourNameRoute> createState() => _YourNameRouteState();
}

class _YourNameRouteState extends ConsumerState<YourNameRoute> {
  Map<String, String>? _draft;
  bool _googleBusy = false;
  bool _appleBusy = false;

  /// Takes the Google shortcut past screens 4, 5 and 6.
  ///
  /// The sequence itself lives in [GoogleOnboardingShortcut] because ONB-5 offers the same
  /// thing; this method is only what the screen does with the answer.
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
      // Backing out of the account sheet is an ordinary thing to do, not a fault. The
      // screen returns to what it was, with the fields still there to type into.
      case ShortcutCancelled():
        break;
      case ShortcutFailed():
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.signInWithGoogleUnavailable)),
        );
    }
  }

  /// Takes the Sign in with Apple shortcut; what follows is identical to Google's.
  Future<void> _useApple() async {
    setState(() => _appleBusy = true);
    final AppleSignInOutcome outcome = await ref
        .read(appleSignInProvider)
        .run();
    if (!mounted) return;
    setState(() => _appleBusy = false);

    switch (outcome) {
      case AppleSignedIn():
        await _goAfterShortcut();
      case AppleSignInCancelled():
        break;
      case AppleSignInFailed():
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.signInWithAppleUnavailable)),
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
        .read(YourNameRoute.draftId);
    if (mounted) setState(() => _draft = values);
  }

  @override
  Widget build(BuildContext context) {
    final Map<String, String>? draft = _draft;
    if (draft == null) {
      // FR-GEN-09: never an unexplained blank screen, even for the moment a Keychain
      // read takes.
      return Scaffold(body: QLoadingView.standard(context));
    }

    return YourNameScreen(
      initialFirstName: draft[YourNameRoute.firstNameKey] ?? '',
      initialMiddleName: draft[YourNameRoute.middleNameKey] ?? '',
      initialLastName: draft[YourNameRoute.lastNameKey] ?? '',
      initialSuffix: draft[YourNameRoute.suffixKey] ?? '',
      onChanged: (String first, String middle, String last, String suffix) {
        ref
            .read(draftStoreProvider)
            .save(YourNameRoute.draftId, <String, String>{
              YourNameRoute.firstNameKey: first,
              YourNameRoute.middleNameKey: middle,
              YourNameRoute.lastNameKey: last,
              YourNameRoute.suffixKey: suffix,
            });
      },
      onUseGoogle: AppConfig.isGoogleSignInConfigured ? _useGoogle : null,
      isGoogleBusy: _googleBusy,
      onUseApple: AppConfig.isAppleSignInOffered ? _useApple : null,
      isAppleBusy: _appleBusy,
      onContinue: (String first, String middle, String last, String suffix) =>
          context.push(AppRoutes.yourEmail),
      onSignIn: () => context.go(AppRoutes.login),
      onBack: () => stepBack(context, AppRoutes.chooseOption),
    );
  }
}
