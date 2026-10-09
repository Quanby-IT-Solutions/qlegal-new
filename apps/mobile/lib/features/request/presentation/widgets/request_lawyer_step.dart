import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Who a consultation goes to (CON-22): any available lawyer, or one the client picks.
///
/// **Any available lawyer stays the default and stays first.** It is the path every
/// consultation took before this step existed, and the one that does not depend on a
/// lawyer having open times. Choosing a lawyer opens their list on the same screen, so the
/// question and its answer are one task (SF-12).
class RequestLawyerStep extends StatefulWidget {
  const RequestLawyerStep({
    super.key,
    required this.draft,
    required this.lawyers,
    required this.onAny,
    required this.onLawyer,
    required this.onRetry,
    required this.onContinue,
  });

  final RequestDraft draft;

  /// The lawyer list, read as soon as the step shows so it is ready when asked for.
  final AsyncValue<List<NotaryOption>>? lawyers;
  final VoidCallback onAny;
  final void Function(NotaryOption lawyer) onLawyer;
  final VoidCallback onRetry;
  final VoidCallback onContinue;

  @override
  State<RequestLawyerStep> createState() => _RequestLawyerStepState();
}

class _RequestLawyerStepState extends State<RequestLawyerStep> {
  late bool _choosing = widget.draft.hasChosenLawyer;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final RequestDraft draft = widget.draft;
    final bool isAny =
        !_choosing && draft.notaryId == RequestDraft.autoAssignedNotary;
    final bool complete = !_choosing
        ? draft.isComplete(RequestStep.lawyer)
        : draft.hasChosenLawyer;

    return SingleChildScrollView(
      key: const Key('request-lawyer-scroll'),
      padding: AppLayout.pagePadding.copyWith(
        bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
      ),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              l10n.reqEyebrowNeutral,
              style: theme.textTheme.labelLarge?.copyWith(
                color: theme.colorScheme.primary,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(l10n.reqLawyerTitle, style: theme.textTheme.displaySmall),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              l10n.reqLawyerIntro,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            QJourneyRow(
              key: const Key('request-lawyer-any'),
              icon: QIcons.lawyer,
              title: l10n.reqLawyerAny,
              detail: l10n.reqLawyerAnyDetail,
              selected: isAny,
              onTap: () {
                setState(() => _choosing = false);
                widget.onAny();
              },
            ),
            const SizedBox(height: AppSizing.minNeighbourSpacing),
            QJourneyRow(
              key: const Key('request-lawyer-choose'),
              icon: QIcons.search,
              title: l10n.reqLawyerChoose,
              detail: l10n.reqLawyerChooseDetail,
              selected: _choosing,
              onTap: () => setState(() => _choosing = true),
            ),
            if (_choosing) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Text(l10n.reqLawyerListTitle, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xs),
              _LawyerList(
                lawyers: widget.lawyers,
                chosenId: draft.notaryId,
                onLawyer: widget.onLawyer,
                onRetry: widget.onRetry,
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              key: const Key('request-lawyer-continue'),
              label: l10n.commonContinue,
              icon: Icons.arrow_forward,
              iconAlignment: IconAlignment.end,
              fullWidth: true,
              onPressed: complete ? widget.onContinue : null,
              disabledReason: complete ? null : l10n.reqLawyerNeeded,
              analyticsAction: 'request_lawyer_chosen',
            ),
          ],
        ),
      ),
    );
  }
}

class _LawyerList extends StatelessWidget {
  const _LawyerList({
    required this.lawyers,
    required this.chosenId,
    required this.onLawyer,
    required this.onRetry,
  });

  final AsyncValue<List<NotaryOption>>? lawyers;
  final String? chosenId;
  final void Function(NotaryOption lawyer) onLawyer;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final AsyncValue<List<NotaryOption>>? state = lawyers;
    if (state == null || (state.isLoading && !state.hasValue)) {
      return _InlineLoading(label: l10n.shellLoadingBody);
    }
    if (state.hasError && !state.hasValue) {
      return _InlineRetry(message: l10n.reqLawyerListFailed, onRetry: onRetry);
    }
    final List<NotaryOption> list = state.value ?? const <NotaryOption>[];
    if (list.isEmpty) return _Note(text: l10n.reqLawyerListEmpty);
    return Column(
      key: const Key('request-lawyer-list'),
      children: <Widget>[
        for (final NotaryOption lawyer in list)
          Padding(
            padding: const EdgeInsets.only(
              bottom: AppSizing.minNeighbourSpacing,
            ),
            child: QJourneyRow(
              key: Key('request-lawyer-${lawyer.id}'),
              icon: QIcons.lawyer,
              title: l10n.reqLawyerName(lawyer.fullName),
              detail: _detailOf(l10n, lawyer),
              selected: chosenId == lawyer.id,
              onTap: () => onLawyer(lawyer),
            ),
          ),
      ],
    );
  }

  /// Practice area, place, and a rating only when there are reviews behind it.
  static String _detailOf(AppL10n l10n, NotaryOption lawyer) {
    final int reviews = lawyer.reviewCount ?? 0;
    final double? rating = lawyer.rating;
    return <String>[
      if (lawyer.legalSpecializations.isNotEmpty)
        lawyer.legalSpecializations.take(2).join(', '),
      if (lawyer.city.trim().isNotEmpty || lawyer.province.trim().isNotEmpty)
        <String>[
          lawyer.city,
          lawyer.province,
        ].where((String part) => part.trim().isNotEmpty).join(', '),
      if (rating != null && reviews > 0)
        l10n.reqLawyerRating(rating.toStringAsFixed(1), reviews),
    ].join('\n');
  }
}

/// A short wait inside a step, said in words (FR-GEN-09).
class _InlineLoading extends StatelessWidget {
  const _InlineLoading({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) => Row(
    children: <Widget>[
      const SizedBox.square(
        dimension: AppSpacing.md,
        child: CircularProgressIndicator(strokeWidth: 2),
      ),
      const SizedBox(width: AppSpacing.sm),
      Expanded(child: Text(label)),
    ],
  );
}

class _InlineRetry extends StatelessWidget {
  const _InlineRetry({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: <Widget>[
      _Note(text: message),
      const SizedBox(height: AppSpacing.xs),
      QButton.secondary(
        key: const Key('request-lawyer-retry'),
        label: context.l10n.shellRetryAction,
        onPressed: onRetry,
        fullWidth: false,
      ),
    ],
  );
}

class _Note extends StatelessWidget {
  const _Note({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) => Text(
    text,
    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
      color: Theme.of(context).colorScheme.onSurfaceVariant,
    ),
  );
}
