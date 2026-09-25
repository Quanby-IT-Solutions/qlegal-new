import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/features/settings/presentation/widgets/privacy_right_widgets.dart';
import 'package:mobile/shared/widgets/q_continuation_cue.dart';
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
    this.onWithdraw,
  });

  /// Withdraws one recorded consent (FR-SET-05). Null where it cannot be offered.
  final void Function(ConsentRecordSummary consent)? onWithdraw;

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
          child: KeyedSubtree(
            key: const Key('settings-detail-scroll'),
            child: SingleChildScrollView(
              primary: false,
              padding: AppLayout.pagePadding,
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
                        l10n.setSectionPrivacy,
                        style: theme.textTheme.headlineMedium,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md + AppSpacing.xxs),
                    PrivacyDataSummary(
                      receipt: receipt,
                      consents: consents,
                      areConsentsAvailable: areConsentsAvailable,
                      onWithdraw: onWithdraw,
                    ),
                    ..._firstRight(
                      l10n,
                      theme,
                      rights.first,
                      areRightsAvailable,
                      onExercise,
                    ),
                    if (!areRightsAvailable) ...<Widget>[
                      QGuidanceSlot(
                        title: l10n.setRightsUnavailableTitle,
                        message: l10n.setRightsUnavailableBody,
                        action: QButton.secondary(
                          label: l10n.setContact,
                          onPressed: onContact,
                          analyticsAction: 'privacy_contact_support',
                        ),
                      ),
                      const SizedBox(height: AppSpacing.huge),
                    ],
                    QContinuationCue(
                      key: const Key('privacy-continuation'),
                      label: l10n.commonContinue,
                    ),
                    const SizedBox(height: AppSpacing.md),
                    for (
                      int index = 1;
                      index < rights.length;
                      index++
                    ) ...<Widget>[
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                        child: PrivacyRightCard(
                          key: Key('privacy-right-${rights[index].name}'),
                          right: rights[index],
                          isAvailable: areRightsAvailable,
                          onExercise: () => onExercise(rights[index]),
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
