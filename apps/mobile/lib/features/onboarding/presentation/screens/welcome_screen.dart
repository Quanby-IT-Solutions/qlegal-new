import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/brand/page_backdrop.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 1 — Welcome (FR-ON-01, SF-17, SEC-10).
///
/// First contact for a user who may be anxious about technology, so the screen does four
/// things and no more: says whose app this is, says what it is for, introduces the guide,
/// and offers **one** primary action (FR-GEN-01, SF-12).
///
/// **It fits on one screen, and that is a requirement rather than a nicety.** This is the
/// first thing a user sees, and the two actions it exists to offer must both be visible
/// without discovering that the page moves. So the body does not scroll at the default
/// text size: the mascot band absorbs whatever space is left over, and scrolling appears
/// only once the text is scaled past the point where everything can fit — which is SF-03's
/// reflow-and-scroll arriving when it is needed instead of always.
///
/// **No OS permission is requested here (SEC-10).** Nothing on this screen touches the
/// camera, the photo library, notifications or location, and a test asserts that no
/// permission channel is invoked while it is mounted — because the requirement is about
/// what a first launch *does*, not about what its widgets are named.
///
/// **DES-07's clear space is still `[TO BE CONFIRMED]`**, so the lockup is spaced with
/// ordinary FND-1 tokens rather than an invented brand value.
///
/// **The reassurance line stays cut.** `onbWelcomeReassurance` — "You don't need to be
/// tech-savvy…" — is still in the catalogue and is deliberately not rendered: it was cut
/// at the Client's request. A later mock reinstated it visually; a mock is not the
/// instruction that removed it.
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

  /// Whether to offer the subordinate sign-in entry (AC 4).
  ///
  /// **Shipped as `true` for everyone.** AC 4 scopes the entry to "a returning user without
  /// a session", but that is not a thing the app can know on a fresh install: the
  /// onboarding flag is a local preference, so a reinstall reads false for someone who has
  /// had an account for a year. The parameter is kept so the *screen* can still be rendered
  /// without the control — a snapshot, a future variant — but the route no longer decides
  /// it from a flag that cannot answer the question (`WN-082`).
  final bool showSignIn;

  /// The language control drawn opposite the lockup — `QLanguageChip` in the app.
  ///
  /// **Injected rather than built here, and the reason is a constraint this screen has
  /// always had.** Welcome is reachable with no `ProviderScope` above it: it is the first
  /// route, it is rendered by the snapshot harness, and its own tests pump it bare. A
  /// `ConsumerWidget` placed directly in the tree turns that into a thrown provider error
  /// — which Flutter renders as an `ErrorWidget` that expands to fill, so the failure
  /// arrives as a 99,452-pixel overflow rather than as anything naming providers.
  ///
  /// So the screen stays provider-free and the route supplies the control, which is the
  /// same division `LanguageScreen` already uses: it takes `nameOf` and `onSelect` rather
  /// than reading the locale engine itself.
  ///
  /// Null draws no control and the header closes up around it.
  final Widget? languageControl;

  /// The lockup's rendered height on this screen.
  ///
  /// A screen-level layout decision rather than an FND-1 token, because it is this
  /// screen's own proportion and not a value others inherit. **Not** DES-07's minimum
  /// reproduction size, which is `[TO BE CONFIRMED]` — this is comfortably above any
  /// plausible minimum, and when the guidelines arrive the constraint lands in
  /// `QBrandLockup` where it can be enforced once.
  static const double lockupHeight = 56;

  /// How wide Qee is drawn, as a fraction of the reading column.
  ///
  /// **Measured off the reference sheet rather than chosen.** He spans 52% of the screen
  /// there, with the bubble taking 37% beside him. The fraction is what matters rather
  /// than a point size: the pair keeps its proportions on a 360pt phone and a 430pt one.
  ///
  /// It is also a *cap*, not a target. `QMascotSlot` wants roughly 1.32× his height in
  /// width so the wave never meets the clip, which at this band's height would take the
  /// whole column and leave the bubble nothing. Constraining the width trims a little from
  /// the extremes of the wave; the alternative was a bubble 12pt wide.
  static const double mascotWidthFraction = 0.52;

  /// The share of the body the mascot band takes when there is space to spare.
  ///
  /// The reference gives Qee and his bubble a third of the screen. This is a little under
  /// that, because the slack `spaceBetween` distributes lands as air either side of him —
  /// so the band *reads* as the reference's third while leaving the fixed content enough
  /// room to fit before scrolling starts.
  static const double mascotHeightFraction = 0.3;

  /// The band never collapses below this, even on the shortest supported screen.
  ///
  /// Below roughly this height he stops reading as a character and starts reading as a
  /// smudge beside a speech bubble, at which point the bubble has no one to belong to.
  static const double mascotMinHeight = 132;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'welcome',
      index: 1,
      count: 10,
      child: QOnboardingScaffold(
        // **No step indicator, and this is the deviation worth arguing about.** The
        // reference sheet for screen 1 draws none, and reproducing the sheet is the
        // instruction. SF-20 and FR-GEN-02 ask for a visible indicator on every step, so
        // this is a conflict rather than a tidy-up, and it belongs in front of whoever
        // owns DES-01 sign-off. Restoring it is passing `currentStep: 1, totalSteps: 10,
        // stepLabel: l10n.onbStepWelcome` here and nothing else.
        showLockup: false,
        motifs: QBackdropArrangements.documentPair,
        footer: QOnboardingFooter.full,
        // **The two actions are pinned, not scrolled to.** The reference sheet sets them
        // at the foot of the screen, and a first-time user must be able to see both without
        // discovering that the page moves. Pinning also keeps ONB1-T11 true: FND-4's help
        // pill floats over the bottom-right of every route, and a bottom action that scrolls
        // is one that can end up underneath it.
        bottomBar: _Actions(
          onGetStarted: onGetStarted,
          onSignIn: showSignIn ? onSignIn : null,
        ),
        child: _Body(
          lockupHeight: lockupHeight,
          appTitle: l10n.appTitle,
          languageControl: languageControl,
        ),
      ),
    );
  }
}

/// The body, laid out to fill the viewport exactly at the default text size.
class _Body extends StatelessWidget {
  const _Body({
    required this.lockupHeight,
    required this.appTitle,
    required this.languageControl,
  });

  final double lockupHeight;
  final String appTitle;
  final Widget? languageControl;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final List<Widget> above = <Widget>[
      _Header(
        lockupHeight: lockupHeight,
        appTitle: appTitle,
        languageControl: languageControl,
      ),
      const SizedBox(height: AppSpacing.lg),
      Text(
        l10n.appTagline,
        style: theme.textTheme.headlineLarge,
        textAlign: TextAlign.center,
      ),
      const SizedBox(height: AppSpacing.xs),
      Text(
        l10n.onbWelcomeSubtitle,
        style: theme.textTheme.titleMedium?.copyWith(
          color: theme.colorScheme.onSurfaceVariant,
        ),
        textAlign: TextAlign.center,
      ),
    ];

    final List<Widget> below = <Widget>[
      QPillarRow(
        semanticsLabel: l10n.appTagline,
        pillars: <QPillar>[
          QPillar(
            icon: QIcons.securePrivate,
            label: l10n.onbWelcomePillarSecure,
          ),
          QPillar(icon: QIcons.meetNotary, label: l10n.onbWelcomePillarGuided),
          QPillar(
            icon: QIcons.legallyCompliant,
            label: l10n.onbWelcomePillarTrusted,
          ),
        ],
      ),
    ];

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppLayout.pageGutter),
      child: QReadableWidth(
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final double viewport = constraints.maxHeight;
            final double band =
                viewport * WelcomeScreen.mascotHeightFraction <
                    WelcomeScreen.mascotMinHeight
                ? WelcomeScreen.mascotMinHeight
                : viewport * WelcomeScreen.mascotHeightFraction;

            // **Fills the viewport when the content fits, and scrolls when it does not —
            // decided by the content itself rather than by a guess about text size.**
            //
            // The `ConstrainedBox` floor is the whole mechanism: a `Column` sized to its
            // children is then *constrained* to at least the viewport, so when the content
            // is shorter the column is stretched to exactly fill and `spaceBetween` hands
            // the difference to the gaps around Qee. When the content is taller — a longer
            // locale, an accessibility text size, a short handset — the column keeps its
            // natural height and the scroll view does what SF-03 asks. One layout, both
            // behaviours, and no threshold to get wrong.
            //
            // **Deliberately not `IntrinsicHeight` + `Expanded`**, which is the usual
            // spelling of this idea. `QPillarRow` measures its own children with a nested
            // `IntrinsicHeight`, and the two together under-reported the wrapped height of
            // a pillar label — overflowing the column by 97 points on a 320-wide screen
            // while reporting no error anywhere near the cause.
            return SingleChildScrollView(
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: viewport),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  mainAxisSize: MainAxisSize.min,
                  // The slack goes into the air around the mascot, never between two
                  // controls, where it would break the SF-11 rhythm the buttons rely on.
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: <Widget>[
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: above,
                    ),
                    _MascotBand(height: band),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: below,
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

/// The two actions, pinned at the foot of the screen.
class _Actions extends StatelessWidget {
  const _Actions({required this.onGetStarted, required this.onSignIn});

  final VoidCallback onGetStarted;
  final VoidCallback? onSignIn;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppLayout.pageGutter,
        AppSpacing.md,
        AppLayout.pageGutter,
        0,
      ),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            QButton.primary(
              label: l10n.onbWelcomeAction,
              onPressed: onGetStarted,
              icon: Icons.arrow_forward,
              iconSide: QButtonIconSide.trailing,
              analyticsAction: 'start_onboarding',
            ),
            if (onSignIn != null) ...<Widget>[
              const SizedBox(height: AppSizing.minNeighbourSpacing),
              // **Outlined, not a text link.** AC 4 asks for an entry subordinate *in
              // weight* to the primary, which an outlined button beside a filled one is;
              // it does not name a variant. The reference sheet draws two buttons of equal
              // size and unequal weight, and a returning user who cannot find the way back
              // to their own account is the failure AC 4 names.
              QButton.secondary(
                label: l10n.onbWelcomeSignInAction,
                onPressed: onSignIn,
                analyticsAction: 'sign_in_from_welcome',
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Qee and his bubble, sized to the band they are given.
class _MascotBand extends StatelessWidget {
  const _MascotBand({required this.height});

  final double height;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    // **A floor, not a fixed height.** Forcing the band to exactly [height] made the row
    // overflow wherever the bubble needed more than Qee did — a narrow screen, a longer
    // locale, a larger text size — and the error named a `RenderFlex` three widgets away
    // from the cause. The mascot is still drawn at [height]; the *row* is free to grow
    // past it when the words beside him need the room.
    return ConstrainedBox(
      constraints: BoxConstraints(minHeight: height),
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) {
          return QMascotWithSpeech(
            mascot: SizedBox(
              // Capped rather than natural — see `mascotWidthFraction`. Without this the
              // slot asks for roughly 1.32× its height and the bubble gets what is left.
              width: constraints.maxWidth * WelcomeScreen.mascotWidthFraction,
              child: QMascotSlot(
                pose: QeePose.waving,
                height: height,
                semantics: const QImageSemantics.decorative(),
              ),
            ),
            title: l10n.onbWelcomeGreeting,
            message: l10n.onbWelcomeIntro,
          );
        },
      ),
    );
  }
}

/// The lockup, and the language control opposite it.
///
/// **A row of two, which DES-22 allows.** The single-column rule prohibits multi-column
/// arrangements of *interactive content*; this is a brand mark beside one control, which
/// is the ordinary shape of a header and not a column layout to navigate.
class _Header extends StatelessWidget {
  const _Header({
    required this.lockupHeight,
    required this.appTitle,
    this.languageControl,
  });

  final double lockupHeight;
  final String appTitle;
  final Widget? languageControl;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: <Widget>[
        Flexible(
          child: Align(
            alignment: AlignmentDirectional.centerStart,
            child: QBrandLockup(
              height: lockupHeight,
              // DES-06: the supplied lockup, unrecoloured. Informative rather than
              // decorative — on first launch this is how the user learns whose app they
              // have opened, which is information and not ornament (DES-11).
              semantics: QImageSemantics.informative(appTitle),
            ),
          ),
        ),
        // No control, no gap: the spacer is part of the control rather than a fixture the
        // header holds open for one that may not be there.
        if (languageControl != null) ...<Widget>[
          const SizedBox(width: AppSpacing.sm),
          languageControl!,
        ],
      ],
    );
  }
}
