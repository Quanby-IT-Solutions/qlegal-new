import 'dart:async';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/page_combiner.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';

/// What adding a document produced (DOC-1 → REQ-1).
sealed class IntakeOutcome {
  const IntakeOutcome();
}

/// One or more files are on the server, and these are their ids.
///
/// **A list, because a photographed document has pages.** `POST /appointments` takes
/// `bookingDocuments` as an array of `{fileObjectId}`, so N captured pages are N uploads
/// and N ids — no page-combining step, no PDF generator, and nothing invented that the
/// server contract does not already say.
final class IntakeCompleted extends IntakeOutcome {
  const IntakeCompleted({
    required this.fileObjectIds,
    required this.title,
    this.storedMimeType,
    this.sizeBytes = 0,
    this.hasPriorSignatures = false,
  });

  /// One of the PDFs already carried digital signatures, which were kept.
  final bool hasPriorSignatures;

  final List<String> fileObjectIds;

  /// The bytes sent, which the request's aggregate cap counts (MUL-3).
  final int sizeBytes;

  /// What the request will be called.
  ///
  /// The name the user typed on the capture screen, or the first file's own name for the
  /// file routes — never generated. A photograph has no name of its own worth carrying,
  /// which is why the field asking for one exists.
  final String title;

  /// The type the server **stored** these files as (`WN-222`).
  ///
  /// **The one fact [title] deliberately throws away.** `_withoutExtension` drops the
  /// picked extension because a `.docx` becomes a PDF on the server and calling the stored
  /// file `test.docx` would be a claim about a format that no longer exists (`WN-178`) —
  /// correct, but it left the wizard showing a bare stem and nothing else. This is the
  /// honest other half: not the extension that was picked, but the format that exists.
  ///
  /// Null when the server did not report one, or when a multi-page capture produced files
  /// of more than one type — there is no single answer to give then, and the screen says
  /// nothing rather than naming one of them.
  final String? storedMimeType;
}

/// The user backed out of the picker. Not an error, and nothing to show.
final class IntakeCancelled extends IntakeOutcome {
  const IntakeCancelled();
}

/// The file was refused **before any upload was attempted** (FR-DOC-03, AC 3).
final class IntakeRejected extends IntakeOutcome {
  const IntakeRejected(this.reason);

  final UploadRejection reason;
}

/// The picker could not run, or the upload did not finish.
final class IntakeFailed extends IntakeOutcome {
  const IntakeFailed();
}

/// Turns a chosen file into a `fileObjectId` the request can carry.
///
/// **The one piece DOC-1 never had.** The uploader, the queue and the screens were all
/// built and none of them were joined: `UploadManager.enqueue` had no caller anywhere in
/// the app, so `RequestDraft.bookingDocumentIds` was read by the submit guard and written
/// by nothing, and a notarisation request could not be submitted (`WN-170`).
class DocumentIntake {
  const DocumentIntake({
    required DocumentPicker picker,
    required UploadManager uploads,
    required UploadConstraints constraints,
    PageCombiner? combiner,
  }) : _picker = picker,
       _uploads = uploads,
       _constraints = constraints,
       _combiner = combiner;

  final DocumentPicker _picker;
  final UploadManager _uploads;
  final UploadConstraints _constraints;

  /// Joins a capture's pages into one document (MUL-2). Null leaves the pages as they are.
  final PageCombiner? _combiner;

  /// Checks a chosen file, then queues it and waits for the server's id.
  ///
  /// [title] is a name the user typed — the capture screen's field. It wins over the
  /// filename, because for a photographed document there is no filename worth having:
  /// `image_picker` writes `image_picker7351953293.jpg` to the cache, and that string is
  /// what reached [IntakeCompleted.title], the request's document step, the review screen
  /// and the notary. Blank or whitespace falls back to the file's own name, so a cleared
  /// field cannot produce an untitled document.
  Future<IntakeOutcome> take(
    List<ChosenDocument> chosen, {
    String? title,
  }) async {
    if (chosen.isEmpty) return const IntakeCancelled();

    // **Every page is checked before any page is sent.** Uploading three of four and then
    // refusing the fourth spends the user's data on a document they cannot submit.
    for (final ChosenDocument file in chosen) {
      final UploadRejection? refusal = _constraints.reject(
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
      );
      if (refusal != null) return IntakeRejected(refusal);
    }

    // **And then the set** (NPR-1). The create route caps a request's documents in
    // aggregate, so files that each pass the per-file check can still be more than the
    // request may carry. Checked here, before a byte is sent, because the remedy — a paid
    // upgrade — is one the client can act on, and finding out after the upload has spent
    // their data is the trap `WN-076` describes.
    final int total = chosen.fold<int>(
      0,
      (int sum, ChosenDocument file) => sum + file.sizeBytes,
    );
    final UploadRejection? overTotal = _constraints.rejectTotal(total);
    if (overTotal != null) return IntakeRejected(overTotal);

    final String? given = title?.trim();
    final String name = (given == null || given.isEmpty)
        ? _withoutExtension(chosen.first.displayName)
        : given;

    final List<String> ids = <String>[];
    final Set<String?> storedTypes = <String?>{};
    bool priorSignatures = false;
    for (final ChosenDocument file in chosen) {
      final UploadTask? sent = await _upload(
        file,
        pages: chosen.length,
        // The progress card reads this. A user who has just typed "Deed of Sale" and is
        // then shown `image_picker7351953293.jpg` sending has been told the app is busy
        // with some other document.
        label: given == null || given.isEmpty ? null : name,
      );
      // CON-21 — the server refused this document itself: said as a refusal, with its
      // remedy, rather than as a send that might work next time.
      final UploadRejection? refused = sent?.refusal;
      if (refused != null) return IntakeRejected(refused);
      final String? id = sent?.remoteId;
      if (id == null) return const IntakeFailed();
      ids.add(id);
      priorSignatures = priorSignatures || sent!.hasPriorSignatures;
      // The server's answer when there is one, the sent type when there is not — with one
      // exception the app knows before the reply: photographed pages are accepted as
      // images but stored as PDFs by the backend converter. Keeping `image/jpeg` here is
      // how the request card ended up saying "Photo" next to a PDF.
      storedTypes.add(_storedMimeType(file, sent));
    }
    // **One document, not one per page** (MUL-2). Every page used to become its own
    // `appointmentDocuments` row, so a two-page deed was quoted, plotted, signed and billed
    // as two notarisations.
    final PageCombiner? combiner = _combiner;
    if (ids.length > 1 && combiner != null) {
      final CombinedPages? combined;
      try {
        combined = await combiner.combine(ids, title: name);
      } on Object catch (error) {
        // Never fall back to the pages here: booking them as separate documents is the
        // defect this exists to remove, and the client can try again.
        QDiagnostics.debugPrint(
          '[intake] the pages could not be combined: $error',
        );
        return const IntakeFailed();
      }
      if (combined != null) {
        return IntakeCompleted(
          fileObjectIds: <String>[combined.fileObjectId],
          title: name,
          storedMimeType: combined.mimeType ?? 'application/pdf',
          sizeBytes: total,
        );
      }
      QDiagnostics.debugPrint(
        '[intake] this server cannot combine pages yet; kept ${ids.length} pages',
      );
    }
    return IntakeCompleted(
      fileObjectIds: ids,
      title: name,
      // One answer only when every file agrees. A capture that produced a JPEG and a PDF
      // has no single type, and picking either would name a format half the pages are not.
      storedMimeType: storedTypes.length == 1 ? storedTypes.first : null,
      sizeBytes: total,
      hasPriorSignatures: priorSignatures,
    );
  }

  /// The file's name, without the extension it arrived with (`WN-178`).
  ///
  /// **The client does not know what format the document ends up in.** A `.docx` is
  /// converted to PDF on the server, so carrying the picked filename through as the title
  /// left the interface calling a PDF `test.docx` — a claim about a format that no longer
  /// exists. The stem is the part the user recognises and the part that stays true; the
  /// extension belongs to the stored file, which the server owns.
  ///
  /// A name that is *only* an extension keeps it, because "" is worse than ".pdf".
  static String _withoutExtension(String name) {
    final int dot = name.lastIndexOf('.');
    if (dot <= 0) return name;
    final String stem = name.substring(0, dot).trim();
    return stem.isEmpty ? name : stem;
  }

  /// Opens the picker for one route and reports what came back.
  Future<DocumentChoice> choose(DocumentSource source) =>
      _picker.choose(source);

  static String? _storedMimeType(ChosenDocument file, UploadTask? sent) {
    final String? reported = sent?.effectiveMimeType;
    final String chosen = file.mimeType.trim().toLowerCase();
    final String? stored = reported?.trim().toLowerCase();
    if (chosen.startsWith('image/') &&
        (stored == null || stored.isEmpty || stored.startsWith('image/'))) {
      return 'application/pdf';
    }
    return reported;
  }

  /// Queues one file and resolves when the server has answered.
  ///
  /// Returns the finished task rather than its id alone, because the id is not the only
  /// thing the server said: [UploadTask.storedMimeType] is what the file was actually
  /// stored as, and the wizard has no other way to learn it (`WN-222`).
  ///
  /// Goes through [UploadManager] rather than calling the uploader directly, so the queue's
  /// retry, its attempt ceiling and its offline pause all still apply — an upload started
  /// on a dropping connection waits rather than failing (NFR-OFF-02).
  Future<UploadTask?> _upload(
    ChosenDocument file, {
    required int pages,
    String? label,
  }) async {
    final String id = '${file.path}#${file.sizeBytes}';
    final Completer<UploadTask?> done = Completer<UploadTask?>();

    final StreamSubscription<List<UploadTask>> watch = _uploads.changes.listen((
      List<UploadTask> tasks,
    ) {
      final UploadTask? task = _uploads.taskOf(id);
      if (task == null || done.isCompleted) return;
      if (task.isTerminal) done.complete(task);
      // A refusal is final at once: no retry is coming, so nothing is worth waiting for.
      if (task.state == UploadState.failed && task.refusal != null) {
        done.complete(task);
      }
      // `failed` is terminal *for this call* but not for the queue: the task stays, and the
      // Documents queue can still offer the user a retry. What must not happen is this
      // future hanging for ever on a document the wizard is waiting for.
      if (task.offersRetry && task.attempts >= _uploads.maxAttempts) {
        done.complete(null);
      }
    });

    await _uploads.enqueue(
      UploadTask(
        id: id,
        displayName: label ?? file.displayName,
        totalBytes: file.sizeBytes,
        capturePageCount: pages > 1 ? pages : null,
      ),
      path: file.path,
      mimeType: file.mimeType,
    );

    final UploadTask? finished = await done.future;
    await watch.cancel();
    return finished;
  }
}
