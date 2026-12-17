import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/request/data/enp_client_invite.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/enp_client_invite_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/session_mode_sheet.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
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
/// "Upload +" puts the notary on REQ-1's draft (a notary chosen by a QR is the same field
/// as one chosen from the directory) and opens the session mode sheet straight away, with
/// who the client is booking with at its top. The old four-step "Add document" wizard is
/// not on this path any more: once a mode is chosen, Home's + flow continues at its
/// documents step, exactly as the Book sheet's Notarization does.
///
/// Closing the sheet asks first; "Cancel upload" takes the notary off the draft and
/// leaves through [onDone], back to where the scan started.
class EnpClientInviteRoute extends ConsumerWidget {
  const EnpClientInviteRoute({
    super.key,
    required this.token,
    required this.onFindNotary,
    required this.onDone,
  });

  final String? token;

  /// The way out of a link that did not resolve: the directory.
  final VoidCallback onFindNotary;

  /// Where the flow lands once the mode is chosen (Home, whose + flow shows the
  /// documents step) or the upload is cancelled.
  final VoidCallback onDone;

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
      onContinue: (ResolvedEnpClientInvite invite) =>
          uploadToInvitedEnp(context, ref, invite, onDone: onDone),
    );
  }
}

/// "Upload +" on a resolved invite.
///
/// A client who is not verified, or whose email is unconfirmed, gets the same explanation
/// the + button gives (the notary stays on the draft for when they come back).
Future<void> uploadToInvitedEnp(
  BuildContext context,
  WidgetRef ref,
  ResolvedEnpClientInvite invite, {
  required VoidCallback onDone,
}) async {
  final RequestDraftController drafts = ref.read(
    requestDraftControllerProvider.notifier,
  );
  // Awaited, so a draft still loading from storage cannot land on top of this one.
  final RequestDraft current = await ref.read(
    requestDraftControllerProvider.future,
  );
  await drafts.record(
    current
        .withPurpose(AppointmentPurpose.notarization)
        .copyWith(notaryId: invite.enpId, notaryName: invite.displayName),
  );
  if (!context.mounted) return;

  final bool verified =
      ref.read(currentProfileProvider).value?.identityStatus.isVerified ??
      false;
  if (!verified || ref.read(isEmailUnconfirmedProvider)) {
    await startRequest(context, ref, isVerified: verified);
    return;
  }

  final SessionMode? mode = await showSessionModeSheet(
    context,
    enp: SessionModeEnp(name: invite.displayName, photoUrl: invite.photoUrl),
  );
  if (!context.mounted) return;
  if (mode == null) {
    // "Cancel upload": the notary leaves the draft, and the client needs the QR again.
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    await drafts.record(draft.withoutNotary());
    onDone();
    return;
  }
  ref.read(serviceSheetDocumentsDoneProvider.notifier).clear();
  ref.read(serviceSheetModeDoneProvider.notifier).mark();
  ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
  ref.read(serviceSelectSheetVisibilityProvider.notifier).open();
  onDone();
}
