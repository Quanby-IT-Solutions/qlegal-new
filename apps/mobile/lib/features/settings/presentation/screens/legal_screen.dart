import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/domain/legal_document.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The legal documents, listed (SET-1, FR-SET-05).
///
/// **Two documents, not one screen of prose.** The Terms of Use and the Privacy Policy are
/// separate agreements with separate effective dates, and a reader looking for what happens
/// to their ID photographs should not have to scroll through twenty-two parts of the Terms
/// to find the Privacy Policy. Each row says which document it is and which version, so the
/// choice is made before the reading starts.
class LegalScreen extends StatelessWidget {
  const LegalScreen({
    super.key,
    required this.documents,
    required this.onOpen,
    required this.onBack,
    this.notice,
  });

  /// Both documents, in the order the content file publishes them.
  final List<LegalDocument> documents;

  final void Function(LegalDocument document) onOpen;
  final VoidCallback onBack;

  /// Shown when a link named a document that does not exist, so the reader learns why they
  /// landed on the list rather than on the policy they tapped.
  final String? notice;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'settings',
      step: 'legal',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('settings-detail-viewport'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            key: const Key('legal-screen-scroll'),
            // The bottom inset as end padding, as Settings has had since MQA-2 F4: the help
            // pill is drawn over pushed screens, and at 200% it covered the last control
            // with no scroll left to clear it (MQA-9, 10/29).
            padding:
                AppLayout.pagePadding +
                EdgeInsets.only(bottom: MediaQuery.paddingOf(context).bottom),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    key: const Key('settings-detail-header'),
                    header: true,
                    child: Text(
                      l10n.setLegal,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.legalIndexNote,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  if (notice case final String message?) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    QGuidanceSlot(
                      key: const Key('legal-unknown-document'),
                      message: message,
                      tone: QCardTone.tinted,
                    ),
                  ],
                  const SizedBox(height: AppSpacing.md),
                  SettingsGroup(
                    key: const Key('legal-group-documents'),
                    children: <Widget>[
                      for (final LegalDocument document in documents)
                        SettingsNavigationRow(
                          key: Key('legal-row-${document.kind.slug}'),
                          icon: switch (document.kind) {
                            LegalDocumentKind.termsOfUse => QIcons.consent,
                            LegalDocumentKind.privacyPolicy => QIcons.privacy,
                          },
                          title: document.heading,
                          subtitle: l10n.legalEffective(document.effectiveDate),
                          onTap: () => onOpen(document),
                        ),
                    ],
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
