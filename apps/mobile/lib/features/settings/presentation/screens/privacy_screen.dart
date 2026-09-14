import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/features/settings/presentation/widgets/privacy_right_widgets.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_viewport_chapter.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Privacy and data-subject rights (SET-1, FR-SET-04, FR-SET-06, SEC-12).
class PrivacyScreen extends StatelessWidget {
  const PrivacyScreen({
    super.key,
    required this.onExercise,
    required this.onContact,
    required this.onEditLegalName,
    required this.onBack,
    this.consents,
    this.areRightsAvailable = false,
    this.areConsentsAvailable = false,
    this.receipt,
  });

  /// Runs a right. Erasure is confirmed first — see [DataRight.isDestructive].
  final void Function(DataRight right) onExercise;
  final VoidCallback onContact;
  final VoidCallback onEditLegalName;
  final VoidCallback onBack;

  final List<ConsentRecordSummary>? consents;

  /// Whether the data-rights transport exists. False today (Sec. 3.5 gap).
  final bool areRightsAvailable;
  final bool areConsentsAvailable;

  /// The last accepted request's receipt (FR-SET-04).
  final DataRightReceipt? receipt;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final List<DataRight> rights = DataRight.values;
    final bool reflow = MediaQuery.textScalerOf(context).scale(1) > 1.3;

    return QAnalyticsStep(
      flow: 'settings',
      step: 'privacy',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('settings-detail-viewport'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) =>
                SingleChildScrollView(
                  key: const Key('settings-detail-scroll'),
                  padding: AppLayout.pagePadding,
                  child: QReadableWidth(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        SettingsViewportChapter(
                          minHeight: constraints.maxHeight - AppSpacing.md,
                          continuationLabel: reflow
                              ? l10n.setRightsHeading
                              : rights[1].labelOf(l10n),
                          continuationKey: const Key('privacy-continuation'),
                          children: <Widget>[
                            QBackControl(
                              label: l10n.commonBack,
                              onPressed: onBack,
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Semantics(
                              key: const Key('settings-detail-header'),
                              header: true,
                              child: Text(
                                l10n.setSectionPrivacy,
                                style: theme.textTheme.headlineMedium,
                              ),
                            ),
                            if (!reflow) ...<Widget>[
                              const SizedBox(height: AppSpacing.md),
                              PrivacyDataSummary(
                                receipt: receipt,
                                consents: consents,
                                areConsentsAvailable: areConsentsAvailable,
                              ),
                              ..._firstRight(
                                l10n,
                                theme,
                                rights.first,
                                areRightsAvailable,
                                onExercise,
                              ),
                            ],
                          ],
                        ),

                        if (reflow) ...<Widget>[
                          PrivacyDataSummary(
                            receipt: receipt,
                            consents: consents,
                            areConsentsAvailable: areConsentsAvailable,
                          ),
                          ..._firstRight(
                            l10n,
                            theme,
                            rights.first,
                            areRightsAvailable,
                            onExercise,
                          ),
                        ],

                        for (final DataRight right in rights.skip(1))
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: AppSpacing.xs,
                            ),
                            child: PrivacyRightCard(
                              key: Key('privacy-right-${right.name}'),
                              right: right,
                              isAvailable: areRightsAvailable,
                              onExercise: () => onExercise(right),
                            ),
                          ),

                        if (!areRightsAvailable) ...<Widget>[
                          const SizedBox(height: AppSpacing.xs),
                          QGuidanceSlot(
                            title: l10n.setRightsUnavailableTitle,
                            message: l10n.setRightsUnavailableBody,
                            action: QButton.secondary(
                              label: l10n.setContact,
                              onPressed: onContact,
                              analyticsAction: 'privacy_contact_support',
                            ),
                          ),
                        ],

                        const SizedBox(height: AppSpacing.md),
                        // FR-SET-06 — the legal-name edit, with its warning attached to the
                        // control rather than discovered after the change.
                        QCard(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                l10n.setLegalNameEdit,
                                style: theme.textTheme.titleMedium,
                              ),
                              const SizedBox(height: AppSpacing.xxs),
                              Text(
                                l10n.setLegalNameWarning,
                                style: theme.textTheme.bodyMedium,
                              ),
                              const SizedBox(height: AppSpacing.xs),
                              QButton.secondary(
                                label: l10n.setLegalNameEdit,
                                onPressed: onEditLegalName,
                                analyticsAction: 'privacy_edit_legal_name',
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xl),
                      ],
                    ),
                  ),
                ),
          ),
        ),
      ),
    );
  }
}

List<Widget> _firstRight(
  AppL10n l10n,
  ThemeData theme,
  DataRight right,
  bool isAvailable,
  void Function(DataRight right) onExercise,
) => <Widget>[
  Semantics(
    header: true,
    child: Text(l10n.setRightsHeading, style: theme.textTheme.titleMedium),
  ),
  const SizedBox(height: AppSpacing.xs),
  Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.xs),
    child: PrivacyRightCard(
      key: Key('privacy-right-${right.name}'),
      right: right,
      isAvailable: isAvailable,
      onExercise: () => onExercise(right),
    ),
  ),
];
