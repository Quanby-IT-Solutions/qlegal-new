import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The forced-update screen (OPS-1, NFR-REL-02).
///
/// The app is unusable below the minimum version — **and help stays reachable**, which the
/// criterion requires and which is the whole reason this is a screen rather than a
/// blocking dialog: a dialog has nothing behind it to reach.
class ForcedUpdateScreen extends StatelessWidget {
  const ForcedUpdateScreen({
    super.key,
    required this.contact,
    required this.onOpenStore,
    required this.onCall,
    this.storeUnavailable = false,
  });

  final SupportContact contact;
  final VoidCallback onOpenStore;
  final VoidCallback onCall;

  /// Set once opening the store has failed, so the fallback appears **after** the attempt
  /// rather than pre-emptively telling every user the button might not work.
  final bool storeUnavailable;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'ops',
      step: 'forced_update',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  const SizedBox(height: AppSpacing.xxl),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.opsUpdateTitle,
                      style: theme.textTheme.headlineMedium,
                      textAlign: TextAlign.center,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Text(
                    l10n.opsUpdateBody,
                    style: theme.textTheme.bodyLarge,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: AppSpacing.xl),
                  QButton.primary(
                    label: l10n.opsUpdateAction,
                    icon: Icons.system_update_outlined,
                    onPressed: onOpenStore,
                    analyticsAction: 'forced_update_open_store',
                  ),
                  if (storeUnavailable) ...<Widget>[
                    const SizedBox(height: AppSpacing.md),
                    Semantics(
                      liveRegion: true,
                      child: QGuidanceSlot(
                        message: l10n.opsUpdateStoreUnavailable,
                      ),
                    ),
                  ],

                  const SizedBox(height: AppSpacing.xl),
                  // NFR-REL-02 — help remains reachable below the minimum version. A
                  // heading, so it is not mistaken for small print: a user locked out of an
                  // app with a document mid-notarization needs to know they can still ring.
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.opsUpdateHelpStillHere,
                      style: theme.textTheme.titleMedium,
                      textAlign: TextAlign.center,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  QButton.secondary(
                    // **The number only when there is one.** `opsMaintenanceCall` is
                    // "Call us: {hotline} · {hours}", and Annex E open item #9 leaves both
                    // empty in every environment, production included — so this rendered
                    // "Call us:  ·", a separator with nothing on either side of it.
                    // `HelpScreen` already answers this the same way: keep the name, drop
                    // the line that would be empty.
                    label: contact.isConfigured
                        ? l10n.opsMaintenanceCall(contact.hotline, contact.hours)
                        : l10n.opsCallUs,
                    icon: Icons.call_outlined,
                    onPressed: contact.isConfigured ? onCall : null,
                    // **Why the phone is unavailable, not why the store was** (`QA-FND-2`).
                    // This slot held `opsUpdateStoreUnavailable`, whose own text ends "or
                    // call us and we'll walk you through it" — so a user who could not call
                    // was told that the reason was to call us. Worse after a failed store
                    // tap, where the identical sentence then rendered twice on one screen.
                    disabledReason: contact.isConfigured
                        ? null
                        : l10n.opsUpdateCallUnavailable,
                    analyticsAction: 'forced_update_call',
                  ),
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
