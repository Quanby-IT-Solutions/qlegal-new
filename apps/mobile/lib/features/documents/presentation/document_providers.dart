import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/page_combiner.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/services/api/api_client.dart';

part 'document_providers.g.dart';

/// The platform pickers (DOC-1).
@Riverpod(keepAlive: true)
DocumentPicker documentPicker(Ref ref) => const PlatformDocumentPicker();

/// **The per-file limit is stated only when one is configured** — Annex E open item #8 owns
/// the client-facing size, and `UploadConstraints.undecided()` is what says so rather than
/// guessing. The type list is transcribed from the server's own bucket rules.
///
/// **The aggregate cap is the contract's and is applied** (NPR-1). That one the contract
/// does decide, the create route enforces it, and the client chooses between its two tiers —
/// so refusing before the upload spends the user's data is the honest thing to do.
///
/// **Read from the draft, which is where the choice is recorded.** It used to come from
/// `GET /document-review-requests/upload-limit/payment-status`, back when the cap was bought
/// rather than chosen; that endpoint no longer exists.
@riverpod
DocumentIntake documentIntake(Ref ref) => DocumentIntake(
  picker: ref.watch(documentPickerProvider),
  uploads: ref.watch(uploadManagerProvider),
  combiner: HttpPageCombiner(ref.watch(dioProvider)),
  constraints: UploadConstraints(
    // **Null until the draft has actually been read, never the base cap.** The two differ
    // exactly where it matters: a client who chose 50 MB and whose draft has not loaded yet
    // would be refused locally at 25 for an upload the server would have accepted. A cap
    // nobody has stated is not a cap, so the server decides until the draft says otherwise.
    //
    // **And null for a consultation, because the request has no aggregate cap at all.**
    // `assertClientUploadFiles` is called with `skipTotalSizeLimit: appointmentPurpose ===
    // "consultation"` on create, and web threads the same exemption through its upload step
    // as `skipTotalUploadLimit={isConsultation}`. Mobile enforced the cap on every purpose,
    // so a consultation was refused locally at 25 MB for an upload the server would have
    // accepted — and then offered the 50 MB cap as the remedy, which would have put a
    // Qredit on the ENP's quote to raise a limit that was never going to apply.
    // The decision itself is [RequestDraft.aggregateUploadMaxBytes], shared with the screen.
    aggregateMaxBytes: ref
        .watch(requestDraftControllerProvider)
        .value
        ?.aggregateUploadMaxBytes,
    // The request's other documents count too (MUL-3): the cap is the request's.
    attachedBytes:
        ref.watch(requestDraftControllerProvider).value?.attachedBytes ?? 0,
  ),
);
