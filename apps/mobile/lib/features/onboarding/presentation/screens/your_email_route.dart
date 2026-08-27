import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';

part 'your_email_route.g.dart';

/// The registrar. Refuses until AUTH-1's transport lands (`R-01`) — see [EmailRegistrar].
@Riverpod(keepAlive: true)
EmailRegistrar emailRegistrar(Ref ref) => const UnavailableEmailRegistrar();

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
