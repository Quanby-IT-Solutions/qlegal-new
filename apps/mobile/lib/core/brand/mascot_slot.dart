import 'package:flutter/widgets.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';

/// Which Qee pose a screen needs (DES-08, DES-10).
///
/// The eight poses Annex A and Annex A-2 name between them, each traced to the ticket
/// whose acceptance criteria call for it. Declared now so the screens can be built and
/// the asset pack can be dropped in later without a screen changing.
enum QeePose {
  /// ONB-1 — "Qee waving".
  waving('waving'),

  /// ONB-4 — "Qee writing illustration".
  writing('writing'),

  /// ONB-5 — "Qee with envelope".
  envelope('envelope'),

  /// ONB-6 — the sent-state illustration.
  sent('sent'),

  /// ONB-7 — "Qee holding an ID".
  holdingId('holding_id'),

  /// ONB-9 — head-turn guidance. **Informative, not decorative** (DES-11): it tells the
  /// user which way to turn.
  headTurn('head_turn'),

  /// ONB-10 — "celebration Qee".
  celebration('celebration'),

  /// ONB-3 — Qee considering the four options, with a question mark.
  thinking('thinking'),

  /// NAV-1 — home and empty states.
  neutral('neutral');

  const QeePose(this.assetName);

  /// The file this pose will occupy. Nothing reads it until the asset exists.
  final String assetName;

  String get assetPath => 'assets/brand/qee/qee-$assetName.png';
}

/// Reserves the space Qee will occupy, and draws nothing (DES-10, open item #13).
///
/// **This is a blank slot, not a stand-in.** DES-10 forbids redrawing or re-posing Qee,
/// and a placeholder owl would be exactly that — worse, it would be a redraw that survives
/// review because it looks deliberate. What this reserves is *space*, so the screens can
/// be built, measured at every text scale and laid out against Annex A now, and the
/// approved artwork can be dropped in later without a screen changing.
///
/// **Proceeding with the slot empty is a Client direction, recorded as `WN-025`**, together
/// with the consequence: until the pack lands these screens do not match Annex A, so
/// DES-36 conformance sign-off for every screen carrying a pose is deferred rather than
/// passed.
///
/// When the pack arrives, [hasArtwork] flips in one place and every screen gains its
/// mascot. No layout changes, because the space was always there.
class QMascotSlot extends StatelessWidget {
  const QMascotSlot({
    super.key,
    required this.pose,
    required this.height,
    required this.semantics,
  }) : assert(height > 0, 'A reserved slot with no height reserves nothing.');

  /// **False until the Client's asset pack lands (open item #13).**
  ///
  /// One constant rather than a per-screen check: flipping it is the whole integration,
  /// and a test asserts it stays false so artwork cannot arrive half-wired.
  static const bool hasArtwork = false;

  final QeePose pose;

  /// The space to reserve, in logical pixels.
  final double height;

  /// DES-11 via FND-3. Most poses are decorative; [QeePose.headTurn] is not.
  final QImageSemantics semantics;

  @override
  Widget build(BuildContext context) {
    if (!hasArtwork) {
      // Deliberately empty rather than a box, a shimmer or an outline. A visible
      // placeholder on a first-launch screen reads to a user as something that failed to
      // load, and to a reviewer as a design decision — and neither is true. The space is
      // held; nothing is drawn in it.
      return ExcludeSemantics(
        child: SizedBox(height: height, width: height),
      );
    }

    return semantics.wrap(
      SizedBox(
        height: height,
        width: height,
        child: Image.asset(pose.assetPath, excludeFromSemantics: true),
      ),
    );
  }
}
