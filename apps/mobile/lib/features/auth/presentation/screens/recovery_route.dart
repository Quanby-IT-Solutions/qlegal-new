import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_email_screen.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_screen.dart';

/// Wires the recovery chooser to the Client-owned bits it depends on (AUTH-3).
class RecoveryRouteScreen extends ConsumerWidget {
  const RecoveryRouteScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final RecoveryOptions options = RecoveryOptions(
      support: SupportContact.fromConfig(),
      // FND-4 owns whether a chat provider exists; AUTH-3 only asks.
      hasChatProvider: ref.watch(supportChatOpenerProvider) != null,
      canSendResetEmail: true,
    );

    return RecoveryScreen(
      options: options,
      onBack: () => context.go(AppRoutes.login),
      onChoose: (RecoveryRoute route) {
        switch (route) {
          case RecoveryRoute.email:
            context.go(AppRoutes.recoveryEmail);
          case RecoveryRoute.call:
            // FND-4's dialler, not a second implementation. The URI strips the display
            // formatting the Client will supply — `(02) 8888 1234` has to dial as digits.
            final Uri? uri = options.support.dialUri;
            if (uri != null) ref.read(supportDiallerProvider)(uri);
          case RecoveryRoute.chat:
            // FND-4's opener, called with FND-4's context — the same pair the support
            // sheet uses, so a chat started here arrives knowing where the user is
            // (FR-SUP-03) rather than opening a blank conversation. Unreachable today:
            // the opener is null while INT-09 is unselected, so the card is drawn as
            // unavailable and `onChoose` is never called for it.
            ref
                .read(supportChatOpenerProvider)
                ?.call(ref.read(supportContextControllerProvider));
        }
      },
    );
  }
}

/// The reset-by-email step.
class RecoveryEmailRoute extends ConsumerWidget {
  const RecoveryEmailRoute({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => RecoveryEmailScreen(
    onSend: (String email) =>
        ref.read(recoveryClientProvider).sendResetEmail(email),
    onBack: () => context.go(AppRoutes.recovery),
    // SF-26's forward path out of the sent state: back to all three routes, not just a
    // resend that would keep failing for someone who typed the wrong address.
    onTryAnotherWay: () => context.go(AppRoutes.recovery),
  );
}
