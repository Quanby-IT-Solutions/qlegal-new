import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/documents/data/photo_location.dart';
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

/// Re-encodes an image as JPEG, returning the new path, or null if it could not.
typedef NormaliseImage = Future<String?> Function(String path);

/// Opens the platform's own picker for a chosen route.
abstract interface class DocumentPicker {
  Future<DocumentChoice> choose(DocumentSource source);
}

/// The shipped picker.
///
/// **Two packages, because the two routes are two different platform affordances.**
/// `image_picker` opens the camera for FR-DOC-02's paper document; `file_picker` opens the
/// OS document picker, which is also where Drive, iCloud and OneDrive appear.
///
/// There were three routes, and two of them were this same `_file()` call: a `cloud` source
/// existed alongside `deviceFile` because the screen drew a "Browse cloud files" tile. The
/// platform never enforced that distinction and neither did this — see
/// [DocumentSource.deviceFile].
class PlatformDocumentPicker implements DocumentPicker {
  const PlatformDocumentPicker({
    TakePhoto? camera,
    PickFile? files,
    TakePhoto? gallery,
    NormaliseImage? normalise,
    Future<Directory> Function()? tempDir,
  }) : _camera = camera,
       _files = files,
       _gallery = gallery,
       _normalise = normalise,
       _tempDir = tempDir;

  /// Injected as functions rather than as the packages' own types, because `FilePicker` is
  /// an `abstract final class` of statics in v12 and cannot be substituted. A function is
  /// the seam both routes can share and the only shape a test can stand in for.
  final TakePhoto? _camera;
  final PickFile? _files;
  final TakePhoto? _gallery;
  final NormaliseImage? _normalise;

  /// Where a copy without location is written. Null uses the app's temporary directory;
  /// tests pass their own, because path_provider has no platform channel there.
  final Future<Directory> Function()? _tempDir;

  @override
  Future<DocumentChoice> choose(DocumentSource source) async {
    try {
      return switch (source) {
        DocumentSource.photos => await _photograph(),
        DocumentSource.deviceFile => await _file(),
      };
    } on Object catch (error) {
      // A picker that throws is a picker that could not run: a denied permission, no
      // camera, a platform channel that is not there. The user gets a route that did not
      // work, not a crash, and the screen already has words for it.
      //
      // **Logged, because the words the user gets are the same for every cause**
      // (`WN-291`). Android's chooser answers `already_active` when a previous pick is
      // still pending — a different problem from a refused permission, with a different
      // fix — and collapsing both into one sentence left nothing in the device log to
      // tell them apart. The path is not printed: a file the user picked is theirs.
      QDiagnostics.debugPrint('[documents] picker could not run: $error');
      return const DocumentChoiceUnavailable();
    }
  }

  Future<DocumentChoice> _photograph() async {
    final XFile? shot = await (_camera ?? _defaultCamera)();
    if (shot == null) return const DocumentChoiceCancelled();
    return await _describe(shot.path, fallbackName: shot.name);
  }

  /// A picture already in the photo library, described the same way as a photograph
  /// (HEIC converted, type and size read).
  ///
  /// **Not a [DocumentSource]**, so the Add document screen, which offers every source,
  /// is unchanged. The direct-payment receipt needs it because a receipt is nearly
  /// always a payment app's screenshot, and the camera or the Files app is the long
  /// way round to one.
  Future<DocumentChoice> fromLibrary() async {
    try {
      final XFile? picked = await (_gallery ?? _defaultGallery)();
      if (picked == null) return const DocumentChoiceCancelled();
      return await _describe(picked.path, fallbackName: picked.name);
    } on Object catch (error) {
      QDiagnostics.debugPrint(
        '[documents] library picker could not run: $error',
      );
      return const DocumentChoiceUnavailable();
    }
  }

  Future<DocumentChoice> _file() async {
    final PlatformFile? picked = await (_files ?? _defaultFiles)();
    final String? path = picked?.path;
    if (picked == null || path == null) return const DocumentChoiceCancelled();
    return await _describe(path, fallbackName: picked.name);
  }

  /// Full resolution: a notarised document is read, and re-compressing a photograph of
  /// small print to save bytes is the wrong trade for the one thing this file is for.
  static Future<XFile?> _defaultCamera() =>
      ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 100);

  static Future<XFile?> _defaultGallery() =>
      ImagePicker().pickImage(source: ImageSource.gallery, imageQuality: 100);

  static Future<PlatformFile?> _defaultFiles() => FilePicker.pickFile();

  /// Reads the file's real size from disk rather than trusting the picker.
  ///
  /// `FilePickerResult` reports a size and `XFile` does not, so one path would have to
  /// guess. The file is on disk either way and `statSync` is the same answer for both —
  /// and it is the size the uploader will actually send, which is the number the
  /// constraints are about.
  Future<DocumentChoice> _describe(
    String path, {
    required String fallbackName,
  }) async {
    if (!File(path).existsSync()) return const DocumentChoiceUnavailable();

    final String name = fallbackName.isEmpty
        ? path.split(Platform.pathSeparator).last
        : fallbackName;

    final (String convertedPath, String usableName) = await _asUsableImage(
      path,
      name,
    );
    final String usablePath = await _withoutLocation(convertedPath);

    final File file = File(usablePath);
    if (!file.existsSync()) return const DocumentChoiceUnavailable();
    return ChosenDocument(
      path: usablePath,
      mimeType: mimeTypeOf(usablePath),
      sizeBytes: file.statSync().size,
      displayName: usableName,
    );
  }

  /// A JPEG's copy without the place it was taken, or [path] itself when there is no
  /// location in it (MQA-13 AC, [jpegWithoutLocation]).
  ///
  /// **A new file, never the picked one rewritten**: a file chosen through Files can be
  /// the user's own original. A failure keeps [path]: the upload still works, as before.
  Future<String> _withoutLocation(String path) async {
    if (mimeTypeOf(path) != 'image/jpeg') return path;
    try {
      final Uint8List? cleaned = jpegWithoutLocation(
        await File(path).readAsBytes(),
      );
      if (cleaned == null) return path;
      final String target =
          '${(await (_tempDir ?? getTemporaryDirectory)()).path}'
          '${Platform.pathSeparator}${_tempJpegName()}';
      await File(target).writeAsBytes(cleaned, flush: true);
      return target;
    } on Object catch (error) {
      QDiagnostics.debugPrint('[documents] location not removed: $error');
      return path;
    }
  }

  // l10n-exempt-start: a temporary file's name on disk, never shown (FR-GEN-05)
  /// A unique name for a JPEG this picker writes to the temporary directory.
  static String _tempJpegName() =>
      'qlegal-${DateTime.now().microsecondsSinceEpoch}.jpg';
  // l10n-exempt-end

  /// The image types Gotenberg's LibreOffice route can read, and so the only ones worth
  /// sending as they are. Kept beside `mimeTypeOf`, whose job is to name the rest.
  static const Set<String> convertibleImageTypes = <String>{
    'image/jpeg',
    'image/png',
    'image/tiff',
    'image/bmp',
    'image/gif',
  };

  /// Re-encodes a picked image the server cannot convert, leaving everything else alone.
  ///
  /// **The gallery is full of formats the pipeline cannot read.** iOS stores photographs
  /// as HEIC, and picking one through Files hands over the original — the camera route
  /// re-encodes to JPEG on the way out, but this one does not. That HEIC uploaded
  /// cleanly, sat in the list looking like a document, and failed at the point signing
  /// began, which is the worst moment to learn a file was wrong.
  ///
  /// **Re-encoding rather than refusing**, because the fix is mechanical and there is no
  /// reason to make the user perform it. A `png` or a `jpeg` is passed through untouched:
  /// converting a screenshot of small print to JPEG would soften the very text the
  /// document is for.
  ///
  /// A failure here is not fatal. The original is offered as it is, and the server refuses
  /// it with an explanation — one clear rejection is better than a picker that silently
  /// declines to open anything.
  Future<(String, String)> _asUsableImage(String path, String name) async {
    final String mime = mimeTypeOf(path);
    if (!mime.startsWith('image/')) return (path, name);
    if (convertibleImageTypes.contains(mime)) return (path, name);

    final String? converted = await (_normalise ?? _defaultNormalise)(path);
    if (converted == null) return (path, name);

    final int dot = name.lastIndexOf('.');
    return (converted, '${dot == -1 ? name : name.substring(0, dot)}.jpg');
  }

  /// Quality 90: high enough that small print stays legible, low enough that a 12MP
  /// photograph is a fraction of what the HEIC it came from would have cost to upload.
  static Future<String?> _defaultNormalise(String path) async {
    try {
      final Directory dir = await getTemporaryDirectory();
      final String target =
          '${dir.path}${Platform.pathSeparator}${_tempJpegName()}';
      final XFile? out = await FlutterImageCompress.compressAndGetFile(
        path,
        target,
        format: CompressFormat.jpeg,
        quality: 90,
      );
      return out?.path;
    } on Object {
      return null;
    }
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
      'odt' => 'application/vnd.oasis.opendocument.text',
      'rtf' => 'application/rtf',
      'txt' => 'text/plain',
      'xls' => 'application/vnd.ms-excel',
      'xlsx' =>
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'ods' => 'application/vnd.oasis.opendocument.spreadsheet',
      'ppt' => 'application/vnd.ms-powerpoint',
      'pptx' =>
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'odp' => 'application/vnd.oasis.opendocument.presentation',
      'tif' || 'tiff' => 'image/tiff',
      'bmp' => 'image/bmp',
      'gif' => 'image/gif',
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
