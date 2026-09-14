import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestSentScreen extends StatelessWidget {
  const RequestSentScreen({
    super.key,
    required this.request,
    required this.onDone,
  });

  final SubmittedRequest request;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return QAnalyticsStep(
      flow: 'request',
      step: 'sent',
      index: 1,
      count: 1,
      child: QFormLayout(
        padding: AppLayout.pagePadding.copyWith(
          bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
        ),
        primaryAction: QButton.primary(
          key: const Key('request-sent-action'),
          label: l10n.commonContinue,
          onPressed: onDone,
          analyticsAction: 'request_sent_acknowledged',
        ),
        children: <Widget>[
          QBackControl(label: l10n.commonBack, onPressed: onDone),
          const SizedBox(height: AppSpacing.xs),
          Center(
            child: QIllustration(
              QIllustrations.requestSent,
              height: AppSizing.illustrationSm,
              semantics: QImageSemantics.decorative(),
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          Semantics(
            header: true,
            child: Text(
              l10n.reqSentTitle,
              style: theme.textTheme.headlineMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          QCard(
            tone: QCardTone.neutral,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const QIcon(QIcons.requests, size: AppSizing.iconMd),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    l10n.reqSentReference(request.displayReference),
                    style: theme.textTheme.titleMedium,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(l10n.reqSentBody, style: theme.textTheme.bodyLarge),
          if (request.wasAlreadyCreated) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            QCard(
              tone: QCardTone.tinted,
              child: Text(
                l10n.reqSentAlready,
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
