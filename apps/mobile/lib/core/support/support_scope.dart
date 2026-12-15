import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/bottom_obstruction.dart';
import 'package:mobile/core/support/open_popups.dart';
import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/core/support/support_controller.dart';
import 'package:mobile/core/support/support_sheet.dart';
import 'package:mobile/core/support/support_site.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The persistent support affordance, mounted once (SF-27, SF-28, FR-SUP-01, FR-GEN-03).
///
/// **A route-level wrapper, which is the whole design.** FND-4's technical note: "Implement
/// as a route-level wrapper so new screens inherit it by default — the audit then verifies,
/// not enforces." Per-screen help buttons are how coverage gaps get hidden, and AC-F-06
/// audits coverage at 100% of screens including camera capture, liveness and the video
/// session.
///
/// **Mounted after the Navigator inside `MaterialApp.builder`**, so it paints *above* every
/// route. That placement is what satisfies FR-SUP-01's explicit list — "including modal and
/// full-screen states such as camera capture and the video session". A wrapper inside a
/// screen would be covered by the next dialog; this one is not.
///
/// **Design conflict, raised as `WN-017`.** Annex A depicts the support panel (screen 11)
/// but shows no affordance at all on onboarding screens 1–10, while SF-27 requires one on
/// every screen and SF-28 forbids hiding it behind a menu, gesture or scroll. Something had
/// to be drawn; the placement is submitted for DSG-1 approval rather than settled here.
class SupportScope extends ConsumerStatefulWidget {
  /// Opens the support sheet from anywhere beneath this scope (`WN-203`).
  ///
  /// **For screens that already draw their own help control**, which the video session
  /// does — Annex A-2 screen 7 puts Help in the session's control row. That control used
  /// `context.go(AppRoutes.help)`, which ended the notarial session (`WN-201`), and then
  /// `context.push`, which did nothing at all: `/help` is a branch of the bottom-nav shell
  /// and a full-screen route outside the shell cannot push one.
  ///
  /// Opening the sheet is the answer the design already gives. This scope is mounted in
  /// `MaterialApp.builder`, above the Navigator, so every route is beneath it and the
  /// sheet paints over the session without disturbing it.
  ///
  /// Returns false when no scope is above [context] — in a test that pumped a screen on
  /// its own, for instance — so a caller can tell "opened" from "nothing there".
  static bool openFrom(
    BuildContext context, {
    String surface = 'screen_control',
  }) {
    final _SupportScopeState? scope = context
        .findAncestorStateOfType<_SupportScopeState>();
    if (scope == null) return false;
    scope._open(surface);
    return true;
  }

  /// The vertical room the persistent affordance occupies at the bottom of the screen.
  ///
  /// Published so a screen with a **pinned bottom action** can reserve it rather than be
  /// overlapped. Found by ONB-1: the affordance floats bottom-right over the route, which
  /// is correct on a scrolling screen and wrong the moment a full-width primary button is
  /// pinned to the bottom — the two occupy the same pixels and the affordance wins,
  /// covering the one action the screen exists to offer.
  ///
  /// FND-4 owns the number because FND-4 owns the button. `QFormLayout` consumes it, so
  /// every screen using the shared layout is clear of it without knowing why.
  static const double reservedGutter =
      AppSizing.minTouchTarget + AppSpacing.md * 2;

  /// [reservedGutter] at the current text size (PAL-85).
  ///
  /// The pill's label scales with the OS text size, so at 200% the pill is about 64 dp
  /// tall and a fixed 80 dp gutter leaves it on the control below. Measured from the
  /// pill's own label, style and padding; never less than [reservedGutter].
  static double reservedGutterOf(BuildContext context) {
    final TextPainter label = TextPainter(
      text: TextSpan(
        text: context.l10n.supportOpenLabel,
        style: Theme.of(context).textTheme.labelMedium,
      ),
      textScaler: MediaQuery.textScalerOf(context),
      textDirection: Directionality.of(context),
      maxLines: 1,
    )..layout();
    final double pill = math.max(
      AppSizing.minTouchTarget,
      math.max(AppSizing.iconMd, label.height) + AppSpacing.sm * 2,
    );
    label.dispose();
    return math.max(reservedGutter, pill + AppSpacing.md * 2);
  }

  const SupportScope({
    super.key,
    required this.child,
    this.onOpenChat,
    this.dialler,
    this.isOffline = false,
  });

  final Widget child;

  /// Opens the chat vendor. `null` until INT-09 is selected (open item #5) — the affordance
  /// still renders and still reaches the hotline card.
  final SupportChatOpener? onOpenChat;

  /// Injected so tests can assert the `tel:` intent without a device.
  final SupportDialler? dialler;

  /// NFR-OFF-04. Supplied by FND-6's connectivity monitor once it exists; the hotline is
  /// dialable either way, because `tel:` needs no network.
  final bool isOffline;

  @override
  ConsumerState<SupportScope> createState() => _SupportScopeState();
}

/// VD-29 round 3: screens that ask for the floating "Get help" pill to step
/// aside while they are on top (the request detail page, whose sticky
/// Cancel / Review quote bar then sits at the bottom safe area). A count, so
/// overlapping requests cannot uncover the pill early.
final NotifierProvider<SupportAffordanceHiders, int>
supportAffordanceHidersProvider =
    NotifierProvider<SupportAffordanceHiders, int>(SupportAffordanceHiders.new);

class SupportAffordanceHiders extends Notifier<int> {
  @override
  int build() => 0;

  void add() => state = state + 1;

  void remove() => state = state > 0 ? state - 1 : 0;
}

class _SupportScopeState extends ConsumerState<SupportScope> {
  bool _isSheetOpen = false;

  /// The SF-29 banner's height as last laid out, so the room it takes is reserved like
  /// the pill's (MQA-13 U). Zero until it has been measured once.
  double _bannerHeight = 0;
  final GlobalKey _bannerKey = GlobalKey();

  void _measureBanner() {
    final RenderObject? box = _bannerKey.currentContext?.findRenderObject();
    if (box is! RenderBox || !box.hasSize) return;
    final double height = box.size.height;
    if ((height - _bannerHeight).abs() < 0.5) return;
    setState(() => _bannerHeight = height);
  }

  @override
  Widget build(BuildContext context) {
    final bool proactive = ref.watch(shouldOfferProactiveHelpProvider);
    // How much chrome the current route already puts at the bottom. Non-zero only inside
    // NAV-1's shell, which reports its navigation bar (`WN-098`).
    final double obstruction = ref.watch(bottomObstructionProvider);

    // **Inside the shell, help is already a tab** (`WN-104`).
    //
    // SF-27 requires help on every screen and SF-28 forbids hiding it behind a menu or a
    // scroll. A permanent destination in the navigation bar satisfies both — it is always
    // visible and always one tap away — which is why the AC-F-06 audit already describes a
    // tabbed route as "covered by the shell" and a full-screen one as covered by this
    // wrapper. Drawing the pill as well put a second help control on top of the first, and
    // over whatever the screen had at the bottom.
    //
    // Outside the shell there is no tab, so the pill is the only route to help and it stays.
    final bool helpIsATab = obstruction > 0;
    // VD-29 round 3: the screen on top asked for no floating pill.
    final bool hiddenByScreen = ref.watch(supportAffordanceHidersProvider) > 0;

    // The affordance is a sibling in this Stack, so it is not itself pushed up by the
    // inset it asks every screen to leave — and it asks for none where it is not drawn,
    // which is what removed the band of empty page above the navigation bar.
    //
    // **And none while the keyboard is up** (MQA-8, 2026-10-22). The pill is positioned from
    // the window's bottom edge, so the keyboard covers it; the gutter it asked for then sat
    // as an empty band above the keyboard and pushed Sign in out of view. `QFormLayout`
    // already drops it in the same case; this does it once for the screens that lay
    // themselves out. Read here, above every `Scaffold`, where the inset is still real.
    final bool keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;
    // **The banner reserves its own room** (MQA-13 U). It is three times the pill's
    // height, and reserving only the pill's gutter left it over the very message that
    // brought it ("That didn't match", `1106-91`). Measured after layout, so a larger text
    // size reserves more.
    if (proactive) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _measureBanner());
    }
    final double bannerRoom = proactive && _bannerHeight > 0
        ? _bannerHeight + AppSpacing.md
        : 0;
    final double reserved = keyboardOpen
        ? 0
        : bannerRoom > 0
        ? bannerRoom
        : helpIsATab || hiddenByScreen
        ? 0
        : SupportScope.reservedGutterOf(context);

    return Stack(
      children: <Widget>[
        // **The reservation, made once, where the affordance is** (`WN-097`).
        //
        // `reservedGutter` used to be consumed only by `QFormLayout`, so the twenty-two
        // screens that lay themselves out — sign-in and Annex A screen 3 among them — had
        // their bottom-most control covered by a pill 193pt wide. Every one of them wraps
        // its content in a `SafeArea`, so adding the gutter to the bottom inset reserves it
        // in all of them at once, and in any screen written later without its author
        // needing to know this button exists.
        //
        // **`SafeArea(bottom: false)` still opts out**, which is the right discrimination
        // rather than an oversight: the screens that do it — the welcome backdrop, camera
        // capture, the video session — are full-bleed by design and FND-4 is meant to float
        // over them.
        MediaQuery(
          data: MediaQuery.of(context).copyWith(
            padding: MediaQuery.paddingOf(
              context,
            ).copyWith(bottom: MediaQuery.paddingOf(context).bottom + reserved),
          ),
          child: _snackBarsClearOf(context, reserved, widget.child),
        ),

        // SF-29: after the same step fails twice, help arrives without being looked for.
        if (proactive)
          Positioned(
            left: AppSpacing.md,
            right: AppSpacing.md,
            bottom: AppSpacing.md,
            child: _ProactiveHelpBanner(
              key: _bannerKey,
              onOpen: () => _open('proactive_banner'),
              onDismiss: () => ref
                  .read(supportContextControllerProvider.notifier)
                  .recordSuccess(
                    ref.read(supportContextControllerProvider).failedStepId ??
                        '',
                  ),
            ),
          ),

        // The persistent affordance. Bottom-right, above everything, never scrolled away.
        //
        // **Except while the SF-29 banner is up** (MQA-8, 2026-10-23). The banner is itself
        // a Get help control, so help stays one tap away (SF-27). The pill used to be lifted
        // by a fixed guess at the banner's height and landed on the banner's own Get help
        // button; dismissing the banner brings it back.
        if (!_isSheetOpen && !helpIsATab && !proactive && !hiddenByScreen)
          Positioned(
            right: AppSpacing.md,
            // **Lifted clear of whatever the route put below it** (`WN-098`). Being mounted
            // above the Navigator is what lets this float over modals and camera capture,
            // and it is also why it cannot see NAV-1's navigation bar — a
            // `Scaffold.bottomNavigationBar` sits outside the body and outside the
            // `SafeArea` the gutter reservation works through. The shell reports its height
            // upwards; this is zero on every screen that has no such bar.
            bottom: AppSpacing.md + obstruction,
            // **Not over a sheet or a dialog** (MQA-13 S, `1106-85`): the pill floated
            // above the scrim, a second control on top of a choice in progress. It steps
            // aside while one is open and returns when it closes.
            child: ValueListenableBuilder<int>(
              valueListenable: ref.watch(openPopupsObserverProvider).open,
              builder: (BuildContext context, int popups, Widget? pill) =>
                  popups > 0 ? const SizedBox.shrink() : pill!,
              child: _SupportButton(
                onPressed: () => _open('persistent_button'),
              ),
            ),
          ),

        // The sheet, rendered here rather than pushed as a route — see
        // `SupportSheet.onDismiss` for why. Last in the stack, so it is above every
        // route including modals (FR-SUP-01).
        // Wrapped in QMotion so the sheet's arrival honours Reduce Motion through FND-3's
        // policy (SF-31) rather than appearing instantly for everyone.
        Positioned.fill(
          child: IgnorePointer(
            ignoring: !_isSheetOpen,
            child: QMotion(
              duration: AppMotion.standard,
              kind: MotionKind.essential,
              child: !_isSheetOpen
                  ? const SizedBox.shrink()
                  : SupportSheet(
                      isOffline: widget.isOffline,
                      onDismiss: _close,
                      // Signed out, the provider answers `null` and the sheet drops the
                      // chat tile (MQA-8 F3); it never falls back to a no-op again. AUTH-3
                      // reads the same provider, so the two cannot disagree.
                      onOpenChat: _closingFirst(
                        widget.onOpenChat ??
                            ref.watch(supportChatOpenerProvider),
                      ),
                      onDial:
                          widget.dialler ?? ref.watch(supportDiallerProvider),
                      // MQA-13 V: the sheet shows this only when there is no chat,
                      // i.e. signed out, where it is the one channel that works.
                      onOpenSupportSite: _openSupportSite,
                    ),
            ),
          ),
        ),
      ],
    );
  }

  /// Opens the sheet and records the invocation.
  ///
  /// `help_invoked` is one of the six funnel events NFR-REL-06 names, and it is emitted
  /// here for the same reason the affordance itself is mounted here: one wrapper above
  /// every route means one place to instrument, and a screen cannot forget. [surface]
  /// separates help the user went looking for from help SF-29 pushed at them — a step
  /// where the proactive banner does the work is a step with a usability defect, and the
  /// funnel should be able to say so.
  void _open(String surface) {
    AnalyticsScope.serviceOf(context).log(
      AnalyticsEvent.helpInvoked,
      parameters: <AnalyticsParam, AnalyticsValue>{
        ...?AnalyticsScope.stepOf(context)?.parameters,
        AnalyticsParam.surface: AnalyticsValue.token(surface),
        AnalyticsParam.offline: AnalyticsValue.flag(widget.isOffline),
      },
    );
    setState(() => _isSheetOpen = true);
  }

  void _close() => setState(() => _isSheetOpen = false);

  /// Floating snackbars stand above the pill (FLOW-4 walk, 2026-10-29).
  ///
  /// A `Scaffold` places a floating snackbar from its own bottom edge and does not read
  /// the bottom padding this scope reserves, so on every full-bleed screen the bar landed
  /// under the pill, which covered the end of the message. Lifted here by the same
  /// [reserved] the screens get, so it is zero where the pill is not drawn (inside the
  /// shell) and while the keyboard is up.
  ///
  /// **Always wrapped, even at zero.** The Navigator is below this; a `Theme` that came
  /// and went with [reserved] changed the tree's shape above it whenever a route entered
  /// or left the shell, and the Navigator was rebuilt from nothing (Settings → Back landed
  /// on Home instead of Help).
  static Widget _snackBarsClearOf(
    BuildContext context,
    double reserved,
    Widget child,
  ) {
    final ThemeData theme = Theme.of(context);
    // Material 3's own default inset, which the app theme does not override.
    final EdgeInsets inset =
        theme.snackBarTheme.insetPadding ??
        const EdgeInsets.fromLTRB(15, 5, 15, 10);
    return Theme(
      data: theme.copyWith(
        snackBarTheme: theme.snackBarTheme.copyWith(
          insetPadding: inset.copyWith(bottom: inset.bottom + reserved),
        ),
      ),
      child: child,
    );
  }

  /// [opener] with this sheet closed first. The sheet is drawn above the Navigator, so a
  /// chat opened under it (the opening sheet, then the thread) would sit behind it.
  /// Closes the sheet and opens the help centre ([supportSiteUri]) in the browser.
  ///
  /// Written-to support lives on the website, which needs no sign-in here, so it stays
  /// the channel that works for a signed-out user (MQA-13 V).
  void _openSupportSite() {
    _close();
    ref.read(supportSiteOpenerProvider)(supportSiteUri);
  }

  SupportChatOpener? _closingFirst(SupportChatOpener? opener) {
    if (opener == null) return null;
    return (SupportContext supportContext) {
      _close();
      return opener(supportContext);
    };
  }
}

class _SupportButton extends StatelessWidget {
  const _SupportButton({required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    // **Its own node** (CON-DEV-17 item 1). Without `container`, these properties merged
    // into the nearest ancestor node, which is the full-screen node this Stack sits in:
    // TalkBack then reported "Get help" with the whole screen's bounds, first in the
    // order, and landed on it after every route change. As a container it is the pill's
    // own size, at the bottom right, so it is read after the screen it floats over.
    return Semantics(
      container: true,
      button: true,
      label: context.l10n.supportOpenLabel,
      excludeSemantics: true,
      child: QTapTarget(
        child: Material(
          color: theme.colorScheme.primary,
          shape: const RoundedRectangleBorder(borderRadius: AppRadius.pillAll),
          elevation: AppElevation.raised,
          child: InkWell(
            onTap: onPressed,
            borderRadius: AppRadius.pillAll,
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.sm,
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Icon(
                    Icons.support_agent,
                    size: AppSizing.iconMd,
                    color: theme.colorScheme.onPrimary,
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  // DES-27 and SF-28: the icon is always paired with its label, so the
                  // affordance is legible rather than a glyph the user must decode.
                  Text(
                    context.l10n.supportOpenLabel,
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: theme.colorScheme.onPrimary,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ProactiveHelpBanner extends StatelessWidget {
  const _ProactiveHelpBanner({
    super.key,
    required this.onOpen,
    required this.onDismiss,
  });

  final VoidCallback onOpen;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      // Announced on arrival: help that appears silently helps only the people who can
      // see it appear (SF-30).
      liveRegion: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              context.l10n.supportProactiveTitle,
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.sm),
            QButton.primary(
              // Named for OBS-1: this control shares its label with the persistent
              // affordance, so without a token the funnel could not tell help the user
              // went looking for from help SF-29 pushed at them (NFR-REL-06).
              label: context.l10n.supportOpenLabel,
              onPressed: onOpen,
              analyticsAction: 'proactive_help',
            ),
            const SizedBox(height: AppSizing.minNeighbourSpacing),
            QButton.tertiary(
              label: context.l10n.supportProactiveDismiss,
              onPressed: onDismiss,
              fullWidth: true,
              analyticsAction: 'dismiss_proactive_help',
            ),
          ],
        ),
      ),
    );
  }
}
