import 'package:flutter/widgets.dart';
import 'package:lottie/lottie.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';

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
class QMascotSlot extends StatefulWidget {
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

  /// Where the character's **resting body** sits relative to the frame's own centre, as a
  /// fraction of frame width.
  ///
  /// Measured from the wings-down frame, not from the union of all of them. The wing only
  /// swings out during the wave, so centring the *bounding box* pushes the body to the
  /// right and he reads as off-centre — which is what he did. Centring the body is what a
  /// person perceives as centred, and it is what Annex A does: there the owl's body sits
  /// on the screen's centre line with the wing hanging off to the left.
  static const double bodyOffsetX = 0.0292;

  /// How far the wave reaches from the body's centre, as a fraction of frame width.
  ///
  /// The union of every frame spans further left than right, so a box symmetric about the
  /// body needs the **larger** reach on both sides. Anything narrower clips the hand.
  static const double waveReachX = 0.3667;

  /// The delivered frames' aspect ratio (16:9).
  static const double frameAspect = 16 / 9;

  /// The width the slot wants, as a multiple of [height], to hold the wave with the body
  /// centred.
  static const double characterAspect =
      waveReachX * 2 / frameFillHeight * frameAspect;

  /// A little room either side of the character.
  ///
  /// The fill fractions come from an alpha scan that steps two pixels at a time, so the
  /// true edge may sit a pixel or so beyond them, and the scaled edge is antialiased on
  /// top of that. Sized exactly, the wave lands flush against the clip; this keeps it off
  /// the boundary without being visible.
  static const double characterBleed = 1.03;

  @override
  State<QMascotSlot> createState() => _QMascotSlotState();
}

class _QMascotSlotState extends State<QMascotSlot>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    // Eagerly, not lazily. A `late final` initialiser is first touched in `dispose` for a
    // pose with no artwork — which builds a ticker while the element tree is being torn
    // down, and throws.
    _controller = AnimationController(vsync: this);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  /// Plays the greeting again.
  ///
  /// **Offered only when motion is allowed.** Replaying is a small delight, and a setting
  /// that asks for stillness is not a preference to be overridden by a tap the user may
  /// not have meant (SF-09, WCAG 2.3.3).
  void _replay() {
    // The duration arrives with the composition. A tap before it loads has nothing to
    // play, and driving a controller with no duration throws rather than doing nothing.
    if (_controller.duration == null) return;
    _controller.forward(from: 0);
  }

  @override
  Widget build(BuildContext context) {
    final QeePose pose = widget.pose;
    final double height = widget.height;

    if (!QMascotSlot.hasArtworkFor(pose)) {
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

    final double frameHeight = height / QMascotSlot.frameFillHeight;
    final double frameWidth = frameHeight * QMascotSlot.frameAspect;
    // Never wider than the room available: on a narrow screen the wave gives way at the
    // edges rather than the layout breaking.
    final double wanted =
        height * QMascotSlot.characterAspect * QMascotSlot.characterBleed;

    final Widget art = widget.semantics.wrap(
      LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) => SizedBox(
          height: height,
          // Wide enough for the wave with the body centred, and never wider than the
          // space on offer. Not square: a square box at his height clips the hand.
          width: constraints.hasBoundedWidth
              ? (wanted < constraints.maxWidth ? wanted : constraints.maxWidth)
              : wanted,
          // Tapping him plays the greeting again.
          //
          // **Not announced as a control**, and deliberately so: Qee is decorative
          // (DES-11), and telling a screen-reader user about a button whose only effect
          // is to replay decoration is noise between the heading and the one action that
          // matters. `excludeFromSemantics` keeps the gesture out of the tree entirely
          // rather than exposing an unlabelled tap target, which SF-30 would rightly
          // reject.
          child: GestureDetector(
            onTap: reduceMotion ? null : _replay,
            excludeFromSemantics: true,
            // Opaque so the whole slot answers, including the transparent margins around
            // the wave — a user aiming at the owl should not have to hit his outline.
            behavior: HitTestBehavior.opaque,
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
                    offset: Offset(-QMascotSlot.bodyOffsetX * frameWidth, 0),
                    child: SizedBox(
                      height: frameHeight,
                      width: frameWidth,
                      child: Lottie.asset(
                        pose.assetPath,
                        fit: BoxFit.fill,
                        // **Driven by a controller, so a tap can play it again.** Left to
                        // itself the animation runs once and can never be restarted.
                        controller: _controller,
                        onLoaded: (LottieComposition composition) {
                          _controller.duration = composition.duration;
                          // Plays once on arrival. The delivered asset's first and last
                          // frames differ, so looping would jump visibly every three
                          // seconds — and a decorative animation should not run for as
                          // long as the first screen a user ever sees is open.
                          if (!reduceMotion) _controller.forward(from: 0);
                        },
                        // A pose that cannot be decoded must not take the screen down with
                        // it. The slot falls back to holding the space.
                        errorBuilder:
                            (BuildContext _, Object _, StackTrace? _) =>
                                const SizedBox.shrink(),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );

    // Under Reduce Motion there is nothing to offer, so no control is announced either.
    if (reduceMotion) return art;

    // **A real, labelled button — not a hidden gesture.**
    //
    // The image stays decorative (DES-11); the *replay* is a separate affordance and gets
    // its own name. Leaving it unlabelled would have made a small delight sighted-only,
    // and an unlabelled tap target is precisely what SF-30 forbids.
    return Semantics(
      button: true,
      label: context.l10n.brandMascotReplay,
      onTap: _replay,
      child: art,
    );
  }
}
