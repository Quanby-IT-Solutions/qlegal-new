import 'package:flutter/material.dart';

import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// The accreditation the onboarding and auth screens close with — and the band FND-4's
/// support pill floats over instead of over a control.
///
/// **Two jobs, and the second is why it is exactly [SupportScope.reservedGutter] tall and
/// why it is pinned below the scroll view rather than sitting at the end of it.** The pill
/// floats over the bottom-right of every route outside the shell. A decorative block at
/// the end of a *scrolling* column only covers the pill when the user has scrolled to the
/// end; at rest, whatever happens to be at the bottom of the viewport is under it, and on
/// the smallest supported screen that was an option row on Annex A screen 3 — the defect
/// `WN-097` is about. Held outside the scroll view, the band is always the thing beneath
/// the pill.
///
/// So this widget is load-bearing twice over: what it draws is a brand decision, but
/// deleting the **block** puts a control back under the pill.
///
/// **It replaced a campaign photograph, and says something true instead.** The band used
/// to carry a coastal strip and the script "From Siargao. Notarized." — copy that exists
/// nowhere in the product it was advertising. These two seals are the web app's own, from
/// `public/registry/`: the court that accredits the notary, and the programme this runs
/// under.
///
/// **Announced, not decorative** — unlike the campaign script it replaces. A phrase like
/// "Notarized." told a screen reader nothing the screen had not already said in live text.
/// An accreditation does: it is the reason a first-time user should trust any of this, and
/// withholding it from the users most likely to want explicit reassurance would be the
/// wrong way round. Merged into one node so the pair reads as a single claim.
class QTrustFooter extends StatefulWidget {
  const QTrustFooter({super.key});

  @override
  State<QTrustFooter> createState() => _QTrustFooterState();
}

/// **Gone while the keyboard is up** (walk 2026-10-15). The page shrinks above the
/// keyboard and this band rode up with it, taking a fifth of what was left and hiding
/// Sign in. The pill stays at the screen's bottom edge, under the keyboard, so there is
/// nothing for the band to sit beneath until the keyboard closes.
///
/// **The view's inset, not `MediaQuery`'s**: a [Scaffold] removes the keyboard inset from
/// its body's media query once it has resized for it, so every screen that mounts this
/// band would read zero. And `View.of` alone does not rebuild when the keyboard opens,
/// which is why this listens for the window's metrics instead (the first version read the
/// inset once, with the keyboard closed, and never hid on a device).
class _QTrustFooterState extends State<QTrustFooter>
    with WidgetsBindingObserver {
  bool _keyboardOpen = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _keyboardOpen = View.of(context).viewInsets.bottom > 0;
  }

  @override
  void didChangeMetrics() {
    final bool open = View.of(context).viewInsets.bottom > 0;
    if (open != _keyboardOpen) setState(() => _keyboardOpen = open);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      _keyboardOpen ? const SizedBox.shrink() : const _TrustBand();
}

class _TrustBand extends StatelessWidget {
  const _TrustBand();

  /// The same height the campaign script used in this band, and for the same reason: it
  /// is the largest a mark can be and still leave the gutter's own breathing room either
  /// side. Smaller than this and a state seal stops being recognisable as one.
  static const double _sealHeight = AppSizing.minTouchTarget;

  /// How far the seals are held back on the dark appearance.
  static const double _dimmedInDark = 0.72;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    // White-on-navy artwork is brighter than anything around it on the dark appearance;
    // held back so the band reads as a footnote there too.
    //
    // **On the images, not in an `Opacity` above them.** `Opacity` forces an offscreen
    // layer, and this band is mounted on thirteen screens — the cost is paid on all of
    // them. `Image.opacity` is composited in the image's own shader instead.
    final Animation<double>? dim = theme.brightness == Brightness.dark
        ? const AlwaysStoppedAnimation<double>(_dimmedInDark)
        : null;

    return DecoratedBox(
      // **A rule, because the photograph used to be the boundary.** A coastal strip made
      // it obvious the page had ended; two seals on the page colour do not, and a footer
      // that does not read as one reads as content that ran out.
      decoration: BoxDecoration(
        border: Border(
          top: BorderSide(
            color: theme.colorScheme.outlineVariant,
            width: AppSizing.borderWidth,
          ),
        ),
      ),
      child: SizedBox(
        height: SupportScope.reservedGutter,
        child: Semantics(
          label: '${l10n.sealSupremeCourtLabel}. ${l10n.sealEnsLabel}',
          image: true,
          excludeSemantics: true,
          child: Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppLayout.pageGutter,
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Image.asset(
                    BrandAssets.sealSupremeCourt,
                    height: _sealHeight,
                    fit: BoxFit.contain,
                    opacity: dim,
                    excludeFromSemantics: true,
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Image.asset(
                    BrandAssets.sealEns,
                    height: _sealHeight,
                    fit: BoxFit.contain,
                    opacity: dim,
                    excludeFromSemantics: true,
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
