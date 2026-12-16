import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/ien/ien_strings.dart';

/// Where a document is in the seven IEN steps, read from the server's project alone (the
/// session hub shows it before the notary opens the document; the stepper itself reads
/// finer detail from the live seal and anchor calls).
class IenDocProgress {
  const IenDocProgress({required this.done, required this.waiting});

  /// How many of the seven steps are finished (0-7).
  final int done;

  /// The notary has nothing to do: sign links are out and the parties are signing.
  final bool waiting;

  static const int total = 7;

  bool get isDone => done >= total;

  /// The 1-based number of the step the document is at.
  int get stepNumber => (done + 1).clamp(1, total);

  String label(AppL10n l10n) => IenStrings.stepTitles(l10n)[stepNumber - 1];
}

/// Derives [IenDocProgress]. Pure: the same inputs always give the same answer.
IenDocProgress ienDocProgress(
  IenProject p,
  IenQuoteSlots slots,
  String sessionEnpEmail,
) {
  var done = 0;
  if (p.signersSavedFor(slots, sessionEnpEmail)) {
    done = 1;
    if (p.plotDone) done = 2;
  }
  if (p.prepared) {
    done = 3;
    if (p.isPreSigned) {
      // The server counts a pre-signed document's links as sent at prepare, but each party
      // still checks in against the anchor, so the location step stays open until sealed.
    } else if (p.linksSent) {
      done = 5;
    }
  }
  final own = sessionEnpEmail.trim().toLowerCase();
  final sealed = p.signatories.any(
    (s) =>
        s.role == 'notary' &&
        s.email.trim().toLowerCase() == own &&
        (s.signedAt ?? '').isNotEmpty,
  );
  // Each document's own seal/book progress — never session-wide.
  if (p.prepared && sealed) done = 6;
  if (p.signingComplete && p.prepared) done = 7;
  final waiting = p.prepared && !p.isPreSigned && p.linksSent && done == 5;
  return IenDocProgress(done: done, waiting: waiting);
}
