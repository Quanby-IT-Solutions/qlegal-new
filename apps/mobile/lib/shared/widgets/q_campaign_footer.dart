import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// The campaign sign-off the onboarding references close every screen with — and the band
/// FND-4's support pill floats over instead of over a control.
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
/// So this widget is load-bearing twice over: deleting the artwork would be a brand
/// decision, but deleting the **block** puts a control back under the pill.
///
/// The script is the supplied **primary** colourway — navy with the red swash — because
/// here it sits on bright sky rather than on a navy scrim. Decorative: `Notarized.` is a
/// campaign phrase, not an instruction, and every screen that carries this has said what
/// the user needs in live text above it.
class QCampaignFooter extends StatelessWidget {
  const QCampaignFooter({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color page = theme.colorScheme.surface;

    return SizedBox(
      height: SupportScope.reservedGutter,
      child: Stack(
        fit: StackFit.expand,
        children: <Widget>[
          QImageSemantics.decorative().wrap(
            Image.asset(
              BrandAssets.campaignStrip,
              fit: BoxFit.cover,
              alignment: Alignment.topCenter,
              excludeFromSemantics: true,
            ),
          ),
          IgnorePointer(
            child: DecoratedBox(
              decoration: BoxDecoration(
                // Both edges. A phone taller than the content leaves page below the band,
                // and a photograph that simply stops reads as a rendering fault where one
                // that dissolves into the page reads as the page.
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: <Color>[
                    page,
                    page.withValues(alpha: 0),
                    page.withValues(alpha: 0),
                    page,
                  ],
                  stops: const <double>[0, 0.45, 0.72, 1],
                ),
              ),
            ),
          ),
          Align(
            alignment: Alignment.center,
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppLayout.pageGutter,
              ),
              child: QImageSemantics.decorative().wrap(
                Image.asset(
                  BrandAssets.fromSiargaoPrimary,
                  height: AppSizing.minTouchTarget,
                  fit: BoxFit.contain,
                  excludeFromSemantics: true,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
