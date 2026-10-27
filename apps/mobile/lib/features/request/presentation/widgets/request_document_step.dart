import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/legal_field.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestDocumentStep extends StatelessWidget {
  const RequestDocumentStep({
    super.key,
    required this.draft,
    required this.onAdvance,
    this.onAddDocument,
    this.onDraftChanged,
    this.instrumentTypes = const <String>[],
    this.onDocumentTypeChosen,
  });

  final RequestDraft draft;
  final VoidCallback onAdvance;
  final VoidCallback? onAddDocument;

  /// Records a rename, a move or a removal (MUL-3). Null leaves the list read-only.
  final ValueChanged<RequestDraft>? onDraftChanged;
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

  /// Offers what can be done to one document, and records the choice (MUL-3).
  Future<void> _change(BuildContext context, int index) async {
    final ValueChanged<RequestDraft>? record = onDraftChanged;
    final RequestDocument document = draft.documents[index];
    final _DocumentAction? action = await showModalBottomSheet<_DocumentAction>(
      context: context,
      isScrollControlled: true,
      builder: (BuildContext _) => _DocumentActionsSheet(
        title: document.title,
        canMoveUp: index > 0,
        canMoveDown: index < draft.documents.length - 1,
      ),
    );
    if (action == null || record == null || !context.mounted) return;
    switch (action) {
      case _DocumentAction.rename:
        final String? named = await showDialog<String>(
          context: context,
          builder: (_) => _NameDialog(
            title: context.l10n.reqDocumentRenamePrompt,
            initialValue: document.title,
          ),
        );
        if (named != null) record(draft.withDocumentRenamed(index, named));
      case _DocumentAction.moveUp:
        record(draft.withDocumentMoved(index, -1));
      case _DocumentAction.moveDown:
        record(draft.withDocumentMoved(index, 1));
      case _DocumentAction.remove:
        record(draft.withoutDocumentAt(index));
        // The card is simply gone, which a screen reader does not notice on its own.
        if (context.mounted) {
          QSemantics.announce(
            context,
            context.l10n.reqDocumentRemoved(document.title),
          );
        }
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final bool complete = draft.isComplete(RequestStep.document);
    // A consultation's step 4 also asks for the fields of law (Miguel, 10/14: here rather
    // than a step of its own), first, as the web form does, then the optional document.
    final bool asksFields =
        draft.effectivePurpose == AppointmentPurpose.consultation &&
        onDraftChanged != null;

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
              : draft.documents.isEmpty
              ? l10n.reqDocumentNeeded
              : draft.documents.any((RequestDocument d) => !d.hasPurpose)
              ? l10n.reqDocumentPurposeNeeded
              : l10n.reqInstrumentNeeded,
          analyticsAction: 'request_document_chosen',
        ),
      ),
      children: <Widget>[
        if (asksFields) ...<Widget>[
          Text(l10n.reqStepDetails, style: theme.textTheme.headlineMedium),
          const SizedBox(height: AppSpacing.md),
          _LegalFieldsSection(
            key: const Key('request-legal-fields'),
            draft: draft,
            onChanged: onDraftChanged!,
          ),
          const SizedBox(height: AppSpacing.lg),
        ],
        Text(
          draft.documents.isEmpty ? l10n.docAddTitle : l10n.reqDocumentsTitle,
          style: asksFields
              ? theme.textTheme.titleMedium
              : theme.textTheme.headlineMedium,
        ),
        SizedBox(height: asksFields ? AppSpacing.xs : AppSpacing.md),
        // FLOW-2: said before the file is picked, as web's upload step does. The server
        // refuses a pre-signed jurat, so a signed one would come back at quote time.
        if (draft.effectivePurpose.requiresDocument) ...<Widget>[
          Text(
            l10n.reqDocumentJuratUnsigned,
            key: const Key('request-document-jurat-notice'),
            style: theme.textTheme.bodySmall,
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        // **Every document, in the order they will be sent** (MUL-3). One card each: the
        // name the notary will see, what it was stored as, and the way to change it.
        for (final (int index, RequestDocument document)
            in draft.documents.indexed) ...<Widget>[
          if (index > 0) const SizedBox(height: AppSpacing.sm),
          _DocumentCard(
            key: Key('request-document-$index'),
            index: index,
            document: document,
            onChange: onDraftChanged == null
                ? null
                : () => _change(context, index),
          ),
          // FLOW-5: why it is notarized, for the register; outside the card, whose
          // semantics are merged into one stop.
          if (draft.effectivePurpose.requiresDocument &&
              onDraftChanged != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            _PurposeField(
              key: ValueKey<String>(
                'request-document-purpose-${document.fileObjectIds.join(',')}',
              ),
              index: index,
              initial: document.purpose,
              onChanged: (String next) {
                final List<RequestDocument> documents = <RequestDocument>[
                  ...draft.documents,
                ];
                documents[index] = documents[index].withPurpose(next);
                onDraftChanged!(draft.copyWith(documents: documents));
              },
            ),
          ],
        ],
        if (draft.documents.isEmpty)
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
            // Not "Choose a different document" any more (MUL-3): adding appends, and
            // replacing one is Remove followed by Add.
            label: draft.documents.isEmpty
                ? l10n.docAddTitle
                : l10n.reqDocumentAddAnother,
            icon: Icons.add,
            onPressed: draft.canAttachMore ? onAddDocument : null,
            disabledReason: draft.canAttachMore
                ? null
                : l10n.reqDocumentLimitReached(RequestDraft.maxFiles),
            analyticsAction: 'request_document_add',
          ),
        ],
        if (draft.documents.isNotEmpty &&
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

/// The fields of law, ten boxes and two optional free-text rows (Sean `1d7d150fb`).
///
/// Stateful only for the two text controllers; every change goes straight to the draft,
/// which is what is saved and sent.
class _LegalFieldsSection extends StatefulWidget {
  const _LegalFieldsSection({
    super.key,
    required this.draft,
    required this.onChanged,
  });

  final RequestDraft draft;
  final ValueChanged<RequestDraft> onChanged;

  @override
  State<_LegalFieldsSection> createState() => _LegalFieldsSectionState();
}

class _LegalFieldsSectionState extends State<_LegalFieldsSection> {
  late final TextEditingController _practice = TextEditingController(
    text: widget.draft.legalOtherPractice ?? '',
  );
  late final TextEditingController _expertise = TextEditingController(
    text: widget.draft.legalOtherExpertise ?? '',
  );

  @override
  void dispose() {
    _practice.dispose();
    _expertise.dispose();
    super.dispose();
  }

  void _toggle(LegalField field, bool on) {
    final List<LegalField> next = <LegalField>[
      for (final LegalField f in LegalField.values)
        if (f == field ? on : widget.draft.legalFields.contains(f)) f,
    ];
    widget.onChanged(widget.draft.copyWith(legalFields: next));
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: QWordSafeText(
            l10n.reqLegalFieldsTitle,
            style: theme.textTheme.titleMedium,
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        QWordSafeText(
          l10n.reqLegalFieldsIntro,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Material(
          type: MaterialType.transparency,
          child: Column(
            children: <Widget>[
              for (final LegalField field in LegalField.values)
                CheckboxListTile(
                  key: Key('request-legal-field-${field.name}'),
                  value: widget.draft.legalFields.contains(field),
                  onChanged: (bool? on) => _toggle(field, on ?? false),
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  title: QWordSafeText(
                    field.labelOf(l10n),
                    style: theme.textTheme.bodyLarge,
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        QTextField(
          key: const Key('request-legal-other-practice'),
          label: l10n.reqLegalFieldOtherPractice,
          controller: _practice,
          textInputAction: TextInputAction.next,
          textCapitalization: TextCapitalization.sentences,
          inputFormatters: <TextInputFormatter>[
            LengthLimitingTextInputFormatter(LegalField.maxLength),
          ],
          onChanged: (String value) => widget.onChanged(
            widget.draft.copyWith(legalOtherPractice: value),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        QTextField(
          key: const Key('request-legal-other-expertise'),
          label: l10n.reqLegalFieldOtherExpertise,
          controller: _expertise,
          textInputAction: TextInputAction.done,
          textCapitalization: TextCapitalization.sentences,
          inputFormatters: <TextInputFormatter>[
            LengthLimitingTextInputFormatter(LegalField.maxLength),
          ],
          onChanged: (String value) => widget.onChanged(
            widget.draft.copyWith(legalOtherExpertise: value),
          ),
        ),
      ],
    );
  }
}

enum _DocumentAction { rename, moveUp, moveDown, remove }

/// One attached document: its name, what it was stored as, and Change.
class _DocumentCard extends StatelessWidget {
  const _DocumentCard({
    super.key,
    required this.index,
    required this.document,
    required this.onChange,
  });

  final int index;
  final RequestDocument document;
  final VoidCallback? onChange;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final String name = document.title.trim().isEmpty
        ? l10n.vidDocsUnnamed(index + 1)
        : document.title;
    // One stop for a screen reader: the name, the type and the action read together, so
    // "Change" is never heard without the document it changes.
    return MergeSemantics(
      child: QCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(name, style: theme.textTheme.titleMedium),
            if (DocumentType.fromMime(document.mimeType)
                case final DocumentType type) ...<Widget>[
              const SizedBox(height: AppSpacing.xxs),
              Text(
                type.labelOf(l10n),
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
            if (onChange != null) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              QButton.tertiary(
                key: Key('request-document-change-$index'),
                label: l10n.reqDocumentChange,
                icon: Icons.edit_outlined,
                onPressed: onChange,
                analyticsAction: 'request_document_change',
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// What can be done to one attached document.
class _DocumentActionsSheet extends StatelessWidget {
  const _DocumentActionsSheet({
    required this.title,
    required this.canMoveUp,
    required this.canMoveDown,
  });

  final String title;
  final bool canMoveUp;
  final bool canMoveDown;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    void choose(_DocumentAction action) => Navigator.of(context).pop(action);
    return SafeArea(
      child: SingleChildScrollView(
        padding: AppLayout.pagePadding,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(title, style: Theme.of(context).textTheme.titleLarge),
            ),
            const SizedBox(height: AppSpacing.md),
            QButton.secondary(
              key: const Key('request-document-rename'),
              label: l10n.reqDocumentRename,
              icon: Icons.drive_file_rename_outline,
              fullWidth: true,
              onPressed: () => choose(_DocumentAction.rename),
              analyticsAction: 'request_document_rename',
            ),
            // Only the moves that go somewhere: a control that does nothing is the promise
            // WN-089 forbids.
            if (canMoveUp) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              QButton.secondary(
                key: const Key('request-document-move-up'),
                label: l10n.reqDocumentMoveUp,
                icon: Icons.arrow_upward,
                fullWidth: true,
                onPressed: () => choose(_DocumentAction.moveUp),
                analyticsAction: 'request_document_move',
              ),
            ],
            if (canMoveDown) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              QButton.secondary(
                key: const Key('request-document-move-down'),
                label: l10n.reqDocumentMoveDown,
                icon: Icons.arrow_downward,
                fullWidth: true,
                onPressed: () => choose(_DocumentAction.moveDown),
                analyticsAction: 'request_document_move',
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            QButton.destructive(
              key: const Key('request-document-remove'),
              label: l10n.reqDocumentRemove,
              onPressed: () => choose(_DocumentAction.remove),
              analyticsAction: 'request_document_remove',
            ),
          ],
        ),
      ),
    );
  }
}

/// A one-field dialog for a document's name.
class _NameDialog extends StatefulWidget {
  const _NameDialog({required this.title, required this.initialValue});

  final String title;
  final String initialValue;

  @override
  State<_NameDialog> createState() => _NameDialogState();
}

class _NameDialogState extends State<_NameDialog> {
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
      title: Text(widget.title),
      content: TextField(
        key: const Key('request-document-name-field'),
        controller: _controller,
        autofocus: true,
        textCapitalization: TextCapitalization.words,
        onSubmitted: (String value) => Navigator.of(context).pop(value),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(l10n.commonCancel),
        ),
        TextButton(
          key: const Key('request-document-name-save'),
          onPressed: () => Navigator.of(context).pop(_controller.text),
          child: Text(l10n.reqDocumentRenameSave),
        ),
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

/// One document's purpose of notarization (FLOW-5), as web asks it.
class _PurposeField extends StatefulWidget {
  const _PurposeField({
    super.key,
    required this.index,
    required this.initial,
    required this.onChanged,
  });

  final int index;
  final String initial;
  final ValueChanged<String> onChanged;

  @override
  State<_PurposeField> createState() => _PurposeFieldState();
}

class _PurposeFieldState extends State<_PurposeField> {
  late final TextEditingController _text = TextEditingController(
    text: widget.initial,
  );

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return QTextField(
      key: Key('request-document-purpose-${widget.index}'),
      label: l10n.reqDocumentPurposeLabel,
      controller: _text,
      hintText: l10n.reqDocumentPurposeHint,
      helperText: l10n.reqDocumentPurposeHelper,
      textCapitalization: TextCapitalization.sentences,
      inputFormatters: <TextInputFormatter>[
        LengthLimitingTextInputFormatter(255),
      ],
      onChanged: widget.onChanged,
    );
  }
}
