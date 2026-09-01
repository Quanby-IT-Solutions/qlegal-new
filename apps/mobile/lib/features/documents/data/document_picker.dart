import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';

import 'package:mobile/features/documents/domain/document_source.dart';

/// What choosing a document produced (DOC-1, FR-DOC-01).
///
/// Three outcomes rather than a nullable file, for the reason `GoogleIdentity` has three:
/// **cancelling is not failing.** A user who backs out of the picker has done nothing
/// wrong, and reporting that as an error teaches them the app is broken when it is not.
sealed class DocumentChoice {
  const DocumentChoice();
}

/// A file the user chose, with everything the constraints need to judge it.
final class ChosenDocument extends DocumentChoice {
  const ChosenDocument({
    required this.path,
    required this.mimeType,
    required this.sizeBytes,
    required this.displayName,
  });

  final String path;
  final String mimeType;
  final int sizeBytes;

  /// What the user will see it called — the file's own name, never a generated one.
  final String displayName;
}

/// The user backed out. Nothing to report and nothing to fix.
final class DocumentChoiceCancelled extends DocumentChoice {
  const DocumentChoiceCancelled();
}

/// The picker could not run — no camera, a denied permission, a platform refusal.
final class DocumentChoiceUnavailable extends DocumentChoice {
  const DocumentChoiceUnavailable();
}

/// Takes one photograph, or returns null if the user backed out.
typedef TakePhoto = Future<XFile?> Function();

/// Opens the OS document picker for one file, or returns null if the user backed out.
typedef PickFile = Future<PlatformFile?> Function();

/// Opens the platform's own picker for a chosen route.
abstract interface class DocumentPicker {
  Future<DocumentChoice> choose(DocumentSource source);
}

/// The shipped picker.
///
/// **Two packages, because the three routes are two different platform affordances.**
/// `image_picker` opens the camera for FR-DOC-02's paper document; `file_picker` opens the
/// OS document picker, which is also where Drive, iCloud and OneDrive appear — so
/// [DocumentSource.deviceFile] and [DocumentSource.cloud] are the same call, and the
/// distinction the screen draws is one the user understands rather than one the platform
/// enforces.
class PlatformDocumentPicker implements DocumentPicker {
  const PlatformDocumentPicker({TakePhoto? camera, PickFile? files})
    : _camera = camera,
      _files = files;

  /// Injected as functions rather than as the packages' own types, because `FilePicker` is
  /// an `abstract final class` of statics in v12 and cannot be substituted. A function is
  /// the seam both routes can share and the only shape a test can stand in for.
  final TakePhoto? _camera;
  final PickFile? _files;

  @override
  Future<DocumentChoice> choose(DocumentSource source) async {
    try {
      return switch (source) {
        DocumentSource.photos => await _photograph(),
        DocumentSource.deviceFile || DocumentSource.cloud => await _file(),
      };
    } on Object {
      // A picker that throws is a picker that could not run: a denied permission, no
      // camera, a platform channel that is not there. The user gets a route that did not
      // work, not a crash, and the screen already has words for it.
      return const DocumentChoiceUnavailable();
    }
  }

  Future<DocumentChoice> _photograph() async {
    final XFile? shot = await (_camera ?? _defaultCamera)();
    if (shot == null) return const DocumentChoiceCancelled();
    return _describe(shot.path, fallbackName: shot.name);
  }

  Future<DocumentChoice> _file() async {
    final PlatformFile? picked = await (_files ?? _defaultFiles)();
    final String? path = picked?.path;
    if (picked == null || path == null) return const DocumentChoiceCancelled();
    return _describe(path, fallbackName: picked.name);
  }

  /// Full resolution: a notarised document is read, and re-compressing a photograph of
  /// small print to save bytes is the wrong trade for the one thing this file is for.
  static Future<XFile?> _defaultCamera() =>
      ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 100);

  static Future<PlatformFile?> _defaultFiles() => FilePicker.pickFile();

  /// Reads the file's real size from disk rather than trusting the picker.
  ///
  /// `FilePickerResult` reports a size and `XFile` does not, so one path would have to
  /// guess. The file is on disk either way and `statSync` is the same answer for both —
  /// and it is the size the uploader will actually send, which is the number the
  /// constraints are about.
  DocumentChoice _describe(String path, {required String fallbackName}) {
    final File file = File(path);
    if (!file.existsSync()) return const DocumentChoiceUnavailable();
    return ChosenDocument(
      path: path,
      mimeType: mimeTypeOf(path),
      sizeBytes: file.statSync().size,
      displayName: fallbackName.isEmpty
          ? path.split(Platform.pathSeparator).last
          : fallbackName,
    );
  }

  /// The MIME type for a path, from its extension.
  ///
  /// **Only the types `UploadConstraints` accepts are named**, plus the image types a
  /// camera or a phone gallery actually produces. Anything else returns a type the
  /// constraints will reject, which is the right answer: an unknown extension is not a
  /// document this route can take, and inventing `application/octet-stream` would send the
  /// rejection to the server instead of stating it before the upload (FR-DOC-03, AC 3).
  static String mimeTypeOf(String path) {
    final int dot = path.lastIndexOf('.');
    final String ext = dot == -1 ? '' : path.substring(dot + 1).toLowerCase();
    return switch (ext) {
      'pdf' => 'application/pdf',
      'doc' => 'application/msword',
      'docx' =>
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'jpg' || 'jpeg' => 'image/jpeg',
      'png' => 'image/png',
      'heic' => 'image/heic',
      'heif' => 'image/heif',
      'webp' => 'image/webp',
      _ => 'application/$ext',
    };
  }
}

/// Refuses rather than pretending — the shape used wherever a capability is absent.
class UnavailableDocumentPicker implements DocumentPicker {
  const UnavailableDocumentPicker();

  @override
  Future<DocumentChoice> choose(DocumentSource source) async =>
      const DocumentChoiceUnavailable();
}
