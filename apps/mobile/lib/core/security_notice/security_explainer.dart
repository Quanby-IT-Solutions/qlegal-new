import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security_notice/security_content.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The security explainer — **a shell for Client copy** (SEC-07, DES-32, SF-15).
///
/// FND-5's in-scope line is "security explainer page **shell** (copy from Client Copy
/// Deck, DES-32)", and that word is the design. DES-32 forbids the Developer from
/// authoring user-facing legal or regulatory statements, and a page describing how
/// personal and sensitive personal information is processed under RA 10173 is exactly
/// that. So this renders what the Client has approved and **writes nothing itself**.
///
/// **While the Copy Deck is unissued** (`WN-013`) the page still opens — SF-26 prohibits
/// dead ends, and a "Learn more" that leads nowhere is worse than no link. It says plainly
/// that the detail is not in this version and offers human help, which is a statement
/// about the *app*, not about data handling.
class SecurityExplainerPage extends StatelessWidget {
  const SecurityExplainerPage({
    super.key,
    required this.content,
    required this.onBack,
    required this.backLabel,
  });

  /// The Client's approved sections. Empty until the Copy Deck is issued.
  final SecurityExplainerContent content;

  final VoidCallback onBack;

  /// FR-GEN-04 / SF-21: Back is labelled, and never discards anything.
  final String backLabel;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: AppLayout.pagePadding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Align(
                alignment: Alignment.centerLeft,
                child: QBackControl(label: backLabel, onPressed: onBack),
              ),
              const SizedBox(height: AppSpacing.md),
              Text(
                context.l10n.securityExplainerTitle,
                style: theme.textTheme.headlineSmall,
              ),
              const SizedBox(height: AppSpacing.lg),

              if (content.isAvailable) ...<Widget>[
                for (final SecuritySection section
                    in content.sections) ...<Widget>[
                  QCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        Text(
                          section.heading,
                          style: theme.textTheme.titleMedium,
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Text(section.body, style: theme.textTheme.bodyMedium),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                ],
                if (content.version != null)
                  // SEC-08 requires the consent record to carry the version of the
                  // document shown. Showing it is what makes that record checkable by
                  // the person who gave the consent.
                  Text(
                    context.l10n.securityExplainerVersion(content.version!),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
              ] else
                QCard(
                  tone: QCardTone.tinted,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      // The forward path (SF-26) is the **inherited** FND-4 affordance,
                      // which is on this screen as it is on every other. A second "Get
                      // help" button here would be exactly the per-screen duplication
                      // FND-4 prohibits — two things to keep in sync, one of which looks
                      // like coverage in a screenshot. FND-4's audit catches it, and did.
                      Text(
                        context.l10n.securityExplainerUnavailable,
                        style: theme.textTheme.bodyMedium,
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
