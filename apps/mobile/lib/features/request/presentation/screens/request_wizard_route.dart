import 'dart:async';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/features/request/data/lawyer_booking.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/data/notary_directory.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/onboarding/domain/deferred_verification.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/settings/presentation/identity_review.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/widgets/add_documents_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/widgets/proof_of_payment_sheet.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/features/request/presentation/widgets/appointment_cancel_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/request_phone_gate.dart';
import 'package:mobile/features/settings/domain/philippine_mobile.dart';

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
    // **`isLoading` alone** (QA-REQ-1 AC4). This read `state.isLoading && state.hasValue ==
    // false`, which never holds once `build()` has returned: Riverpod retains the previous
    // value when a notifier moves to `AsyncLoading`, so `hasValue` stays true for the whole
    // submission and the guard waved every re-entry through. It only ever refused calls
    // made before the first build resolved, which is the one moment there is no draft to
    // submit anyway.
    if (state.isLoading) return;
    final RequestDraft? draft = ref.read(requestDraftControllerProvider).value;
    if (draft == null) return;

    // **Claimed before the first await, not after it** (QA-REQ-1 AC4).
    //
    // This used to be set after the draft write, which left the whole of that write as a
    // window in which `isSubmitting` was still false — so Send was still enabled and the
    // re-entry guard above still read a state that was not loading. Two taps inside it
    // produced two `POST /document-review-requests`, and the server has no idempotency
    // support (`WN-075`) to collapse them. The reconciliation in `_findExisting` cannot
    // help either: it looks for a request the first POST has not finished creating.
    //
    // Assigning it here makes the claim synchronous, so the second tap is refused by the
    // guard and the button disables in the same frame rather than a storage write later.
    state = const AsyncValue<SubmittedRequest?>.loading();

    // The draft write is inside the guard with the submission: a vault that refuses must
    // surface as a failed submission the user can retry, not as a spinner that never ends.
    state = await AsyncValue.guard<SubmittedRequest?>(() async {
      // **Nothing to claim from the server any more** (NPR-1). Raising the cap used to be
      // a wallet purchase, so this read `payment-status` here to pick up a succeeded
      // intent at the moment it was consumed. The cap is now a choice already recorded on
      // the draft by the add-document route, and `submit` sends it as `uploadLimitMb` —
      // so there is no second source to reconcile, and a submission no longer waits on a
      // network read that could fail.
      final RequestDraft marked = draft.copyWith(
        idempotencyKey:
            draft.idempotencyKey ?? RequestDraft.newIdempotencyKey(),
        wasSubmitted: true,
      );
      await ref.read(requestDraftControllerProvider.notifier).record(marked);
      return ref.read(requestClientProvider).submit(marked);
    });
    // The draft is cleared only once an appointment exists. Clearing it on failure would
    // lose seven answers because one request timed out.
    if (state.hasValue && state.value != null) {
      await ref.read(requestDraftControllerProvider.notifier).clear();

      // **Nothing else tells the list** (QA-DOC-2 F1).
      //
      // `WN-161` keeps the four tabs alive, which removed the refetch that switching tabs
      // used to do by accident, and `WN-183` made a pull the deliberate replacement.
      // Neither covers a document created while the app is open, so the Documents tab kept
      // answering with the list it fetched at launch. Watched on a real phone: a request
      // sent at 14:35:49, the Documents tab opened at 14:35:52, and it said "No documents
      // yet" -- the same sentence `WN-176` was written to kill, reached by a different
      // route.
      //
      // Refreshing rather than invalidating, because the cached rows are already correct
      // apart from the new one; invalidating would drop the screen back through its
      // loading state for a list it is holding.
      try {
        await ref.read(documentListControllerProvider.notifier).refresh();
      } on Object {
        // **A list that did not refresh is not a failed submission.** The request itself
        // succeeded and the user is being told so; turning this into an error would report
        // the wrong thing entirely. The list can say it is out of date, a pull is still
        // there, and the next launch reads the server anyway.
      }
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

/// Which step the user is on. Not persisted: the *answers* are what matter, and the
/// wizard opens at the top of the sequence rather than wherever the app happened to die.
///
/// **[RequestStep.purpose], because that is the first step** (NPR-2). This answered
/// `document` from REQ-1, when `document` was the first step. NPR-2 inserted `purpose`
/// ahead of it and made `isComplete(RequestStep.purpose)` insist on a non-null `purpose`,
/// and this was left alone — so the wizard opened on step 2 of 4, the one screen that
/// writes the field was never shown, and `isReadyForReview` could not hold. Send request
/// was disabled on every first notarisation, naming a step the user had not seen, and the
/// review summary links back to that step only for a consultation — so there was no way to
/// it either. A consultation could not be booked at all, which is the whole of NPR-2.
///
/// The field stays nullable and the guard stays as it is: the three states are what keep a
/// draft written before consultations existed out of the review step, and the enum's own
/// comment says purpose is first because it decides whether the document step may be
/// skipped and which modes the mode step may offer. Asking it later is not available.
@riverpod
class RequestStepController extends _$RequestStepController {
  @override
  RequestStep build() => RequestStep.purpose;

  void goTo(RequestStep step) => state = step;
}

/// What the review step says when Send was refused.
///
/// The catalogue's words for the mapped failure, never the server's sentence (FR-GEN-05),
/// with one exception: **a chosen time that is no longer free is not a duplicate**
/// (CON-22). The server answers 409 when the lawyer's time was taken, and the catalogue's
/// conflict copy says "This looks like it already went through", which would send the
/// client away believing they were booked.
({String title, String body}) requestSubmissionFailureCopy(
  AppL10n l10n,
  Object error, {
  required bool chosenLawyer,
}) {
  final QFailure failure = FailureMapper.map(error);
  if (failure.kind == FailureKind.conflict && chosenLawyer) {
    return (title: l10n.reqTimeTakenTitle, body: l10n.reqTimeTakenBody);
  }
  final FailureCopy copy = FailureCopy.of(l10n, failure);
  return (title: copy.title, body: copy.body);
}

/// REQ-1's route — the destination ONB-3's `notarize` intent has pointed at since ONB-10.
///
/// **The KYC gate lives here, not on the button that happened to open it** (NPR-1).
///
/// Home already refused an unverified user who tapped "Start notarization", but Home is one
/// of several ways in: a `notarize` deep link, a restored draft, a booking invitation and
/// the router's own resume all land on `/request/new` without passing that check. Web does
/// not gate the entry point either — its principal upload form renders
/// `ProfileKycRequiredCard` *instead of the form*, so every path to the form is covered by
/// one rule. Putting the gate on the route does the same thing here: a new entry path
/// cannot forget it, because there is nothing to remember.
class RequestWizardRoute extends ConsumerWidget {
  const RequestWizardRoute({super.key});

  /// Tells the user the send was refused, in the catalogue's words (FR-GEN-05, FND-6).
  ///
  /// **The support reference is part of the message when nothing else is.** A
  /// `contactSupport` recovery means the app has no forward path to offer, so the code is
  /// the only actionable thing on the screen — the same code `FailureCopy` already formats,
  /// drawn here rather than left in a field no caller reads.
  static void _sayRefused(BuildContext context, WidgetRef ref, Object error) {
    final AppL10n l10n = context.l10n;
    final QFailure failure = FailureMapper.map(error);
    final FailureCopy copy = FailureCopy.of(l10n, failure);

    // **A refused send may mean the cached profile is stale** (`WN-130`).
    //
    // This route's gate reads `currentProfileProvider`, which is `keepAlive` with the
    // session as its only reactive input — so the copy fetched at sign-in is what decides
    // whether the wizard opens. The server re-checks identity on every submit and had
    // already answered `403` while that cached copy still said verified: the user reached
    // step 3, pressed Send, and was refused by a rule the screen believed they passed.
    //
    // Refetching on a `forbidden` puts the question back to the server. If identity really
    // is the reason, the gate replaces the wizard with [_RequestVerificationGate] — which
    // names the actual remedy and offers the route to it — and if it is not, the user keeps
    // the review screen and the snackbar below is the whole of the answer.
    if (failure.kind == FailureKind.forbidden) {
      ref.invalidate(currentProfileProvider);
    }
    // FLOW-1: the same for a refusal over the mobile number. A number removed elsewhere
    // since sign-in reads as present here; re-reading brings [RequestPhoneGate] back.
    if (failure.kind == FailureKind.validation &&
        failure.serverMessage?.contains('mobile number') == true) {
      ref.invalidate(currentProfileProvider);
    }

    final String message = copy.recovery == FailureRecovery.contactSupport
        ? '${copy.body}\n${copy.supportCode}'
        : copy.body;

    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
      SnackBar(
        key: const Key('request-submit-refused'),
        content: Text(message),
        // Two sentences and sometimes a reference code. The default four seconds is not
        // long enough to read that, and a notice the user cannot finish reading is the
        // same as no notice.
        duration: const Duration(seconds: 8),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // **The refusal has to arrive where the user is looking** (FND-6).
    //
    // `submissionFailure` already reaches [RequestReviewStep], which draws it as a
    // `QGuidanceSlot` *inside* the scrolling column — beneath the summary and the fee card.
    // Send is pinned to the bottom of `QFormLayout`, so on a handset the panel renders
    // off-screen: the spinner stops, the screen does not visibly change, and the only thing
    // the user can conclude is that the button is dead. Reported as exactly that, with a
    // `403` in the log and nothing on the display.
    //
    // A snackbar is shown over the pinned action, so it cannot be scrolled away from. The
    // panel stays — it is the durable copy someone comes back to, and the snackbar is the
    // notice that there is something to come back to.
    ref.listen<
      AsyncValue<SubmittedRequest?>
    >(requestSubmissionControllerProvider, (
      AsyncValue<SubmittedRequest?>? previous,
      AsyncValue<SubmittedRequest?> next,
    ) {
      // Only the transition into failure. `submit()` moves through `AsyncLoading` first,
      // so this fires once per attempt rather than on every unrelated rebuild.
      if (!next.hasError || previous?.hasError == true) return;
      _sayRefused(context, ref, next.error!);
    });

    // **And the transition into success says so** (CON-DEV-15). The sent screen replaces
    // the review step, and TalkBack's focus landed on the floating Get help button, so a
    // screen-reader user who pressed Send heard "Get help, button" and nothing about the
    // request (CON-21 step 1, 2026-10-09).
    ref.listen<AsyncValue<SubmittedRequest?>>(
      requestSubmissionControllerProvider,
      (
        AsyncValue<SubmittedRequest?>? previous,
        AsyncValue<SubmittedRequest?> next,
      ) {
        final SubmittedRequest? sent = next.value;
        if (sent == null || previous?.value != null) return;
        final AppL10n l10n = context.l10n;
        final String message = QSemantics.spoken(<String>[
          l10n.reqSentTitle,
          sent.purpose == AppointmentPurpose.consultation
              ? l10n.reqSentSubtitleConsultation
              : l10n.reqSentSubtitle,
        ]);
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (context.mounted) unawaited(QSemantics.announce(context, message));
        });
      },
    );

    final AsyncValue<UserProfile?> profile = ref.watch(currentProfileProvider);

    // **Waiting is not "unverified".** The profile is fetched, and refusing while the
    // answer is still in flight would send a verified user to redo their ID every time
    // they opened the wizard on a slow connection.
    if (profile.isLoading && !profile.hasValue) {
      return Scaffold(body: QLoadingView.standard(context));
    }

    final bool isVerified = profile.value?.identityStatus.isVerified ?? false;
    if (!isVerified) {
      return _RequestVerificationGate(
        underReview: profile.value?.identityStatus.isUnderReview ?? false,
        // A failed profile fetch is not a verdict either. It reads as unverified — the
        // safe direction — but the screen offers a retry rather than only the ID flow, so
        // a verified user on a bad connection is not marched back through onboarding.
        onRetry: () => ref.invalidate(currentProfileProvider),
      );
    }

    // **No number, no request** (FLOW-1). The server refuses a client's request without a
    // Philippine mobile number on the profile; asked here, before step 1, so the wizard is
    // never filled only to be refused at Send. The same rule as the server's, so the two
    // cannot disagree about which numbers count.
    if (normalizePhilippineMobile(profile.value?.phone ?? '') == null) {
      return const RequestPhoneGate();
    }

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
        // **Neither the directory nor a price list is fetched any more** (`WN-174`).
        //
        // WIR-1's directory answered "which notary?" and WIR-14's price list answered "what
        // do they charge?" — both questions this flow no longer asks. The documents go to
        // the open pool, and the ENP that claims them sets its own services and fees at
        // quote time. The clients are left in place for the booking-invite route, which
        // legitimately arrives knowing a notary.
        final AsyncValue<SubmittedRequest?> submission = ref.watch(
          requestSubmissionControllerProvider,
        );
        final SubmittedRequest? sent = submission.value;

        // **Each purpose walks its own steps** (CON-22). A step the purpose skips (a mode
        // step left over from before the client switched to a consultation) opens where
        // the draft is unfinished instead.
        final AppointmentPurpose purpose = value.effectivePurpose;
        // VD-29: the service sheet chose the purpose, so the wizard opens on the step
        // after it rather than asking again. The step controller is not kept alive, so it
        // is decided here, where the wizard is on screen.
        final bool fromSheet =
            ref.read(serviceSelectEntryProvider) &&
            step == RequestStep.purpose &&
            value.purpose != null;
        // VD-29 A: notarization documents were added in the sheet, so open on the mode step.
        final bool documentsDone =
            ref.read(serviceSelectEntryProvider) &&
            ref.read(serviceSheetDocumentsDoneProvider) &&
            purpose == AppointmentPurpose.notarization &&
            (step == RequestStep.purpose || step == RequestStep.document);
        // VD-29 B: the session mode was chosen in the sheet, so open after it.
        final bool modeDone =
            documentsDone && ref.read(serviceSheetModeDoneProvider);
        final RequestStep shown = modeDone
            ? (RequestStep.mode.nextIn(purpose) ?? RequestStep.review)
            : documentsDone
            ? RequestStep.mode
            : fromSheet
            ? (purpose == AppointmentPurpose.consultation
                  ? RequestStep.lawyer
                  : RequestStep.document)
            : RequestStep.sequenceFor(purpose).contains(step)
            ? step
            : value.firstIncomplete;
        if (fromSheet && shown != step) {
          // Record it, so Back and Continue walk from the step actually shown.
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (context.mounted) {
              ref.read(requestStepControllerProvider.notifier).goTo(shown);
            }
          });
        }
        final String? lawyerId = value.hasChosenLawyer ? value.notaryId : null;

        // The confirmation replaces the wizard rather than sitting on top of it: the draft
        // is gone by now, so a Back into step 7 would land on an empty review.
        if (sent != null) {
          return Scaffold(
            body: RequestSentScreen(
              request: sent,
              onDone: () {
                ref.invalidate(requestSubmissionControllerProvider);
                // A lawyer's Home is the practice dashboard, which does not list their
                // own uploads; Documents does.
                context.go(
                  profile.value?.isEnp == true
                      ? AppRoutes.documents
                      : AppRoutes.home,
                );
              },
              askForNotifications:
                  ref
                      .watch(notificationPrePromptStateProvider)
                      .value
                      ?.mayPrompt(PermissionMoment.requestSubmitted) ??
                  false,
              onAllowNotifications: () =>
                  ref.read(notificationPrePromptStateProvider.notifier).allow(),
              onDeclineNotifications: () => ref
                  .read(notificationPrePromptStateProvider.notifier)
                  .decline(),
            ),
          );
        }

        void back() {
          final RequestStep? previous = shown.previousIn(purpose);
          // VD-29 A: notarization documents were added in the sheet, so Back from the
          // mode step returns to Home with the sheet showing those documents again.
          // VD-29 B: Back from the step after mode returns to the mode sheet.
          if (previous == RequestStep.document &&
              purpose == AppointmentPurpose.notarization &&
              ref.read(serviceSelectEntryProvider)) {
            ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
            ref.read(serviceSelectSheetVisibilityProvider.notifier).open();
            context.go(AppRoutes.home);
            return;
          }
          // VD-29: entered from the service sheet, the purpose was chosen there, so Back
          // from the first step after it returns to Home and reopens that sheet.
          if (previous == RequestStep.purpose &&
              ref.read(serviceSelectEntryProvider)) {
            ref.read(serviceSelectEntryProvider.notifier).clear();
            ref.read(serviceSelectSheetVisibilityProvider.notifier).open();
            context.go(AppRoutes.home);
            return;
          }
          if (previous == null) {
            context.go(AppRoutes.home);
            return;
          }
          // Nothing is discarded: the draft is already saved, so going back is only a
          // change of which step is shown (SF-21).
          ref.read(requestStepControllerProvider.notifier).goTo(previous);
        }

        // **Android's Back is the same step back** (MQA-4, 10/29). The steps are state in
        // one route and Home opens it with `go`, so the system Back had nothing to pop and
        // closed the app mid-request. Held while a send is in flight, like the arrow.
        return PopScope(
          canPop: false,
          onPopInvokedWithResult: (bool didPop, Object? _) {
            if (!didPop && !submission.isLoading) back();
          },
          child: Scaffold(
            body: RequestWizardScreen(
              isSubmitting: submission.isLoading,
              // **A refusal the user can see** (FND-6). The submission's *value* is what
              // decides whether the confirmation replaces the wizard, and on an error that
              // value is null — so this screen rebuilt with the spinner gone and nothing
              // said. Pressing Send and being handed back the same screen is exactly how a
              // dead button behaves, which is what it was reported as.
              //
              // The catalogue's words for the mapped failure, like the quote screen's charge
              // failure above; never the server's own sentence (FR-GEN-05).
              submissionFailure: submission.hasError
                  ? requestSubmissionFailureCopy(
                      context.l10n,
                      submission.error!,
                      chosenLawyer: lawyerId != null,
                    )
                  : null,
              // Read only on the step that shows them, and fresh each time it opens: another
              // client may have taken a time since.
              // A lawyer booking for themselves is not offered their own name: the
              // server refuses it, and web leaves it out of the picker.
              lawyers: shown == RequestStep.lawyer
                  ? ref
                        .watch(consultationLawyersProvider)
                        .whenData(
                          (List<NotaryOption> all) => <NotaryOption>[
                            for (final NotaryOption lawyer in all)
                              if (lawyer.id != profile.value?.id) lawyer,
                          ],
                        )
                  : null,
              onRetryLawyers: () => ref.invalidate(consultationLawyersProvider),
              openSlots: shown == RequestStep.time && lawyerId != null
                  ? ref.watch(lawyerOpenSlotsProvider(lawyerId))
                  : null,
              onRetryOpenSlots: lawyerId == null
                  ? null
                  : () => ref.invalidate(lawyerOpenSlotsProvider(lawyerId)),
              // **DOC-1 joined to REQ-1** (`WN-170`). The upload's `fileObjectId`s are what
              // `POST /appointments` carries as `bookingDocuments`, and until this existed
              // `bookingDocumentIds` was read by the submit guard and written by nothing — so
              // every request failed validation before it was sent.
              onAddDocument: () async {
                // VD-29 v6: the old add-document page is gone; the upload options sheet
                // opens the picker, and the upload runs from there onto the draft.
                await addDocumentFromOptions(context, ref);
              },
              step: shown,
              draft: value,
              onBack: back,
              onDraftChanged: (RequestDraft next) => ref
                  .read(requestDraftControllerProvider.notifier)
                  .record(next),
              onAdvance: () {
                final RequestStep? next = shown.nextIn(purpose);
                if (next != null) {
                  ref.read(requestStepControllerProvider.notifier).goTo(next);
                }
              },
              // The review summary's Edit links. Nothing is discarded by jumping — the
              // draft is saved, so this only changes which step is shown (SF-21).
              onEditStep: (RequestStep target) =>
                  ref.read(requestStepControllerProvider.notifier).goTo(target),
              // WIR-14 — real now. This creates the appointment; payment comes after the
              // notary quotes, on the quote screen (`WN-078`).
              onConfirm: () => ref
                  .read(requestSubmissionControllerProvider.notifier)
                  .submit(),
            ),
          ),
        );
      },
    );
  }
}

/// What an unverified client sees instead of the wizard (NPR-1, FR-NAV-05).
///
/// **Explains and offers, rather than refusing.** The same shape Home's
/// [VerificationRequiredSheet] uses, and the same resume contract: the target is remembered
/// before the user leaves, so onboarding's hand-off brings them back to the request they
/// were trying to make rather than to the home screen.
class _RequestVerificationGate extends ConsumerWidget {
  const _RequestVerificationGate({
    required this.onRetry,
    this.underReview = false,
  });

  final VoidCallback onRetry;

  /// A person is reviewing the check (PAL-92). The gate says so and its one action is
  /// "Check again": starting another check would be refused with a `409`, and the gate
  /// watches the profile, so an approval replaces it with the wizard on its own.
  final bool underReview;

  Future<void> _verify(BuildContext context, WidgetRef ref) async {
    // PAL-111: the server refuses an identity check to an unconfirmed address, so the
    // email code comes first. A confirmed account passes straight through.
    if (!await confirmEmailFirst(context) || !context.mounted) return;
    // ONB-11's contract, not a second implementation.
    await ref
        .read(interruptedActionControllerProvider.notifier)
        .remember(
          InterruptedAction(
            route: IntentDestination.notarizeRoute,
            startedAt: DateTime.now(),
          ),
        );
    if (context.mounted) context.go(DeferredVerification.entryStep.route);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Scaffold(
      body: SafeArea(
        child: QFormLayout(
          primaryAction: underReview
              // A Builder, so the snackbar is raised from inside this Scaffold.
              ? Builder(
                  builder: (BuildContext inner) => QButton.primary(
                    key: const Key('request-identity-check-again'),
                    label: l10n.identityReviewCheckAgain,
                    onPressed: () => checkIdentityAgain(inner, ref),
                    analyticsAction: 'identity_review_check_again',
                  ),
                )
              : QButton.primary(
                  label: l10n.verifyNeededAction,
                  onPressed: () => _verify(context, ref),
                  analyticsAction: 'request_verification_start',
                ),
          children: <Widget>[
            Align(
              alignment: Alignment.centerLeft,
              child: QBackControl(
                label: l10n.commonBack,
                onPressed: () => context.go(AppRoutes.home),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              underReview ? l10n.identityReviewTitle : l10n.verifyNeededTitle,
              style: theme.textTheme.headlineMedium,
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              underReview ? l10n.identityReviewBody : l10n.verifyNeededBody,
              style: theme.textTheme.bodyMedium,
            ),
            // SF-26 — never one way out. A profile that failed to load looks exactly like
            // an unverified one from here, and this is how a verified user on a bad
            // connection gets their real answer without redoing their ID. Under review the
            // primary action already re-reads, and Back is the other way out.
            if (!underReview) ...<Widget>[
              const SizedBox(height: AppSpacing.lg),
              QButton.secondary(
                label: l10n.commonRefresh,
                onPressed: onRetry,
                analyticsAction: 'request_verification_retry',
              ),
            ],
          ],
        ),
      ),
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

/// The quote an ENP sent on a pooled request (`WN-179`).
///
/// Separate from [bookingQuote] rather than replacing it: an appointment's quote and a
/// pooled request's quote are different routes on different objects, and the wizard now
/// creates the second kind. A request the notary has not answered yet reports `null`, which
/// the screen already draws as waiting.
@riverpod
Future<BookingQuote?> reviewQuote(Ref ref, String requestId) async {
  try {
    return await ref.read(requestClientProvider).reviewQuote(requestId);
  } on Object catch (error) {
    if (failureOf(error)?.kind == FailureKind.notFound) return null;
    rethrow;
  }
}

/// The real charge behind a pooled request's quote (PAL-16, `QA-PAY-1`).
///
/// **A second, read-only fetch — never a POST.** [reviewQuote] reports what the ENP
/// typed, which is only the notarial line; the platform's Qredits fee, processing and VAT
/// are not in that response at all. They are on
/// `GET /appointments/{quoteAppointmentId}/booking-quote/payment`, the same read
/// [HttpRequestClient.quotePaymentStatus] already makes for the in-app checkout flow.
/// Deliberately not `startQuotePayment`, which also *creates* a checkout as a side
/// effect the moment it is called — merely opening this screen must not do that.
///
/// **A not-found is an error here, not "no charge".** The id came from the server's own
/// quote, so a 404 means the appointment behind it is gone (the orphaned-payment shape,
/// where an appointment is deleted out from under its quote). Treating that as `null`
/// would leave the unmerged quote on screen, and with it the ENP's notarial fee on the
/// Pay button: the exact defect this fetch exists to remove. So every failure surfaces as
/// the screen's refusal instead.
@riverpod
Future<QuotePayment?> reviewQuoteCharge(Ref ref, String quoteAppointmentId) =>
    ref.read(requestClientProvider).quotePaymentStatus(quoteAppointmentId);

/// The booked appointment's status, read when an answered quote is reopened (PAL-81).
///
/// **Not kept alive.** The point of the read is a fresh answer on each visit: a booking
/// that was cancelled or whose session ended since the last one must stop offering
/// "Cancel this booking".
@riverpod
Future<String?> bookedAppointmentStatus(Ref ref, String appointmentId) =>
    ref.read(requestClientProvider).bookingStatus(appointmentId);

/// The quote screen, wired (WIR-14, FR-REQ-06, FR-REQ-07).
class BookingQuoteRoute extends ConsumerStatefulWidget {
  const BookingQuoteRoute({
    super.key,
    required this.appointmentId,
    required this.onBack,
    this.inSheet = false,
  });

  final String appointmentId;
  final VoidCallback onBack;

  /// VD-29 redesign: shown inside the Review quote bottom sheet.
  final bool inSheet;

  /// Opens the quote as a bottom sheet over the dimmed page it was opened from.
  static Future<void> showSheet(BuildContext context, String appointmentId) =>
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        backgroundColor: Colors.transparent,
        builder: (BuildContext sheetContext) => FractionallySizedBox(
          heightFactor: 0.92,
          child: ClipRRect(
            borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
            child: Material(
              color: Theme.of(sheetContext).colorScheme.surface,
              child: BookingQuoteRoute(
                appointmentId: appointmentId,
                inSheet: true,
                onBack: () => Navigator.of(sheetContext).maybePop(),
              ),
            ),
          ),
        ),
      );

  /// The appointment a cancel and its preview act on (device pass, 2026-10-06).
  ///
  /// **Not [appointmentId] when the quote has a booking.** This route is opened by the
  /// review request's id (the Documents row and the "Your quote is ready" alert both do),
  /// and cancel is an appointment endpoint, so sending that id asked for an appointment
  /// that does not exist and the preview failed every time. The booked appointment is the
  /// quote's own [BookingQuote.quoteAppointmentId]; without one, the id the route was
  /// opened with is the only candidate, as before.
  static String cancelTargetOf(BookingQuote? quote, String routeId) =>
      quote?.quoteAppointmentId ?? routeId;

  @override
  ConsumerState<BookingQuoteRoute> createState() => _BookingQuoteRouteState();
}

class _BookingQuoteRouteState extends ConsumerState<BookingQuoteRoute>
    with WidgetsBindingObserver {
  /// The act in flight, or null (`WN-243`).
  ///
  /// **Named rather than counted.** This was a bare `bool`, which is all the screen needed
  /// to grey everything out and all it could ever say was "we're getting this ready for
  /// you" — under whichever control the user had just tapped. Five acts run from this
  /// screen and each one has its own sentence; the type now carries which.
  QuoteAction? _busy;

  bool get _isBusy => _busy != null;

  bool _isAccepted = false;

  /// The staging appointment a checkout was opened against (`WN-186`).
  String? _paymentAppointmentId;

  bool get _isAwaitingPayment => _paymentAppointmentId != null && !_isAccepted;

  /// VD-29: the booked appointment's status (GET /appointments/{id}), re-read on socket
  /// events and every 10 s while the app is in the foreground. `in_session` means the
  /// notary started the REN.
  String? _bookingStatus;
  String? _bookingStatusFor;

  /// VD-29: `quotePaymentChannel == 'external'` on the booked appointment, read even
  /// after the REN starts (when GET booking-quote/payment answers 400).
  bool? _bookingDirect;
  Timer? _poll;
  bool _foreground = true;
  static const Duration _pollInterval = Duration(seconds: 10);

  Future<void> _refreshBookingStatus(String? appointmentId) async {
    if (appointmentId == null) return;
    _bookingStatusFor = appointmentId;
    try {
      final ({String? status, String? quotePaymentChannel}) state = await ref
          .read(requestClientProvider)
          .bookingState(appointmentId);
      final String? status = state.status;
      final bool? direct = state.quotePaymentChannel == null
          ? null
          : state.quotePaymentChannel == 'external';
      if (!mounted ||
          (status == _bookingStatus &&
              (direct == null || direct == _bookingDirect))) {
        return;
      }
      setState(() {
        _bookingStatus = status;
        if (direct != null) _bookingDirect = direct;
      });
    } on Object {
      // Best-effort: the next event or poll asks again.
    }
  }

  void _refreshAll() {
    if (!mounted) return;
    ref.invalidate(reviewQuoteProvider(widget.appointmentId));
    final String? id = _bookingStatusFor;
    if (id != null) {
      ref.invalidate(reviewQuoteChargeProvider(id));
      unawaited(_refreshBookingStatus(id));
    }
  }

  void _syncPolling() {
    if (_foreground) {
      _poll ??= Timer.periodic(_pollInterval, (_) => _refreshAll());
    } else {
      _poll?.cancel();
      _poll = null;
    }
  }

  /// The time chosen when the checkout was opened, carried so acceptance sends the same one.
  DateTime? _paidSlot;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _syncPolling();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poll?.cancel();
    super.dispose();
  }

  /// **Checks again when the app comes back** (`WN-186`).
  ///
  /// The checkout runs in the browser, so returning to the app is the one moment the user
  /// might have paid. Asking then is what makes the common case require no second tap —
  /// the explicit "check now" control stays for when the provider is slow, or when the
  /// answer arrives after they have already returned.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _isAwaitingPayment && !_isBusy) {
      unawaited(_checkPayment(quiet: true));
    }
    final bool foreground = state == AppLifecycleState.resumed;
    if (foreground != _foreground) {
      _foreground = foreground;
      _syncPolling();
      if (foreground) _refreshAll();
    }
  }

  @override
  Widget build(BuildContext context) {
    final AsyncValue<BookingQuote?> quote = ref.watch(
      reviewQuoteProvider(widget.appointmentId),
    );
    // VD-29: the notary's confirmation and the REN start arrive as socket events
    // (appointments:payment-updated, document-review:updated, appointments:updated).
    ref.listen<AsyncValue<int>>(enpAppointmentEventsProvider, (
      AsyncValue<int>? previous,
      AsyncValue<int> next,
    ) {
      if (next.hasValue) _refreshAll();
    });

    return quote.when(
      loading: () => Scaffold(body: QLoadingView.standard(context)),
      error: (Object error, StackTrace _) => Scaffold(
        body: QErrorView(
          failure: FailureMapper.map(error),
          onRetry: () =>
              ref.invalidate(reviewQuoteProvider(widget.appointmentId)),
          // SF-26: a quote that fails to load offline resolves to `alternative`, which
          // asserts without these two.
          alternativeLabel: context.l10n.commonBack,
          onAlternative: widget.onBack,
        ),
      ),
      data: (BookingQuote? value) {
        // PAL-16 — the second, read-only fetch for the real charge (`QA-PAY-1`). Only
        // when the ENP's own quote actually has a staging appointment behind it
        // (`quoteAppointmentId`, null on a free quote); [reviewQuoteChargeProvider] then
        // does exactly what [reviewQuoteProvider]'s sibling [bookingQuoteProvider] already
        // does for a named-notary quote, reading the same endpoint by a different id.
        final String? quoteAppointmentId = value?.quoteAppointmentId;
        final AsyncValue<QuotePayment?> charge = quoteAppointmentId == null
            ? const AsyncValue<QuotePayment?>.data(null)
            : ref.watch(reviewQuoteChargeProvider(quoteAppointmentId));

        // **The merge, in one place.** Once the charge has loaded, [value]'s own price
        // fields are replaced by the real ones — see [BookingQuote.withCharge] — so
        // everything downstream of this line (the button, the price card, `isItemisable`)
        // reads the charge without having to know it was fetched separately. Document
        // lines, the signing plan and the offered slots are untouched: the charge
        // endpoint carries none of them.
        final BookingQuote? effectiveQuote = value == null
            ? null
            : switch (charge.value) {
                final QuotePayment paid => value.withCharge(paid),
                null => value,
              };

        // PAL-81 — **accepted is the server's answer, not this visit's.** `_isAccepted`
        // only covers an acceptance made since the route was built; a quote reopened
        // after paying reads `approved` from the server and must open settled.
        final bool settled = _isAccepted || (value?.isAnswered ?? false);

        // Cancel follows the booking's own status (`canClientCancelAppointment`), read
        // fresh. Hidden while it loads, so an ended session never flashes the control; a
        // failed read still offers it, because the cancel sheet reads the preview first
        // and the server refuses what it does not allow.
        final AsyncValue<String?> booking = settled
            ? ref.watch(
                bookedAppointmentStatusProvider(
                  BookingQuoteRoute.cancelTargetOf(value, widget.appointmentId),
                ),
              )
            : const AsyncValue<String?>.data(null);
        final bool canCancelBooking =
            settled &&
            switch (booking) {
              AsyncData<String?>(value: final String status) =>
                clientCanCancelBooking(status),
              AsyncData<String?>() => true,
              AsyncError<String?>() => true,
              _ => false,
            };

        // VD-29: the notary confirmed a direct payment when the charge says paid, or when
        // the review request is `approved` (the payment finaliser writes it).
        final bool directConfirmed =
            quoteAppointmentId != null &&
            ((charge.value?.isExternal ?? (value?.paysDirectly ?? false)) ||
                (_bookingDirect ?? false)) &&
            ((charge.value?.isPaid ?? false) || value?.status == 'approved');
        if (quoteAppointmentId != null &&
            _bookingStatusFor != quoteAppointmentId &&
            (directConfirmed || settled)) {
          WidgetsBinding.instance.addPostFrameCallback(
            (_) => unawaited(_refreshBookingStatus(quoteAppointmentId)),
          );
        }
        return Scaffold(
          body: BookingQuoteScreen(
            inSheet: widget.inSheet,
            quote: effectiveQuote,
            // **Never true once the charge has resolved**, including to `null` data (a free
            // quote, or a not-found charge) — only while a fetch for an existing
            // `quoteAppointmentId` is genuinely still in flight.
            isChargePending:
                quoteAppointmentId != null &&
                charge.isLoading &&
                !charge.hasValue,
            chargeFailureMessage: charge.hasError
                ? FailureCopy.of(
                    context.l10n,
                    FailureMapper.map(charge.error!),
                  ).body
                : null,
            busyAction: _busy,
            isAccepted: settled,
            isAwaitingPayment: _isAwaitingPayment,
            // **Only when payments are on** (NFR-REL-05). With the module paused the screen
            // draws no pay control and says why, rather than opening a checkout the platform
            // has switched off.
            // PayMongo is not part of that module (web `3a5e84b41`): the flag pauses
            // AltPayNet only.
            onPay:
                effectiveQuote?.paymentChannel ==
                        QuotePaymentChannel.paymongo.wire ||
                    ref.watch(isFeatureEnabledProvider(FeatureFlag.payments))
                ? _pay
                : null,
            onCheckPayment: () =>
                quoteAppointmentId != null &&
                    charge.value?.externalPayment != null
                ? _checkDirectPayment(quoteAppointmentId)
                : _checkPayment(),
            // A quote the charge already reports paid is accepted as paid online, the
            // same call `_pay` makes when it finds the payment settled (PAL-81).
            onAccept: (DateTime? slot) =>
                _accept(slot, wasPaidOnline: effectiveQuote?.isPaid ?? false),
            // **Offered only where the quote itself allows it** (NPR-2). The screen already
            // checks `allowsCashPayment`; passing the handler unconditionally would leave
            // that the only guard, and a second guard here is how the two start disagreeing.
            onAcceptCash: (value?.allowsCashPayment ?? false)
                ? (DateTime? slot) => _accept(slot, payInCash: true)
                : null,
            // **Cancelling the booking, once there is one** (NPR-2). `_cancel` below declines
            // an unanswered *quote*, which costs nothing; this cancels an appointment that
            // has been agreed and possibly paid for, which is a different act with a real
            // financial consequence — so it goes through the preview.
            //
            // Offered from the moment the quote is accepted, which is the moment the
            // appointment exists, and for as long as the booking's status allows it
            // (PAL-81). NPR-3 adds the same action to appointment tracking; both call one
            // sheet rather than each growing a copy of the rules.
            onCancelBooking: canCancelBooking ? _cancelBooking : null,
            // #1186 — the notary left the method open, so the client picks it on the
            // quote's staging appointment, where the payment routes are keyed.
            onSelectPaymentChannel: quoteAppointmentId == null
                ? null
                : (QuotePaymentChannel channel) =>
                      _selectPaymentChannel(quoteAppointmentId, channel),
            onCancel: _cancel,
            onBack: widget.onBack,
            onQuoteExpired: _expired,
            // A quote paid directly to the notary shows the notary's payment details
            // here, and "Submit proof of payment" opens the proof sheet. This does not
            // depend on the payments module: that switch pauses the platform's online
            // checkout, and a direct payment never goes through it (web's document
            // review quote sheet shows the proof form regardless).
            directPayment:
                quoteAppointmentId == null || (settled && !directConfirmed)
                ? null
                : charge.value?.externalPayment ??
                      (directConfirmed
                          ? const ExternalQuotePayment(
                              proofStatus: ExternalProofStatus.submitted,
                            )
                          : null),
            directConfirmed: directConfirmed,
            sessionStarted: _bookingStatus == 'in_session',
            onJoinRen: quoteAppointmentId == null
                ? null
                : () => context.push(
                    AppRoutes.sessionLobbyFor(quoteAppointmentId),
                  ),
            onSubmitProof: quoteAppointmentId == null
                ? null
                : () => _submitProof(quoteAppointmentId),
            directAmountDuePhp: switch (charge.value) {
              final QuotePayment paid => value?.directAmountDueFor(paid),
              null => null,
            },
          ),
        );
      },
    );
  }

  /// Whether this call carries the client's confirmation of a hybrid session's signing
  /// setup (SHIP-17). The screen holds accept and pay until the box is ticked, so a quote
  /// that still needs it can only get here ticked.
  bool get _hybridSetupToConfirm =>
      ref
          .read(reviewQuoteProvider(widget.appointmentId))
          .value
          ?.hybridSetupNeedsConfirmation ??
      false;

  /// Opens the "Submit proof of payment" sheet for a quote paid directly to the notary,
  /// then re-reads the charge so the screen shows the proof's new state.
  Future<void> _submitProof(String quoteAppointmentId) async {
    await showProofOfPaymentSheet(
      context,
      appointmentId: quoteAppointmentId,
      payment: ref
          .read(reviewQuoteChargeProvider(quoteAppointmentId))
          .value
          ?.externalPayment,
    );
    if (!mounted) return;
    ref.invalidate(reviewQuoteChargeProvider(quoteAppointmentId));
    ref.invalidate(reviewQuoteProvider(widget.appointmentId));
  }

  /// Records how the client will pay, then re-reads the quote and its charge (#1186).
  ///
  /// **The server's answer decides what comes next**, not the tap: the screen draws the
  /// controls for whichever method the re-read reports, so a refused or raced choice
  /// leaves the client looking at what is actually true.
  Future<void> _selectPaymentChannel(
    String quoteAppointmentId,
    QuotePaymentChannel channel,
  ) async {
    final AppL10n l10n = context.l10n;
    setState(() => _busy = QuoteAction.chooseChannel);
    try {
      await ref
          .read(requestClientProvider)
          .selectQuotePaymentChannel(quoteAppointmentId, channel);
    } on Object catch (error) {
      if (!mounted) return;
      if (_quoteHasExpired) return _expired();
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(FailureCopy.of(l10n, FailureMapper.map(error)).body),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _busy = null);
        ref.invalidate(reviewQuoteProvider(widget.appointmentId));
        ref.invalidate(reviewQuoteChargeProvider(quoteAppointmentId));
      }
    }
  }

  Future<void> _accept(
    DateTime? selectedSlot, {
    bool wasPaidOnline = false,
    bool payInCash = false,
  }) async {
    final AppL10n l10n = context.l10n;
    setState(
      () => _busy = payInCash ? QuoteAction.acceptCash : QuoteAction.accept,
    );
    try {
      await ref
          .read(requestClientProvider)
          .acceptReviewQuote(
            widget.appointmentId,
            selectedSlot: selectedSlot,
            wasPaidOnline: wasPaidOnline,
            payInCash: payInCash,
            confirmHybridSetup: _hybridSetupToConfirm,
          );
      if (!mounted) return;
      setState(() => _isAccepted = true);
      // **Says when the money changes hands** (NPR-2). A cash acceptance books the
      // appointment and settles nothing, and a client told only "accepted" has no way to
      // know they still owe their notary at the session. Web says the same thing.
      if (payInCash) {
        ScaffoldMessenger.maybeOf(
          context,
        )?.showSnackBar(SnackBar(content: Text(l10n.reqQuoteCashAccepted)));
      }
    } on Object catch (error) {
      // **A refused acceptance is not a crash** (`WN-185`). This had only a `finally`, so a
      // server refusal travelled out of the handler as an unhandled exception: the app took
      // it as fatal, OBS-1 filed a crash, and the user saw nothing happen at all. Whatever
      // the server says, the answer belongs on this screen.
      if (!mounted) return;
      if (_quoteHasExpired) return _expired();
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(FailureCopy.of(l10n, FailureMapper.map(error)).body),
        ),
      );
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  /// Opens the provider's checkout for a priced quote (`WN-186`).
  ///
  /// **In the browser, not inside the app.** Card details never enter this process, so the
  /// PCI surface stays with the provider, and the user sees the real domain and padlock —
  /// which for a payment inside a legal product is the difference between trusting the page
  /// and being asked to.
  Future<void> _pay(DateTime? selectedSlot) async {
    final AppL10n l10n = context.l10n;

    // **A direct-payment quote has no checkout to open**: the client pays the notary
    // outside the app and uploads proof on a screen of its own. The status is the one this
    // screen already holds (`reviewQuoteCharge`), so no staging appointment is created and
    // no payment is started here; that happens when the notary confirms.
    final String? quoteAppointmentId = ref
        .read(reviewQuoteProvider(widget.appointmentId))
        .value
        ?.quoteAppointmentId;
    if (quoteAppointmentId != null &&
        (ref
                .read(reviewQuoteChargeProvider(quoteAppointmentId))
                .value
                ?.isExternal ??
            false)) {
      await context.push<void>(
        AppRoutes.requestExternalPaymentFor(quoteAppointmentId),
      );
      if (!mounted) return;
      // The notary may have confirmed while the client was away, and a stale "Pay" on a
      // paid quote is the PAL-81 defect again.
      ref.invalidate(reviewQuoteChargeProvider(quoteAppointmentId));
      ref.invalidate(reviewQuoteProvider(widget.appointmentId));
      return;
    }

    setState(() => _busy = QuoteAction.pay);
    try {
      final QuotePayment payment = await ref
          .read(requestClientProvider)
          .startQuotePayment(
            widget.appointmentId,
            selectedSlot: selectedSlot,
            confirmHybridSetup: _hybridSetupToConfirm,
          );
      if (!mounted) return;

      // Already settled — the staging appointment can carry a payment made elsewhere, and
      // sending the user to pay twice would be the worst possible answer.
      if (payment.isPaid) {
        setState(() {
          _paymentAppointmentId = payment.appointmentId;
          _paidSlot = selectedSlot;
        });
        await _accept(selectedSlot, wasPaidOnline: true);
        return;
      }

      // **The server is standing in for the provider** (`WN-187`). Nothing to open: it
      // settles the payment itself, which is what makes this flow walkable without a live
      // card. Refused anywhere it should not be, by the server rather than by us.
      if (payment.canSimulate) {
        await ref
            .read(requestClientProvider)
            .simulateQuotePayment(payment.appointmentId);
        if (!mounted) return;
        setState(() {
          _paymentAppointmentId = payment.appointmentId;
          _paidSlot = selectedSlot;
        });
        await _checkPayment();
        return;
      }

      // **An invoiced quote has nothing to open, and that is not a failure.** With
      // `ESNAPPED_ENABLED=true` the server issues an e-invoice and emails it when the
      // payment status is read, so `checkoutUrl` is null by design. Falling through to the
      // "could not open the payment page" refusal below told the client something had gone
      // wrong and left them unaware an invoice was on its way.
      if (payment.isInvoiced) {
        setState(() {
          _paymentAppointmentId = payment.appointmentId;
          _paidSlot = selectedSlot;
        });
        _say(
          (payment.einvoiceReferenceNo ?? '').trim().isEmpty
              ? l10n.reqQuoteEinvoicePending
              : l10n.reqQuoteEinvoiceIssued(
                  payment.einvoiceReferenceNo!.trim(),
                ),
        );
        return;
      }

      if (!payment.isReadyToPay) {
        _say(l10n.reqQuotePayCouldNotOpen);
        return;
      }

      final bool opened = await launchUrl(
        Uri.parse(payment.checkoutUrl!),
        mode: LaunchMode.externalApplication,
      );
      if (!mounted) return;
      if (!opened) {
        _say(l10n.reqQuotePayCouldNotOpen);
        return;
      }
      setState(() {
        _paymentAppointmentId = payment.appointmentId;
        _paidSlot = selectedSlot;
      });
    } on Object catch (error) {
      if (!mounted) return;
      if (_quoteHasExpired) return _expired();
      _say(FailureCopy.of(l10n, FailureMapper.map(error)).body);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  /// Asks the server whether the payment landed, and accepts when it has.
  ///
  /// [quiet] suppresses the "not yet" message, which is for the automatic check on resume:
  /// a user who returns from the browser without paying has not made a mistake and should
  /// not be told off for it.
  Future<void> _checkPayment({bool quiet = false}) async {
    final String? appointmentId = _paymentAppointmentId;
    if (appointmentId == null) return;
    final AppL10n l10n = context.l10n;
    setState(() => _busy = QuoteAction.checkPayment);
    try {
      final QuotePayment payment = await ref
          .read(requestClientProvider)
          .quotePaymentStatus(appointmentId);
      if (!mounted) return;
      if (!payment.isPaid) {
        if (!quiet) _say(l10n.reqQuotePayNotYet);
        return;
      }
      await _accept(_paidSlot, wasPaidOnline: true);
    } on Object catch (error) {
      if (!mounted || quiet) return;
      _say(FailureCopy.of(l10n, FailureMapper.map(error)).body);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  /// Re-reads a direct-payment quote, to see whether the notary confirmed or rejected
  /// the proof. Confirmed means paid, and a paid quote is accepted as paid online, as
  /// after an online checkout (PAL-81).
  Future<void> _checkDirectPayment(String quoteAppointmentId) async {
    final AppL10n l10n = context.l10n;
    setState(() => _busy = QuoteAction.checkPayment);
    try {
      final QuotePayment payment = await ref
          .read(requestClientProvider)
          .quotePaymentStatus(quoteAppointmentId);
      if (!mounted) return;
      ref.invalidate(reviewQuoteChargeProvider(quoteAppointmentId));
      // VD-29: the review request turns `approved` when the payment is confirmed, so it
      // is re-read too; the sheet then shows Payment confirmed.
      ref.invalidate(reviewQuoteProvider(widget.appointmentId));
      BookingQuote? review;
      try {
        review = await ref.read(
          reviewQuoteProvider(widget.appointmentId).future,
        );
      } on Object {
        review = null;
      }
      if (!mounted) return;
      if (payment.isPaid || review?.status == 'approved') {
        unawaited(_refreshBookingStatus(quoteAppointmentId));
        return;
      }
      // Still waiting for the notary: the waiting notice on the sheet says so, and the
      // "We can't see your payment yet" snackbar is gone (VD-29).
      return;
    } on Object catch (error) {
      if (!mounted) return;
      _say(FailureCopy.of(l10n, FailureMapper.map(error)).body);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  /// Whether the quote's payment window has closed (FLOW-3).
  bool get _quoteHasExpired {
    final DateTime? at = ref
        .read(reviewQuoteProvider(widget.appointmentId))
        .value
        ?.expiresAt;
    return at != null && !DateTime.now().isBefore(at);
  }

  /// Says the quote expired and leaves for the request (FLOW-3).
  ///
  /// For the countdown running out and for a refusal after the deadline alike: the server
  /// has cancelled the quote (or is about to), and the only true thing left to offer is the
  /// request, which a refresh shows as cancelled.
  void _expired() {
    if (!mounted) return;
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(context.l10n.reqQuoteExpired)));
    ref.invalidate(reviewQuoteProvider(widget.appointmentId));
    unawaited(ref.read(documentListControllerProvider.notifier).refresh());
    widget.onBack();
  }

  void _say(String message) {
    if (!mounted) return;
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(message)));
  }

  /// Cancels the booked appointment, consequence first (NPR-2, SF-24).
  ///
  /// **The preview is fetched before the action is offered**, not after it is taken: a
  /// booked appointment may carry a cancellation fee on the client's next quote and turn
  /// money already paid into wallet credit, and neither can be stated from here. The sheet
  /// refuses to proceed when the preview cannot be read.
  Future<void> _cancelBooking() async {
    final AppL10n l10n = context.l10n;
    final BookingQuote? quote = ref
        .read(reviewQuoteProvider(widget.appointmentId))
        .value;
    final String target = BookingQuoteRoute.cancelTargetOf(
      quote,
      widget.appointmentId,
    );
    final AppointmentCancellation? chosen = await AppointmentCancelSheet.show(
      context,
      appointmentId: target,
      loadPreview: (String id) =>
          ref.read(requestClientProvider).cancelPreview(id),
      isConsultation: quote?.isConsultation ?? false,
    );
    if (chosen == null || !mounted) return;

    setState(() => _busy = QuoteAction.cancelBooking);
    try {
      await ref
          .read(requestClientProvider)
          .cancel(target, reason: chosen.reason, reasonCode: chosen.code);
      if (!mounted) return;
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(l10n.apptCancelDone)));
      widget.onBack();
    } on Object catch (error) {
      // A refused cancellation belongs on this screen, like a refused acceptance — not as
      // an unhandled exception OBS-1 files as a crash (`WN-185`).
      if (!mounted) return;
      _say(FailureCopy.of(l10n, FailureMapper.map(error)).body);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  /// Declines the quote, **after** stating what that costs (`WN-179`).
  ///
  /// **Not the appointment cancellation flow.** That one fetches a fee preview first,
  /// because cancelling a booked appointment can cost money and SF-24 requires the
  /// consequence before the action. Declining a quote costs nothing — nothing has been
  /// agreed — so the consequence is stated plainly instead of fetched, and the copy says
  /// the document is not lost.
  Future<void> _cancel() async {
    final AppL10n l10n = context.l10n;
    final bool confirmed = await QConfirmationDialog.show(
      context,
      title: l10n.reqQuoteDeclineTitle,
      // **What the server will do, not what it used to** (MQA-4, 2026-10-27): a request the
      // client started goes back to the open pool; only one a notary started closes.
      consequence:
          (ref
                  .read(reviewQuoteProvider(widget.appointmentId))
                  .value
                  ?.declineReturnsToPool ??
              false)
          ? l10n.reqQuoteDeclineConsequenceToPool
          : l10n.reqQuoteDeclineConsequence,
      confirmLabel: l10n.reqQuoteDeclineConfirm,
      cancelLabel: l10n.commonCancel,
    );
    if (!confirmed || !mounted) return;

    final String? typed = await _askForReason(l10n);
    if (!mounted) return;

    setState(() => _busy = QuoteAction.decline);
    try {
      await ref
          .read(requestClientProvider)
          .declineReviewQuote(
            widget.appointmentId,
            // The contract requires a non-empty reason. A blank answer becomes a statement
            // of the fact rather than a sentiment the user did not express.
            reason: (typed ?? '').trim().isEmpty
                ? l10n.reqQuoteDeclineDefaultReason
                : typed!.trim(),
          );
      if (!mounted) return;
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(l10n.reqQuoteDeclineDone)));
      widget.onBack();
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  /// Asks why, without requiring an answer.
  ///
  /// A user who simply does not want the price should not have to justify it, so the field
  /// may be left empty — the contract's requirement is met by the default above.
  Future<String?> _askForReason(AppL10n l10n) async => showDialog<String>(
    context: context,
    builder: (BuildContext context) => const _DeclineReasonDialog(),
  );
}

/// The "why are you declining" prompt, which owns its own field controller.
///
/// **The controller has to outlive the dialog's exit animation** — the same fault this
/// file's sibling screen had. `showDialog` returns when the route is popped, not when it
/// is gone, and disposing on the next line left the fading dialog rebuilding a field whose
/// controller had been destroyed ("A TextEditingController was used after being
/// disposed"). A `State` disposes it after the transition, where Flutter already sequences
/// it.
///
/// **And the answer is now the one that was typed.** The single action popped a literal
/// `''`, so every reason a user wrote was discarded on its way out and the act recorded
/// the default. The field had no effect on anything.
class _DeclineReasonDialog extends StatefulWidget {
  const _DeclineReasonDialog();

  @override
  State<_DeclineReasonDialog> createState() => _DeclineReasonDialogState();
}

class _DeclineReasonDialogState extends State<_DeclineReasonDialog> {
  final TextEditingController _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return AlertDialog(
      title: Text(l10n.reqQuoteDeclineReasonPrompt),
      content: TextField(
        controller: _controller,
        autofocus: true,
        maxLines: 3,
        maxLength: 2000,
        textCapitalization: TextCapitalization.sentences,
      ),
      actions: <Widget>[
        TextButton(
          // Empty is still a valid answer — the prompt says the reason is optional, and
          // the caller substitutes the contract's default for it.
          onPressed: () => Navigator.of(context).pop(_controller.text),
          child: Text(l10n.commonContinue),
        ),
      ],
    );
  }
}
