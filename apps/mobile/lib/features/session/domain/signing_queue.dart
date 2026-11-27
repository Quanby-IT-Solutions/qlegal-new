/// Every document in one session, and where this signer stands on each (`WN-294`).
///
/// **The session had room for one document.** `/appointments/{id}/attachments` answers all
/// of them and the app read the first row, so an appointment carrying two documents had
/// exactly one that could be signed from a phone — and because that route orders by
/// `desc(createdAt)`, the reachable one was whichever had been uploaded *last*. A client
/// who attached two documents and whose notary plotted the first was offered a signing
/// button for the other one, and the server refused it: "Signature fields have not been
/// plotted yet." The phone showed that as "Please check the details you entered", about a
/// screen with nothing to enter.
///
/// Nothing here performs I/O — the same rule [SigningJourney] keeps, for the same reason:
/// the order documents are offered in is worth exercising against real server answers
/// rather than inferring from a running session.
library;

import 'package:flutter/foundation.dart';

import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';

/// One document in the session, numbered as the signer sees it.
@immutable
class SigningQueueEntry {
  const SigningQueueEntry({
    required this.document,
    required this.position,
    required this.journey,
  });

  final SigningDocument document;

  /// 1-based, in the order the client attached them.
  final int position;

  /// Where this signer stands on **this** document.
  final SigningJourney journey;

  String get fileObjectId => document.fileObjectId;

  /// Whether this signer still owes something here.
  bool get isOutstanding => !journey.isFinished;

  /// Whether this signer's signature is on it.
  bool get isSignedByMe =>
      journey.stage == SigningStage.documentSigned ||
      journey.stage == SigningStage.complete ||
      journey.stage == SigningStage.signBookEntry;
}

/// The session's documents, in the order they are offered.
@immutable
class SessionSigningQueue {
  const SessionSigningQueue(this.entries);

  const SessionSigningQueue.empty() : entries = const <SigningQueueEntry>[];

  final List<SigningQueueEntry> entries;

  int get length => entries.length;

  /// Whether this session is the case the queue exists for.
  ///
  /// The screen shows no document chrome at all below this: one document needs no list,
  /// no numbering and no "1 of 1", and adding them would charge every ordinary session
  /// for a case it does not have.
  bool get hasSeveral => entries.length > 1;

  /// How many carry this signer's signature already.
  int get signedByMe =>
      entries.where((SigningQueueEntry e) => e.isSignedByMe).length;

  /// The document the signer should be acting on now, or null when there are none.
  ///
  /// **Ordered by what the server will actually accept**, not by position. A document
  /// whose fields the notary has not plotted yet is a refusal waiting to happen
  /// (`WN-220`), so it yields to one that is ready — which is the whole defect this file
  /// repairs, in the one place that decides it.
  ///
  /// An unread roster still comes before a blocked document, and ahead of nothing else:
  /// `SigningStage.unknown` deliberately keeps offering the control (`WN-210`), and a
  /// document we have not asked about yet may well be the live one.
  SigningQueueEntry? get current {
    if (entries.isEmpty) return null;
    for (final int rank in <int>[0, 1, 2, 3, 4]) {
      for (final SigningQueueEntry entry in entries) {
        if (_rankOf(entry.journey.stage) == rank) return entry;
      }
    }
    return entries.first;
  }

  /// This document, if it is still in the session. Null once it is not — a selection
  /// made before a refresh must not survive the document leaving the appointment.
  SigningQueueEntry? entryFor(String? fileObjectId) {
    if (fileObjectId == null) return null;
    for (final SigningQueueEntry entry in entries) {
      if (entry.fileObjectId == fileObjectId) return entry;
    }
    return null;
  }

  static int _rankOf(SigningStage stage) => switch (stage) {
    // Theirs, now, and the server will take it.
    SigningStage.signDocument || SigningStage.acknowledge => 0,
    // Not asked about yet. Offered rather than withheld (`WN-210`).
    SigningStage.unknown => 1,
    // Alive, and waiting on somebody else.
    SigningStage.awaitingPlot || SigningStage.waitingForTurn => 2,
    // The book covers the whole act, so it is reached once every document is signed.
    SigningStage.signBookEntry => 3,
    // Done with, or never theirs.
    SigningStage.documentSigned ||
    SigningStage.complete ||
    SigningStage.declined ||
    SigningStage.notAssigned ||
    SigningStage.noDocument ||
    SigningStage.viewOnly => 4,
  };

  /// Builds the queue from one roster and one statement per document.
  ///
  /// [rosters] and [attestations] are keyed on `fileObjectId` and may be missing entries:
  /// a document whose roster has not been read is [SigningStage.unknown], which is not the
  /// same as one with nothing to sign.
  static SessionSigningQueue from({
    required List<SigningDocument> documents,
    required Map<String, MeetingDocumentSigners> rosters,
    required Map<String, SignerAttestation> attestations,
    required EnbSigningStatus enb,
    required String email,
    bool isConsultation = false,
  }) {
    final List<SigningQueueEntry> entries = <SigningQueueEntry>[];
    for (int index = 0; index < documents.length; index++) {
      final SigningDocument document = documents[index];
      entries.add(
        SigningQueueEntry(
          document: document,
          position: index + 1,
          journey: SigningJourney.from(
            documentFileId: document.fileObjectId,
            roster: rosters[document.fileObjectId],
            enb: enb,
            email: email,
            attestation:
                attestations[document.fileObjectId] ??
                const SignerAttestation.notRequired(),
            isConsultation: isConsultation,
          ),
        ),
      );
    }
    return SessionSigningQueue(List<SigningQueueEntry>.unmodifiable(entries));
  }
}
