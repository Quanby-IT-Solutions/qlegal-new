import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Why verification is needed, before it is asked for (NAV-1, FR-NAV-05, FR-ON-RES-03).
///
/// **Explains, then offers — never refuses.** A browse-only user who taps "Start
/// notarization" chose "I'm just exploring" at screen 3, which the product invited them to
/// do. Blocking them with "verification required" would punish them for taking an option
/// we offered. The requirement is specific about the shape: explain plainly *why*, resume
/// at the right step, and **return them to what they were doing**.
///
/// That last clause is the one that matters and the one most easily dropped. Without it,
/// verifying costs the user their place, and a senior user who loses their place after a
/// five-minute detour does not find it again — they start over, or they stop.
class VerificationRequiredSheet extends StatelessWidget {
  const VerificationRequiredSheet({
    super.key,
    required this.onVerify,
    required this.onLater,
    this.underReview = false,
  });

  /// "Verify my identity", or "Check again" when [underReview].
  final VoidCallback onVerify;

  /// A person is reviewing the user's identity check (PAL-92).
  ///
  /// The user has already done their part and the server refuses a new attempt (`409`),
  /// so the sheet says the ID is being checked and that they will be notified, and its
  /// action re-reads the status instead of starting another check.
  final bool underReview;

  /// **Always present** (SF-26). A prompt with only one way out is a dead end wearing a
  /// button, and "not right now" is a legitimate answer from someone still deciding.
  final VoidCallback onLater;

  /// Shows the sheet and returns whether the user chose its action: verify, or, when
  /// [underReview], check again.
  static Future<bool> show(
    BuildContext context, {
    bool underReview = false,
  }) async {
    final bool? verify = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      // Dismissible: closing it is the same answer as "Not right now", and a sheet that
      // traps the user contradicts the whole point of the deferred path.
      builder: (BuildContext sheetContext) => VerificationRequiredSheet(
        underReview: underReview,
        onVerify: () => Navigator.of(sheetContext).pop(true),
        onLater: () => Navigator.of(sheetContext).pop(false),
      ),
    );
    return verify ?? false;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Center(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  borderRadius: AppRadius.cardAll,
                ),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: QIcon(
                    underReview ? QIcons.clock : QIcons.faceVerification,
                    size: AppSizing.illustrationSm,
                  ),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            Semantics(
              header: true,
              child: Text(
                underReview ? l10n.identityReviewTitle : l10n.verifyNeededTitle,
                style: theme.textTheme.headlineSmall,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              underReview ? l10n.identityReviewBody : l10n.verifyNeededBody,
              style: theme.textTheme.bodyLarge,
            ),
            const SizedBox(height: AppSpacing.xl),
            QButton.primary(
              label: underReview
                  ? l10n.identityReviewCheckAgain
                  : l10n.verifyNeededAction,
              onPressed: onVerify,
              analyticsAction: underReview
                  ? 'identity_review_check_again'
                  : 'start_deferred_verification',
            ),
            const SizedBox(height: AppSpacing.xs),
            QButton.secondary(
              label: l10n.verifyNeededLater,
              onPressed: onLater,
              analyticsAction: 'defer_verification_again',
            ),
          ],
        ),
      ),
    );
  }
}
