/// Where this signer stands in the whole act (`WN-218`).
///
/// **Notarisation is two signatures, not one.** The party signs the document with the
/// signing provider, and then signs the Electronic Notarial Book entry; the notary cannot
/// end the session until both exist. The app modelled neither — it had a button that
/// opened a link — so it could not tell a signer it was not their turn, could not notice
/// their signature had landed, and never mentioned the book entry at all.
///
/// This file is the whole decision, kept pure so it can be exercised against real server
/// answers rather than inferred from a running session. Nothing here performs I/O.
library;

import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

/// What the signer is being asked for right now.
enum SigningStage {
  /// The roster has not been read yet.
  ///
  /// **Signing is still offered.** The server is the authority on whose turn it is, and
  /// it says so in sentences worth showing; a client that hid the button whenever a read
  /// had not returned would reproduce `WN-210`, where the control was missing at exactly
  /// the moment the notary was waiting for it.
  unknown,

  /// This session has no document. Nothing to sign, and not an error.
  noDocument,

  /// There is a document, and this user is not one of its signers.
  notAssigned,

  /// Assigned, but someone ahead of them has not finished.
  waitingForTurn,

  /// Theirs now, except the notary has not plotted the signature fields yet (`WN-220`).
  ///
  /// **The server's own first precondition.** `initiateMeetingSigning` calls
  /// `assertMeetingDocumentPlotCompleted` before it checks anything else about the signer,
  /// and answers "Signature fields have not been plotted yet. Use Plot Signature Fields
  /// first before signing." Offering the control here opens a sheet whose only possible
  /// content is that refusal — the same mistake [acknowledge] exists to avoid, one step
  /// earlier in the same sequence.
  ///
  /// Read from the roster's own `plotCompletedAt`, which is the very column that guard
  /// reads. It is a definite answer rather than a missing one, which is what separates
  /// this from the gate `WN-210` had to remove.
  awaitingPlot,

  /// Theirs now, but the notarial statement has not been acknowledged yet (`WN-219`).
  ///
  /// A real step rather than a formality: `assertUserAttestationBeforeMeetingSign` refuses
  /// the signing link outright until the acknowledgement is on record, and it applies to
  /// every ordinary notarial appointment.
  acknowledge,

  /// Theirs now.
  signDocument,

  /// Their document signature is recorded, and nothing else is owed yet — the book has
  /// not opened, or the other parties are still signing.
  documentSigned,

  /// The notarial book entry is waiting for them.
  signBookEntry,

  /// A party refused the document. The act is over and there will be no notarised PDF.
  declined,

  /// Everything this signer owes is done.
  complete,

  /// A consultation (CON-9): there is nothing to sign, ever.
  ///
  /// **Terminal and decided before anything is read.** The server refuses DocOnChain
  /// signing, the notarial-book entry and the attestation for a consultation ("Documents
  /// are view-only"), so this stage offers no control at all — including before the roster
  /// is read, which is exactly where [unknown] deliberately still offers one (`WN-210`).
  /// That choice is right for a notarisation and wrong here, which is why a consultation
  /// never passes through [unknown].
  viewOnly,
}

/// The signer's position, derived from what the server said.
class SigningJourney {
  const SigningJourney({
    required this.stage,
    required this.me,
    required this.nextSigner,
    required this.signedCount,
    required this.totalCount,
    required this.pendingBookEntries,
    required this.bookEntryNeedsDrawnSignature,
    required this.notarizedPdfReady,
  });

  const SigningJourney.unknown()
    : stage = SigningStage.unknown,
      me = null,
      nextSigner = null,
      signedCount = 0,
      totalCount = 0,
      pendingBookEntries = 0,
      bookEntryNeedsDrawnSignature = false,
      notarizedPdfReady = false;

  final SigningStage stage;

  /// This signer's own row on the document, when they are on it.
  final DocumentSigner? me;

  /// Whoever the document is waiting on, when it is not us. Null when it is us, when
  /// nobody is outstanding, or when the roster does not say.
  final DocumentSigner? nextSigner;

  final int signedCount;
  final int totalCount;

  /// How many book entries this signer owes. More than one is normal — a session may
  /// carry several documents — and signing once covers all of them.
  final int pendingBookEntries;

  /// Whether the book entry needs a drawn mark from the pad.
  ///
  /// False for live IEN/REN, where the server reuses the signature the party already made
  /// with the signing provider. Asking for a second, different mark there would put two
  /// signatures behind one act.
  final bool bookEntryNeedsDrawnSignature;

  final bool notarizedPdfReady;

  /// Whether to offer the document-signing control.
  ///
  /// [SigningStage.unknown] is included on purpose — see its own note. Its counterweight
  /// is [SigningStage.awaitingPlot]: unknown is the absence of an answer and still offers
  /// the button, awaitingPlot is an answer and withholds it.
  bool get canSignDocument =>
      stage == SigningStage.signDocument || stage == SigningStage.unknown;

  /// Whether to offer the acknowledgement control.
  bool get needsAcknowledgement => stage == SigningStage.acknowledge;

  bool get canSignBookEntry => stage == SigningStage.signBookEntry;

  /// Whether one signature here covers more than one book entry.
  ///
  /// Worth saying out loud: the server loops over the signer's whole pending set, so a
  /// signer with three documents should be told once that this covers all of them rather
  /// than being left to expect two more rounds.
  bool get coversMultipleBookEntries => pendingBookEntries > 1;

  /// Whether this signer has anything left to do.
  bool get isFinished =>
      stage == SigningStage.complete ||
      stage == SigningStage.declined ||
      stage == SigningStage.noDocument ||
      stage == SigningStage.notAssigned;

  /// Reads the signer's position out of the two server answers.
  ///
  /// [documentFileId] null means the session carries no document at all — which
  /// `/appointments/{id}/attachments` answers, and which is a session with nothing to
  /// sign rather than a failure (`WN-212`).
  ///
  /// [roster] null means it has not been read, **not** that it is empty.
  static SigningJourney from({
    required String? documentFileId,
    required MeetingDocumentSigners? roster,
    required EnbSigningStatus enb,
    required String email,
    SignerAttestation attestation = const SignerAttestation.notRequired(),
    bool isConsultation = false,
  }) {
    // First, before any read is consulted: a consultation is never [SigningStage.unknown].
    if (isConsultation) {
      return const SigningJourney.unknown()._as(SigningStage.viewOnly);
    }
    if (documentFileId == null || documentFileId.isEmpty) {
      return const SigningJourney.unknown()._as(SigningStage.noDocument);
    }
    if (roster == null) return const SigningJourney.unknown();

    final DocumentSigner? me = roster.forEmail(email);
    final DocumentSigner? current = _current(roster);

    final SigningJourney base = SigningJourney(
      stage: SigningStage.unknown,
      me: me,
      // Only worth naming when it is somebody else.
      nextSigner: current != null && current.email != me?.email
          ? current
          : null,
      signedCount: roster.signedCount,
      totalCount: roster.totalCount,
      pendingBookEntries: enb.myPending.length,
      bookEntryNeedsDrawnSignature: !enb.usesProviderSignature,
      notarizedPdfReady: roster.notarizedPdfReady,
    );

    // A refusal ends the act, and it outranks every other reading: a screen still saying
    // "waiting for the others" over a declined envelope is telling a signer to wait for
    // something that will never happen.
    if (roster.declined) return base._as(SigningStage.declined);

    // **The book entry waits for the act to be signed** (`WN-233`).
    //
    // This read `if (enb.hasWork)` alone. `myPending` is emptied until *this* signer has
    // finished what they owe, so a non-empty list proves their own signing is behind them
    // — and proves nothing at all about anybody else's. A party who signed first was
    // offered the notarial book while the other signers had not started, which is a book
    // entry against an act that does not exist yet. Reported from a device twice.
    //
    // The roster already carries the answer and was being overruled: `completed` is the
    // server's own `signedCount == totalCount` across every signer on the document, the
    // notary included.
    //
    // **Other people's rows, not this signer's own.** `myPending` is the server's word
    // that *we* are done, and it outranks a roster read that is a moment stale about us —
    // that staleness is what `WN-210` was, and withholding the control over it left the
    // button missing while the notary waited. It says nothing about anybody else, so
    // everybody else is read from the roster.
    //
    // **An absent answer is still not a refusal.** A roster with no signers is the notary
    // not having assigned them yet, and finds nothing outstanding here — the same
    // division `awaitingPlot` and `unknown` draw further down. Only a roster that
    // positively names someone still to sign holds the book shut.
    final bool othersStillToSign = roster.signers.any(
      (DocumentSigner s) => s.email != me?.email && s.turn != SignerTurn.signed,
    );
    if (enb.hasWork && !othersStillToSign) {
      return base._as(SigningStage.signBookEntry);
    }

    // An empty roster on a real document is the notary not having assigned signers yet,
    // not a statement about this user. Treated as unknown so the control stays available
    // and the server gets to explain itself — unless the fields are not plotted either,
    // in which case the server has already told us what it would say (`WN-220`).
    if (roster.signers.isEmpty) {
      return base._as(
        roster.fieldsPlaced ? SigningStage.unknown : SigningStage.awaitingPlot,
      );
    }

    if (me == null) return base._as(SigningStage.notAssigned);

    return switch (me.turn) {
      SignerTurn.signed => base._as(
        // Their document signature is in. Complete only once the book phase is over
        // too — for the pre-signed flows there may be no book entry to owe, and
        // `completed` is how the server says so.
        enb.phase == EnbPhase.completed || roster.completed
            ? SigningStage.complete
            : SigningStage.documentSigned,
      ),
      // **The acknowledgement comes first, and the server means it.** Offering the
      // signing control here would open a sheet whose only possible content is a refusal
      // — which is what the app did before this stage existed.
      SignerTurn.current => base._as(
        // **Plot first, because the server checks it first** (`WN-220`). The order is
        // `assertMeetingDocumentPlotCompleted` and then
        // `assertUserAttestationBeforeMeetingSign`, and a screen that asked for the
        // acknowledgement here would collect it only to be refused for the other reason.
        !roster.fieldsPlaced
            ? SigningStage.awaitingPlot
            : attestation.isOutstanding
            ? SigningStage.acknowledge
            : SigningStage.signDocument,
      ),
      // **Nobody's turn has started until the fields exist** (MQA-10, 2026-10-29). The
      // roster names a current signer before the notary has plotted, so "waiting for the
      // client to sign" showed while the client had nothing to sign.
      SignerTurn.waiting => base._as(
        roster.fieldsPlaced
            ? SigningStage.waitingForTurn
            : SigningStage.awaitingPlot,
      ),
    };
  }

  /// Whoever the document is waiting on.
  static DocumentSigner? _current(MeetingDocumentSigners roster) {
    for (final DocumentSigner signer in roster.signers) {
      if (signer.turn == SignerTurn.current) return signer;
    }
    return null;
  }

  SigningJourney _as(SigningStage stage) => SigningJourney(
    stage: stage,
    me: me,
    nextSigner: nextSigner,
    signedCount: signedCount,
    totalCount: totalCount,
    pendingBookEntries: pendingBookEntries,
    bookEntryNeedsDrawnSignature: bookEntryNeedsDrawnSignature,
    notarizedPdfReady: notarizedPdfReady,
  );
}

/// How the act stood when the session ended, for the ended panel (FLOW-4).
///
/// **The server's status cannot say.** A notary can end a session only once every book
/// entry is signed (`assertReadyToEndSession`), but a REN meeting whose time block ran
/// out is ended by the system with that check skipped, and both write the same `ended`.
/// The ended panel used to say "Everyone has signed" for both, so a client whose time
/// ran out with nothing signed was told their document was being notarised.
enum SessionOutcome {
  /// Everything this signer owes is done, or a document of the act is sealed.
  signed,

  /// A party refused the document.
  declined,

  /// The session ended with this signer's part still owed.
  unfinished,

  /// The signing state is not known: never read, still being read after the end, or
  /// this user is not a signer. The panel claims nothing either way.
  unknown;

  /// [anySealed] covers a several-document act (MUL-6), where the selected document's
  /// stage is not the whole answer.
  static SessionOutcome of(SigningStage stage, {bool anySealed = false}) {
    if (anySealed) return SessionOutcome.signed;
    return switch (stage) {
      SigningStage.complete => SessionOutcome.signed,
      SigningStage.declined => SessionOutcome.declined,
      SigningStage.waitingForTurn ||
      SigningStage.awaitingPlot ||
      SigningStage.acknowledge ||
      SigningStage.signDocument ||
      SigningStage.documentSigned ||
      SigningStage.signBookEntry => SessionOutcome.unfinished,
      SigningStage.unknown ||
      SigningStage.noDocument ||
      SigningStage.notAssigned ||
      SigningStage.viewOnly => SessionOutcome.unknown,
    };
  }
}
