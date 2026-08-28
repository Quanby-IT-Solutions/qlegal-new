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
  /// Measured from the alpha channel of `qee-waving`, not guessed: the owl spans **50.2%**
  /// of the frame's width and **95.9%** of its height, because the export is 16:9 with wide
  /// empty margins either side. Fitting the *frame* to a box therefore draws the character
  /// at half the size the box implies, which is precisely how it arrived looking tiny.
  ///
  /// The slot compensates by sizing to the character rather than to the canvas around it.
  static const double frameFillWidth = 0.502;
  static const double frameFillHeight = 0.959;

  /// The delivered frames' aspect ratio (16:9).
  static const double frameAspect = 16 / 9;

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

    return semantics.wrap(
      SizedBox(
        height: height,
        width: height,
        child: ExcludeSemantics(
          // **Sized to the character, not to the canvas around it.**
          //
          // [height] is the height Qee should occupy. The frame that carries him is 16:9
          // with empty margins either side, so it is scaled until *he* fills the slot and
          // the margins are allowed to overflow — then clipped. Fitting the frame instead
          // would draw him at half the width the slot implies, which is how Annex A
          // screen 1's near-full-width owl arrived a third of its intended size.
          child: ClipRect(
            child: OverflowBox(
              maxWidth: double.infinity,
              maxHeight: double.infinity,
              child: SizedBox(
                height: height / frameFillHeight,
                width: height / frameFillHeight * frameAspect,
                child: Lottie.asset(
                  pose.assetPath,
                  fit: BoxFit.fill,
                  animate: !reduceMotion,
                  // **Plays once, and does not loop.** The delivered waving asset's first
                  // and last frames differ, so looping it would jump visibly every three
                  // seconds. A single greeting also stops the first screen a user ever
                  // sees from competing with its own primary action.
                  repeat: false,
                  // A pose that cannot be decoded must not take the screen down with it.
                  // The slot falls back to what it did for two months: holding the space.
                  errorBuilder: (BuildContext _, Object _, StackTrace? _) =>
                      const SizedBox.shrink(),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
