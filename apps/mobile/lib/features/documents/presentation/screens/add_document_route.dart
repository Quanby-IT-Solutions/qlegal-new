import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/upload_limit_client.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/screens/capture_pages_screen.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/services/api/api_client.dart';

part 'add_document_route.g.dart';

/// The platform pickers (DOC-1).
@Riverpod(keepAlive: true)
DocumentPicker documentPicker(Ref ref) => const PlatformDocumentPicker();

/// The aggregate upload cap and its paid upgrades (NPR-1).
@Riverpod(keepAlive: true)
UploadLimitClient uploadLimitClient(Ref ref) =>
    HttpUploadLimitClient(ref.watch(dioProvider));

/// What the server says this client's aggregate cap is (NPR-1).
///
/// **Refuses nothing when it cannot be read.** A status that fails to load leaves
/// `aggregateMaxBytes` null, so the client uploads and the server enforces its own cap —
/// which is the same outcome as before this existed. Guessing a cap here would refuse
/// uploads the server would have taken.
@riverpod
Future<UploadLimitStatus> uploadLimitStatus(Ref ref) async {
  try {
    return await ref.read(uploadLimitClientProvider).status();
  } on Object {
    return const UploadLimitStatus.unknown();
  }
}

/// **The per-file limit is stated only when one is configured** — Annex E open item #8 owns
/// the client-facing size, and `UploadConstraints.undecided()` is what says so rather than
/// guessing. The type list is transcribed from the server's own bucket rules.
///
/// **The aggregate cap is the server's and is applied** (NPR-1). That one the contract does
/// decide, the create route enforces it, and the client may pay to raise it — so refusing
/// before the upload spends the user's data is the honest thing to do.
@riverpod
DocumentIntake documentIntake(Ref ref) => DocumentIntake(
  picker: ref.watch(documentPickerProvider),
  uploads: ref.watch(uploadManagerProvider),
  constraints: UploadConstraints(
    aggregateMaxBytes: ref.watch(uploadLimitStatusProvider).value?.maxBytes,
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
  });

  final VoidCallback onBack;

  /// Called once the server has an id for every page.
  final void Function(IntakeCompleted added) onAdded;

  @override
  ConsumerState<AddDocumentRoute> createState() => _AddDocumentRouteState();
}

class _AddDocumentRouteState extends ConsumerState<AddDocumentRoute> {
  UploadRejection? _rejection;
  bool _busy = false;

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
    // Read, not watched: the manager is `keepAlive` and app-wide, and this screen wants
    // its stream rather than a rebuild on the notifier's identity.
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
    unawaited(_queue?.cancel());
    super.dispose();
  }

  /// Non-null once the user is photographing pages.
  CaptureSession? _session;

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
        _cameraDenied = false;
        _session = const CaptureSession.empty();
      });
      await _addPage();
      return;
    }

    setState(() {
      _rejection = null;
      _rejectedTotalBytes = null;
      _busy = true;
    });
    final DocumentChoice choice = await _intake.choose(source);
    if (!mounted) return;
    setState(() => _busy = false);

    switch (choice) {
      case DocumentChoiceCancelled():
        // Nothing to say. The user is back on the choices, which is where they were.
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

  Future<void> _finish(List<ChosenDocument> files) async {
    setState(() => _busy = true);
    final IntakeOutcome outcome = await _intake.take(files);
    if (!mounted) return;
    setState(() => _busy = false);

    switch (outcome) {
      case IntakeCompleted():
        widget.onAdded(outcome);
      case IntakeRejected(:final UploadRejection reason):
        // Back to the choices with the reason still on screen (FR-DOC-03).
        setState(() {
          _rejection = reason;
          _rejectedTotalBytes = files.fold<int>(
            0,
            (int sum, ChosenDocument f) => sum + f.sizeBytes,
          );
          _session = null;
          _pageFiles.clear();
        });
      case IntakeCancelled():
        break;
      case IntakeFailed():
        // The picker worked and the send did not — a different sentence, because "try
        // another way to add it" is wrong advice for a file that was accepted.
        _report(context.l10n.docUploadFailedLabel);
    }
  }

  /// Buys one server-offered tier with the wallet (NPR-1).
  ///
  /// **The succeeded intent is read back from the server, never assumed.** The debit's
  /// response carries the status the server now holds, and only its `paymentIntentId` —
  /// with `paid` true — is worth claiming on create. An interrupted call leaves the draft
  /// untouched, so the next attempt reconciles from `payment-status` rather than creating a
  /// second debit.
  Future<void> _buyUploadLimit(UploadLimitUpgrade upgrade) async {
    setState(() => _busy = true);
    try {
      final UploadLimitStatus after = await ref
          .read(uploadLimitClientProvider)
          .payWithWallet(targetLimitMb: upgrade.targetLimitMb);
      if (!mounted) return;

      // **Nothing about the payment is cached here.** The succeeded intent lives on the
      // server and `payment-status` reports it, so the submission reads it at the moment
      // it is consumed. A copy on the draft would be one more thing to lose to process
      // death, and one more thing that could disagree with the server.
      //
      // The new cap comes from the server's answer, so the refusal clears only if the
      // server agrees it should.
      ref.invalidate(uploadLimitStatusProvider);
      if (!mounted) return;
      setState(() {
        _rejection = null;
        _rejectedTotalBytes = null;
      });
      _report(
        context.l10n.docUploadLimitPaid(
          PhFormats.fileSize(bytesForUploadLimitMb(after.currentLimitMb)),
        ),
      );
    } on Object catch (error) {
      if (!mounted) return;
      _report(FailureCopy.of(context.l10n, FailureMapper.map(error)).body);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _report(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final CaptureSession? session = _session;
    if (session != null) {
      return CapturePagesScreen(
        session: session,
        onAddPage: _busy ? () {} : () => _addPage(),
        onRetake: (String id) async {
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
        onRemove: (String id) => setState(() {
          _pageFiles.remove(id);
          _session = session.remove(id);
        }),
        onMoveUp: (String id) => setState(() => _session = session.moveUp(id)),
        onMoveDown: (String id) =>
            setState(() => _session = session.moveDown(id)),
        onDone: () => _finish(<ChosenDocument>[
          for (final CapturedPage page in session.pages)
            if (_pageFiles[page.id] case final ChosenDocument file) file,
        ]),
        onBack: () => setState(() {
          _session = null;
          _pageFiles.clear();
        }),
      );
    }

    final UploadTask? upload = _upload;
    final UploadLimitStatus? limit = ref.watch(uploadLimitStatusProvider).value;
    return AddDocumentScreen(
      onChoose: _busy ? (DocumentSource _) {} : _choose,
      onBack: widget.onBack,
      rejection: _rejection,
      rejectedTotalBytes: _rejectedTotalBytes,
      constraints: UploadConstraints(aggregateMaxBytes: limit?.maxBytes),
      // **Offered only where the server offered it** (NPR-1): a set that was refused for
      // aggregate size, and a status that names at least one tier this client may buy.
      uploadLimit: _rejection == UploadRejection.aggregateTooLarge
          ? limit
          : null,
      onBuyUploadLimit: _busy ? null : _buyUploadLimit,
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
