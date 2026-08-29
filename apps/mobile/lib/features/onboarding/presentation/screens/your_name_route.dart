import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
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
  static const String lastNameKey = 'lastName';

  @override
  ConsumerState<YourNameRoute> createState() => _YourNameRouteState();
}

class _YourNameRouteState extends ConsumerState<YourNameRoute> {
  Map<String, String>? _draft;
  bool _googleBusy = false;

  /// Takes the Google shortcut past screens 4, 5 and 6.
  ///
  /// **Skipping ONB-6 is legitimate here and only here.** Screen 6 exists to prove the user
  /// controls the address; Google has already proved it, and the account Better Auth links
  /// arrives with `emailVerified` set by the provider. Skipping it after a *typed* address
  /// would be the opposite — asserting a fact nobody checked.
  Future<void> _useGoogle() async {
    setState(() => _googleBusy = true);
    final GoogleIdentity identity = await ref
        .read(googleIdentityProviderProvider)
        .identify();
    if (!mounted) return;

    switch (identity) {
      // Backing out of the account sheet is an ordinary thing to do, not a fault. The
      // screen simply returns to what it was, with the fields still there to type into.
      case GoogleIdentityCancelled():
        setState(() => _googleBusy = false);
      case GoogleIdentityUnavailable():
        setState(() => _googleBusy = false);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.signInWithGoogleUnavailable)),
        );
      case GoogleIdentityToken(
        :final String idToken,
        :final String? displayName,
      ):
        try {
          final Session session = await ref
              .read(authClientProvider)
              .exchangeGoogleIdToken(idToken);
          await ref.read(sessionControllerProvider).adopt(session);

          // Written to the same draft the typed path uses, so everything downstream reads
          // one shape and neither knows nor cares which way the name arrived.
          await _saveNameFrom(displayName);

          if (!mounted) return;
          setState(() => _googleBusy = false);
          context.go(AppRoutes.identityIntro);
        } on Object {
          if (!mounted) return;
          setState(() => _googleBusy = false);
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(context.l10n.signInWithGoogleUnavailable)),
          );
        }
    }
  }

  /// Splits a Google display name into the two fields ONB-4 collects.
  ///
  /// **Everything before the last space is the given name.** That is wrong for some names
  /// and right for most, and it is only ever a *prefill*: SET-1 lets the user correct it,
  /// and nothing here is shown to them as a decision the app has made about who they are.
  /// A name that cannot be split is stored whole in the first field rather than guessed at.
  Future<void> _saveNameFrom(String? displayName) async {
    final String full = (displayName ?? '').trim();
    if (full.isEmpty) return;
    final int cut = full.lastIndexOf(' ');
    final String first = cut == -1 ? full : full.substring(0, cut).trim();
    final String last = cut == -1 ? '' : full.substring(cut + 1).trim();
    await ref.read(draftStoreProvider).save(
      YourNameRoute.draftId,
      <String, String>{
        YourNameRoute.firstNameKey: first,
        YourNameRoute.lastNameKey: last,
      },
    );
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
      initialLastName: draft[YourNameRoute.lastNameKey] ?? '',
      onChanged: (String first, String last) {
        ref.read(draftStoreProvider).save(
          YourNameRoute.draftId,
          <String, String>{
            YourNameRoute.firstNameKey: first,
            YourNameRoute.lastNameKey: last,
          },
        );
      },
      onUseGoogle: AppConfig.isGoogleSignInConfigured ? _useGoogle : null,
      isGoogleBusy: _googleBusy,
      onContinue: (String first, String last) =>
          context.go(AppRoutes.yourEmail),
      onBack: () => context.go(AppRoutes.chooseOption),
    );
  }
}
