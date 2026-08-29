import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_screen.dart';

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
        context.go(AppRoutes.identityIntro);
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
      onContinue: (String first, String middle, String last, String suffix) =>
          context.go(AppRoutes.yourEmail),
      onBack: () => context.go(AppRoutes.chooseOption),
    );
  }
}
