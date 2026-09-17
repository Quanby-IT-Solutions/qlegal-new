import 'package:flutter/widgets.dart';
import 'package:lottie/lottie.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';

/// Where the character sits inside one pose's frames, measured from their alpha channel.
///
/// **Per pose, because the poses do not agree.** `qee-waving` is a 16:9 frame in which the
/// owl occupies 58% of the width; `qee-thinking` is portrait and he occupies 78%. Sharing
/// one set of numbers would mis-size and mis-centre every pose but the one they came from
/// — which is how the wave ended up a third of its intended size and with its hand clipped
/// (`WN-084`).
///
/// Produced by `scripts/design/measure-qee-geometry.py`, over **every** frame: the limbs
/// move, so a single frame understates the width the slot has to hold.
class PoseGeometry {
  const PoseGeometry({
    required this.fillWidth,
    required this.fillHeight,
    required this.bodyOffsetX,
    required this.reachX,
    required this.topOffsetY,
    required this.frameAspect,
  });

  /// How much of the frame's width and height the character spans, across all frames.
  final double fillWidth;
  final double fillHeight;

  /// Where his **resting body** sits relative to the frame's centre, as a fraction of
  /// frame width. Centring the bounding box instead pushes him aside, because a raised
  /// limb only extends on one side.
  final double bodyOffsetX;

  /// How far the animation reaches from that body centre, as a fraction of frame width.
  /// A box narrower than twice this clips the movement at its widest moment.
  final double reachX;

  /// Where the character's crown sits, as a fraction of frame height.
  ///
  /// What a head-and-shoulders crop anchors to. Annex A screen 3 shows Qee cropped at the
  /// chest — 73% of the screen wide but only 22% tall — rather than whole.
  final double topOffsetY;

  /// The frames' own aspect ratio.
  final double frameAspect;

  /// The width the slot needs, as a multiple of the character's height.
  double get characterAspect => reachX * 2 / fillHeight * frameAspect;
}

/// Which Qee pose a screen needs (DES-08, DES-10).
///
/// The eight poses Annex A and Annex A-2 name between them, each traced to the ticket
/// whose acceptance criteria call for it. Declared now so the screens can be built and
/// the asset pack can be dropped in later without a screen changing.
enum QeePose {
  /// ONB-1 — "Qee waving".
  waving(
    'waving',
    geometry: PoseGeometry(
      fillWidth: 0.5800,
      fillHeight: 0.9778,
      bodyOffsetX: 0.0275,
      reachX: 0.3625,
      topOffsetY: 0.0178,
      frameAspect: 400 / 225,
    ),
  ),

  /// ONB-4 — "Qee writing illustration".
  writing(
    'writing',
    geometry: PoseGeometry(
      fillWidth: 0.7350,
      fillHeight: 0.7243,
      bodyOffsetX: 0.0200,
      reachX: 0.3750,
      topOffsetY: 0.1288,
      frameAspect: 400 / 497,
    ),
  ),

  /// ONB-5 — "Qee with envelope".
  envelope(
    'envelope',
    geometry: PoseGeometry(
      fillWidth: 0.6650,
      fillHeight: 0.7284,
      bodyOffsetX: 0.0075,
      reachX: 0.3375,
      topOffsetY: 0.1368,
      frameAspect: 400 / 497,
    ),
  ),

  /// ONB-6 — the sent-state illustration. Delivered, so it carries measured geometry.
  sent(
    'sent',
    geometry: PoseGeometry(
      fillWidth: 0.9800,
      fillHeight: 0.8249,
      bodyOffsetX: 0.0750,
      reachX: 0.5650,
      topOffsetY: 0.0644,
      frameAspect: 400 / 497,
    ),
  ),

  /// ONB-7 — "Qee holding an ID". Delivered, so it carries measured geometry (`WN-128`).
  holdingId(
    'holding_id',
    geometry: PoseGeometry(
      fillWidth: 0.9650,
      fillHeight: 0.7887,
      bodyOffsetX: 0.0050,
      reachX: 0.4900,
      topOffsetY: 0.1207,
      frameAspect: 400 / 497,
    ),
  ),

  /// ONB-9 — head-turn guidance. **Informative, not decorative** (DES-11): it tells the
  /// user which way to turn. Delivered, so it carries measured geometry.
  headTurn(
    'head_turn',
    geometry: PoseGeometry(
      fillWidth: 0.7250,
      fillHeight: 0.8089,
      bodyOffsetX: -0.0050,
      reachX: 0.3650,
      topOffsetY: 0.1288,
      frameAspect: 400 / 497,
    ),
  ),

  /// ONB-10 — "celebration Qee". Delivered, so it carries measured geometry.
  celebration(
    'celebration',
    geometry: PoseGeometry(
      fillWidth: 0.9778,
      fillHeight: 0.8546,
      bodyOffsetX: 0.0000,
      reachX: 0.4889,
      topOffsetY: 0.0671,
      frameAspect: 360 / 447,
    ),
  ),

  /// ONB-3 — Qee considering the four options, with a question mark.
  thinking(
    'thinking',
    geometry: PoseGeometry(
      fillWidth: 0.7800,
      fillHeight: 0.7606,
      bodyOffsetX: 0.0375,
      reachX: 0.4275,
      topOffsetY: 0.1046,
      frameAspect: 400 / 497,
    ),
  ),

  /// NAV-1 — home and empty states. Delivered, so it carries measured geometry.
  ///
  /// **Fills its frame edge to edge** — `fillWidth` and `fillHeight` are both 1.0 and the
  /// crown sits at 0.0. Measured, not rounded up: across the 75 frames the union of his
  /// bounding boxes touches every side, because he is drawn larger in this pose than in
  /// the others and moves within the frame.
  neutral(
    'neutral',
    geometry: PoseGeometry(
      fillWidth: 0.9944,
      fillHeight: 0.9978,
      bodyOffsetX: -0.0056,
      reachX: 0.5000,
      topOffsetY: 0.0000,
      frameAspect: 360 / 447,
    ),
  );

  const QeePose(this.assetName, {this.geometry});

  /// Measured once the pose is delivered; null until then.
  final PoseGeometry? geometry;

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
    this.closeUpWidth,
  }) : assert(height > 0, 'A reserved slot with no height reserves nothing.'),
       assert(
         closeUpWidth == null || closeUpWidth > 0,
         'A close-up needs a width to scale the character to.',
       );

  /// The poses whose artwork is in the bundle (open item #13).
  ///
  /// Adding a pose here is the whole integration for that screen. A pose absent from this
  /// set must also be absent from `pubspec.yaml`'s asset list, and vice versa — the test
  /// asserts the two agree, because a set that claims a file that is not bundled fails at
  /// runtime, on the screen, in front of the user.
  static const Set<QeePose> availablePoses = <QeePose>{
    QeePose.waving,
    QeePose.thinking,
    QeePose.writing,
    QeePose.envelope,
    QeePose.holdingId,
    // Delivered 2026-09-09, completing Q-4, Q-6, Q-7 and Q-8 of the brand asset manifest.
    // Every one of these was already requested by a screen, so each addition here fills a
    // slot that was rendering nothing.
    QeePose.sent,
    QeePose.headTurn,
    QeePose.celebration,
    QeePose.neutral,
  };

  /// The height Annex A screen 1 draws Qee at, in logical pixels.
  ///
  /// **A property of the artwork, not of any screen.** It used to live on `WelcomeScreen`,
  /// which is where the mascot was first drawn — so when the approved entry design stopped
  /// using a mascot, the number for how big Qee is went with it. It belongs here: it is
  /// the reference geometry the MASCOT-T06 measurement checks, and it stays true whether
  /// or not a particular screen is currently showing him.
  static const double annexAHeight = 278;

  static bool hasArtworkFor(QeePose pose) => availablePoses.contains(pose);

  final QeePose pose;

  /// The space to reserve, in logical pixels.
  final double height;

  /// DES-11 via FND-3. Most poses are decorative; [QeePose.headTurn] is not.
  final QImageSemantics semantics;

  /// Draw him head-and-shoulders rather than whole.
  ///
  /// **The character is scaled to this width and anchored at the crown**, so [height]
  /// becomes the *visible* band and everything below it is clipped. Annex A screen 3 asks
  /// for exactly that: its owl is 73% of the screen wide and only 22% tall — an aspect of
  /// 1.02, wider than tall, which a whole-body render (0.83) cannot be at any size.
  final double? closeUpWidth;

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

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Reduce Motion can be turned on while the screen is open, and the loop has to stop
    // when it is. `MediaQuery` is inherited, so this is the hook that hears about it.
    _syncMotion();
  }

  /// Starts or stops the loop to match the OS setting.
  ///
  /// **Ping-pong, not a hard loop.** The delivered asset is a converted video whose first
  /// and last frames differ, so restarting from the beginning jumps visibly every three
  /// seconds. Running it forwards and then backwards returns through the same frames, so
  /// the wave is continuous — and for a wave, the reverse reads as the arm coming down
  /// rather than as the animation running backwards (`WN-084`).
  void _syncMotion() {
    if (_controller.duration == null) return;
    final bool reduceMotion = MediaQuery.disableAnimationsOf(context);
    if (reduceMotion) {
      // Held on the first frame: Qee is still *there*, just still (SF-09, WCAG 2.3.3).
      _controller
        ..stop()
        ..value = 0;
    } else if (!_controller.isAnimating) {
      _controller.repeat(reverse: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final QeePose pose = widget.pose;
    final double height = widget.height;

    if (!QMascotSlot.hasArtworkFor(pose)) {
      // No placeholder — no box, no shimmer, no outline. One on a first-launch screen
      // reads to a user as something that failed to load and to a reviewer as a design
      // decision, and neither is true.
      //
      // **And no reserved square either.** Holding `height × height` of nothing was the
      // other half of that same mistake: it produced exactly the blank area the callers
      // exist to prevent — `home_dashboard.dart` asks for this pose directly under the
      // words "never a blank area" (FR-NAV-06 / FR-GEN-09) and got a 72px hole beside its
      // text; the liveness screen reserves 180. `QGuidanceSlot` and every other caller
      // already lay out correctly with no mascot at all, so collapsing gives them the
      // layout they were designed for instead of a gap that looks broken.
      //
      // The space returns on its own when the pose is delivered — nothing here needs to
      // change for that, and `availablePoses` is what decides.
      return const SizedBox.shrink();
    }

    // Whether anything moves is decided in [_syncMotion], which honours SF-09's Reduce
    // Motion setting and re-checks it whenever the OS changes it.
    final PoseGeometry geometry = pose.geometry!;
    final double? closeUp = widget.closeUpWidth;

    // A close-up scales the character by **width** and shows only the band [height] tall
    // beneath his crown; the whole-body mode scales by height so all of him fits.
    final double frameWidth = closeUp != null
        ? closeUp / geometry.fillWidth
        : height / geometry.fillHeight * geometry.frameAspect;
    final double frameHeight = frameWidth / geometry.frameAspect;
    // Never wider than the room available: on a narrow screen the wave gives way at the
    // edges rather than the layout breaking.
    final double wanted = closeUp != null
        ? closeUp * QMascotSlot.characterBleed
        : height * geometry.characterAspect * QMascotSlot.characterBleed;

    // Whole-body centres him in the box. A close-up instead pins his crown to the top of
    // it, so the crop is head-and-shoulders rather than a slice through the middle.
    final double offsetY = closeUp == null
        ? 0
        : (frameHeight - height) / 2 - geometry.topOffsetY * frameHeight;

    return widget.semantics.wrap(
      LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) => SizedBox(
          height: height,
          // Wide enough for the wave with the body centred, and never wider than the
          // space on offer. Not square: a square box at his height clips the hand.
          width: constraints.hasBoundedWidth
              ? (wanted < constraints.maxWidth ? wanted : constraints.maxWidth)
              : wanted,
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
                  offset: Offset(-geometry.bodyOffsetX * frameWidth, offsetY),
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
                        _syncMotion();
                      },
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
      ),
    );
  }
}
