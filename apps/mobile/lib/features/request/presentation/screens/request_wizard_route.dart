import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/features/request/data/notary_directory.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

part 'request_wizard_route.g.dart';

/// The wizard's saved answers (SF-25, SF-21).
///
/// **FND-6's draft store, not a new one.** The store already lives in the encrypted vault
/// for exactly this reason: a request draft holds the document's name and the names and
/// email addresses of everyone being asked to sign, which is personal data at rest on a
/// device that gets lost.
@Riverpod(keepAlive: true)
class RequestDraftController extends _$RequestDraftController {
  static const String draftId = 'req_wizard';

  @override
  Future<RequestDraft> build() async => RequestDraft.fromDraftValues(
    await ref.read(draftStoreProvider).read(draftId),
  );

  /// Records a change **and persists it immediately**.
  ///
  /// Written on every change rather than on leaving a step: Back is not the only way off
  /// a screen — the app can be backgrounded and killed — and a draft saved only on a
  /// deliberate exit is one that survives exactly the case where it was not needed.
  Future<void> record(RequestDraft draft) async {
    state = AsyncData(draft);
    await ref.read(draftStoreProvider).save(draftId, draft.toDraftValues());
  }

  /// Clears the wizard once the request has been submitted.
  Future<void> clear() async {
    state = const AsyncData(RequestDraft());
    await ref.read(draftStoreProvider).clear(draftId);
  }
}

/// The booking transport (WIR-14). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
RequestClient requestClient(Ref ref) =>
    HttpRequestClient(ref.watch(dioProvider));

/// The chosen notary's priced document types (WIR-14, FR-REQ-01).
///
/// Keyed on the notary, because the prices are theirs: a single unkeyed provider would show
/// one ENP's price list beside another ENP's name.
@riverpod
Future<List<RequestDocumentType>> requestDocumentTypes(
  Ref ref,
  String? enpId,
) async {
  if (enpId == null || enpId == RequestDraft.autoAssignedNotary) {
    return const <RequestDocumentType>[];
  }
  return ref.read(requestClientProvider).documentTypes(enpId);
}

/// Submits the wizard, once (WIR-14, FR-REQ-02).
///
/// The key is written to the draft **before** the request is sent, so an app killed
/// mid-submission resumes knowing an attempt was made. That is the whole point: a key
/// generated after a successful response would only ever exist when it was not needed.
@Riverpod(keepAlive: true)
class RequestSubmissionController extends _$RequestSubmissionController {
  @override
  Future<SubmittedRequest?> build() async => null;

  Future<void> submit() async {
    if (state.isLoading && state.hasValue == false) return;
    final RequestDraft? draft = ref.read(requestDraftControllerProvider).value;
    if (draft == null) return;

    final RequestDraft marked = draft.copyWith(
      idempotencyKey: draft.idempotencyKey ?? RequestDraft.newIdempotencyKey(),
      wasSubmitted: true,
    );
    await ref.read(requestDraftControllerProvider.notifier).record(marked);

    state = const AsyncValue<SubmittedRequest?>.loading();
    state = await AsyncValue.guard<SubmittedRequest?>(
      () => ref.read(requestClientProvider).submit(marked),
    );
    // The draft is cleared only once an appointment exists. Clearing it on failure would
    // lose seven answers because one request timed out.
    if (state.hasValue && state.value != null) {
      await ref.read(requestDraftControllerProvider.notifier).clear();
    }
  }
}

/// The notary directory transport (WIR-1). **A real one** — `GET /appointments/directory`
/// carries `@AllowAnonymous()`, so `R-01` does not reach it.
@Riverpod(keepAlive: true)
NotaryDirectory notaryDirectory(Ref ref) =>
    HttpNotaryDirectory(ref.watch(dioProvider));

/// Where the cached directory lives.
///
/// Plain preferences, not the vault: a public directory of commissioned notaries says
/// nothing about the person holding the phone, and SEC-02's audit stays meaningful only
/// while the vault has few doors.
@Riverpod(keepAlive: true)
NotaryDirectoryCache notaryDirectoryCache(Ref ref) => NotaryDirectoryCache(
  PreferencesKeyValueStore(ref.watch(sharedPreferencesProvider)),
);

@Riverpod(keepAlive: true)
NotaryDirectoryLoader notaryDirectoryLoader(Ref ref) => NotaryDirectoryLoader(
  directory: ref.watch(notaryDirectoryProvider),
  cache: ref.watch(notaryDirectoryCacheProvider),
);

/// The notaries for the act the user has chosen (FR-REQ-03).
///
/// Keyed on the act, so choosing a different one refetches rather than showing the previous
/// act's notaries — the failure a single unkeyed provider would produce silently.
@riverpod
Future<NotaryDirectoryState> notaryDirectoryFor(
  Ref ref,
  NotarialAct? act,
  SessionMode? mode,
) => ref.read(notaryDirectoryLoaderProvider).load(act: act, mode: mode);

/// Which step the user is on. Not persisted: the *answers* are what matter, and a resumed
/// wizard opens at the first thing still missing rather than wherever the app happened to
/// die.
@riverpod
class RequestStepController extends _$RequestStepController {
  @override
  RequestStep build() => RequestStep.document;

  void goTo(RequestStep step) => state = step;
}

/// REQ-1's route — the destination ONB-3's `notarize` intent has pointed at since ONB-10.
class RequestWizardRoute extends ConsumerWidget {
  const RequestWizardRoute({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<RequestDraft> draft = ref.watch(
      requestDraftControllerProvider,
    );
    final RequestStep step = ref.watch(requestStepControllerProvider);

    return draft.when(
      // FR-GEN-09 — never an unexplained blank, even for the moment a vault read takes.
      loading: () => Scaffold(body: QLoadingView.standard(context)),
      error: (Object _, StackTrace _) => Scaffold(
        body: RequestWizardScreen(
          step: RequestStep.document,
          draft: const RequestDraft(),
          onBack: () => context.go(AppRoutes.home),
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
        ),
      ),
      data: (RequestDraft value) {
        // WIR-1 — the directory is fetched only when the user reaches the notary step.
        // Fetching it on wizard entry would spend a request on the majority of users who
        // abandon before choosing, and would be stale by the time they arrived.
        final AsyncValue<NotaryDirectoryState> directory =
            step == RequestStep.notary
            ? ref.watch(notaryDirectoryForProvider(value.act, value.mode))
            : const AsyncValue<NotaryDirectoryState>.data(
                NotaryDirectoryState.empty,
              );

        // WIR-14 — the notary's price list, fetched once the notary is known and only on
        // the step that shows it.
        final AsyncValue<List<RequestDocumentType>> types =
            step == RequestStep.review
            ? ref.watch(requestDocumentTypesProvider(value.notaryId))
            : const AsyncValue<List<RequestDocumentType>>.data(
                <RequestDocumentType>[],
              );
        final AsyncValue<SubmittedRequest?> submission = ref.watch(
          requestSubmissionControllerProvider,
        );
        final SubmittedRequest? sent = submission.value;

        // The confirmation replaces the wizard rather than sitting on top of it: the draft
        // is gone by now, so a Back into step 7 would land on an empty review.
        if (sent != null) {
          return Scaffold(
            body: RequestSentScreen(
              request: sent,
              onDone: () {
                ref.invalidate(requestSubmissionControllerProvider);
                context.go(AppRoutes.home);
              },
            ),
          );
        }

        return Scaffold(
          body: RequestWizardScreen(
            documentTypes: types.value ?? const <RequestDocumentType>[],
            areTypesLoading: types.isLoading,
            onTypesChanged: (List<String> ids) => ref
                .read(requestDraftControllerProvider.notifier)
                .record(value.copyWith(documentTypeIds: ids)),
            isSubmitting: submission.isLoading,
            // **DOC-1 joined to REQ-1** (`WN-170`). The upload's `fileObjectId`s are what
            // `POST /appointments` carries as `bookingDocuments`, and until this existed
            // `bookingDocumentIds` was read by the submit guard and written by nothing — so
            // every request failed validation before it was sent.
            onAddDocument: () async {
              final IntakeCompleted? added = await context
                  .push<IntakeCompleted>(AppRoutes.addDocument);
              if (added == null || !context.mounted) return;
              await ref
                  .read(requestDraftControllerProvider.notifier)
                  .record(
                    value.copyWith(
                      // The step's completion is `documentId != null`, and the title is
                      // what the user sees on this step and on review.
                      documentId: added.fileObjectIds.first,
                      documentTitle: added.title,
                      // **Replaced, not appended.** Adding a second document from this step
                      // means "use this one instead" — the screen offers one document, and
                      // accumulating would send pages the user thought they had swapped.
                      bookingDocumentIds: added.fileObjectIds,
                    ),
                  );
            },
            step: step,
            draft: value,
            notaries: directory.value?.notaries ?? const <NotaryOption>[],
            isDirectoryLoading: directory.isLoading,
            isDirectoryStale: directory.value?.isStale ?? false,
            directoryRetrievedAt: directory.value?.retrievedAt,
            onBack: () {
              final RequestStep? previous = step.previous;
              if (previous == null) {
                context.go(AppRoutes.home);
                return;
              }
              // Nothing is discarded: the draft is already saved, so going back is only a
              // change of which step is shown (SF-21).
              ref.read(requestStepControllerProvider.notifier).goTo(previous);
            },
            onDraftChanged: (RequestDraft next) =>
                ref.read(requestDraftControllerProvider.notifier).record(next),
            onAdvance: () {
              final RequestStep? next = step.next;
              if (next != null) {
                ref.read(requestStepControllerProvider.notifier).goTo(next);
              }
            },
            // WIR-14 — real now. This creates the appointment; payment comes after the
            // notary quotes, on the quote screen (`WN-078`).
            onConfirm: () =>
                ref.read(requestSubmissionControllerProvider.notifier).submit(),
          ),
        );
      },
    );
  }
}

/// The notary's quote for one appointment (WIR-14, FR-REQ-06).
@riverpod
Future<BookingQuote?> bookingQuote(Ref ref, String appointmentId) async {
  try {
    return await ref.read(requestClientProvider).quote(appointmentId);
  } on Object catch (error) {
    // A quote the notary has not sent yet is a 404, which is *waiting*, not broken. Every
    // other failure is still a failure and still surfaces.
    if (failureOf(error)?.kind == FailureKind.notFound) return null;
    rethrow;
  }
}

/// The quote screen, wired (WIR-14, FR-REQ-06, FR-REQ-07).
class BookingQuoteRoute extends ConsumerStatefulWidget {
  const BookingQuoteRoute({
    super.key,
    required this.appointmentId,
    required this.onBack,
  });

  final String appointmentId;
  final VoidCallback onBack;

  @override
  ConsumerState<BookingQuoteRoute> createState() => _BookingQuoteRouteState();
}

class _BookingQuoteRouteState extends ConsumerState<BookingQuoteRoute> {
  bool _isBusy = false;
  bool _isAccepted = false;

  @override
  Widget build(BuildContext context) {
    final AsyncValue<BookingQuote?> quote = ref.watch(
      bookingQuoteProvider(widget.appointmentId),
    );

    return quote.when(
      loading: () => Scaffold(body: QLoadingView.standard(context)),
      error: (Object error, StackTrace _) => Scaffold(
        body: QErrorView(
          failure: FailureMapper.map(error),
          onRetry: () =>
              ref.invalidate(bookingQuoteProvider(widget.appointmentId)),
        ),
      ),
      data: (BookingQuote? value) => Scaffold(
        body: BookingQuoteScreen(
          quote: value,
          isBusy: _isBusy,
          isAccepted: _isAccepted,
          onAccept: _accept,
          onCancel: _cancel,
          onBack: widget.onBack,
        ),
      ),
    );
  }

  Future<void> _accept() async {
    setState(() => _isBusy = true);
    try {
      await ref.read(requestClientProvider).acceptQuote(widget.appointmentId);
      if (mounted) setState(() => _isAccepted = true);
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  /// Cancels, **after** stating the cost.
  ///
  /// The preview is fetched first and the dialog is not shown without it: SF-24's rule is
  /// that the consequence precedes the action, and a confirmation offered while the cost is
  /// still unknown is the failure that rule exists to prevent. A preview that cannot be
  /// fetched therefore cancels nothing.
  Future<void> _cancel() async {
    final AppL10n l10n = context.l10n;
    setState(() => _isBusy = true);
    try {
      final CancelPreview preview = await ref
          .read(requestClientProvider)
          .cancelPreview(widget.appointmentId);
      if (!mounted) return;
      final bool confirmed = await QConfirmationDialog.show(
        context,
        title: l10n.reqCancelTitle,
        consequence: BookingQuoteScreen.consequenceOf(l10n, preview),
        confirmLabel: l10n.reqCancelConfirm,
        cancelLabel: l10n.commonCancel,
      );
      if (!confirmed || !mounted) return;
      await ref
          .read(requestClientProvider)
          .cancel(widget.appointmentId, reason: l10n.reqCancelReason);
      if (!mounted) return;
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(l10n.reqCancelDone)));
      widget.onBack();
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }
}
