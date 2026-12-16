import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart' show enpError;
import 'package:mobile/features/enp/presentation/create/enp_upload_for_client_screen.dart';
import 'package:mobile/features/enp/presentation/templates/template_controller.dart';
import 'package:mobile/features/enp/presentation/templates/template_export.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';
import 'package:mobile/features/enp/presentation/templates/templates_dialogs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

enum _UseAction { save, saveChanges, upload, exportPdf, exportDocx }

/// Saves the form to Saved documents under [title] (web `createSavedDocument`), reporting
/// the outcome in a snack bar. Returns true when saved.
Future<bool> saveTemplateAs(
  BuildContext context,
  WidgetRef ref,
  TemplateFillController c,
  TemplateInfo info,
  String title,
) async {
  final l10n = context.l10n;
  final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
  try {
    final SavedDocument doc = await ref
        .read(templatesClientProvider)
        .createSaved(
          templateId: info.id,
          title: title,
          data: Map<String, dynamic>.from(c.values),
        );
    c.markServerSaved(id: doc.id, title: doc.title);
    ref.invalidate(savedDocumentsProvider);
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(content: Text(TemplatesStrings.savedToast(l10n))),
      );
    return true;
  } catch (e) {
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text('${TemplatesStrings.saveFailed(l10n)} ${enpError(e)}'),
        ),
      );
    return false;
  }
}

Future<void> _export(
  BuildContext context,
  TemplateFillController c,
  TemplateInfo info,
  TemplateExportFormat format,
) async {
  final l10n = context.l10n;
  final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
  try {
    final List<DocBlock> blocks = c.spec.document(c.values);
    final String title = c.savedDocumentTitle ?? info.title;
    final TemplateExportResult exported = await exportTemplateDocument(
      blocks: blocks,
      title: title,
      format: format,
    );
    await shareExportedFile(
      bytes: exported.bytes,
      fileName: exported.fileName,
    );
    if (!context.mounted) return;
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(
            format == TemplateExportFormat.pdf
                ? TemplatesStrings.exportPdfDone(l10n)
                : TemplatesStrings.exportDocxDone(l10n),
          ),
        ),
      );
  } catch (e) {
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text('${TemplatesStrings.exportFailed(l10n)} ${enpError(e)}'),
        ),
      );
  }
}

Future<void> _useInUpload(
  BuildContext context,
  TemplateFillController c,
  TemplateInfo info,
) async {
  final l10n = context.l10n;
  final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
  try {
    final List<DocBlock> blocks = c.spec.document(c.values);
    final String title = c.savedDocumentTitle ?? info.title;
    final ({String name, String path}) file = await writeFilledPdfTemp(
      blocks: blocks,
      title: title,
    );
    if (!context.mounted) return;
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (BuildContext _) => EnpUploadForClientScreen(
          initialFiles: <InitialUploadFile>[
            InitialUploadFile(name: file.name, path: file.path),
          ],
        ),
      ),
    );
  } catch (e) {
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text('${TemplatesStrings.useInUploadFailed(l10n)} ${enpError(e)}'),
        ),
      );
  }
}

/// The Save and use sheet (spec §4.6 C, mockup 08b): an action list in grey, on the sheet.
Future<void> showTemplateSaveUseSheet(
  BuildContext context,
  WidgetRef ref,
  TemplateFillController c,
  TemplateInfo info,
) async {
  final l10n = context.l10n;
  final _UseAction? action = await showModalBottomSheet<_UseAction>(
    context: context,
    useRootNavigator: true,
    useSafeArea: true,
    isScrollControlled: true,
    showDragHandle: true,
    backgroundColor: Theme.of(context).colorScheme.surface,
    builder: (BuildContext sheet) => _SaveUseSheet(controller: c),
  );
  if (action == null || !context.mounted) return;
  switch (action) {
    case _UseAction.save:
      final String? title = await showTitleDialog(
        context,
        heading: TemplatesStrings.nameDialogTitle(l10n),
        body: TemplatesStrings.nameDialogBody(l10n),
        confirmLabel: TemplatesStrings.saveButton(l10n),
        initial: c.savedDocumentTitle ?? info.title,
      );
      if (title == null || !context.mounted) return;
      await saveTemplateAs(context, ref, c, info, title);
    case _UseAction.saveChanges:
      final String? id = c.savedDocumentId;
      if (id == null) return;
      final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
      try {
        await ref
            .read(templatesClientProvider)
            .updateSaved(id, data: Map<String, dynamic>.from(c.values));
        c.markServerSaved();
        ref.invalidate(savedDocumentsProvider);
        messenger
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(content: Text(TemplatesStrings.changesSavedToast(l10n))),
          );
      } catch (e) {
        messenger
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(
              content: Text('${TemplatesStrings.saveFailed(l10n)} ${enpError(e)}'),
            ),
          );
      }
    case _UseAction.exportPdf:
      await _export(context, c, info, TemplateExportFormat.pdf);
    case _UseAction.exportDocx:
      await _export(context, c, info, TemplateExportFormat.docx);
    case _UseAction.upload:
      await _useInUpload(context, c, info);
  }
}

class _SaveUseSheet extends ConsumerWidget {
  const _SaveUseSheet({required this.controller});
  final TemplateFillController controller;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final AsyncValue<List<SavedDocument>> saved = ref.watch(
      savedDocumentsProvider,
    );
    final bool isSavedDoc = controller.savedDocumentId != null;
    final int used = saved.value?.length ?? 0;
    final bool full = !isSavedDoc && used >= savedDocumentLimit;
    final bool forbidden = saved.hasError && _isForbidden(saved.error);
    final bool loading = saved.isLoading && !saved.hasValue && !isSavedDoc;
    final String? saveBlock = forbidden
        ? TemplatesStrings.saveToSavedEnpOnly(l10n)
        : (full ? TemplatesStrings.saveToSavedFull(l10n, savedDocumentLimit) : null);
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.md,
          0,
          AppSpacing.md,
          AppSpacing.md,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                TemplatesStrings.saveAndUse(l10n),
                style: theme.textTheme.titleLarge?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            QSoftGroup(
              children: <Widget>[
                if (isSavedDoc)
                  _ActionRow(
                    key: const Key('tpl-use-save-changes'),
                    icon: Icons.save_outlined,
                    title: TemplatesStrings.menuSaveChanges(l10n),
                    subtitle: controller.savedDocumentTitle ?? '',
                    onTap: () =>
                        Navigator.of(context).pop(_UseAction.saveChanges),
                  ),
                _ActionRow(
                  key: const Key('tpl-use-save'),
                  icon: Icons.bookmark_add_outlined,
                  title: TemplatesStrings.saveToSaved(l10n),
                  subtitle: saveBlock ?? TemplatesStrings.saveToSavedSub(l10n),
                  onTap: loading || saveBlock != null
                      ? null
                      : () => Navigator.of(context).pop(_UseAction.save),
                ),
                _ActionRow(
                  key: const Key('tpl-use-pdf'),
                  icon: Icons.picture_as_pdf_outlined,
                  title: TemplatesStrings.exportPdf(l10n),
                  subtitle: TemplatesStrings.exportPdfSub(l10n),
                  onTap: () => Navigator.of(context).pop(_UseAction.exportPdf),
                ),
                _ActionRow(
                  key: const Key('tpl-use-docx'),
                  icon: Icons.description_outlined,
                  title: TemplatesStrings.exportDocx(l10n),
                  subtitle: TemplatesStrings.exportDocxSub(l10n),
                  onTap: () => Navigator.of(context).pop(_UseAction.exportDocx),
                ),
                _ActionRow(
                  key: const Key('tpl-use-upload'),
                  icon: Icons.upload_file_outlined,
                  title: TemplatesStrings.useInUpload(l10n),
                  subtitle: TemplatesStrings.useInUploadSub(l10n),
                  onTap: () => Navigator.of(context).pop(_UseAction.upload),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  static bool _isForbidden(Object? e) => '$e'.contains('403');
}

class _ActionRow extends StatelessWidget {
  const _ActionRow({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool enabled = onTap != null;
    return Semantics(
      button: true,
      enabled: enabled,
      label: '$title. $subtitle',
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 64),
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md,
              vertical: AppSpacing.sm,
            ),
            child: Row(
              children: <Widget>[
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(
                    icon,
                    color: enabled
                        ? AppPalette.royalBlue
                        : AppSemanticColors.disabledForeground,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        title,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: enabled
                              ? AppPalette.navy
                              : AppSemanticColors.disabledForeground,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        subtitle,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                if (enabled)
                  const Icon(Icons.chevron_right, color: AppPalette.royalBlue),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
