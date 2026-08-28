import 'package:flutter/widgets.dart';
import 'package:lottie/lottie.dart';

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

  /// The file this pose occupies.
  ///
  /// **Lottie JSON, not `.lottie`.** The installed `lottie` 3.5.1 has no dotLottie support
  /// at all — verified against the package, not assumed — so a `.lottie` container would
  /// need a second decoder dependency in an SBOM that is pinned and gated (`WN-084`).
  String get assetPath => 'assets/brand/qee/qee-$assetName.json';
}

/// Draws Qee where the artwork has arrived, and reserves the space where it has not
/// (DES-10, DES-11, open item #13).
///
/// **The space was always here; only the drawing is new.** Every screen was built and
/// measured around this slot while it was empty (`WN-025`), so a pose arriving changes what
/// is painted and nothing about the layout.
///
/// **Availability is per pose, not global.** One flag for the whole pack would mean nine
/// screens waiting on the slowest asset — and, worse, a single missing file throwing on
/// eight screens the moment the flag flipped. A pose that has not arrived reserves its
/// space exactly as before.
class QMascotSlot extends StatelessWidget {
  const QMascotSlot({
    super.key,
    required this.pose,
    required this.height,
    required this.semantics,
  }) : assert(height > 0, 'A reserved slot with no height reserves nothing.');

  /// The poses whose artwork is in the bundle (open item #13).
  ///
  /// Adding a pose here is the whole integration for that screen. A pose absent from this
  /// set must also be absent from `pubspec.yaml`'s asset list, and vice versa — the test
  /// asserts the two agree, because a set that claims a file that is not bundled fails at
  /// runtime, on the screen, in front of the user.
  static const Set<QeePose> availablePoses = <QeePose>{QeePose.waving};

  static bool hasArtworkFor(QeePose pose) => availablePoses.contains(pose);

  final QeePose pose;

  /// The space to reserve, in logical pixels.
  final double height;

  /// DES-11 via FND-3. Most poses are decorative; [QeePose.headTurn] is not.
  final QImageSemantics semantics;

  /// How much of a delivered frame the character actually occupies.
  ///
  /// Measured from the alpha channel of **every** frame, not one of them: the wing swings
  /// during the wave, so a single frame understates his width by eight points and the
  /// clip below then cut the raised hand off. The union across all 38 frames is what the
  /// slot must accommodate.
  static const double frameFillWidth = 0.5833;
  static const double frameFillHeight = 0.9704;

  /// Where the character sits relative to the frame's own centre, as a fraction of frame
  /// width. He is drawn slightly left of it, so centring the *frame* leaves him
  /// off-centre — and pushes the wing into the clip.
  static const double frameOffsetX = -0.0458;

  /// The delivered frames' aspect ratio (16:9).
  static const double frameAspect = 16 / 9;

  /// The character's own width-to-height ratio, derived from the fill fractions.
  ///
  /// He is slightly wider than he is tall once the wave is included, which is why the
  /// delivered slot is not square: a square box at his height clips the hand.
  static const double characterAspect =
      frameFillWidth / frameFillHeight * frameAspect;

  /// A little room either side of the character.
  ///
  /// The fill fractions come from an alpha scan that steps two pixels at a time, so the
  /// true edge may sit a pixel or so beyond them, and the scaled edge is antialiased on
  /// top of that. Sized exactly, the wave lands flush against the clip; this keeps it off
  /// the boundary without being visible.
  static const double characterBleed = 1.03;

  @override
  Widget build(BuildContext context) {
    if (!hasArtworkFor(pose)) {
      // Deliberately empty rather than a box, a shimmer or an outline. A visible
      // placeholder on a first-launch screen reads to a user as something that failed to
      // load, and to a reviewer as a design decision — and neither is true. The space is
      // held; nothing is drawn in it.
      return ExcludeSemantics(
        child: SizedBox(height: height, width: height),
      );
    }

    // SF-09 / WCAG 2.3.3 — "Reduce Motion" is an accessibility setting, not a preference
    // to weigh against brand. A perpetually moving character is a real problem for a
    // vestibular-sensitive user, so when the OS asks for stillness the first frame is
    // held: Qee is still *there*, just not moving.
    final bool reduceMotion = MediaQuery.disableAnimationsOf(context);

    final double frameHeight = height / frameFillHeight;
    final double frameWidth = frameHeight * frameAspect;

    return semantics.wrap(
      SizedBox(
        height: height,
        // Wide enough for the character, not square. [height] is how tall he stands; his
        // own aspect decides how much room the wave needs beside it.
        width: height * characterAspect * characterBleed,
        child: ExcludeSemantics(
          // **Sized to the character, not to the canvas around it.**
          //
          // The frame is 16:9 with wide empty margins, so it is scaled until *he* fills
          // the slot and the margins overflow, then clipped. Fitting the frame instead
          // draws him at half the width the slot implies.
          child: ClipRect(
            child: OverflowBox(
              maxWidth: double.infinity,
              maxHeight: double.infinity,
              child: Transform.translate(
                // Re-centres him inside the clip. Without this the frame is centred and
                // he is not, so the raised hand meets the left edge first.
                offset: Offset(-frameOffsetX * frameWidth, 0),
                child: SizedBox(
                  height: frameHeight,
                  width: frameWidth,
                  child: Lottie.asset(
                    pose.assetPath,
                    fit: BoxFit.fill,
                    animate: !reduceMotion,
                    // **Plays once, and does not loop.** The delivered asset's first and
                    // last frames differ, so looping would jump visibly every three
                    // seconds, and a decorative animation should not run for as long as
                    // the first screen a user ever sees is open.
                    repeat: false,
                    // A pose that cannot be decoded must not take the screen down with
                    // it. The slot falls back to holding the space.
                    errorBuilder: (BuildContext _, Object _, StackTrace? _) =>
                        const SizedBox.shrink(),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
