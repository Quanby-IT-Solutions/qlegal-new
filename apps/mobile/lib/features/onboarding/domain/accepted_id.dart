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

/// The accepted-ID list: every document the HyperVerge step offers, in its order.
///
/// **Mirrored, not decided.** The design pack (screen 07) drew three IDs, but the very next
/// screen, HyperVerge's own "Which ID Card are you using?", offers ten, so the intro was
/// telling users a shorter list than the step that follows it (MQA-13 finding AE). The
/// authority is now the onboarding workflow's `documentsSupported.phl`
/// (`workflow_onboarding`, read 2026-11-10): `dl, passport, umid, taxid, sys, ephil,
/// philhealth, postalid, sss, nbi`. If that workflow changes, this list and its catalogue
/// entries change with it. The labels stay in the catalogue so they localise (NFR-LOC-01)
/// and so a change is a copy change (DES-32).
///
/// **No drawings.** Only three of the ten have one, and a grid of ten where seven tiles are
/// blank reads as broken, so every entry uses [AcceptedIdArt.other] and the screen renders
/// its checkmark list. The drawings stay in [AcceptedIdArt] for any caller that passes them.
List<AcceptedId> approvedAcceptedIds(AppL10n l10n) => <AcceptedId>[
  AcceptedId(label: l10n.onbAcceptedIdDriversLicense),
  AcceptedId(label: l10n.onbAcceptedIdPassport),
  AcceptedId(label: l10n.onbAcceptedIdUmid),
  AcceptedId(label: l10n.onbAcceptedIdTin),
  AcceptedId(label: l10n.onbAcceptedIdPhilsys),
  AcceptedId(label: l10n.onbAcceptedIdEphil),
  AcceptedId(label: l10n.onbAcceptedIdPhilhealth),
  AcceptedId(label: l10n.onbAcceptedIdPostal),
  AcceptedId(label: l10n.onbAcceptedIdSss),
  AcceptedId(label: l10n.onbAcceptedIdNbi),
];
