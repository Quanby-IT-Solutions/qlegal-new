import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// What follows a signature on the in-person page: the notarial book entry and, at the
/// end, the sealed PDF (IEN-4). Drawn from [IenSignState.bookStep], so each state of the
/// book is one card and the screen around it does not change.
///
/// [gateSteps] are the document gate's own step cards (liveness, location, presence),
/// handed in by the screen so the second check is the same widgets, not a copy.
class IenBookSection extends StatelessWidget {
  const IenBookSection({
    super.key,
    required this.state,
    required this.gateSteps,
    required this.onRetry,
    required this.onOpenSheet,
    required this.onOpenSealed,
    required this.onCopyPassword,
  });

  final IenSignState state;
  final List<Widget> gateSteps;
  final VoidCallback onRetry;
  final VoidCallback onOpenSheet;
  final VoidCallback onOpenSealed;
  final Future<void> Function() onCopyPassword;

  /// Inside the column cap on its own account, so the section stays readable on a tablet
  /// wherever a page places it.
  @override
  Widget build(BuildContext context) =>
      QReadableWidth(child: _content(context));

  Widget _content(BuildContext context) {
    final AppL10n l10n = context.l10n;
    switch (state.bookStep) {
      case IenBookStep.none:
        return const SizedBox.shrink();
      case IenBookStep.loading:
        return Padding(
          key: const Key('ien-book-loading'),
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.md),
          child: Row(
            children: <Widget>[
              SizedBox(
                width: AppSizing.iconSm,
                height: AppSizing.iconSm,
                child: CircularProgressIndicator(
                  semanticsLabel: l10n.ienBookLoading,
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(child: Text(l10n.ienBookLoading)),
            ],
          ),
        );
      case IenBookStep.failed:
        return _card(
          context,
          const Key('ien-book-failed'),
          l10n.ienBookPageTitle,
          l10n.ienBookLoadFailed,
          action: QButton.primary(
            key: const Key('ien-book-retry'),
            label: l10n.shellRetryAction,
            onPressed: onRetry,
            analyticsAction: 'ien_book_retry',
          ),
        );
      case IenBookStep.waiting:
        return _card(
          context,
          const Key('ien-book-waiting'),
          l10n.ienBookWaitingTitle,
          l10n.ienBookWaitingBody,
        );
      case IenBookStep.waitingTurn:
        return _card(
          context,
          const Key('ien-book-turn'),
          l10n.ienBookTurnTitle,
          l10n.ienBookTurnBody,
        );
      case IenBookStep.nothingToSign:
        return _card(
          context,
          const Key('ien-book-live'),
          l10n.ienBookLiveTitle,
          l10n.ienBookLiveBody,
        );
      case IenBookStep.gate:
        return Column(
          key: const Key('ien-book-gate'),
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            _heading(context, l10n.ienBookGateTitle),
            const SizedBox(height: AppSpacing.xs),
            Text(
              l10n.ienBookGateBody,
              style: Theme.of(context).textTheme.bodyLarge,
            ),
            for (final Widget step in gateSteps) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              step,
            ],
          ],
        );
      case IenBookStep.sign:
        return _card(
          context,
          const Key('ien-book-sign'),
          l10n.ienBookSignTitle,
          l10n.ienBookSignBody,
          action: QButton.primary(
            key: const Key('ien-book-open-sheet'),
            label: l10n.ienBookOpenSheet,
            onPressed: onOpenSheet,
            analyticsAction: 'ien_book_open_sheet',
          ),
        );
      case IenBookStep.recorded:
        return _card(
          context,
          const Key('ien-book-recorded'),
          l10n.ienBookRecordedTitle,
          l10n.ienBookRecordedBody,
        );
      case IenBookStep.notarised:
        return _notarised(context, l10n);
    }
  }

  Widget _heading(BuildContext context, String text) => Semantics(
    header: true,
    child: Text(text, style: Theme.of(context).textTheme.titleMedium),
  );

  Widget _card(
    BuildContext context,
    Key key,
    String title,
    String body, {
    Widget? action,
  }) {
    final ThemeData theme = Theme.of(context);
    return QCard(
      key: key,
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          _heading(context, title),
          const SizedBox(height: AppSpacing.xs),
          Text(body, style: theme.textTheme.bodyMedium),
          if (action != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            action,
          ],
        ],
      ),
    );
  }

  Widget _notarised(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    final String? password = state.sealedPassword;
    final Object? failure = state.sealedFailure;
    return Column(
      key: const Key('ien-book-notarised'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        QCard(
          tone: QCardTone.tinted,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              _heading(context, l10n.ienBookNotarisedTitle),
              const SizedBox(height: AppSpacing.xs),
              Text(
                state.sealedReady
                    ? l10n.ienBookNotarisedBody
                    : l10n.ienBookSealPending,
                style: theme.textTheme.bodyMedium,
              ),
              if (state.sealedReady) ...<Widget>[
                const SizedBox(height: AppSpacing.md),
                QButton.primary(
                  key: const Key('ien-book-open-pdf'),
                  label: l10n.ienBookOpenPdf,
                  icon: Icons.picture_as_pdf_outlined,
                  onPressed: onOpenSealed,
                  isLoading: state.sealedBusy,
                  loadingLabel: l10n.ienBookOpeningPdf,
                  analyticsAction: 'ien_book_open_pdf',
                ),
              ],
            ],
          ),
        ),
        if (failure != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          QStatusBadge(
            key: const Key('ien-book-pdf-failed'),
            label: FailureCopy.of(l10n, FailureMapper.map(failure)).body,
            tone: QStatusTone.error,
            wordSafe: true,
          ),
        ],
        if (password != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          QDocumentPasswordPanel(
            key: const Key('ien-book-password'),
            password: password,
            copied: state.passwordCopied,
            onCopy: onCopyPassword,
          ),
        ],
      ],
    );
  }
}
