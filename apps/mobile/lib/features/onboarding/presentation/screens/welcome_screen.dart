import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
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
                            if (languageControl case final Widget control?) ...<Widget>[
                              const SizedBox(height: AppSpacing.sm),
                              Center(child: control),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const QCampaignFooter(),
          ],
        ),
      ),
    );
  }
}

/// The image-led top of the screen: the photograph, the lockup, and the promise.
///
/// The photograph is held to the top-right corner the reference crops it to and is faded
/// into the page colour on its left and lower edges, so the copy beside it sits on the
/// page rather than on the foliage — the guide's rule for text over imagery. The fade is
/// painted from `colorScheme.surface`, so it is the page's own colour and not a second
/// white invented here.
class _Hero extends StatelessWidget {
  const _Hero();

  /// How much of the width the photograph is drawn across, held to the top-right corner
  /// the reference crops it to.
  ///
  /// **Sized, not full-bleed.** Drawn edge to edge the subject comes out half as large
  /// again as the reference gives her and lands under the headline; drawn into this frame
  /// she is the reference's size and sits clear of the copy. The fade then softens the
  /// frame's left edge so it reads as a photograph resolving into the page rather than a
  /// picture in a box.
  static const double _photoWidth = 0.64;

  /// Where the left-hand fade finishes and the photograph is fully visible.
  static const double _photoClears = 0.8;

  /// How much of the gutter-to-gutter width the paragraph is allowed to use, so it stops
  /// before the photograph rather than running onto it.
  static const double _copyColumn = 0.64;

  /// How much of the screen the hero occupies at rest.
  ///
  /// **A floor, not a height.** The copy sizes the hero on its own; this stops it
  /// collapsing to just the words, which is what happened once the four steps moved to
  /// screen 2 and took the page's weight with them. The reference gives the photograph the
  /// top third of a 9:16 board; with no step list beneath it there is room for more, and
  /// the picture carrying the screen is the whole point of an image-led entry surface.
  ///
  /// Expressed against the viewport so it shrinks with the phone rather than forcing a
  /// small screen to scroll for a decorative inch.
  static const double _heroShareOfScreen = 0.64;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QTypography typography = theme.extension<QTypography>()!;
    final AppL10n l10n = context.l10n;
    final Color page = theme.colorScheme.surface;

    return ConstrainedBox(
      constraints: BoxConstraints(
        minHeight: MediaQuery.sizeOf(context).height * _heroShareOfScreen,
      ),
      child: Stack(
        children: <Widget>[
          Positioned.fill(
            child: Align(
              alignment: AlignmentDirectional.topEnd,
              child: FractionallySizedBox(
                widthFactor: _photoWidth,
                heightFactor: 1,
                child: QImageSemantics.decorative().wrap(
                  Image.asset(
                    BrandAssets.campaignIntro,
                    fit: BoxFit.cover,
                    alignment: Alignment.topCenter,
                    excludeFromSemantics: true,
                  ),
                ),
              ),
            ),
          ),
          // Left-to-right fade: solid page behind the copy, clear over the subject.
          Positioned.fill(
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: AlignmentDirectional.centerStart,
                    end: AlignmentDirectional.centerEnd,
                    colors: <Color>[page, page, page.withValues(alpha: 0)],
                    stops: const <double>[0, 0.42, _photoClears],
                  ),
                ),
              ),
            ),
          ),
          // Bottom fade, so the photograph resolves into the page above the step list
          // instead of ending on a hard edge.
          Positioned.fill(
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.bottomCenter,
                    end: Alignment.topCenter,
                    colors: <Color>[page, page.withValues(alpha: 0)],
                    stops: const <double>[0, 0.2],
                  ),
                ),
              ),
            ),
          ),
          Padding(
            padding: EdgeInsets.fromLTRB(
              AppLayout.pageGutter,
              MediaQuery.paddingOf(context).top + AppSpacing.sm,
              AppLayout.pageGutter,
              0,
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
                  l10n.campaignAnywhereInPh.toUpperCase(),
                  style: typography.eyebrow.copyWith(
                    color: theme.colorScheme.primary,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  key: const Key('welcome-title'),
                  l10n.onbWelcomeHeadline,
                  style: theme.textTheme.displayLarge,
                ),
                const SizedBox(height: AppSpacing.xs),
                // **Held to a column, not the full width.** Run edge to edge, the last
                // words of each line land on the photograph — navy on a sunlit laptop,
                // the one piece of copy on the screen a reader has to work at. The
                // reference sets this paragraph in a narrow column for the same reason.
                FractionallySizedBox(
                  alignment: AlignmentDirectional.centerStart,
                  widthFactor: _copyColumn,
                  child: Text(
                    l10n.onbWelcomeBody,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
