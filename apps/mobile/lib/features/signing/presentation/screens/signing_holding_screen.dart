import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Where onboarding intent (b) lands while SGN-1 is blocked (AC 7, AC-F-08).
///
/// **This is not the signing flow, and it does not pretend to be.** SGN-1's *first*
/// acceptance criterion is an instruction not to build: Annex E open item **#24** has not
/// determined whether signing is a distinct service or a variant of the REQ-1 wizard, and
/// FR-SGN-01 says the Developer "MUST NOT" assume either. Building one shape would fail
/// AC 1 by building at all.
///
/// What is still owed is AC 7 — *"when onboarding completes, the user lands in this
/// flow"*. ONB-3 has offered "I want to sign a document" as a first-class choice on an
/// approved screen since screen 3, and ONB-10 has been routing intent (b) to `/sign`. A
/// route that does not exist would give that user the router's not-found page: the one
/// outcome worse than saying the feature is not ready. So the destination exists, says what
/// is true, and offers two ways onward (SF-26).
class SigningHoldingScreen extends StatelessWidget {
  const SigningHoldingScreen({
    super.key,
    required this.onNotarizeInstead,
    required this.onGetHelp,
    required this.onBack,
  });

  final VoidCallback onNotarizeInstead;
  final VoidCallback onGetHelp;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'signing',
      step: 'signing_unavailable',
      index: 1,
      count: 1,
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              Align(
                alignment: Alignment.centerLeft,
                child: Padding(
                  // The page gutter, where every other Back starts (MQA-13).
                  padding: const EdgeInsetsDirectional.only(
                    start: AppLayout.pageGutter,
                  ),
                  child: QBackControl(
                    label: l10n.commonBack,
                    onPressed: onBack,
                  ),
                ),
              ),
              Expanded(
                child: QFormLayout(
                  primaryAction: QButton.primary(
                    key: const Key('signing-holding-action'),
                    label: l10n.signHoldingNotarize,
                    onPressed: onNotarizeInstead,
                    analyticsAction: 'signing_switch_to_notarization',
                  ),
                  secondaryAction: QButton.secondary(
                    label: l10n.signHoldingHelp,
                    onPressed: onGetHelp,
                    analyticsAction: 'signing_get_help',
                  ),
                  children: <Widget>[
                    QCard(
                      key: const Key('signing-holding-state'),
                      tone: QCardTone.tinted,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Center(
                            child: QIllustration(
                              QIllustrations.documentSigning,
                              height: AppSizing.illustrationMd,
                              semantics: QImageSemantics.decorative(),
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),
                          Text(
                            l10n.signHoldingTitle,
                            style: theme.textTheme.headlineMedium,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            l10n.signHoldingBody,
                            key: const Key('signing-holding-final-content'),
                            style: theme.textTheme.bodyLarge,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
