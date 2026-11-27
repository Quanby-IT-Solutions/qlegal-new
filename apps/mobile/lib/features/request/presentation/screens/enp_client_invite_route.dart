import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/features/request/data/enp_client_invite.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/enp_client_invite_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/services/api/api_client.dart';

part 'enp_client_invite_route.g.dart';

/// The invite transport. **A real one** — the contract declares `resolve` with `security:
/// []` and the controller carries `@AllowAnonymous()`, so a stranger with a camera gets a
/// real answer, which is the only way a QR a notary hands out can work.
@Riverpod(keepAlive: true)
EnpClientInviteClient enpClientInviteClient(Ref ref) =>
    HttpEnpClientInviteClient(ref.watch(dioProvider));

/// Resolves one token. Keyed on the token so a second QR never shows the first's notary.
@riverpod
Future<ResolvedEnpClientInvite> resolvedEnpClientInvite(
  Ref ref,
  String? token,
) async {
  if (token == null || token.isEmpty) {
    return const ResolvedEnpClientInvite(
      outcome: EnpClientInviteOutcome.notFoundOrExpired,
    );
  }
  return ref.read(enpClientInviteClientProvider).resolve(token);
}

/// An independent notary's client-invite QR, wired.
///
/// Mirrors `BookingInviteRoute` deliberately: the two links are different, but what
/// happens once one resolves is the same decision — the notary goes on REQ-1's draft, and
/// the wizard takes it from there. Web does exactly this with
/// `writeEnpClientInviteTarget` followed by a push to its upload step.
class EnpClientInviteRoute extends ConsumerWidget {
  const EnpClientInviteRoute({
    super.key,
    required this.token,
    required this.onFindNotary,
  });

  final String? token;

  /// Where continuing lands, and also the way out of a dead link.
  final VoidCallback onFindNotary;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<ResolvedEnpClientInvite> resolved = ref.watch(
      resolvedEnpClientInviteProvider(token),
    );

    return EnpClientInviteScreen(
      isResolving: resolved.isLoading,
      invite:
          resolved.value ??
          // A thrown error is not a verdict on the link. The client maps every transport
          // failure to `couldNotCheck` already; this is the belt to that brace.
          const ResolvedEnpClientInvite(
            outcome: EnpClientInviteOutcome.couldNotCheck,
          ),
      onFindNotary: onFindNotary,
      onRetry: () => ref.invalidate(resolvedEnpClientInviteProvider(token)),
      onContinue: (ResolvedEnpClientInvite invite) async {
        // The draft is REQ-1's, not a second store: a notary chosen by a QR is the same
        // field as a notary chosen from the directory, which is what makes the rest of
        // the wizard work unchanged.
        final RequestDraftController draft = ref.read(
          requestDraftControllerProvider.notifier,
        );
        final RequestDraft? current = ref
            .read(requestDraftControllerProvider)
            .value;
        await draft.record(
          (current ?? const RequestDraft()).copyWith(
            notaryId: invite.enpId,
            notaryName: invite.displayName,
          ),
        );
        onFindNotary();
      },
    );
  }
}
