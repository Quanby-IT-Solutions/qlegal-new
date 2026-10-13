import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Whether the signed-in account's email address is **known** to be unconfirmed (PAL-111).
///
/// The one seam for the limited experience: Home, the Documents and Messages gate, the
/// profile row and the document and message data providers all read this, so "unconfirmed"
/// has one definition. **Only an explicit `emailVerified: false` from the profile counts.**
/// While the profile loads, or when it could not be read, this is false: an account must
/// never be shown as locked on the strength of a request that has not answered, because the
/// server's own guard is the authority and still refuses what it should (see
/// `FailureKind.emailUnconfirmed`).
final Provider<bool> isEmailUnconfirmedProvider = Provider<bool>(
  (Ref ref) =>
      ref.watch(currentProfileProvider).value?.isEmailVerified == false,
);

/// Sends an unconfirmed account to the email code step before [then] runs, and returns
/// whether the caller may carry on (PAL-111).
///
/// A confirmed account returns `true` at once and sees nothing, so every call site reads
/// the same whoever the user is. The code step is **pushed** and pops `true` only once the
/// address is confirmed; backing out returns `false`, so "Start a request" or "Verify my
/// identity" simply does not start.
///
/// Reads the container from [context] rather than taking a `WidgetRef`, so router
/// callbacks, which have a `BuildContext` and nothing else, use it unchanged.
Future<bool> confirmEmailFirst(BuildContext context) async {
  final ProviderContainer container = ProviderScope.containerOf(context);
  if (!container.read(isEmailUnconfirmedProvider)) return true;
  final bool? confirmed = await context.push<bool>(AppRoutes.confirmEmail);
  return confirmed ?? false;
}

/// Shows [child] to a confirmed account and a locked state to an unconfirmed one.
///
/// **The child is not built while locked**, which is the point: Documents and Messages
/// fetch in their own `build`, and the server answers 403 to both, so the only way not to
/// make the call is not to build the screen that makes it.
class EmailConfirmationGate extends ConsumerWidget {
  const EmailConfirmationGate({super.key, required this.child, this.onBack});

  final Widget child;

  /// Draws a Back control and a Scaffold, for a pushed route. Null for a tab, whose shell
  /// already supplies both.
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // **Waiting is not "confirmed".** The child fetches in its own `build`, so showing it
    // while the profile is still in flight would make the very request this gate exists to
    // prevent, for the first frames of an unconfirmed account. A failed profile read
    // (`null`) is not waiting: the server's guard is the authority then, and the interceptor
    // catches what it refuses.
    final AsyncValue<UserProfile?> profile = ref.watch(currentProfileProvider);
    if (profile.isLoading && !profile.hasValue) {
      return Center(child: QLoadingView.standard(context));
    }
    if (!ref.watch(isEmailUnconfirmedProvider)) return child;
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final Widget body = SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: QReadableWidth(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Semantics(
                header: true,
                child: Text(
                  l10n.gateEmailTitle,
                  style: theme.textTheme.headlineSmall,
                  textAlign: TextAlign.center,
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                l10n.gateEmailBody,
                style: theme.textTheme.bodyLarge,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpacing.lg),
              QButton.primary(
                key: const Key('email-gate-confirm'),
                label: l10n.homeConfirmEmailAction,
                onPressed: () => confirmEmailFirst(context),
                analyticsAction: 'email_gate_confirm',
              ),
            ],
          ),
        ),
      ),
    );
    if (onBack == null) return body;
    return Scaffold(
      body: Column(
        children: <Widget>[
          SafeArea(
            bottom: false,
            child: Align(
              alignment: Alignment.centerLeft,
              child: QBackControl(label: l10n.commonBack, onPressed: onBack!),
            ),
          ),
          Expanded(child: body),
        ],
      ),
    );
  }
}
