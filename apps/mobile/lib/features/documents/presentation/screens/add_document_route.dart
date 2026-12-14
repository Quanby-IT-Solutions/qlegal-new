import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/page_combiner.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/screens/capture_pages_screen.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';

part 'add_document_route.g.dart';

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

/// Adding a document, from the three routes through to a `fileObjectId` (DOC-1, FR-DOC-01).
///
/// **One route hosting two screens**, because photographing a document is not a different
/// destination — it is the same task still in progress. A separate router entry would let
/// a user land mid-capture from a deep link with no pages and no way back to the choice.
class AddDocumentRoute extends ConsumerStatefulWidget {
  const AddDocumentRoute({
    super.key,
    required this.onBack,
    required this.onAdded,
    this.initialSource,
  });

  /// VD-29: when set, the route starts this source's existing path at once, so the
  /// caller can offer its own chooser (the upload options sheet).
  final DocumentSource? initialSource;

  final VoidCallback onBack;

  /// Called once the server has an id for every page.
  final void Function(IntakeCompleted added) onAdded;

  @override
  ConsumerState<AddDocumentRoute> createState() => _AddDocumentRouteState();
}

class _AddDocumentRouteState extends ConsumerState<AddDocumentRoute>
    with WidgetsBindingObserver {
  UploadRejection? _rejection;
  bool _busy = false;

  /// Which pick the screen is waiting on (`WN-291`).
  ///
  /// Bumped when one starts, so an answer from a pick the user has already given up on
  /// cannot land on top of a newer one — and cannot upload a file chosen two attempts ago.
  int _pick = 0;

  /// Clears [_busy] when a pick comes back from the picker with nothing at all.
  Timer? _abandonedPick;

  /// How long after returning to the app a pick has to answer before it is treated as lost.
  ///
  /// **The return is the signal, not the clock.** Android runs the chooser in its own
  /// activity, so while the user is browsing this app is paused; coming back is what says
  /// the choosing is over. The result normally lands a moment after that, which is what
  /// this waits for — long enough that a good answer is never thrown away, short enough
  /// that a lost one does not leave the screen inert for as long as the user stays on it.
  static const Duration _pickGrace = Duration(seconds: 2);

  /// What the refused set came to, so the message can name it (NPR-1).
  ///
  /// Held rather than recomputed: the files are cleared when the refusal is shown, and a
  /// message that named a total it no longer has would say "0 bytes".
  int? _rejectedTotalBytes;

  /// The OS has refused the camera, and the user is being offered the way back
  /// (QA-DOC-1 AC5).
  bool _cameraDenied = false;

  /// The upload the user is waiting on, redrawn on every chunk (`WN-220`).
  ///
  /// **`_busy` alone was never enough.** It silenced the tap handlers and was passed no
  /// further, so a running upload looked exactly like an idle screen — and the taps that
  /// would have revealed otherwise were the ones it swallowed. `UploadManager` has emitted
  /// the whole queue on every chunk since DOC-1; nothing had ever subscribed to draw it.
  UploadTask? _upload;
  StreamSubscription<List<UploadTask>>? _queue;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // Read, not watched: the manager is `keepAlive` and app-wide, and this screen wants
    // its stream rather than a rebuild on the notifier's identity.
    if (widget.initialSource case final DocumentSource source) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(_choose(source));
      });
    }
    _queue = ref.read(uploadManagerProvider).changes.listen((
      List<UploadTask> tasks,
    ) {
      if (!mounted) return;
      setState(() => _upload = _current(tasks));
    });
  }

  /// The one worth showing: whatever is still in flight, else the most recent ending.
  ///
  /// The queue drains one at a time, so "the first unfinished task" is the one this screen
  /// started. Falling back to the last entry keeps a failure on screen after the queue has
  /// gone quiet, rather than clearing the only explanation the user has.
  static UploadTask? _current(List<UploadTask> tasks) {
    for (final UploadTask task in tasks) {
      if (task.state != UploadState.completed) return task;
    }
    return tasks.isEmpty ? null : tasks.last;
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _abandonedPick?.cancel();
    unawaited(_queue?.cancel());
    super.dispose();
  }

  /// **Coming back to the app is what says the choosing is over** (`WN-291`).
  ///
  /// Reported from a device: "when i choose from files again its not working". Taps were
  /// reaching the window and the app did nothing with them. `_busy` gates every control
  /// here — the source tiles, the camera's add-a-page, the upload-limit choice — and it
  /// was cleared only by the pick answering. Android's chooser is another activity, and a
  /// result can be lost on the way back: the plugin's pending result is dropped when the
  /// activity is recreated under memory pressure, and the next call is then refused as
  /// `already_active`. The future never completes, `_busy` stays true, and the screen is
  /// silently inert for as long as the user stays on it — with no message, because the
  /// code path that writes one is the one that never ran.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed || !_busy) return;
    _abandonedPick?.cancel();
    _abandonedPick = Timer(_pickGrace, () {
      if (!mounted || !_busy) return;
      // A new pick, so the lost one cannot arrive later and take the screen back.
      _pick++;
      setState(() => _busy = false);
      _report(context.l10n.docPickerNoAnswer);
    });
  }

  /// Non-null once the user is photographing pages.
  CaptureSession? _session;

  /// What the user has called the document they are photographing.
  ///
  /// **Held here rather than in the capture screen**, because it outlives the screen by
  /// one step: `_finish` reads it after the last page is taken, and a value owned by a
  /// widget that is being rebuilt on every keystroke is one that cannot be read at the
  /// end. Seeded with the default when a capture starts so the field is never empty and
  /// `IntakeCompleted.title` always has something true to carry.
  String? _documentName;

  /// The chosen file behind each captured page, keyed by page id.
  ///
  /// [CapturedPage] carries a path and nothing else, and the constraints need a type and a
  /// size. Held beside the session rather than widening the domain type, which the capture
  /// screen and its tests are written against.
  final Map<String, ChosenDocument> _pageFiles = <String, ChosenDocument>{};

  DocumentIntake get _intake => ref.read(documentIntakeProvider);

  Future<void> _choose(DocumentSource source) async {
    if (source == DocumentSource.photos) {
      // **Asked before the picker opens, not discovered by watching it fail** (AC5).
      //
      // `identity_route` has gated its capture screen on this since ONB-7, and documents
      // never did: it opened `image_picker`, which answers `camera_access_denied` for a
      // refused permission, and `PlatformDocumentPicker` collapses every reason into
      // `DocumentChoiceUnavailable`. So a refusal, a restriction on a managed device and
      // a missing platform channel were one outcome, reported through a snackbar this
      // route cannot show. The result on a real phone was a tap that did nothing.
      if (!await _cameraIsUsable()) return;

      setState(() {
        _rejection = null;
        _notice = null;
        _cameraDenied = false;
        _session = const CaptureSession.empty();
        _documentName = context.l10n.docCaptureNameDefault;
      });
      await _addPage();
      return;
    }

    final int pick = ++_pick;
    setState(() {
      _rejection = null;
      _rejectedTotalBytes = null;
      _notice = null;
      _busy = true;
    });
    final DocumentChoice choice = await _intake.choose(source);
    // A pick the screen has moved on from — see [didChangeAppLifecycleState] — must not
    // land on top of the one it is waiting for now.
    if (!mounted || pick != _pick) return;
    _abandonedPick?.cancel();
    setState(() => _busy = false);

    switch (choice) {
      case DocumentChoiceCancelled():
        // Nothing to say. The user is back on the choices, which is where they were.
        // VD-29: started from the upload options sheet, so go back there instead.
        if (widget.initialSource != null) widget.onBack();
        break;
      case DocumentChoiceUnavailable():
        _report(context.l10n.docSourceUnavailable);
      case ChosenDocument file:
        await _finish(<ChosenDocument>[file]);
    }
  }

  /// Whether photographing may start, offering the way back when it may not.
  ///
  /// `notRequested` is prompted through our own seam rather than left to the picker: it
  /// records that the one iOS prompt has been spent, which is the fact
  /// `DeviceCameraPermission` exists to keep — a status read alone cannot tell "never
  /// asked" from "refused" on iOS.
  Future<bool> _cameraIsUsable() async {
    final CameraPermission permission = ref.read(cameraPermissionProvider);
    CameraPermissionStatus status = await permission.status();
    if (status == CameraPermissionStatus.notRequested) {
      status = await permission.request();
    }
    if (!mounted) return false;
    if (status == CameraPermissionStatus.granted) return true;
    setState(() {
      _cameraDenied = true;
      _session = null;
    });
    return false;
  }

  Future<void> _addPage() async {
    final DocumentChoice choice = await _intake.choose(DocumentSource.photos);
    if (!mounted) return;
    switch (choice) {
      case DocumentChoiceCancelled():
        // Backing out of the camera on the first page leaves an empty session, which is a
        // capture that never started — so the choices come back rather than an empty list.
        if ((_session?.pages ?? const <CapturedPage>[]).isEmpty) {
          setState(() => _session = null);
          // VD-29: started from the upload options sheet, so go back there instead.
          if (widget.initialSource != null) widget.onBack();
        }
      case DocumentChoiceUnavailable():
        setState(() => _session = null);
        _report(context.l10n.docSourceUnavailable);
      case ChosenDocument file:
        final String id = '${file.path}#${_pageFiles.length}';
        setState(() {
          _pageFiles[id] = file;
          _session = (_session ?? const CaptureSession.empty()).add(
            CapturedPage(id: id, path: file.path),
          );
        });
    }
  }

  /// Sends the chosen files and reports what came back.
  ///
  /// [title] is what the user named a capture. Null for the file routes, where the name
  /// the user gave the file in some other app is the better one and the intake keeps it.
  /// The step SF-29 counts failures of.
  static const String _step = 'document_upload';

  Future<void> _finish(List<ChosenDocument> files, {String? title}) async {
    setState(() => _busy = true);
    final IntakeOutcome outcome = await _intake.take(files, title: title);
    if (!mounted) return;
    setState(() => _busy = false);

    // SF-29 (MQA-8 F4): a second refused or failed upload brings help unasked. A cancel
    // is a decision, not a failure, so it is not counted.
    final SupportContextController support = ref.read(
      supportContextControllerProvider.notifier,
    );
    switch (outcome) {
      case IntakeCompleted():
        support.recordSuccess(_step);
        // Not blocking: the file is kept as it is, and this says so.
        if (outcome.hasPriorSignatures) {
          ScaffoldMessenger.maybeOf(context)?.showSnackBar(
            SnackBar(content: Text(context.l10n.docPriorSignaturesNotice)),
          );
        }
        widget.onAdded(outcome);
      case IntakeRejected(:final UploadRejection reason):
        support.recordFailure(_step);
        // Back to the choices with the reason still on screen (FR-DOC-03).
        setState(() {
          _rejection = reason;
          // The request's total, not this set's (MUL-3): the cap counts the documents
          // already attached, so the size quoted back and the remedy check must too.
          _rejectedTotalBytes = files.fold<int>(
            ref.read(requestDraftControllerProvider).value?.attachedBytes ?? 0,
            (int sum, ChosenDocument f) => sum + f.sizeBytes,
          );
          _session = null;
          _pageFiles.clear();
          _documentName = null;
        });
      case IntakeCancelled():
        break;
      case IntakeFailed():
        support.recordFailure(_step);
        // The picker worked and the send did not — a different sentence, because "try
        // another way to add it" is wrong advice for a file that was accepted.
        _report(context.l10n.docUploadFailedLabel);
    }
  }

  /// Records the larger aggregate cap for this request (NPR-1).
  ///
  /// **A choice written to the draft, not a payment.** This used to debit the wallet through
  /// `upload-limit/pay-with-wallet` and read the succeeded intent back from the server. The
  /// cap is no longer sold: the client picks 25 or 50 MB, the draft carries it to create as
  /// `uploadLimitMb`, and 50 adds a Qredit to the *ENP's* quote. So there is no debit to
  /// fail, and the only thing that can go wrong is the draft write — which is reported as
  /// itself rather than as a refused payment.
  ///
  /// **The refusal clears only if the refused set would now fit.** Choosing the larger cap
  /// with 60 MB in hand is a legitimate choice that still does not admit those files, and
  /// clearing the message there would invite the user to re-pick them for a second refusal.
  Future<void> _chooseUploadLimit(int mb) async {
    final RequestDraft? draft = ref.read(requestDraftControllerProvider).value;
    if (draft == null) return;
    setState(() => _busy = true);
    try {
      await ref
          .read(requestDraftControllerProvider.notifier)
          .record(draft.copyWith(uploadLimitMb: mb));
      if (!mounted) return;

      final int refusedBytes = _rejectedTotalBytes ?? 0;
      final bool fits = uploadLimitFits(totalBytes: refusedBytes, mb: mb);
      setState(() {
        if (fits) {
          _rejection = null;
          _rejectedTotalBytes = null;
        }
      });
      _report(
        fits
            ? context.l10n.docUploadLimitChosen(
                PhFormats.fileSize(uploadLimitMaxBytes(mb)),
              )
            : context.l10n.docUploadLimitStillTooLarge(
                PhFormats.fileSize(refusedBytes),
                PhFormats.fileSize(uploadLimitMaxBytes(mb)),
              ),
      );
    } on Object catch (error) {
      if (!mounted) return;
      _report(FailureCopy.of(context.l10n, FailureMapper.map(error)).body);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// What went wrong, where the user is looking (`WN-291`).
  ///
  /// **Not a snackbar.** This page is pushed over the wizard and owns no `Scaffold`, so
  /// `ScaffoldMessenger` handed every one of these to the wizard's messenger underneath —
  /// behind an opaque full-screen page. QA-DOC-1 found that for the refused camera and
  /// moved that one message onto the screen; the other five kept going behind it, which
  /// is why a picker that would not open looked like a tap that did nothing.
  void _report(String message) {
    if (!mounted) return;
    setState(() => _notice = message);
  }

  /// The last thing that went wrong, or null. Cleared whenever the user starts something
  /// new, because a message about the previous attempt reads as a verdict on this one.
  String? _notice;

  @override
  Widget build(BuildContext context) {
    final CaptureSession? session = _session;
    if (session != null) {
      return CapturePagesScreen(
        session: session,
        // **Every control that edits the set is held while the set is being sent.** Not
        // only "add another", which is all `_busy` used to reach: a page removed or
        // reordered mid-upload changes nothing about what is already on its way, so the
        // screen would be showing one document and sending another.
        onAddPage: _busy ? () {} : () => _addPage(),
        onRetake: (String id) async {
          if (_busy) return;
          final DocumentChoice choice = await _intake.choose(
            DocumentSource.photos,
          );
          if (!mounted || choice is! ChosenDocument) return;
          setState(() {
            _pageFiles[id] = choice;
            _session = session.retake(
              id,
              CapturedPage(id: id, path: choice.path),
            );
          });
        },
        onRemove: (String id) {
          if (_busy) return;
          setState(() {
            _pageFiles.remove(id);
            _session = session.remove(id);
          });
        },
        onMoveUp: (String id) {
          if (_busy) return;
          setState(() => _session = session.moveUp(id));
        },
        onMoveDown: (String id) {
          if (_busy) return;
          setState(() => _session = session.moveDown(id));
        },
        documentName: _documentName,
        onDocumentNameChanged: (String value) =>
            setState(() => _documentName = value),
        // What the screen draws its progress from: the flag says a send is running, the
        // task says how far it has got.
        isSending: _busy,
        upload: _upload,
        onDone: () {
          if (_busy) return;
          _finish(<ChosenDocument>[
            for (final CapturedPage page in session.pages)
              if (_pageFiles[page.id] case final ChosenDocument file) file,
          ], title: _documentName);
        },
        onBack: () => setState(() {
          _session = null;
          _pageFiles.clear();
          _documentName = null;
        }),
      );
    }

    final UploadTask? upload = _upload;
    final RequestDraft? draft = ref.watch(requestDraftControllerProvider).value;
    final int? chosenLimitMb = draft?.uploadLimitMb;
    return AddDocumentScreen(
      notice: _notice,
      onChoose: _busy ? (DocumentSource _) {} : _choose,
      onBack: widget.onBack,
      rejection: _rejection,
      rejectedTotalBytes: _rejectedTotalBytes,
      // The same decision the intake enforces (CON-18): no stated cap on a consultation.
      constraints: UploadConstraints(
        aggregateMaxBytes: draft?.aggregateUploadMaxBytes,
        attachedBytes: draft?.attachedBytes ?? 0,
      ),
      // **Offered where it is the remedy** (NPR-1): a set refused for aggregate size, and a
      // draft that is not already on the largest cap. Showing the choice at any other
      // moment would be the app volunteering a Qredit onto the notary's quote.
      //
      // Never on a consultation: that request has no aggregate cap, so there is nothing to
      // raise. Belt and braces — the refusal this keys on cannot happen there now — but the
      // card is the thing that spends a Qredit, so it says so explicitly.
      uploadLimitMb:
          _rejection == UploadRejection.aggregateTooLarge &&
              draft?.effectivePurpose != AppointmentPurpose.consultation
          ? chosenLimitMb
          : null,
      onChooseUploadLimit: _busy ? null : _chooseUploadLimit,
      isConsultation:
          draft?.effectivePurpose == AppointmentPurpose.consultation,
      isCameraDenied: _cameraDenied,
      onOpenSettings: _cameraDenied
          ? () => unawaited(ref.read(cameraPermissionProvider).openSettings())
          : null,
      // Cleared once it is done: the wizard has already taken the id and moved on, and a
      // "Sent" card left behind on the choices reads as something still to deal with.
      upload: upload?.state == UploadState.completed ? null : upload,
      onRetryUpload: upload != null && upload.offersRetry
          ? () => unawaited(ref.read(uploadManagerProvider).retry(upload.id))
          : null,
    );
  }
}
