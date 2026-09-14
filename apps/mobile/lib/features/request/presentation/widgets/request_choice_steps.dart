import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/shared/widgets/widgets.dart';

EdgeInsets _pagePadding(BuildContext context) => AppLayout.pagePadding.copyWith(
  bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
);

class RequestActStep extends StatefulWidget {
  const RequestActStep({super.key, required this.onChosen});

  final void Function(NotarialAct act) onChosen;

  @override
  State<RequestActStep> createState() => _RequestActStepState();
}

class _RequestActStepState extends State<RequestActStep> {
  bool _comparing = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return SingleChildScrollView(
      key: const Key('request-act-scroll'),
      padding: _pagePadding(context),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(l10n.reqActTitle, style: theme.textTheme.headlineMedium),
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.reqActIntro, style: theme.textTheme.bodyMedium),
            const SizedBox(height: AppSpacing.sm),
            Align(
              alignment: Alignment.centerLeft,
              child: QTapTarget(
                child: TextButton.icon(
                  onPressed: () => setState(() => _comparing = !_comparing),
                  icon: QIcon(
                    _comparing ? QIcons.next : QIcons.help,
                    size: AppSizing.iconSm,
                  ),
                  label: Text(l10n.reqActCompare),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            for (final NotarialAct act in NotarialAct.values)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                child: _ExplainedOption(
                  actionKey: Key('request-act-option-${act.name}'),
                  title: act.labelOf(l10n),
                  description: _comparing
                      ? '${act.explanationOf(l10n)}\n${act.differenceOf(l10n)}'
                      : act.explanationOf(l10n),
                  semanticLabel:
                      '${act.labelOf(l10n)}. ${act.explanationOf(l10n)}'
                      '${_comparing ? ' ${act.differenceOf(l10n)}' : ''}',
                  onTap: () => widget.onChosen(act),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class RequestModeStep extends StatelessWidget {
  const RequestModeStep({super.key, required this.onChosen});

  final void Function(SessionMode mode) onChosen;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return SingleChildScrollView(
      key: const Key('request-mode-scroll'),
      padding: _pagePadding(context),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              l10n.reqModeTitle,
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: AppSpacing.md),
            for (final SessionMode mode in SessionMode.values)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                child: _ExplainedOption(
                  actionKey: Key('request-mode-option-${mode.name}'),
                  title: mode.labelOf(l10n),
                  description: mode.explanationOf(l10n),
                  semanticLabel:
                      '${mode.labelOf(l10n)}. ${mode.explanationOf(l10n)}',
                  icon: QIcon(switch (mode) {
                    SessionMode.remote => QIcons.videoSession,
                    SessionMode.inPerson => QIcons.appointment,
                    SessionMode.hybrid => QIcons.trackStatus,
                  }),
                  onTap: () => onChosen(mode),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _ExplainedOption extends StatelessWidget {
  const _ExplainedOption({
    required this.actionKey,
    required this.title,
    required this.description,
    required this.semanticLabel,
    this.icon,
    required this.onTap,
  });

  final Key actionKey;
  final String title;
  final String description;
  final String semanticLabel;
  final Widget? icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        QCard(
          key: actionKey,
          semanticLabel: semanticLabel,
          onTap: onTap,
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.sm,
            vertical: AppSpacing.xs,
          ),
          child: Row(
            children: <Widget>[
              if (icon case final Widget leading) ...<Widget>[
                leading,
                const SizedBox(width: AppSpacing.sm),
              ],
              Expanded(
                child: Text(
                  title,
                  style: theme.textTheme.labelLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Icon(
                Icons.chevron_right,
                size: AppSizing.iconMd,
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.sm,
            AppSpacing.xxs,
            AppSpacing.sm,
            AppSpacing.xs,
          ),
          child: Text(
            description,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ),
      ],
    );
  }
}
