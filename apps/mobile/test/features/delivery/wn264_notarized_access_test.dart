import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/delivery/domain/certified_copy.dart';

/// `WN-264` — a client may read their own notarized document.
///
/// The documents preview withheld the file behind `allowsCtcAccess`, under a comment
/// claiming that was "the rule web's Signed row applies". It is not. Web gates View and
/// Download on `!isVoided` alone, and the server's only gate on the notarized stream —
/// `assertMeetingNotarizedPdfViewAllowed` — asks whether the **session fee** is settled and
/// says nothing about certified copies.
///
/// These tests pin the arithmetic that made the bug total rather than occasional.
void main() {
  SignedDocumentRecord record({
    CertifiedCopyRequest? ctc,
    VoidStage stage = VoidStage.available,
  }) => SignedDocumentRecord(
    id: 'apt-1:file-1',
    appointmentId: 'apt-1',
    documentFileId: 'file-1',
    documentTitle: 'Deed of Sale',
    enpName: 'Atty. Santos',
    ctc: ctc,
    voidRequest: VoidRequest(stage: stage),
  );

  test(
    'a notarized document nobody asked a certified copy for is not voided',
    () {
      // The condition the preview now uses. This is the ordinary document — the one the
      // client just had notarised — and nothing about it is withheld.
      expect(record().isVoided, isFalse);
    },
  );

  test('...but the old gate would have withheld exactly that document', () {
    // `ctcStage` with no request is `available`; `allowsAccess` is `stage == granted`. So
    // `allowsCtcAccess` is false for every document that has not been through a granted
    // certified-copy request — which is almost all of them. The old `locked` read
    // `!allowsCtcAccess`, so the file was withheld from its own owner by default, under
    // copy telling them to request something they did not need.
    final SignedDocumentRecord ordinary = record();
    expect(ordinary.ctcStage, CtcStage.available);
    expect(
      ordinary.allowsCtcAccess,
      isFalse,
      reason: 'this is what the preview used to gate the file on',
    );
  });

  test('a voided entry is the one case that does withhold the file', () {
    // The only state web hides View and Download for.
    expect(record(stage: VoidStage.voided).isVoided, isTrue);
  });

  test('a pending certified-copy request does not withhold the original', () {
    // Asking for a certified true copy is a request for a *separate* certified artefact.
    // While it is in flight the client still owns the sealed PDF they already have.
    final SignedDocumentRecord asking = record(
      ctc: const CertifiedCopyRequest(id: 'ctc-1', outcome: CtcOutcome.pending),
    );
    expect(asking.isVoided, isFalse);
  });
}
