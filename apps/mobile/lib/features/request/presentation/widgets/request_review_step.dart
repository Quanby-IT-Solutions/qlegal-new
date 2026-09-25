import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestReviewStep extends StatelessWidget {
  const RequestReviewStep({
    super.key,
    required this.draft,
    required this.fee,
    required this.onConfirm,
    this.isSubmitting = false,
    this.onEdit,
    this.failure,
  });

  final RequestDraft draft;
  final FeeBreakdown? fee;
  final VoidCallback? onConfirm;
  final bool isSubmitting;

  /// Returns to the step that set a line. Null where the host has no way back to one —
  /// the link is then not drawn rather than drawn dead.
  final void Function(RequestStep step)? onEdit;

  /// Why the last attempt to send did not work, in the shell's words (FND-6).
  ///
  /// **A refused submission used to look like nothing at all.** The host watches the
  /// submission controller for its *value*; on an error the value is null, so the wizard
  /// rebuilt on this step with `isSubmitting` back to false and no message anywhere. The
  /// user pressed Send, saw a spinner, and was returned to the same screen — which reads
  /// as a button that does nothing rather than a request that failed.
  ///
  /// The catalogue's own words for the mapped failure, title and all — the same record
  /// shape `delivery_route.dart` passes its notices as. Nothing here invents copy, and
  /// nothing here shows the server's sentence (FR-GEN-05).
  final ({String title, String body})? failure;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QFormLayout(
      padding: AppLayout.pagePadding.copyWith(
        bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
      ),
      primaryAction: QButton.primary(
        key: const Key('request-review-action'),
        icon: Icons.arrow_forward,
        iconAlignment: IconAlignment.end,
        label: l10n.reqReviewSend,
        onPressed: isSubmitting || !draft.isReadyForReview ? null : onConfirm,
        // **Names the step that is actually unfinished** (SF-08). This showed
        // `reqInstrumentIntro` — "Choose the closest one, so your notary knows what
        // they're being asked to do" — which is the document step's copy about instrument
        // types. On a permanently disabled Send it was worse than no message: it pointed
        // at a question this wizard does not ask, so the one clue on the screen led away
        // from the answer.
        disabledReason: !draft.isReadyForReview
            ? l10n.reqReviewIncomplete(draft.firstIncomplete.labelOf(l10n))
            : (isSubmitting || onConfirm == null)
            ? l10n.shellLoadingBody
            : null,
        analyticsAction: 'request_submitted',
      ),
      children: <Widget>[
        Text(
          l10n.reqEyebrow.toUpperCase(),
          style: theme.extension<QTypography>()!.eyebrow.copyWith(
            color: theme.colorScheme.primary,
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(l10n.reqReviewTitle, style: theme.textTheme.displaySmall),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          l10n.reqReviewIntro,
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        KeyedSubtree(
          key: const Key('request-review-summary'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              _ReviewRow(
                label: l10n.reqReviewDocument,
                step: RequestStep.document,
                onEdit: onEdit,
                value: draft.documentTitle,
                icon: QIcons.file,
              ),
              _ReviewRow(
                label: l10n.reqReviewMode,
                step: RequestStep.mode,
                onEdit: onEdit,
                value: draft.mode?.labelOf(l10n),
                icon: QIcons.videoSession,
              ),
              _ReviewRow(
                label: l10n.reqReviewNotary,
                onEdit: onEdit,
                value: draft.notaryName ?? l10n.reqNotaryAssignedTitle,
                icon: QIcons.lawyer,
              ),
              _ReviewRow(
                label: l10n.reqReviewWhen,
                onEdit: onEdit,
                value: draft.isOnDemand
                    ? l10n.reqScheduleOnDemand
                    : draft.scheduledAt == null
                    ? null
                    : PhFormats.dateTime(draft.scheduledAt!),
                icon: QIcons.calendar,
              ),
              _ReviewRow(
                label: l10n.reqReviewParties,
                onEdit: onEdit,
                value: <String>[
                  l10n.reqReviewYou,
                  ...draft.signers.map(
                    (AdditionalSigner signer) => signer.name,
                  ),
                ].join('\n'),
                icon: QIcons.inviteSigner,
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        if (fee == null)
          QCard(
            tone: QCardTone.tinted,
            child: Text(
              l10n.reqReviewFeeUnavailable,
              style: theme.textTheme.bodyLarge,
            ),
          )
        else
          RequestFeeCard(key: const Key('request-review-fee'), fee: fee!),
        // Beneath the summary and above the no-charge note, so it is read before the
        // action rather than found after it.
        if (failure case final ({String title, String body}) said?) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QGuidanceSlot(
            key: const Key('request-review-failure'),
            title: said.title,
            message: said.body,
          ),
        ],
        const SizedBox(height: AppSpacing.sm),
        // **Above the action, not after it.** The figures on this screen are an estimate;
        // the bill arrives when a notary quotes and the user accepts it, and someone who
        // reads a total and a Send button in the same glance has been told they are
        // paying now.
        Semantics(
          container: true,
          child: QCard(
            tone: QCardTone.tinted,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                QIcon(QIcons.information, color: theme.colorScheme.primary),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    l10n.reqReviewNoChargeYet,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// One line of the summary, as the reference draws it: a card with a tinted mark, the
/// field's name, what it is set to, and the way back to the step that set it.
class _ReviewRow extends StatelessWidget {
  const _ReviewRow({
    required this.label,
    required this.value,
    required this.icon,
    this.step,
    this.onEdit,
  });

  final String label;
  final String? value;
  final String icon;

  /// The step that owns this line. Null for lines no single step sets — the notary and
  /// the parties are decided elsewhere, and an Edit link on them would lead nowhere.
  final RequestStep? step;

  final void Function(RequestStep step)? onEdit;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String? shown = value;
    if (shown == null) return const SizedBox.shrink();

    final RequestStep? target = step;
    final void Function(RequestStep)? edit = onEdit;
    final bool editable = target != null && edit != null;

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSizing.minNeighbourSpacing),
      child: QCard(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SizedBox.square(
              dimension: MediaQuery.textScalerOf(
                context,
              ).scale(AppSizing.minTouchTarget),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  shape: BoxShape.circle,
                ),
                child: Center(child: QIcon(icon, size: AppSizing.iconMd)),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Semantics(
                // One node for the pair: the field and what it is set to. Read apart,
                // "Session mode" and "Online" are two announcements for one fact.
                label: '$label: $shown',
                excludeSemantics: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Text(
                      label,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: theme.colorScheme.secondary,
                      ),
                    ),
                    Text(
                      shown,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (editable) ...<Widget>[
              const SizedBox(width: AppSpacing.xs),
              // **Named for what it changes**, because five links all called "Edit" are
              // five identical announcements to anyone who cannot see which row they sit
              // on (SF-30).
              Semantics(
                button: true,
                label: l10n.reqReviewEditHint(label),
                excludeSemantics: true,
                onTap: () => edit(target),
                child: QTapTarget(
                  child: TextButton(
                    key: Key('request-review-edit-${target.name}'),
                    onPressed: () => edit(target),
                    child: Text(l10n.reqReviewEdit),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
