import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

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
      onContinue: (String first, String last) =>
          context.go(AppRoutes.onboarding),
      onBack: () => context.go(AppRoutes.chooseOption),
    );
  }
}
