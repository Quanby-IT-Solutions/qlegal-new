import 'package:flutter/foundation.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/session/data/consultation_share.dart';
import 'package:mobile/features/session/data/http_session_join.dart';

/// Where a share stands.
enum ConsultationShareStage {
  idle,

  /// The file is chosen and the booking carries several document types: the client picks
  /// the one it is for ([ConsultationShareController.typeChoices]).
  choosingType,

  uploading,

  /// The server linked it and the list was re-read.
  done,

  failed,
}

/// The consultation's documents, and the client's way of adding one (CON-10).
///
/// **Held outside the sheet** so the list the sheet draws is the screen's own: it is read
/// once on entry, grows when the client shares, and grows when the other party's document
/// arrives over the socket, without anyone closing and reopening the sheet.
class ConsultationShareController extends ChangeNotifier {
  ConsultationShareController({
    required this.appointmentId,
    required this.canShare,
    required ConsultationShareClient client,
    required DocumentPicker picker,
    required Future<List<SessionDocument>> Function() loadDocuments,
  }) : _client = client,
       _picker = picker,
       _loadDocuments = loadDocuments;

  final String appointmentId;

  /// The booking client of a consultation. False for the lawyer, who only reads.
  final bool canShare;

  final ConsultationShareClient _client;
  final DocumentPicker _picker;
  final Future<List<SessionDocument>> Function() _loadDocuments;

  /// The 25 MB cap, applied on the phone before a byte is sent.
  static const UploadConstraints _constraints = UploadConstraints(
    maxBytes: ConsultationShareClient.maxBytes,
  );

  List<SessionDocument> _documents = const <SessionDocument>[];
  ConsultationShareStage _stage = ConsultationShareStage.idle;
  ConsultationShareFailure? _failure;
  double? _progress;
  String? _sharedName;
  ChosenDocument? _pending;
  List<BookedDocumentType> _typeChoices = const <BookedDocumentType>[];
  bool _disposed = false;

  List<SessionDocument> get documents => _documents;
  ConsultationShareStage get stage => _stage;
  ConsultationShareFailure? get failure => _failure;

  /// 0..1 while uploading, or null before the first progress callback.
  double? get progress => _progress;

  /// The name of the document just shared, for the confirmation.
  String? get sharedName => _sharedName;
  List<BookedDocumentType> get typeChoices => _typeChoices;

  bool get isBusy =>
      _stage == ConsultationShareStage.uploading ||
      _stage == ConsultationShareStage.choosingType;

  /// Replaces the list (the screen's own read, or a socket nudge).
  void setDocuments(List<SessionDocument> documents) {
    _documents = documents;
    _notify();
  }

  /// Re-reads the list from the server, keeping the old one when the read fails.
  Future<void> refresh() async {
    try {
      setDocuments(await _loadDocuments());
    } on Object catch (error) {
      QDiagnostics.debugPrint('[consultation] documents not re-read: $error');
    }
  }

  /// Picks one file from [source] and sends it.
  Future<void> share(DocumentSource source) async {
    if (!canShare || isBusy) return;
    _begin();
    final DocumentChoice choice = await _picker.choose(source);
    switch (choice) {
      case DocumentChoiceCancelled():
        _stage = ConsultationShareStage.idle;
        _notify();
        return;
      case DocumentChoiceUnavailable():
        _fail(ConsultationShareFailure.pickerUnavailable);
        return;
      case final ChosenDocument file:
        await _take(file);
    }
  }

  Future<void> _take(ChosenDocument file) async {
    final ConsultationShareFailure? refusal = _refusal(file);
    if (refusal != null) {
      _fail(refusal);
      return;
    }
    final List<BookedDocumentType> booked;
    try {
      booked = await _client.bookedTypes(appointmentId);
    } on ConsultationShareException catch (error) {
      _fail(error.failure);
      return;
    }
    if (booked.length > 1) {
      _pending = file;
      _typeChoices = booked;
      _stage = ConsultationShareStage.choosingType;
      _notify();
      return;
    }
    await _send(file, booked.isEmpty ? null : booked.single.id);
  }

  /// Sends the file waiting on the type choice.
  Future<void> chooseType(String enpDocumentTypeId) async {
    final ChosenDocument? file = _pending;
    if (file == null || _stage != ConsultationShareStage.choosingType) return;
    _pending = null;
    _typeChoices = const <BookedDocumentType>[];
    await _send(file, enpDocumentTypeId);
  }

  /// Drops the waiting file.
  void cancelTypeChoice() {
    if (_stage != ConsultationShareStage.choosingType) return;
    _pending = null;
    _typeChoices = const <BookedDocumentType>[];
    _stage = ConsultationShareStage.idle;
    _notify();
  }

  Future<void> _send(ChosenDocument file, String? typeId) async {
    _stage = ConsultationShareStage.uploading;
    _progress = null;
    _notify();
    try {
      await _client.share(
        appointmentId,
        file,
        enpDocumentTypeId: typeId,
        onProgress: (int sent, int total) {
          if (total <= 0) return;
          _progress = (sent / total).clamp(0.0, 1.0);
          _notify();
        },
      );
    } on ConsultationShareException catch (error) {
      _fail(error.failure);
      return;
    }
    // The server has it. A failed re-read must not turn a success into an error.
    await refresh();
    _sharedName = ConsultationShareClient.nameOf(file);
    _stage = ConsultationShareStage.done;
    _notify();
  }

  /// The phone's own checks, so nothing leaves the device that the server will refuse.
  static ConsultationShareFailure? _refusal(ChosenDocument file) {
    final UploadRejection? rejected = _constraints.reject(
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    );
    switch (rejected) {
      case UploadRejection.empty:
        return ConsultationShareFailure.empty;
      case UploadRejection.tooLarge:
        return ConsultationShareFailure.tooLarge;
      case UploadRejection.legacyWordDocument:
        return ConsultationShareFailure.legacyWord;
      case UploadRejection.unsupportedType:
      case UploadRejection.aggregateTooLarge:
      // Only the server says a PDF is encrypted; the phone's own check never does.
      case UploadRejection.encryptedPdf:
        return ConsultationShareFailure.unsupported;
      case null:
        break;
    }
    // `UploadConstraints` takes any image; the server converts only JPEG and PNG.
    if (!ConsultationShareClient.acceptedTypes.contains(
      file.mimeType.trim().toLowerCase(),
    )) {
      return ConsultationShareFailure.unsupported;
    }
    return null;
  }

  void _begin() {
    _failure = null;
    _sharedName = null;
    _progress = null;
    _stage = ConsultationShareStage.idle;
    _notify();
  }

  void _fail(ConsultationShareFailure failure) {
    _failure = failure;
    _pending = null;
    _typeChoices = const <BookedDocumentType>[];
    _stage = ConsultationShareStage.failed;
    _notify();
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
