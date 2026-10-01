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
///     upload cap is the server's to state and the client's to pay to raise.
void main() {
  group('NPR1 — the ENP classifies the instrument, not the client', () {
    test('a file alone completes the document step', () {
      const RequestDraft fileOnly = RequestDraft(
        // The purpose is answered too: it is the step before, and a draft that has not
        // answered it opens there rather than on the document (NPR-2).
        purpose: AppointmentPurpose.notarization,
        documentId: 'f1',
        bookingDocumentIds: <String>['f1'],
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
        documentId: 'f1',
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
        documentId: 'f1',
        mode: SessionMode.remote,
      );

      expect(unanswered.clientRecordingRequested, isNull);
      expect(unanswered.isComplete(RequestStep.mode), isFalse);
    });

    test('a declined recording is a complete answer', () {
      const RequestDraft declined = RequestDraft(
        documentId: 'f1',
        mode: SessionMode.remote,
        clientRecordingRequested: false,
      );

      expect(declined.isComplete(RequestStep.mode), isTrue);
      expect(declined.recordingPreferenceToSend, isFalse);
    });

    test('an in-person request sends false whatever was answered before', () {
      const RequestDraft switched = RequestDraft(
        documentId: 'f1',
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

  group('NPR1 — the aggregate upload cap is the server\'s', () {
    test('an unread status refuses nothing', () {
      const UploadConstraints unknown = UploadConstraints();

      expect(unknown.rejectTotal(999 * 1024 * 1024), isNull);
    });

    test('files that each pass are still refused together', () {
      final UploadConstraints capped = UploadConstraints(
        aggregateMaxBytes: bytesForUploadLimitMb(uploadLimitBaseMb),
      );
      const int sixMb = 6 * 1024 * 1024;

      expect(
        capped.reject(mimeType: 'application/pdf', sizeBytes: sixMb),
        isNull,
      );
      expect(capped.rejectTotal(sixMb * 2), isNull);
      expect(
        capped.rejectTotal(sixMb * 3),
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
            'on a tier the client may buy',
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
          aggregateMaxBytes: bytesForUploadLimitMb(uploadLimitBaseMb),
        ),
      );

      final IntakeOutcome outcome = await intake.take(<ChosenDocument>[
        _file('a.pdf', 9 * 1024 * 1024),
        _file('b.pdf', 9 * 1024 * 1024),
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

  group('NPR1 — upgrades and their prices are read, never computed', () {
    test('the status carries the server\'s tiers and balance', () {
      final UploadLimitStatus status = UploadLimitStatus.fromJson(
        <String, Object?>{
          'currentLimitMb': 15,
          'upgradeOptions': <Object?>[
            <String, Object?>{'targetLimitMb': 25, 'amountPhp': 50},
            <String, Object?>{'targetLimitMb': 50, 'amountPhp': 100},
          ],
          'availableBalancePhp': 60,
          'paid': false,
          'paymentIntentId': null,
        },
      );

      expect(status.currentLimitMb, uploadLimitBaseMb);
      expect(status.maxBytes, bytesForUploadLimitMb(15));
      expect(status.upgrades, <UploadLimitUpgrade>[
        const UploadLimitUpgrade(targetLimitMb: 25, amountPhp: 50),
        const UploadLimitUpgrade(targetLimitMb: 50, amountPhp: 100),
      ]);
      expect(status.canAfford(status.upgrades.first), isTrue);
      expect(
        status.canAfford(status.upgrades.last),
        isFalse,
        reason: 'the ₱100 tier is beyond a ₱60 balance, so no debit is offered',
      );
    });

    test('an unreported balance is not an affordable one', () {
      const UploadLimitStatus noBalance = UploadLimitStatus(
        currentLimitMb: 15,
        upgrades: <UploadLimitUpgrade>[
          UploadLimitUpgrade(targetLimitMb: 25, amountPhp: 50),
        ],
      );

      expect(noBalance.canAfford(noBalance.upgrades.first), isFalse);
    });

    test('only a succeeded payment is worth claiming on create', () {
      const UploadLimitStatus abandoned = UploadLimitStatus(
        currentLimitMb: 15,
        paid: false,
        paymentIntentId: 'pi_abandoned',
      );
      const UploadLimitStatus succeeded = UploadLimitStatus(
        currentLimitMb: 25,
        paid: true,
        paymentIntentId: 'pi_ok',
      );

      expect(
        abandoned.consumableIntentId,
        isNull,
        reason:
            'an id without a succeeded payment is an attempt, not a payment',
      );
      expect(succeeded.consumableIntentId, 'pi_ok');
      expect(
        const UploadLimitStatus(
          currentLimitMb: 25,
          paid: true,
        ).consumableIntentId,
        isNull,
      );
    });

    test(
      'an unrecognised cap falls back to the free tier, not to no limit',
      () {
        final UploadLimitStatus odd = UploadLimitStatus.fromJson(
          <String, Object?>{'currentLimitMb': 'lots'},
        );

        expect(odd.currentLimitMb, uploadLimitBaseMb);
        expect(odd.offersUpgrade, isFalse);
      },
    );

    test('an unread status offers nothing, claims nothing and caps nothing', () {
      const UploadLimitStatus unknown = UploadLimitStatus.unknown();

      expect(unknown.offersUpgrade, isFalse);
      expect(unknown.consumableIntentId, isNull);
      // **The one that matters.** Reporting the base tier here made a failed status read
      // look identical to a server that answered "15 MB" — so a client who had paid for 50
      // was refused locally at 15, for an upload the server would have taken, with no
      // upgrade offered to fix it because there were none to offer.
      expect(
        unknown.maxBytes,
        isNull,
        reason: 'a cap nobody stated is not a cap; the server decides',
      );
      expect(
        UploadConstraints(
          aggregateMaxBytes: unknown.maxBytes,
        ).rejectTotal(400 * 1024 * 1024),
        isNull,
      );
    });

    test('a stated status caps at exactly what the server said', () {
      final UploadLimitStatus stated = UploadLimitStatus.fromJson(
        <String, Object?>{'currentLimitMb': 50},
      );

      expect(stated.maxBytes, bytesForUploadLimitMb(50));
      expect(
        UploadConstraints(
          aggregateMaxBytes: stated.maxBytes,
        ).rejectTotal(bytesForUploadLimitMb(40)),
        isNull,
      );
      expect(
        UploadConstraints(
          aggregateMaxBytes: stated.maxBytes,
        ).rejectTotal(bytesForUploadLimitMb(51)),
        UploadRejection.aggregateTooLarge,
      );
    });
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
