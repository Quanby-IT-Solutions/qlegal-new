import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/q_illustration.dart';

/// Which schematic document to draw beside an accepted ID.
///
/// **Art, not authority.** The picture says what the document *looks like*; the words beside
/// it say which document it is, and those words are the Client's (DES-32, Annex E open item
/// #6). Splitting them this way is what lets the app illustrate a list it does not author:
/// the Client names an ID, the app picks a drawing, and neither can quietly become the
/// other. A kind with no drawing of its own falls back to [other], which draws nothing.
enum AcceptedIdArt {
  driversLicense(QIllustrations.idDriversLicense),
  passport(QIllustrations.idPassport),
  national(QIllustrations.idNational),

  /// Any accepted ID the app has no drawing for. The label still shows.
  other(null);

  const AcceptedIdArt(this.asset);

  /// The illustration, or `null` when there is none to draw.
  final String? asset;
}

/// One entry of the accepted-ID list.
///
/// [label] is Client-authored regulatory copy and is displayed verbatim. Nothing in this
/// class derives it, and there is no default: an ID with no name is not an ID.
class AcceptedId {
  const AcceptedId({required this.label, this.art = AcceptedIdArt.other})
    : assert(label != '', 'An accepted ID needs the name the Client gave it.');

  final String label;
  final AcceptedIdArt art;
}

/// The accepted-ID list as the approved design pack states it (screen 07).
///
/// **Transcribed, not decided.** Annex E open item #6 asks the Client which documents
/// count, and this is their answer: the three IDs drawn and captioned on the signed-off
/// board. The labels live in the catalogue so they localise (NFR-LOC-01) and so changing
/// them is a copy change rather than a code change, which is what DES-32 wants of
/// regulatory wording — but their *authority* is the board, and nothing here may add a
/// fourth document. If the Client publishes a different list, this function and the
/// catalogue entries change together; the screen itself still renders whatever it is
/// handed, and still names nothing when handed nothing.
List<AcceptedId> approvedAcceptedIds(AppL10n l10n) => <AcceptedId>[
  AcceptedId(
    label: l10n.onbAcceptedIdDriversLicense,
    art: AcceptedIdArt.driversLicense,
  ),
  AcceptedId(label: l10n.onbAcceptedIdPassport, art: AcceptedIdArt.passport),
  AcceptedId(label: l10n.onbAcceptedIdPhilsys, art: AcceptedIdArt.national),
];
