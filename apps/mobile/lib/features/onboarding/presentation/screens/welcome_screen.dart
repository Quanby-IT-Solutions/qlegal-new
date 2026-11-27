import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 1 — Welcome (FR-ON-01, SF-17, SEC-10).
///
/// First contact for a user who may be anxious about technology. The screen answers three
/// questions and offers one way forward: whose app this is (the lockup), what it is for
/// (the headline and the promise under it), and what to do now ("Get started"). Sign-in
/// and help sit underneath, subordinate.
///
/// **The four steps are not here, and the reference draws them here.** The approved board
/// repeats the same four rows on this screen and on screen 2, where seven of the nine
/// blocks are word-for-word identical — which reads as one screen on a board and as the
/// same screen twice in a row on a phone, since "Get started" leads straight to screen 2.
/// ONB-2 owns the explanation; this screen makes the promise. Restoring the division the
/// app shipped with also gives the photograph back the room the reference gives it.
///
/// **No OS permission is requested here (SEC-10).** Nothing on this screen touches the
/// camera, the photo library, notifications or location, and a test asserts that no
/// permission channel is invoked while it is mounted — because the requirement is about
/// what a first launch *does*, not about what its widgets are named.
///
/// **Where this departs from the reference board's type, and why.** The board is a 9:16
/// design canvas, not a phone: its type is set small relative to its layout and its
/// headline runs at roughly 0.9 line height. Neither survives contact with SF-01 (body
/// text 16–18 pt) or the type scale's 1.2 leading floor, which exists so a heading does
/// not clip its own descenders at 200% font scale. So the anatomy, order, palette and
/// proportions are the reference's; the type sizes and leading are the shipped scale's.
/// Copy, controls and layout are live Flutter — no part of the reference image is
/// composited in as a picture of a screen.
class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({
    super.key,
    required this.onGetStarted,
    required this.onSignIn,
    this.showSignIn = true,
    this.languageControl,
  });

  /// The single primary action. ONB-2 is where it leads.
  final VoidCallback onGetStarted;

  /// The subordinate sign-in entry (AC 4). AUTH-1 owns what happens next.
  final VoidCallback onSignIn;

  /// The help row's destination — SUP-1's help centre, as everywhere else.

  /// Whether to offer the subordinate sign-in entry (AC 4).
  ///
  /// **Shipped as `true` for everyone.** AC 4 scopes the entry to "a returning user without
  /// a session", but that is not a thing the app can know on a fresh install: the
  /// onboarding flag is a local preference, so a reinstall reads false for someone who has
  /// had an account for a year. The parameter is kept so the *screen* can still be rendered
  /// without the control — a snapshot, a future variant — but the route no longer decides
  /// it from a flag that cannot answer the question (`WN-082`).
  final bool showSignIn;

  /// The language shortcut, supplied by the router.
  ///
  /// **A slot, so this screen stays provider-free.** Choosing a locale is the locale
  /// controller's business, and a screen that reached for it directly could not be
  /// rendered in a test without one. Null draws nothing, which is also what the chip
  /// itself does until the catalogue offers a second locale.
  final Widget? languageControl;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'welcome',
      index: 1,
      count: 10,
      child: Scaffold(
        // **The campaign band is pinned below the scroll view, not inside it.** At the end
        // of a scrolling column it only covers FND-4's pill once the user has scrolled to
        // the end; at rest whatever sits at the bottom of the viewport is under the pill,
        // and on the smallest supported screen that was a control (`WN-097`). Outside the
        // scroll view the band is always the thing beneath it.
        body: Column(
          children: <Widget>[
            Expanded(
              child: SingleChildScrollView(
                // The photograph runs under the status bar in the reference, so the page is not
                // inset at the top; the hero pads its own copy clear of it instead.
                child: QBrandAtmosphere(
                  child: QReadableWidth(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        const _Hero(),
                        Padding(
                          padding: EdgeInsets.fromLTRB(
                            AppLayout.pageGutter,
                            AppSpacing.xxs,
                            AppLayout.pageGutter,
                            0,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              QButton.primary(
                                key: const Key('welcome-primary'),
                                label: l10n.onbWelcomeAction,
                                onPressed: onGetStarted,
                                icon: Icons.arrow_forward,
                                iconAlignment: IconAlignment.end,
                                analyticsAction: 'start_onboarding',
                              ),
                              if (showSignIn) ...<Widget>[
                                const SizedBox(height: AppSpacing.xs),
                                // The reference draws sign-in as a filled light-blue control, but
                                // it is still the lowest-weight action on the screen: tertiary
                                // keeps DES-28's one-primary rule intact and the tint is the
                                // surface it sits on, not a second button weight.
                                DecoratedBox(
                                  decoration: BoxDecoration(
                                    color: Theme.of(
                                      context,
                                    ).colorScheme.primaryContainer,
                                    borderRadius: AppRadius.controlAll,
                                  ),
                                  child: QButton.tertiary(
                                    label: l10n.onbWelcomeSignInAction,
                                    onPressed: onSignIn,
                                    fullWidth: true,
                                    analyticsAction: 'sign_in_from_welcome',
                                  ),
                                ),
                              ],
                              // Beneath both actions: changing language is a preference, not
                              // a step in the journey, and it must not compete with Get
                              // started for DES-28's single primary.
                              if (languageControl
                                  case final Widget control?) ...<Widget>[
                                const SizedBox(height: AppSpacing.sm),
                                Center(child: control),
                              ],
                            ],
                          ),
                        ),
                        // **Below the actions, as the web puts them on a phone.** The
                        // site sets its orbit beside the copy on a wide screen and moves it
                        // under the trust grid on a narrow one — because the thing a
                        // visitor came to do should not be below a decoration. Same
                        // reasoning here: "Get started" stays in the first screenful and
                        // the brand furniture follows it.
                        const _BrandSupport(),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            const QTrustFooter(),
          ],
        ),
      ),
    );
  }
}

/// The top of the screen: the brand, the promise, and the orbit the web hero turns.
///
/// **This was a photograph, and the web it was meant to match has none.** The entry screen
/// used to be led by a stock portrait on a beach under the script "From Siargao.
/// Notarized." — a campaign that appears nowhere in the product. notario.ph leads with its
/// own mark ringed by the five things the platform does, over graph paper. So does this.
///
/// **Stacked, where the web sets two columns.** The site puts its words left and its orbit
/// right; at phone width that becomes one column, and the order is the web's reading
/// order: mark, eyebrow, promise, explanation, orbit, then the four claims.
class _Hero extends StatelessWidget {
  const _Hero();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QTypography typography = theme.extension<QTypography>()!;
    final AppL10n l10n = context.l10n;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppLayout.pageGutter,
        MediaQuery.paddingOf(context).top + AppSpacing.sm,
        AppLayout.pageGutter,
        AppSpacing.md,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          QBrandLockup(
            height: AppSizing.brandLockupHeight,
            semantics: QImageSemantics.informative(l10n.appTitle),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            l10n.brandEyebrowTrusted.toUpperCase(),
            style: typography.eyebrow.copyWith(
              color: theme.colorScheme.primary,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          _Headline(
            headline: l10n.onbWelcomeHeadline,
            accent: l10n.onbWelcomeHeadlineAccent,
          ),
          const SizedBox(height: AppSpacing.xs),
          QWordSafeText(
            l10n.onbWelcomeBody,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

/// The brand furniture under the actions: the orbit and the four claims.
///
/// Separated from [_Hero] so the one control this screen exists to offer sits above it
/// rather than below — see the note at the call site.
class _BrandSupport extends StatelessWidget {
  const _BrandSupport();

  /// How much of the width the orbit spans.
  ///
  /// **Short of the gutters on purpose.** The chips sit *on* the ring, so they overhang it
  /// by half their own width; sized to the full column they would be clipped by the page
  /// edge. The web has the same problem and solves it the same way.
  static const double _orbitWidth = 0.72;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(
      AppLayout.pageGutter,
      AppSpacing.xl,
      AppLayout.pageGutter,
      AppSpacing.md,
    ),
    child: Column(
      children: <Widget>[
        // **Claims first, then the mark — the web's own phone order.** Its hero has two
        // renderings: above `lg` the orbit sits beside the copy, and below `lg` a second
        // one is drawn *after* `HeroTrustGrid`. The four statements of fact earn the
        // screenful before the decoration does.
        const QTrustGrid(),
        const SizedBox(height: AppSpacing.xl),
        LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) =>
              QBrandOrbit(diameter: constraints.maxWidth * _orbitWidth),
        ),
      ],
    ),
  );
}

// The web's two handwritten accents — "24/7 Accessible. Done in Minutes." and "Notarize
// from anywhere" — are deliberately absent. They live in the hero's `lg:flex` branch, so
// a phone never sees them; adding them here would have been inventing a treatment rather
// than mirroring one, and it would have cost a bundled typeface the Client's own web app
// does not ship.

/// The promise, with one word in the accent red under a hand-drawn swoosh.
///
/// **One catalogue string, not two halves.** The headline is stored whole and the accent
/// names the word inside it to style, so a translator never receives a fragment to
/// reassemble — and a translation that does not contain the word simply renders the
/// sentence plain, which is a quieter failure than a sentence in two pieces.
class _Headline extends StatelessWidget {
  const _Headline({required this.headline, required this.accent});

  final String headline;
  final String accent;

  /// The headline's size as a share of `displayLarge` (`NPH-OB-1` AC9, Miguel
  /// 2026-09-25). At full size "Notarized Online." is a few points wider than a 402pt
  /// phone's column, so "Online." took a line of its own; 90% keeps the promise on three.
  static const double sizeFactor = 0.9;

  @override
  Widget build(BuildContext context) {
    final TextStyle? sized = Theme.of(
      context,
    ).textTheme.displayLarge?.apply(fontSizeFactor: sizeFactor);
    final TextStyle resolved = DefaultTextStyle.of(context).style.merge(sized);
    final TextScaler scaler = MediaQuery.textScalerOf(context);
    final TextDirection direction = Directionality.of(context);

    // **No word may break, so the headline scales down only as far as its widest word
    // needs** (the large-text rule, as `QWordSafeText` does for plain text). This one
    // holds a `WidgetSpan`, which `QWordSafeText` cannot, so it measures the same way.
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        double widest = 0;
        for (final String word in headline.split(RegExp(r'\s+'))) {
          if (word.isEmpty) continue;
          final TextPainter painter = TextPainter(
            text: TextSpan(text: word, style: resolved),
            textScaler: scaler,
            textDirection: direction,
            maxLines: 1,
          )..layout();
          widest = math.max(widest, painter.width);
          painter.dispose();
        }
        final double available = constraints.maxWidth;
        if (!available.isFinite || widest <= available) {
          return _build(context, sized, null);
        }
        final double fitted =
            scaler.scale(resolved.fontSize ?? 14) * (available / widest) * 0.98;
        return MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.noScaling),
          child: _build(context, sized?.copyWith(fontSize: fitted), fitted),
        );
      },
    );
  }

  Widget _build(BuildContext context, TextStyle? base, double? fitted) {
    final ThemeData theme = Theme.of(context);
    final int at = headline.indexOf(accent);

    if (at < 0) {
      return Text(key: const Key('welcome-title'), headline, style: base);
    }

    // **Punctuation that touches the word travels with it** (`NPH-OB-1` AC9). The word
    // is a `WidgetSpan`, and the line breaker may break between a widget and the text
    // after it, so with "Online" filling the line the "." wrapped onto a line alone.
    final String rest = headline.substring(at + accent.length);
    final int space = rest.indexOf(' ');
    final int glued = space < 0 ? rest.length : space;

    // **One heading, read as one sentence** (MQA-11). The accented word is a
    // `WidgetSpan`, so the accessibility tree split the line into "...Notarized",
    // "Online" and a lone "." that a screen reader may speak as "period".
    return Semantics(
      header: true,
      label: headline,
      excludeSemantics: true,
      child: Text.rich(
        key: const Key('welcome-title'),
        TextSpan(
          children: <InlineSpan>[
            TextSpan(text: headline.substring(0, at)),
            WidgetSpan(
              alignment: PlaceholderAlignment.baseline,
              baseline: TextBaseline.alphabetic,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.baseline,
                textBaseline: TextBaseline.alphabetic,
                children: <Widget>[
                  // Flexible, so at the largest text sizes the word wraps inside its own
                  // box rather than pushing the stop off the edge.
                  Flexible(
                    child: _Swooshed(
                      text: accent,
                      style: base?.copyWith(color: theme.colorScheme.tertiary),
                      // **The word is red and the stroke under it is blue.** Not a detail:
                      // the web sets the swoosh to `--brand-royal` over a `--brand-red` word,
                      // and a red stroke under a red word is indistinguishable from
                      // `text-decoration` — the one thing a hand-drawn mark must not look like.
                      stroke: theme.colorScheme.primary,
                    ),
                  ),
                  if (glued > 0) Text(rest.substring(0, glued), style: base),
                ],
              ),
            ),
            TextSpan(text: rest.substring(glued)),
          ],
        ),
        style: base,
      ),
    );
  }
}

/// One word with the swoosh under it.
class _Swooshed extends StatelessWidget {
  const _Swooshed({
    required this.text,
    required this.style,
    required this.stroke,
  });

  final String text;
  final TextStyle? style;
  final Color stroke;

  @override
  Widget build(BuildContext context) => CustomPaint(
    painter: _Swoosh(colour: stroke),
    child: Text(text, style: style),
  );
}

/// The hand-drawn stroke the web draws as an inline SVG path.
///
/// Painted rather than shipped: it is six control points and a stroke, and an asset would
/// be a file to keep in step with the brand colour.
///
/// **The web's own path, scaled.** `M2 8.5 C28 4.5 54 3 90 4.5 C126 6 152 7.5 178 5` on a
/// 180×12 viewBox — it lifts from the left, crests about a third along, settles, and comes
/// up again at the end. Sampling the real curve rather than inventing a similar one is why
/// this reads as the same mark; an earlier attempt dipped in the middle instead and looked
/// like a different drawing.
class _Swoosh extends CustomPainter {
  const _Swoosh({required this.colour});

  final Color colour;

  /// The web's viewBox, so its control points can be written as supplied.
  static const double _viewWidth = 180;
  static const double _viewHeight = 12;

  /// The stroke, as the viewBox sets it.
  static const double _viewStroke = 3.5;

  /// The band the stroke occupies, as a fraction of the word's line height — the web gives
  /// it a fixed `h-2.5`/`h-3` under a headline that grows, which is about this much.
  static const double _band = 0.22;

  /// `left-[-2%] w-[108%]`: the stroke overshoots the word at both ends. Stopping at the
  /// last letter is what makes a line read as a rule.
  static const double _overshoot = 0.04;

  @override
  void paint(Canvas canvas, Size size) {
    final double band = size.height * _band;
    final double width = size.width * (1 + _overshoot * 2);
    final double left = -size.width * _overshoot;
    final double top = size.height - band;

    // Maps a viewBox point onto the band this word gives us.
    Offset at(double x, double y) =>
        Offset(left + width * (x / _viewWidth), top + band * (y / _viewHeight));

    final Path swoosh = Path()
      ..moveTo(at(2, 8.5).dx, at(2, 8.5).dy)
      ..cubicTo(
        at(28, 4.5).dx,
        at(28, 4.5).dy,
        at(54, 3).dx,
        at(54, 3).dy,
        at(90, 4.5).dx,
        at(90, 4.5).dy,
      )
      ..cubicTo(
        at(126, 6).dx,
        at(126, 6).dy,
        at(152, 7.5).dx,
        at(152, 7.5).dy,
        at(178, 5).dx,
        at(178, 5).dy,
      );

    canvas.drawPath(
      swoosh,
      Paint()
        ..color = colour
        ..strokeWidth = band * (_viewStroke / _viewHeight)
        ..strokeCap = StrokeCap.round
        ..style = PaintingStyle.stroke,
    );
  }

  @override
  bool shouldRepaint(_Swoosh old) => old.colour != colour;
}
