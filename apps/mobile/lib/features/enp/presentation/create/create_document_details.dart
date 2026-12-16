import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/create/create_strings.dart';
import 'package:mobile/features/enp/presentation/create/upload_document_draft.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Step 2 of Upload for client (web `OnBehalfUploadDocumentDetailsStep`): one white form
/// section per attached document with its type, notarial act, purpose and signers.
///
/// [errors] is keyed by file id, then by field (`type`, `typeOther`, `act`, `purpose`,
/// `signers`). Edits mutate the drafts in place and call [onChanged] so the parent
/// rebuilds.
class CreateDocumentDetails extends StatelessWidget {
  const CreateDocumentDetails({
    super.key,
    required this.drafts,
    required this.errors,
    required this.onChanged,
  });

  final List<UploadDocumentDraft> drafts;
  final Map<String, Map<String, String>> errors;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: <Widget>[
      for (final (int i, UploadDocumentDraft d) in drafts.indexed) ...<Widget>[
        if (i > 0) ...<Widget>[
          const SizedBox(height: AppSpacing.lg),
          Divider(
            height: 1,
            color: Theme.of(context).colorScheme.outlineVariant,
          ),
          const SizedBox(height: AppSpacing.lg),
        ],
        _DocumentSection(
          key: Key('enp-doc-${d.file.fileObjectId}'),
          index: i + 1,
          total: drafts.length,
          draft: d,
          errors: errors[d.file.fileObjectId] ?? const <String, String>{},
          onChanged: onChanged,
        ),
      ],
    ],
  );
}

class _DocumentSection extends StatelessWidget {
  const _DocumentSection({
    super.key,
    required this.index,
    required this.total,
    required this.draft,
    required this.errors,
    required this.onChanged,
  });

  final int index;
  final int total;
  final UploadDocumentDraft draft;
  final Map<String, String> errors;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final String id = draft.file.fileObjectId;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Semantics(
          header: true,
          child: Row(
            children: <Widget>[
              const Icon(
                Icons.description_outlined,
                color: AppPalette.royalBlue,
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  total > 1
                      ? '$index/$total  ${draft.file.displayName}'
                      : draft.file.displayName,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        QFormField(
          label: UploadForClientStrings.docTypeLabel(l10n),
          required: true,
          error: errors['type'],
          child: DropdownButtonFormField<String>(
            key: Key('enp-doc-type-$id'),
            initialValue: draft.phType,
            isExpanded: true,
            decoration: QFormField.decoration(
              context,
              hint: UploadForClientStrings.docTypeLabel(l10n),
              hasError: errors.containsKey('type'),
            ),
            items: <DropdownMenuItem<String>>[
              for (final ({String value, String label}) t in phDocumentTypes)
                DropdownMenuItem<String>(
                  value: t.value,
                  child: Text(
                    phDocumentTypeUiLabel(l10n, t.value),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
            onChanged: (String? v) {
              draft.phType = v;
              onChanged();
            },
          ),
        ),
        if (draft.phType == 'other') ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          QFormField(
            label: UploadForClientStrings.docTypeOtherLabel(l10n),
            required: true,
            error: errors['typeOther'],
            child: TextFormField(
              key: Key('enp-doc-type-other-$id'),
              initialValue: draft.typeOther,
              maxLength: 120,
              decoration: QFormField.decoration(
                context,
                hasError: errors.containsKey('typeOther'),
              ).copyWith(counterText: ''),
              onChanged: (String v) {
                draft.typeOther = v;
                onChanged();
              },
            ),
          ),
        ],
        const SizedBox(height: AppSpacing.md),
        QFormField(
          label: UploadForClientStrings.actLabel(l10n),
          required: true,
          error: errors['act'],
          child: DropdownButtonFormField<String>(
            key: Key('enp-doc-act-$id'),
            initialValue: draft.act,
            isExpanded: true,
            decoration: QFormField.decoration(
              context,
              hint: UploadForClientStrings.actLabel(l10n),
              hasError: errors.containsKey('act'),
            ),
            items: <DropdownMenuItem<String>>[
              for (final ({String value, String label}) a in uploadNotarialActs)
                DropdownMenuItem<String>(
                  value: a.value,
                  child: Text(uploadNotarialActUiLabel(l10n, a.value)),
                ),
            ],
            onChanged: (String? v) {
              draft.act = v;
              onChanged();
            },
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        QFormField(
          label: UploadForClientStrings.purposeLabel(l10n),
          required: true,
          error: errors['purpose'],
          child: TextFormField(
            key: Key('enp-doc-purpose-$id'),
            initialValue: draft.purpose,
            minLines: 2,
            maxLines: 4,
            maxLength: 500,
            decoration: QFormField.decoration(
              context,
              hint: UploadForClientStrings.purposeHint(l10n),
              hasError: errors.containsKey('purpose'),
            ).copyWith(counterText: ''),
            onChanged: (String v) {
              draft.purpose = v;
              onChanged();
            },
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        SwitchListTile(
          key: Key('enp-doc-client-signs-$id'),
          contentPadding: EdgeInsets.zero,
          title: Text(UploadForClientStrings.clientSignsLabel(l10n)),
          subtitle: draft.clientSigns
              ? null
              : Text(UploadForClientStrings.clientNotSigner(l10n)),
          value: draft.clientSigns,
          onChanged: (bool v) {
            draft.clientSigns = v;
            onChanged();
          },
        ),
        const SizedBox(height: AppSpacing.xs),
        QFormField(
          label: UploadForClientStrings.signerCountLabel(l10n),
          required: true,
          helper: UploadForClientStrings.signerCountHelper(l10n),
          error: errors['signers'],
          child: _Stepper(
            id: id,
            value: draft.signerCount,
            onChanged: (int v) {
              draft.signerCount = v;
              onChanged();
            },
          ),
        ),
      ],
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({
    required this.id,
    required this.value,
    required this.onChanged,
  });

  final String id;
  final int value;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Row(
      children: <Widget>[
        IconButton.outlined(
          key: Key('enp-doc-signers-minus-$id'),
          tooltip: l10n.enpUpFewerSigners,
          onPressed: value > 1 ? () => onChanged(value - 1) : null,
          icon: const Icon(Icons.remove),
        ),
        SizedBox(
          width: 56,
          child: Text(
            '$value',
            key: Key('enp-doc-signers-$id'),
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleMedium,
          ),
        ),
        IconButton.outlined(
          key: Key('enp-doc-signers-plus-$id'),
          tooltip: l10n.enpUpMoreSigners,
          onPressed: value < uploadSignerCountMax
              ? () => onChanged(value + 1)
              : null,
          icon: const Icon(Icons.add),
        ),
      ],
    );
  }
}
