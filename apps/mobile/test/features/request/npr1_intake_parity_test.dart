import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/upload_manager.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';

/// NPR-1 — the client stops answering questions that are not its to answer, and starts
/// sending the ones that are.
///
/// Three rules, all of them differences from web that this ticket closes:
///
///   * `documents[].documentType` is the ENP's, set at quote time;
///   * Hybrid is not a booking choice on either surface;
///   * `clientRecordingRequested` is sent explicitly, and the request's **aggregate**
///     upload cap is the contract's to state and the client's to *choose* — 25 MB included,
///     50 MB adding a Qredit to the ENP's quote. It was a wallet purchase until the tier
///     ladder and both of its endpoints were removed.
void main() {
  group('NPR1 — the ENP classifies the instrument, not the client', () {
    // FLOW-5: and the purpose of notarization, which the register needs; still no
    // instrument.
    test('a file and its purpose complete the document step', () {
      const RequestDraft fileOnly = RequestDraft(
        // The purpose is answered too: it is the step before, and a draft that has not
        // answered it opens there rather than on the document (NPR-2).
        purpose: AppointmentPurpose.notarization,
        documents: <RequestDocument>[
          RequestDocument(
            fileObjectIds: <String>['f1'],
            title: '',
            purpose: 'Bank requirement',
          ),
        ],
      );

      expect(fileOnly.isComplete(RequestStep.document), isTrue);
      expect(
        fileOnly.firstIncomplete,
        RequestStep.mode,
        reason:
            'the wizard moves on rather than asking for a legal characterisation',
      );
    });
  });

  group('NPR1 — Hybrid is hidden, on both surfaces', () {
    test('only remote and in-person are offered to a principal', () {
      expect(SessionMode.principalSelectable, <SessionMode>[
        SessionMode.remote,
        SessionMode.inPerson,
      ]);
      expect(SessionMode.hybrid.isPrincipalSelectable, isFalse);
    });

    test('hybrid is still a real server mode, and still a video meeting', () {
      // Hiding it from the client must not make the app forget it exists: an ENP may run
      // one, and NPR-3 routes it to the lobby like any other video session.
      expect(SessionMode.values.contains(SessionMode.hybrid), isTrue);
      expect(SessionMode.hybrid.usesVideoMeeting, isTrue);
      expect(SessionMode.inPerson.usesVideoMeeting, isFalse);
    });

    test('a restored hybrid draft cannot complete the mode step', () {
      const RequestDraft restored = RequestDraft(
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['f1'], title: ''),
        ],
        mode: SessionMode.hybrid,
        clientRecordingRequested: true,
      );

      expect(restored.isComplete(RequestStep.mode), isFalse);
      expect(restored.isReadyForReview, isFalse);
    });
  });

  group('NPR1 — the recording preference is answered, never assumed', () {
    test('an unanswered online request is incomplete', () {
      const RequestDraft unanswered = RequestDraft(
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['f1'], title: ''),
        ],
        mode: SessionMode.remote,
      );

      expect(unanswered.clientRecordingRequested, isNull);
      expect(unanswered.isComplete(RequestStep.mode), isFalse);
    });

    test('a declined recording is a complete answer', () {
      const RequestDraft declined = RequestDraft(
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['f1'], title: ''),
        ],
        mode: SessionMode.remote,
        clientRecordingRequested: false,
      );

      expect(declined.isComplete(RequestStep.mode), isTrue);
      expect(declined.recordingPreferenceToSend, isFalse);
    });

    test('an in-person request sends false whatever was answered before', () {
      const RequestDraft switched = RequestDraft(
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['f1'], title: ''),
        ],
        mode: SessionMode.inPerson,
        clientRecordingRequested: true,
      );

      expect(switched.isComplete(RequestStep.mode), isTrue);
      expect(
        switched.recordingPreferenceToSend,
        isFalse,
        reason: 'there is no video meeting to record',
      );
    });
  });

  group('NPR1 — the aggregate upload cap is the contract\'s', () {
    test('an unstated cap refuses nothing', () {
      const UploadConstraints unknown = UploadConstraints();

      expect(unknown.rejectTotal(999 * 1024 * 1024), isNull);
    });

    test('files that each pass are still refused together', () {
      final UploadConstraints capped = UploadConstraints(
        aggregateMaxBytes: uploadLimitMaxBytes(uploadLimitBaseMb),
      );
      // Sized against the cap rather than written as a literal: these were three 6 MB
      // files, which cleared the old 15 MB base and sit comfortably inside today's 25 MB.
      const int tenMb = 10 * 1024 * 1024;

      expect(
        capped.reject(mimeType: 'application/pdf', sizeBytes: tenMb),
        isNull,
      );
      expect(capped.rejectTotal(tenMb * 2), isNull);
      expect(
        capped.rejectTotal(tenMb * 3),
        UploadRejection.aggregateTooLarge,
        reason: 'the create route caps the request, not the file',
      );
    });

    test('the refusal is its own reason, because its remedy is its own', () {
      expect(
        UploadRejection.aggregateTooLarge,
        isNot(UploadRejection.tooLarge),
        reason:
            'one file the server will never take is not the same as a set it would take '
            'on the larger cap the client may choose',
      );
    });

    test('the intake refuses the set before a byte is sent', () async {
      final _RecordingUploader uploader = _RecordingUploader();
      final DocumentIntake intake = DocumentIntake(
        picker: const _NeverPicker(),
        uploads: UploadManager(
          uploader: uploader,
          connectivity: ConnectivityMonitor(probe: const _Online()),
        ),
        constraints: UploadConstraints(
          aggregateMaxBytes: uploadLimitMaxBytes(uploadLimitBaseMb),
        ),
      );

      // 14 MB each: individually acceptable, 28 MB together, which is over the 25 MB
      // included cap. These were 9 MB apiece, sized against the old 15 MB base.
      final IntakeOutcome outcome = await intake.take(<ChosenDocument>[
        _file('a.pdf', 14 * 1024 * 1024),
        _file('b.pdf', 14 * 1024 * 1024),
      ]);

      expect(outcome, isA<IntakeRejected>());
      expect(
        (outcome as IntakeRejected).reason,
        UploadRejection.aggregateTooLarge,
      );
      expect(
        uploader.sent,
        isEmpty,
        reason: 'refusing after the upload would have spent the user\'s data',
      );
    });
  });

  group('NPR1 — the aggregate cap is chosen, not bought', () {
    test('the two caps are the contract\'s, and nothing between them', () {
      expect(uploadLimitBaseMb, 25);
      expect(uploadLimitMaxMb, 50);
      expect(uploadLimitChoicesMb, <int>[uploadLimitBaseMb, uploadLimitMaxMb]);
    });

    test('the old free tier reads as today\'s included cap', () {
      // `normalizeDocumentUploadLimitMb` maps 15 up to 25, so a request created before the
      // change is not enforced at a cap the server no longer applies.
      expect(normalizeUploadLimitMb(legacyUploadLimitMb), uploadLimitBaseMb);
      expect(normalizeUploadLimitMb(uploadLimitMaxMb), uploadLimitMaxMb);
    });

    test(
      'an unrecognised cap falls back to the included tier, not to no limit',
      () {
        expect(normalizeUploadLimitMb(null), uploadLimitBaseMb);
        expect(normalizeUploadLimitMb(0), uploadLimitBaseMb);
        expect(normalizeUploadLimitMb(999), uploadLimitBaseMb);
        expect(
          uploadLimitMaxBytes(999),
          bytesForUploadLimitMb(uploadLimitBaseMb),
          reason:
              'assuming the best about a number we do not understand uploads 50 MB '
              'and is refused by the server after spending the data',
        );
      },
    );

    test(
      'a draft carries the cap it will send, defaulting to the included one',
      () {
        const RequestDraft fresh = RequestDraft();
        expect(fresh.uploadLimitMb, uploadLimitBaseMb);
        expect(
          fresh.copyWith(uploadLimitMb: uploadLimitMaxMb).uploadLimitMb,
          uploadLimitMaxMb,
        );
      },
    );

    test('the choice survives being persisted and read back', () {
      // It is sent on create, so losing it to process death would quote the cheaper
      // session for the larger upload.
      const RequestDraft chose50 = RequestDraft(
        uploadLimitMb: uploadLimitMaxMb,
      );
      final RequestDraft restored = RequestDraft.fromDraftValues(
        chose50.toDraftValues(),
      );
      expect(restored.uploadLimitMb, uploadLimitMaxMb);

      // A draft written before the choice existed decodes to the included cap.
      expect(
        RequestDraft.fromDraftValues(
          const RequestDraft().toDraftValues(),
        ).uploadLimitMb,
        uploadLimitBaseMb,
      );
    });

    test('an unstated cap caps nothing; the server decides', () {
      // **The one that matters, and it outlived the purchase flow.** Standing in the base
      // cap for "not read yet" made an unloaded draft look identical to a client who had
      // chosen 25 — so a client who chose 50 was refused locally at 25, for an upload the
      // server would have taken.
      expect(
        const UploadConstraints().rejectTotal(400 * 1024 * 1024),
        isNull,
        reason: 'a cap nobody stated is not a cap',
      );
    });

    test('a chosen cap refuses exactly over it', () {
      final UploadConstraints at50 = UploadConstraints(
        aggregateMaxBytes: uploadLimitMaxBytes(uploadLimitMaxMb),
      );

      expect(at50.rejectTotal(bytesForUploadLimitMb(40)), isNull);
      expect(at50.rejectTotal(bytesForUploadLimitMb(50)), isNull);
      expect(
        at50.rejectTotal(bytesForUploadLimitMb(51)),
        UploadRejection.aggregateTooLarge,
      );
    });

    test('only the larger cap is a raise, so only it is ever offered', () {
      expect(uploadLimitRaises(uploadLimitBaseMb, uploadLimitMaxMb), isTrue);
      expect(
        uploadLimitRaises(uploadLimitMaxMb, uploadLimitMaxMb),
        isFalse,
        reason:
            'a request already on 50 MB has no remedy to offer, and offering one '
            'would volunteer a Qredit onto the quote',
      );
      expect(uploadLimitRaises(legacyUploadLimitMb, uploadLimitMaxMb), isTrue);
    });

    test('the way back down is refused while the files are over it', () {
      expect(
        uploadLimitFits(
          totalBytes: bytesForUploadLimitMb(40),
          mb: uploadLimitBaseMb,
        ),
        isFalse,
      );
      expect(
        uploadLimitFits(
          totalBytes: bytesForUploadLimitMb(40),
          mb: uploadLimitMaxMb,
        ),
        isTrue,
      );
    });

    test('the wire value is one of the two literals, whatever the draft holds', () {
      // `DocumentUploadLimitMbSchema` is a union of 25 and 50, so anything else is a 400 on
      // create. The draft's field is a plain `int`, so the send normalises rather than
      // trusting every writer to.
      for (final int odd in <int>[0, 15, 30, 99, -5]) {
        expect(
          uploadLimitChoicesMb.contains(normalizeUploadLimitMb(odd)),
          isTrue,
          reason: '$odd must normalise onto a cap the contract accepts',
        );
      }
    });

    test(
      'the larger cap costs a Qredit on the quote, not pesos from the wallet',
      () {
        // `SESSION_UPLOAD_LIMIT_QREDITS`. Named so the copy can state it; the charge itself
        // is the server's, applied to the ENP's quote.
        expect(uploadLimitUpgradeQredits, 1);
      },
    );
  });
}

ChosenDocument _file(String name, int bytes) => ChosenDocument(
  path: '/tmp/$name',
  displayName: name,
  mimeType: 'application/pdf',
  sizeBytes: bytes,
);

class _Online implements ConnectivityProbe {
  const _Online();

  @override
  Future<bool> isReachable() async => true;

  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// Records what actually reached the network, so "nothing was sent" is a fact.
class _RecordingUploader implements DocumentUploader {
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
      mimeType: mimeType,
    );
  }
}

class _NeverPicker implements DocumentPicker {
  const _NeverPicker();

  @override
  Future<DocumentChoice> choose(DocumentSource source) async =>
      const DocumentChoiceCancelled();
}
