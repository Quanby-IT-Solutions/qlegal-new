import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// The "From Siargao. Notarized." campaign strip — optional awareness artwork
/// for approved brand-entry and campaign surfaces only (`apps/mobile/DESIGN.md`
/// §1; the guide's screen-system rule admits campaign content on the welcome
/// entry surface and the dashboard story module, and nowhere in the legal
/// journey).
///
/// **The journey does not depend on it.** Both files ship in the bundle, so
/// there is no loading state, and deleting a call site removes the campaign
/// without moving a single control — the contract's campaign-removal rule.
///
/// **The script sits on a scrim, not on the water.** The guide requires copy
/// over imagery to sit on a white panel or a controlled navy scrim; the
/// supplied white script goes over the semantic scrim token, which is the
/// navy the theme already uses to separate modals.
class QCampaignStrip extends StatelessWidget {
  const QCampaignStrip({super.key, required this.label});

  /// "From Siargao. Notarized." from the catalogue — the artwork's own phrase,
  /// exposed as the semantic label because the phrase appears nowhere else on
  /// the screens that carry the strip (the campaign package's accessibility
  /// note).
  final String label;

  @override
  Widget build(BuildContext context) {
    return QImageSemantics.informative(label).wrap(
      ClipRRect(
        borderRadius: AppRadius.cardAll,
        child: SizedBox(
          height: AppSizing.campaignStripHeight,
          width: double.infinity,
          child: Stack(
            fit: StackFit.expand,
            children: <Widget>[
              Image.asset(
                BrandAssets.campaignStrip,
                fit: BoxFit.cover,
                excludeFromSemantics: true,
              ),
              const DecoratedBox(
                decoration: BoxDecoration(color: AppSemanticColors.scrim),
              ),
              Center(
                child: Image.asset(
                  BrandAssets.fromSiargaoWhite,
                  height: AppSizing.illustrationSm,
                  fit: BoxFit.contain,
                  excludeFromSemantics: true,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
