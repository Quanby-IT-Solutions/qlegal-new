import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/features/request/data/booking_invite.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_screen.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/services/api/api_client.dart';

part 'booking_invite_route.g.dart';

/// The booking-invite transport (WIR-5). **A real one** — the route is anonymous and takes
/// an optional session, verified by reading the handler (`WN-069`).
@Riverpod(keepAlive: true)
BookingInviteClient bookingInviteClient(Ref ref) =>
    HttpBookingInviteClient(ref.watch(dioProvider));

/// Resolves one token. Keyed on the token so a second link does not show the first's notary.
@riverpod
Future<ResolvedBookingInvite> resolvedBookingInvite(
  Ref ref,
  String? token,
) async {
  if (token == null || token.isEmpty) {
    return const ResolvedBookingInvite(
      outcome: BookingInviteOutcome.notFoundOrExpired,
    );
  }
  return ref.read(bookingInviteClientProvider).resolve(token);
}

/// A notary's booking link, wired (WIR-5).
class BookingInviteRoute extends ConsumerWidget {
  const BookingInviteRoute({
    super.key,
    required this.token,
    required this.onFindNotary,
    required this.onBack,
  });

  final String? token;
  final VoidCallback onFindNotary;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<ResolvedBookingInvite> resolved = ref.watch(
      resolvedBookingInviteProvider(token),
    );

    return BookingInviteScreen(
      isResolving: resolved.isLoading,
      invite:
          resolved.value ??
          // A thrown error is not a verdict on the link. The client already maps every
          // transport failure to `couldNotCheck`; this is the belt to that brace.
          const ResolvedBookingInvite(
            outcome: BookingInviteOutcome.couldNotCheck,
          ),
      onFindNotary: onFindNotary,
      onRetry: () => ref.invalidate(resolvedBookingInviteProvider(token)),
      onContinue: (ResolvedBookingInvite invite) async {
        // The draft is REQ-1's, not a second store: the wizard already persists to the
        // encrypted vault, and the notary chosen by a link is the same field as the notary
        // chosen from the directory.
        final RequestDraftController draft = ref.read(
          requestDraftControllerProvider.notifier,
        );
        final RequestDraft? current = ref
            .read(requestDraftControllerProvider)
            .value;
        await draft.record(
          (current ?? const RequestDraft()).copyWith(
            notaryId: invite.enpId,
            notaryName: invite.fullName,
          ),
        );
        onFindNotary();
      },
    );
  }
}
