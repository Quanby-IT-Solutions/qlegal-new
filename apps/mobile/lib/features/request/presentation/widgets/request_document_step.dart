import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestDocumentStep extends StatelessWidget {
  const RequestDocumentStep({
    super.key,
    required this.draft,
    required this.onAdvance,
    this.onAddDocument,
    this.instrumentTypes = const <String>[],
    this.onDocumentTypeChosen,
  });

  final RequestDraft draft;
  final VoidCallback onAdvance;
  final VoidCallback? onAddDocument;
  final List<String> instrumentTypes;
  final void Function(String type)? onDocumentTypeChosen;

  Future<void> _askForInstrument(BuildContext context) async {
    final String? typed = await showDialog<String>(
      context: context,
      builder: (_) => _InstrumentDialog(initialValue: draft.documentType ?? ''),
    );
    final String answer = (typed ?? '').trim();
    if (answer.isNotEmpty) onDocumentTypeChosen?.call(answer);
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final bool complete = draft.isComplete(RequestStep.document);

    return QFormLayout(
      padding: AppLayout.pagePadding.copyWith(
        bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
      ),
      primaryAction: Semantics(
        key: const Key('request-document-action-region'),
        container: true,
        child: QButton.primary(
          label: l10n.commonContinue,
          onPressed: complete ? onAdvance : null,
          disabledReason: complete
              ? null
              : draft.documentId == null
              ? l10n.docAddIntro
              : l10n.reqInstrumentIntro,
          analyticsAction: 'request_document_chosen',
        ),
      ),
      children: <Widget>[
        Text(l10n.docAddTitle, style: theme.textTheme.headlineMedium),
        const SizedBox(height: AppSpacing.md),
        if (draft.documentTitle != null)
          QCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(draft.documentTitle!, style: theme.textTheme.titleMedium),
                if (DocumentType.fromMime(draft.documentMimeType)
                    case final DocumentType type) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    type.labelOf(l10n),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ],
            ),
          )
        else
          QGuidanceSlot(
            message: draft.effectivePurpose.requiresDocument
                ? l10n.docAddIntro
                : l10n.reqPurposeConsultationDocumentOptional,
            tone: QCardTone.tinted,
          ),
        if (onAddDocument != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          QButton.secondary(
            key: const Key('request-document-add-action'),
            label: draft.documentTitle == null
                ? l10n.docAddTitle
                // Not "Retake" (CON-DEV-16): the attached document may be a file picked
                // from storage, and a camera word is wrong for it.
                : l10n.reqDocumentReplace,
            onPressed: onAddDocument,
            analyticsAction: 'request_document_add',
          ),
        ],
        if (draft.documentId != null &&
            onDocumentTypeChosen != null) ...<Widget>[
          const SizedBox(height: AppSpacing.lg),
          Text(l10n.reqInstrumentTitle, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xxs),
          Text(l10n.reqInstrumentIntro, style: theme.textTheme.bodyMedium),
          const SizedBox(height: AppSpacing.sm),
          for (final (int index, String type) in instrumentTypes.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: QOptionTile(
                key: Key('request-instrument-option-$index'),
                title: type,
                semanticLabel: type,
                compact: true,
                trailing: draft.documentType == type
                    ? const QIcon(QIcons.success)
                    : null,
                onTap: () => onDocumentTypeChosen!(type),
              ),
            ),
          QOptionTile(
            key: const Key('request-instrument-option-other'),
            title: l10n.reqInstrumentOther,
            semanticLabel: l10n.reqInstrumentOther,
            compact: true,
            onTap: () => _askForInstrument(context),
          ),
        ],
      ],
    );
  }
}

class _InstrumentDialog extends StatefulWidget {
  const _InstrumentDialog({required this.initialValue});

  final String initialValue;

  @override
  State<_InstrumentDialog> createState() => _InstrumentDialogState();
}

class _InstrumentDialogState extends State<_InstrumentDialog> {
  late final TextEditingController _controller = TextEditingController(
    text: widget.initialValue,
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return AlertDialog(
      title: Text(l10n.reqInstrumentPrompt),
      content: TextField(
        controller: _controller,
        autofocus: true,
        textCapitalization: TextCapitalization.sentences,
        onSubmitted: (String value) => Navigator.of(context).pop(value),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(l10n.commonCancel),
        ),
        TextButton(
          onPressed: () => Navigator.of(context).pop(_controller.text),
          child: Text(l10n.commonContinue),
        ),
      ],
    );
  }
}
