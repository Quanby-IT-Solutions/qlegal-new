import 'package:flutter/widgets.dart';

/// The documented spacing grid (DES-23).
///
/// DES-23 requires spacing to follow "a documented base grid (recommended 8 pt/dp), with
/// generous vertical rhythm between interactive elements per SF-11".
///
/// **The documented grid:** the base unit is 4; every step used for rhythm *between*
/// elements is a multiple of 8. [lg] (20) is the single half-step, and it is used only as
/// a padding inset **inside** a card — never as the gap between two controls, where SF-11
/// governs. Stating the exception is the point of "documented": an undocumented 20 is
/// drift, a documented one is a decision.
///
/// Screen code uses these names; raw numbers in `EdgeInsets`, `SizedBox` and
/// `BorderRadius` are rejected by `scripts/mobile/design-token-gate.mjs`.
class AppSpacing {
  const AppSpacing._();

  /// 4 — hairline separation inside a single control.
  static const double xxs = 4;

  /// 8 — the SF-11 minimum between adjacent interactive elements.
  static const double xs = 8;

  /// 12 — tight internal padding.
  static const double sm = 12;

  /// 16 — default gutter and card padding.
  static const double md = 16;

  /// 20 — comfortable card padding. The one half-step; inset use only, see the class note.
  static const double lg = 20;

  /// 24 — page gutter; separation between content groups.
  static const double xl = 24;

  /// 32 — separation between sections.
  static const double xxl = 32;

  /// 40 — space above a screen's primary action.
  static const double xxxl = 40;

  /// 48 — top-of-screen breathing room.
  static const double huge = 48;
}

/// NotarioPH corner radii, named by component intent.
class AppRadius {
  const AppRadius._();

  static const double control = 10;
  static const double card = 22;

  /// Form fields (ENP spec §1.2).
  static const double field = 12;

  /// Search field (ENP spec §1.1).
  static const double search = 16;

  /// Top radius of a bottom sheet (ENP spec §1.1).
  static const double sheet = 28;
  static const double dialog = 24;
  static const double pill = 999;

  static const BorderRadius controlAll = BorderRadius.all(
    Radius.circular(control),
  );
  static const BorderRadius cardAll = BorderRadius.all(Radius.circular(card));
  static const BorderRadius fieldAll = BorderRadius.all(Radius.circular(field));
  static const BorderRadius dialogAll = BorderRadius.all(
    Radius.circular(dialog),
  );
  static const BorderRadius pillAll = BorderRadius.all(Radius.circular(pill));

  @Deprecated('Use AppRadius.control.')
  static const double sm = control;

  @Deprecated('Use AppRadius.control.')
  static const double md = control;

  @Deprecated('Use AppRadius.card.')
  static const double lg = card;

  @Deprecated('Use AppRadius.dialog.')
  static const double xl = dialog;

  @Deprecated('Use AppRadius.controlAll.')
  static const BorderRadius smAll = controlAll;

  @Deprecated('Use AppRadius.controlAll.')
  static const BorderRadius mdAll = controlAll;

  @Deprecated('Use AppRadius.cardAll.')
  static const BorderRadius lgAll = cardAll;

  @Deprecated('Use AppRadius.dialogAll.')
  static const BorderRadius xlAll = dialogAll;
}

/// Sizing rules the component library enforces centrally (FR-GEN-11).
///
/// FR-GEN-11 makes FND-1 the single owner of these numbers, "verified by automated
/// measurement, not by inspection alone". The measurement lives in
/// `test/support/target_measurement.dart` and reads its thresholds from here, so the
/// rule and the check can never drift apart.
class AppSizing {
  const AppSizing._();

  /// The largest text scale a fixed element draws at (decided 2026-10-07, Miguel).
  ///
  /// The OS goes to about 3.1 (iOS's largest accessibility size). An element that cannot
  /// grow its container, such as the live session's bars or a form field's floating
  /// label, stops at 2.0, the size every screen is tested to fit; screens that scroll keep
  /// growing. Fixed bars that stop growing past a point are how iOS treats its own.
  static const double maxFixedTextScale = 2.0;

  /// SF-10: ≥ 44 × 44 pt (iOS) / 48 × 48 dp (Android).
  ///
  /// A single number satisfies both, and 48 is the larger — so 48 is the rule. Shipping
  /// 44 would meet iOS and fail Android; shipping 48 meets both, on a product whose
  /// primary cohort is senior users.
  static const double minTouchTarget = 48;

  /// SF-11: ≥ 8 dp/pt of non-interactive space between adjacent interactive elements.
  static const double minNeighbourSpacing = AppSpacing.xs;

  /// SF-11: ≥ 16 dp/pt around a destructive action, so it is not mis-tapped from a
  /// neighbouring control.
  static const double destructiveNeighbourSpacing = AppSpacing.md;

  /// Standard control height. Above [minTouchTarget] because the annex buttons are
  /// visibly generous and because the height must still hold two lines of label at
  /// 200% font scale without the control itself capping the text.
  static const double actionHeight = 56;

  /// Compatibility alias for callers that still describe an action as a control.
  @Deprecated('Use AppSizing.actionHeight.')
  static const double controlHeight = actionHeight;

  /// Icon paired with body text.
  static const double iconSm = 20;

  /// The tinted square an entry-screen step row leads with.
  ///
  /// Smaller than [minTouchTarget] on purpose: it is **not** a target — the whole row is —
  /// and every dp it gives back goes to the step's own words, which is what decides
  /// whether the whole journey fits on a phone without scrolling.
  ///
  /// Sized to fill the row rather than float in it: the reference draws the tile at close
  /// to the full height of its card, and a tile that leaves a visible margin above and
  /// below reads as an icon dropped into a box instead of the box itself.
  static const double stepTile = 44;

  /// The rule under an open tab, and the one under a closed one (`WN-286`).
  ///
  /// **Two weights, because selection may not be carried by colour alone** (SF-07). The
  /// open tab sits over a bar thick enough to read as an underline at arm's length; the
  /// closed one keeps a hairline so the pair still reads as a single control rather than
  /// as one button that has grown a line.
  static const double tabIndicator = 3;
  static const double tabRule = 1;

  /// The ring around the shutter — what a camera shutter looks like on a phone.
  static const double captureRingWidth = 6;

  /// The brand lockup, where a screen leads with the app's identity rather than a title
  /// alone — the sign-in screen (`WN-133`). Tall enough to read the wordmark at 1x.
  static const double brandLockupHeight = 48;

  /// Icon in a list row or nav bar.
  static const double iconMd = 24;

  /// Icon carrying a step or status on its own.
  static const double iconLg = 32;

  /// Illustration beside guidance copy — an empty state, a hint card.
  ///
  /// **Sized well above [iconLg] on purpose.** These are pictures rather than glyphs, and
  /// an illustration shrunk to icon size reads as a badly-drawn icon: the detail that makes
  /// it legible is the first thing lost.
  static const double illustrationSm = 72;

  /// Narrowest an accepted-ID tile may get before the grid drops a column.
  ///
  /// The board puts three documents across; below this the caption under a tile breaks
  /// into a column of single words, so SF-03 asks for reflow — fewer, wider tiles —
  /// rather than a tile that shrinks until nothing in it is readable.
  static const double minAcceptedIdTile = 88;

  /// Illustration leading a screen, above the title.
  static const double illustrationMd = 112;

  /// Illustration that is the subject of the screen rather than decoration on it — the
  /// framing guide on the ID capture step, where the picture is the instruction.
  static const double illustrationLg = 180;

  /// Width an in-page dialog asks for when its content is a form or a table (PAL-130).
  ///
  /// Dialogs clamp this to the screen, so on a phone it is simply "as wide as the dialog
  /// allows"; the number only matters on a tablet, where it stops a form stretching.
  static const double dialogContentWidth = 400;

  /// Height of a bar chart's plot area, before the text scale adds to it (PAL-130).
  static const double chartBarsHeight = 245;

  /// Width and height of a donut chart (PAL-130).
  static const double chartDonutSize = 176;

  /// Height of the progress bar.
  static const double progressBarHeight = 6;

  /// Minimum height of the signature-capture area (FR-VID-06 / FR-SGN-04: "large").
  static const double signaturePadMinHeight = 200;

  /// Stroke width of a captured signature.
  static const double signatureStrokeWidth = 3;

  /// Border on a resting control — an input outline, an unselected option.
  static const double borderWidth = 1;

  /// Border on a selected or focused control. Thicker as well as differently coloured,
  /// so selection survives a greyscale render (SF-07).
  static const double borderWidthSelected = 2;

  /// The unread marker on a notification row (NOT-1, Annex A-2 screen 11).
  ///
  /// Deliberately small: it is a second channel beside the row's tint and its spoken
  /// "Unread", not a control. Anything tappable at this size would fail SF-05's target
  /// minimum, which is why the whole row is the tap target and the dot is decorative.
  static const double unreadDot = 10;
}

/// Restrained Material elevation levels.
/// Opacities the design system names (FND-1).
///
/// Kept here for the same reason every other number is: a control that picks its own
/// alpha is a second opinion about how the app looks, and the first one to drift is the
/// one nobody notices.
class AppOpacity {
  const AppOpacity._();

  /// Fully opaque — the ordinary state.
  static const double full = 1;

  /// A control that is running its action. Visibly held without reading as disabled: a
  /// disabled control says "you cannot", and this one says "I am doing it".
  static const double working = 0.55;
}

class AppElevation {
  const AppElevation._();

  /// Cards resting on the page background.
  static const double card = 1;

  /// Sheets, dialogs and the navigation bar.
  static const double raised = 3;

  static const double none = 0;
}

/// The navy-tinted NotarioPH shadow treatment from DESIGN.md section 7.
class AppShadow {
  const AppShadow._();

  /// Card resting on the page background.
  static List<BoxShadow> card(Color shadowColor) => <BoxShadow>[
    BoxShadow(
      offset: const Offset(0, 1),
      blurRadius: 2,
      color: shadowColor.withValues(alpha: 0.04),
    ),
  ];

  /// Sheets, dialogs and the navigation bar.
  static List<BoxShadow> raised(Color shadowColor) => <BoxShadow>[
    BoxShadow(
      offset: const Offset(0, 4),
      blurRadius: 24,
      color: shadowColor.withValues(alpha: 0.12),
    ),
  ];
}

/// Motion (DES-29).
///
/// DES-29 fixes motion as "purposeful and brief (recommended 150–300 ms)" that "MUST NOT
/// delay the user" and "MUST honour Reduce Motion (SF-31)".
///
/// FND-1 owns the *durations*; **FND-3 owns the Reduce Motion policy**. Components here
/// take their durations from these tokens and must route the honour-Reduce-Motion
/// decision through FND-3's policy once it lands rather than each querying
/// `MediaQuery.disableAnimations` themselves.
class AppMotion {
  const AppMotion._();

  /// 150 ms — state changes within a control.
  static const Duration fast = Duration(milliseconds: 150);

  /// 200 ms — the default.
  static const Duration standard = Duration(milliseconds: 200);

  /// 300 ms — the DES-29 ceiling, for surfaces entering or leaving.
  static const Duration slow = Duration(milliseconds: 300);

  static const Curve enter = Curves.easeOutCubic;
  static const Curve exit = Curves.easeInCubic;
  static const Curve standardCurve = Curves.easeInOut;
}

/// Layout rules (DES-22).
///
/// DES-22: "Layouts MUST be single-column throughout. Multi-column arrangements of
/// interactive content are prohibited (SF-12)."
class AppLayout {
  const AppLayout._();

  /// Horizontal page gutter.
  static const double pageGutter = AppSpacing.xl;

  /// Horizontal gutter below 360 dp when the standard gutter leaves too little room.
  static const double compactPageGutter = AppSpacing.md;

  /// The single column never grows past this, so the app stays one readable column on a
  /// tablet instead of becoming a wide, hard-to-scan line (DES-22, SF-05).
  static const double maxContentWidth = 560;

  static const EdgeInsets pagePadding = EdgeInsets.symmetric(
    horizontal: pageGutter,
    vertical: AppSpacing.xl,
  );

  /// [padding] with the room the shell's bottom bar covers added at the bottom
  /// (VD-26 round 3).
  ///
  /// The shell draws its body behind the floating bar (extendBody: true), so the
  /// page shows through above the bar's top edge. A Scaffold that does this reports the
  /// bar's height as the body's bottom MediaQuery padding; a scroll view with its own
  /// padding ignores that, so it adds it here and its last item can scroll clear of the
  /// bar. Where the body stops above the bar (pushed routes without the shell bar), that
  /// padding is zero and nothing changes.
  static EdgeInsets behindBottomBar(BuildContext context, EdgeInsets padding) =>
      padding.copyWith(
        bottom: padding.bottom + MediaQuery.paddingOf(context).bottom,
      );

  /// Padding inside a card (DES-21 — "card padding").
  static const EdgeInsets cardPadding = EdgeInsets.all(AppSpacing.lg);

  /// Where the fade above a pinned action region becomes solid.
  ///
  /// Short on purpose: the band exists to make the action readable over scrolling
  /// content, and a long fade only moves the unreadable overlap further up the page.
  static const double pinnedFadeStop = 0.35;
}
