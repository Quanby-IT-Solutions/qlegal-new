import 'package:flutter/material.dart';

/// Brand colour tokens (DES-12).
///
/// **This file, together with [AppSemanticColors] and [AppDarkColors] below, is the
/// only place in `lib/` permitted to contain a colour literal.** Everywhere else reads
/// colours from `Theme.of(context)` or from these tokens by name. The rule is enforced
/// by `scripts/mobile/design-token-gate.mjs`, which fails the build on any `Color(0x…)`
/// or `Colors.<named>` outside `lib/core/theme/`.
///
/// The six brand values are fixed by the Terms of Reference (DES-12) and reproduced in
/// `docs/DOMAIN-MODEL.md`. They are **not** sampled from the Annex sheets: those are
/// lossy renders whose pixels differ from the specified values by several points, and
/// DES-14 forbids altering a brand colour to solve a downstream problem.
class AppPalette {
  const AppPalette._();

  /// Primary actions — buttons, active states, the brand mark. (DES-28)
  static const Color royalPurple = Color(0xFF4A0173);

  /// Dark surfaces — the hero card, the data-security banner, dark appearance.
  static const Color deepPurple = Color(0xFF2C0D46);

  /// Accent. Passes WCAG AA for normal text on every light surface — see
  /// [AppColorUse] and the contrast report.
  static const Color magenta = Color(0xFFB90173);

  /// Accent. **Restricted to large text and non-text use** — see [AppColorUse.pink]
  /// and `docs/governance/written-notes.md` WN-005/WN-007.
  static const Color pink = Color(0xFFE0219E);

  /// Page background.
  static const Color lavender = Color(0xFFF4F0F8);

  /// Alternate/section background.
  static const Color lavenderTint = Color(0xFFF9F4FC);

  /// Card surfaces.
  static const Color white = Color(0xFFFFFFFF);
}

/// Semantic colour tokens.
///
/// DES-13 forbids extending the palette silently: where an additional semantic colour
/// is unavoidable (error, success, disabled) it must be **submitted for written Client
/// approval**. Every value below is therefore a *proposal*, submitted as `WN-007` in
/// `docs/governance/written-notes.md` and listed in
/// `docs/design/D-03-design-specification.md` §4.
///
/// Each was chosen to clear WCAG 2.1 AA (SF-06) against all three light surfaces rather
/// than picked for appearance; the measured ratios are in the generated contrast report
/// and are re-asserted on every test run by `test/core/theme/contrast_report_test.dart`.
///
/// Until the Client answers WN-007 these are provisional. They are deliberately kept in
/// one class so that an answer changing any of them is a single-file edit.
class AppSemanticColors {
  const AppSemanticColors._();

  /// Completed / verified states. 5.42:1 on white.
  static const Color success = Color(0xFF0F7A3D);

  /// Background behind [success] content.
  static const Color successContainer = Color(0xFFE6F4EC);

  /// Failure and destructive actions. 6.54:1 on white.
  static const Color error = Color(0xFFB3261E);

  /// Background behind [error] content — the below-field error slot.
  static const Color errorContainer = Color(0xFFFBEAE9);

  /// Attention that is not failure. 5.93:1 on white.
  static const Color warning = Color(0xFF8A5A00);

  /// Background behind [warning] content.
  static const Color warningContainer = Color(0xFFFBF1DF);

  /// Secondary body copy. 7.99:1 on white — never used for the primary reading line.
  static const Color inkMuted = Color(0xFF5B4A69);

  /// Disabled control label. SF-08 requires disabled controls to stay legible at
  /// ≥ 3:1; this measures 5.69:1 on white, and every disabled control additionally
  /// carries an explanatory reason (see `QButton.disabledReason`).
  static const Color disabledForeground = Color(0xFF6B6472);

  /// Disabled control surface.
  static const Color disabledSurface = Color(0xFFEDEAF1);

  /// Borders that carry meaning — input outlines, selected states. ≥ 3:1 as SF-06
  /// requires of non-text UI elements.
  static const Color borderStrong = Color(0xFF6B5A79);

  /// Purely decorative hairlines and dividers. Below 3:1 by design: SF-06 applies to
  /// *meaningful* elements, and nothing is conveyed by this line alone. Any border that
  /// communicates state must use [borderStrong].
  static const Color borderSubtle = Color(0xFFE4DCEC);

  /// The ink a captured signature is **filed** in (`WN-218`).
  ///
  /// **Not a theme colour, and deliberately outside the light/dark pair.** A signature
  /// encoded for the notarial book is rendered onto the document's own page, not onto one
  /// of our surfaces: `theme.colorScheme.onSurface` is near-white in dark mode, so a
  /// signature drawn by a user with dark mode on would be filed as a white mark on white
  /// paper — present in the record and invisible in it. The colour a signature is
  /// *displayed* in still follows the theme; this is only what gets written down.
  ///
  /// Near-black rather than pure black, matching the palette's tone. Contrast is not the
  /// governing requirement here — legibility on a printed white page is — so this is
  /// listed as a DES-13 proposal alongside the others rather than derived from a ratio.
  static const Color signatureInk = Color(0xFF1A1420);
}

/// Dark-appearance tokens — **legibility check only, not shipped.**
///
/// Annex A and Annex A-2 supply light designs alone, and DES-30 requires delivery of
/// "all screens in both light appearance and **any approved** dark appearance". No dark
/// appearance is approved, and Annex E open item **#11 (dark-mode scope)** is unanswered,
/// so shipping one would be a DES-01 deviation resolved unilaterally.
///
/// What FND-1 owes regardless — per `docs/governance/open-items.md` #11, "FND-1 delivers
/// the dark-mode legibility check either way" — is proof that the token set *can* render
/// legibly on dark surfaces. That is what this class and its contrast assertions provide.
/// The app is pinned to light appearance until #11 is confirmed (see WN-008).
class AppDarkColors {
  const AppDarkColors._();

  /// Base dark surface — the brand's own dark colour, not an invented near-black.
  static const Color surface = AppPalette.deepPurple;

  /// Raised surface (cards, sheets) on [surface].
  static const Color surfaceElevated = Color(0xFF3A1659);

  /// Primary reading colour on dark surfaces. 15.07:1 on [surface].
  static const Color onSurface = Color(0xFFF6F1FA);

  /// Secondary copy on dark surfaces. 9.56:1 on [surface].
  static const Color onSurfaceMuted = Color(0xFFCDBEDB);

  /// Primary action on dark surfaces. Royal purple itself measures 1.23:1 against
  /// [surface] and is unusable there, so a lightened brand purple is proposed.
  static const Color primary = Color(0xFFCBA6E4);

  /// Accent on dark surfaces — the light counterpart of [AppPalette.pink].
  static const Color accent = Color(0xFFF58BCB);

  static const Color success = Color(0xFF5FD79B);
  static const Color error = Color(0xFFFF9E96);
  static const Color warning = Color(0xFFF0C36A);

  /// Meaningful border on dark surfaces (≥ 3:1 against [surface]).
  static const Color borderStrong = Color(0xFFA98BC4);
}

/// Gradient tokens (DES-15).
///
/// DES-15 requires gradients to "reproduce the approved direction, stops and colours",
/// so direction and stops are named here rather than re-declared per use site.
class AppGradients {
  const AppGradients._();

  /// The progress-bar and brand-mark gradient: royal purple → magenta → pink,
  /// left to right. (DES-15, DES-24)
  static const LinearGradient brand = LinearGradient(
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
    colors: <Color>[
      AppPalette.royalPurple,
      AppPalette.magenta,
      AppPalette.pink,
    ],
    stops: <double>[0.0, 0.6, 1.0],
  );

  /// The dark hero surface used by the Annex A-2 home card and the Annex A
  /// data-security banner: deep purple → royal purple, top-left to bottom-right.
  static const LinearGradient heroSurface = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: <Color>[AppPalette.deepPurple, AppPalette.royalPurple],
    stops: <double>[0.0, 1.0],
  );
}

/// How much text a colour pairing is allowed to carry.
///
/// SF-06 sets different thresholds for normal text (4.5:1), large text (3:1, meaning
/// ≥ 18 pt regular or ≥ 14 pt bold) and non-text UI elements (3:1). A token that clears
/// one and not the next is not "failing" — it is *restricted*, and the restriction has to
/// live somewhere a reviewer and a test can both read. It lives here.
enum ContrastRequirement {
  /// 4.5:1 — body copy, labels, anything at normal size.
  normalText(4.5),

  /// 3:1 — ≥ 18 pt regular or ≥ 14 pt bold.
  largeText(3.0),

  /// 3:1 — icons, borders, focus rings, control boundaries.
  nonText(3.0),

  /// Exempt. Decorative only; conveys nothing on its own (SF-07).
  decorative(1.0);

  const ContrastRequirement(this.minimumRatio);

  /// The WCAG 2.1 AA minimum ratio for this class of use.
  final double minimumRatio;
}

/// Usage constraints that ride with a brand colour.
///
/// DES-14 requires brand-versus-contrast conflicts to be *raised*, not fixed by changing
/// the brand colour. Pink `#E0219E` is the conflict WN-005 predicted: measured against
/// white it is 4.30:1, so it clears large text and non-text but not normal body copy.
/// The resolution recorded here — and submitted as WN-007 — is to restrict the pairing,
/// exactly as DES-14 requires, and never to lighten or darken the brand pink.
class AppColorUse {
  const AppColorUse._();

  /// Pink may not carry normal-size text on any light surface.
  static const ContrastRequirement pink = ContrastRequirement.largeText;

  /// Magenta clears normal text on all three light surfaces (5.63:1 worst case).
  static const ContrastRequirement magenta = ContrastRequirement.normalText;
}
