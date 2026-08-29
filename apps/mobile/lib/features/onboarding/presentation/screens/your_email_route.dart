import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut_provider.dart';
import 'package:mobile/features/onboarding/data/http_email_registrar.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
import 'package:mobile/services/api/api_client.dart';

part 'your_email_route.g.dart';

/// The registrar, against BEN-6's route (`WN-088`).
///
/// This was the last refusing seam on the critical path: it returned `FailureKind.unknown`
/// for every address, so no user had ever reached Annex A screen 6.
@Riverpod(keepAlive: true)
EmailRegistrar emailRegistrar(Ref ref) =>
    HttpEmailRegistrar(ref.watch(dioProvider));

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
        context.go(AppRoutes.identityIntro);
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
      onSubmit: (String email) =>
          ref.read(emailRegistrarProvider).submit(email),
      onAdvance: () => context.go(AppRoutes.verifyEmail),
      // AC 3: the address travels with the user. Retyping what you just typed, to be
      // told you had typed it before, is the part that makes a duplicate feel like a
      // telling-off.
      onSignInWith: (String email) => context.go(
        Uri(
          path: AppRoutes.login,
          queryParameters: <String, String>{'email': email},
        ).toString(),
      ),
      onBack: () => context.go(AppRoutes.yourName),
    );
  }
}
