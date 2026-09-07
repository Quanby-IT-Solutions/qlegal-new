import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';

class _Online implements ConnectivityProbe {
  const _Online();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// Answers with an id and records what it was asked to send.
class _Uploader implements DocumentUploader {
  _Uploader();
  final List<String> sent = <String>[];

  @override
  bool get supportsResume => false;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    sent.add(path);
    return UploadReceipt(
      fileObjectId: 'file_${sent.length}',
      mimeType: 'application/pdf',
    );
  }
}

class _Picker implements DocumentPicker {
  const _Picker(this.answer);
  final DocumentChoice answer;
  @override
  Future<DocumentChoice> choose(DocumentSource source) async => answer;
}

void main() {
  DocumentIntake intakeWith(_Uploader uploader) => DocumentIntake(
    picker: const _Picker(DocumentChoiceCancelled()),
    uploads: UploadManager(
      uploader: uploader,
      connectivity: ConnectivityMonitor(probe: const _Online()),
    ),
    constraints: const UploadConstraints.undecided(),
  );

  ChosenDocument doc({
    String path = '/tmp/deed.pdf',
    String mime = 'application/pdf',
    int size = 1024,
  }) => ChosenDocument(
    path: path,
    mimeType: mime,
    sizeBytes: size,
    displayName: 'deed.pdf',
  );

  /// DOC-1 → REQ-1. The join that did not exist: `UploadManager.enqueue` had no caller
  /// anywhere in the app, so `bookingDocumentIds` was read by the submit guard and written
  /// by nothing, and no notarisation request could be submitted (`WN-170`).
  group('DOC1-T20 — a chosen file becomes a fileObjectId', () {
    test('one file produces one id, and the title is the file\'s own name', () async {
      final _Uploader uploader = _Uploader();
      final IntakeOutcome outcome = await intakeWith(
        uploader,
      ).take(<ChosenDocument>[doc()]);

      expect(outcome, isA<IntakeCompleted>());
      final IntakeCompleted done = outcome as IntakeCompleted;
      expect(done.fileObjectIds, <String>['file_1']);
      expect(
        done.title,
        'deed',
        reason:
            'named after the document and never a generated string — but without the '
            'extension, because the client does not decide the stored format: a .docx '
            'becomes a PDF on the server, and calling it "deed.docx" claims a format '
            'that no longer exists (`WN-178`)',
      );
    });

    test('photographed pages become several ids, in page order', () async {
      // `POST /appointments` takes `bookingDocuments` as an array, so N pages are N
      // uploads — no page-combining step and no PDF generator.
      final _Uploader uploader = _Uploader();
      final IntakeOutcome outcome = await intakeWith(uploader)
          .take(<ChosenDocument>[
            doc(path: '/tmp/p1.jpg', mime: 'image/jpeg'),
            doc(path: '/tmp/p2.jpg', mime: 'image/jpeg'),
            doc(path: '/tmp/p3.jpg', mime: 'image/jpeg'),
          ]);
      expect((outcome as IntakeCompleted).fileObjectIds, hasLength(3));
      expect(uploader.sent, <String>[
        '/tmp/p1.jpg',
        '/tmp/p2.jpg',
        '/tmp/p3.jpg',
      ]);
    });
  });

  group('DOC1-T24 — the title says nothing about the format', () {
    Future<String> titleFor(String fileName) async {
      final IntakeOutcome outcome = await intakeWith(_Uploader())
          .take(<ChosenDocument>[
            ChosenDocument(
              path: '/tmp/$fileName',
              mimeType: 'application/pdf',
              sizeBytes: 1024,
              displayName: fileName,
            ),
          ]);
      return (outcome as IntakeCompleted).title;
    }

    test('the extension is dropped, whichever it was', () async {
      expect(await titleFor('Deed of Sale.docx'), 'Deed of Sale');
      expect(await titleFor('contract.pdf'), 'contract');
      expect(await titleFor('scan.JPEG'), 'scan');
    });

    test('a name with no extension is left alone', () async {
      expect(await titleFor('Deed of Sale'), 'Deed of Sale');
    });

    test('a name that is only an extension keeps it', () async {
      // "" is a worse title than ".pdf": a row with no name is one the user cannot find.
      expect(await titleFor('.pdf'), '.pdf');
    });
  });

  group('DOC1-T21 — refused before anything is sent (FR-DOC-03, AC 3)', () {
    test('an unsupported type never reaches the uploader', () async {
      final _Uploader uploader = _Uploader();
      final IntakeOutcome outcome = await intakeWith(
        uploader,
      ).take(<ChosenDocument>[doc(mime: 'application/zip')]);

      expect(
        (outcome as IntakeRejected).reason,
        UploadRejection.unsupportedType,
      );
      expect(
        uploader.sent,
        isEmpty,
        reason:
            'AC 3 says BEFORE any upload attempt — the check is not a server round trip',
      );
    });

    test('one bad page refuses the whole document', () async {
      // Uploading three of four and then refusing the fourth spends the user's data on a
      // document they cannot submit.
      final _Uploader uploader = _Uploader();
      final IntakeOutcome outcome = await intakeWith(uploader)
          .take(<ChosenDocument>[
            doc(path: '/tmp/p1.jpg', mime: 'image/jpeg'),
            doc(path: '/tmp/p2.zip', mime: 'application/zip'),
          ]);
      expect(outcome, isA<IntakeRejected>());
      expect(uploader.sent, isEmpty);
    });

    test('a legacy .doc is refused with advice, not a shrug', () async {
      // "Try a Word document instead" is what a user who just chose a Word document reads
      // as nonsense. `.doc` is a different format that nothing in this stack opens — the
      // browser client rejects it too — so it gets the sentence that names what works.
      final IntakeOutcome outcome = await intakeWith(_Uploader()).take(
        <ChosenDocument>[
          doc(path: '/tmp/deed.doc', mime: 'application/msword'),
        ],
      );
      expect(
        (outcome as IntakeRejected).reason,
        UploadRejection.legacyWordDocument,
      );
    });

    test(
      'the picker reports .doc as the legacy type so the rule can see it',
      () {
        expect(
          PlatformDocumentPicker.mimeTypeOf('/a/deed.doc'),
          UploadConstraints.legacyWordType,
        );
        expect(
          PlatformDocumentPicker.mimeTypeOf('/a/deed.docx'),
          isNot(UploadConstraints.legacyWordType),
        );
      },
    );

    test('an empty file says so, rather than "too large"', () async {
      final IntakeOutcome outcome = await intakeWith(
        _Uploader(),
      ).take(<ChosenDocument>[doc(size: 0)]);
      expect((outcome as IntakeRejected).reason, UploadRejection.empty);
    });
  });

  group('DOC1-T22 — the type is decided from the file, not the server', () {
    test('the extensions the constraints accept all map to accepted types', () {
      for (final String path in <String>[
        '/a/deed.pdf',
        '/a/deed.PDF',
        '/a/contract.docx',
        '/a/page.jpg',
        '/a/page.jpeg',
        '/a/page.png',
        '/a/page.heic',
      ]) {
        expect(
          UploadConstraints.acceptsType(
            PlatformDocumentPicker.mimeTypeOf(path),
          ),
          isTrue,
          reason: '$path must be accepted before the upload is attempted',
        );
      }
    });

    test('an unknown extension is refused rather than guessed at', () {
      // Inventing `application/octet-stream` would send the rejection to the server
      // instead of stating it on the screen.
      expect(
        UploadConstraints.acceptsType(
          PlatformDocumentPicker.mimeTypeOf('/a/thing.zip'),
        ),
        isFalse,
      );
    });
  });
}
