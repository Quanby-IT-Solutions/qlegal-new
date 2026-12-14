import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';

void main() {
  group('VD-28 — Office and image types the server converts with Gotenberg', () {
    const Map<String, String> office = <String, String>{
      'doc': 'application/msword',
      'docx':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'odt': 'application/vnd.oasis.opendocument.text',
      'rtf': 'application/rtf',
      'txt': 'text/plain',
      'xls': 'application/vnd.ms-excel',
      'xlsx':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'ods': 'application/vnd.oasis.opendocument.spreadsheet',
      'ppt': 'application/vnd.ms-powerpoint',
      'pptx':
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'odp': 'application/vnd.oasis.opendocument.presentation',
    };

    test('every Office extension maps to its MIME type and is accepted', () {
      office.forEach((String ext, String mime) {
        for (final String path in <String>[
          '/a/deed.$ext',
          '/a/DEED.${ext.toUpperCase()}',
        ]) {
          final String got = PlatformDocumentPicker.mimeTypeOf(path);
          expect(got, mime, reason: path);
          expect(
            const UploadConstraints.undecided().reject(
              mimeType: got,
              sizeBytes: 1024,
            ),
            isNull,
            reason: path,
          );
        }
      });
    });

    test('convertible images are accepted, and unsupported types are not', () {
      for (final String ext in <String>[
        'jpg',
        'jpeg',
        'png',
        'tif',
        'tiff',
        'bmp',
        'gif',
        'heic',
      ]) {
        expect(
          UploadConstraints.acceptsType(
            PlatformDocumentPicker.mimeTypeOf('/a/scan.$ext'),
          ),
          isTrue,
          reason: ext,
        );
      }
      for (final String ext in <String>['zip', 'exe', 'csv']) {
        expect(
          UploadConstraints.acceptsType(
            PlatformDocumentPicker.mimeTypeOf('/a/thing.$ext'),
          ),
          isFalse,
          reason: ext,
        );
      }
    });
  });
}
