import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart' show enpError;
import 'package:mobile/features/enp/presentation/templates/template_controller.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';
import 'package:mobile/features/enp/presentation/templates/templates_dialogs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

enum _UseAction { save, saveChanges, upload }

/// Saves the form to Saved documents under [title] (web `createSavedDocument`), reporting
/// the outcome in a snack bar. Returns true when saved.
Future<bool> saveTemplateAs(
  BuildContext context,
  WidgetRef ref,
  TemplateFillController c,
  TemplateInfo info,
  String title,
) async {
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
        const SnackBar(content: Text(TemplatesStrings.savedToast)),
      );
    return true;
  } catch (e) {
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text('${TemplatesStrings.saveFailed} ${enpError(e)}'),
        ),
      );
    return false;
  }
}

/// The Save and use sheet (spec §4.6 C, mockup 08b): an action list in grey, on the sheet.
Future<void> showTemplateSaveUseSheet(
  BuildContext context,
  WidgetRef ref,
  TemplateFillController c,
  TemplateInfo info,
) async {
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
        heading: TemplatesStrings.nameDialogTitle,
        body: TemplatesStrings.nameDialogBody,
        confirmLabel: TemplatesStrings.saveButton,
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
            const SnackBar(content: Text(TemplatesStrings.changesSavedToast)),
          );
      } catch (e) {
        messenger
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(
              content: Text('${TemplatesStrings.saveFailed} ${enpError(e)}'),
            ),
          );
      }
    case _UseAction.upload:
      final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(content: Text(TemplatesStrings.useInUploadNote)),
        );
      await context.push<void>(AppRoutes.enpUploadForClient);
  }
}

class _SaveUseSheet extends ConsumerWidget {
  const _SaveUseSheet({required this.controller});
  final TemplateFillController controller;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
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
        ? TemplatesStrings.saveToSavedEnpOnly
        : (full ? TemplatesStrings.saveToSavedFull(savedDocumentLimit) : null);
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
                TemplatesStrings.saveAndUse,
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
                    title: TemplatesStrings.menuSaveChanges,
                    subtitle: controller.savedDocumentTitle ?? '',
                    onTap: () =>
                        Navigator.of(context).pop(_UseAction.saveChanges),
                  ),
                _ActionRow(
                  key: const Key('tpl-use-save'),
                  icon: Icons.bookmark_add_outlined,
                  title: TemplatesStrings.saveToSaved,
                  subtitle: saveBlock ?? TemplatesStrings.saveToSavedSub,
                  onTap: loading || saveBlock != null
                      ? null
                      : () => Navigator.of(context).pop(_UseAction.save),
                ),
                const _ActionRow(
                  key: Key('tpl-use-pdf'),
                  icon: Icons.picture_as_pdf_outlined,
                  title: TemplatesStrings.exportPdf,
                  subtitle: TemplatesStrings.exportPdfSub,
                  onTap: null,
                ),
                const _ActionRow(
                  key: Key('tpl-use-docx'),
                  icon: Icons.description_outlined,
                  title: TemplatesStrings.exportDocx,
                  subtitle: TemplatesStrings.exportDocxSub,
                  onTap: null,
                ),
                _ActionRow(
                  key: const Key('tpl-use-upload'),
                  icon: Icons.upload_file_outlined,
                  title: TemplatesStrings.useInUpload,
                  subtitle: TemplatesStrings.useInUploadSub,
                  onTap: () => Navigator.of(context).pop(_UseAction.upload),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              TemplatesStrings.exportUnavailable,
              key: const Key('tpl-export-note'),
              style: theme.textTheme.bodySmall?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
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
