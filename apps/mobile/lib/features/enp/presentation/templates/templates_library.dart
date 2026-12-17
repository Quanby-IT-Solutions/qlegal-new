import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/q_error_view.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart' show enpError;
import 'package:mobile/features/enp/presentation/templates/template_detail_screen.dart';
import 'package:mobile/features/enp/presentation/templates/template_specs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_catalog.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';
import 'package:mobile/features/enp/presentation/templates/templates_dialogs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// A picked Word file: its name and bytes.
typedef PickedDocx = ({String name, Uint8List bytes});

/// Opens the system file picker for a .docx. Replaceable so tests need no platform channel.
final Provider<Future<PickedDocx?> Function()> docxPickerProvider =
    Provider<Future<PickedDocx?> Function()>(
      (Ref ref) => () async {
        final PlatformFile? f = await FilePicker.pickFile(
          type: FileType.custom,
          allowedExtensions: const <String>['docx', 'doc'],
        );
        final String? path = f?.path;
        if (f == null || path == null) return null;
        return (name: f.name, bytes: await File(path).readAsBytes());
      },
    );

String _updated(AppL10n l10n, DateTime? d) => d == null
    ? ''
    : '${TemplatesStrings.updatedPrefix(l10n)} ${DateFormat.yMMMd().format(d.toLocal())}';

/// "My templates" tab (spec §4.6 A): the ENP's uploaded Word documents.
class MyTemplatesTab extends ConsumerWidget {
  const MyTemplatesTab({super.key, required this.offline});
  final bool offline;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final AsyncValue<List<PersonalTemplate>> async = ref.watch(
      personalTemplatesProvider,
    );
    return async.when(
      loading: () => const Padding(
        padding: EdgeInsets.all(AppSpacing.md),
        child: QSkeletonRows(count: 3),
      ),
      error: (Object e, StackTrace s) => _ListError(
        error: e,
        onRetry: () => ref.invalidate(personalTemplatesProvider),
        forbiddenMessage: TemplatesStrings.savedByEnpOnly(l10n),
      ),
      data: (List<PersonalTemplate> rows) => QRefreshable(
        onRefresh: () => ref.refresh(personalTemplatesProvider.future),
        child: ListView(
          key: const Key('tpl-mine-list'),
          physics: const AlwaysScrollableScrollPhysics(),
          scrollCacheExtent: QRefreshable.unboundedCacheExtent,
          padding: const EdgeInsets.all(AppSpacing.md),
          children: <Widget>[
            _CountRow(
              used: rows.length,
              max: personalTemplateLimit,
              trailing: TextButton.icon(
                key: const Key('tpl-blank'),
                onPressed: offline || rows.length >= personalTemplateLimit
                    ? null
                    : () => unawaited(_blank(context, ref)),
                icon: const Icon(Icons.note_add_outlined),
                label: Text(TemplatesStrings.blankDoc(l10n)),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            if (rows.isEmpty)
              _EmptyState(
                icon: Icons.upload_file_outlined,
                message: TemplatesStrings.mineEmpty(l10n),
                actions: <Widget>[
                  FilledButton.icon(
                    key: const Key('tpl-empty-upload'),
                    onPressed: offline
                        ? null
                        : () =>
                              unawaited(showUploadTemplateSheet(context, ref)),
                    icon: const Icon(Icons.upload_file_outlined),
                    label: Text(TemplatesStrings.uploadWordDoc(l10n)),
                  ),
                  OutlinedButton(
                    key: const Key('tpl-empty-blank'),
                    onPressed: offline
                        ? null
                        : () => unawaited(_blank(context, ref)),
                    child: Text(TemplatesStrings.blankDoc(l10n)),
                  ),
                ],
              )
            else
              QSoftGroup(
                children: <Widget>[
                  for (final PersonalTemplate p in rows)
                    _LibraryRow(
                      key: Key('tpl-mine-${p.id}'),
                      icon: Icons.article_outlined,
                      title: p.title,
                      detail: p.description,
                      stamp: _updated(l10n, p.updatedAt),
                      onTap: () => unawaited(_open(context, p)),
                      onRename: () => unawaited(_rename(context, ref, p)),
                      onDelete: () => unawaited(_delete(context, ref, p)),
                      menuKey: Key('tpl-mine-menu-${p.id}'),
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _open(BuildContext context, PersonalTemplate p) =>
      Navigator.of(context).push<void>(
        QPage.imperative<void>(
          builder: (BuildContext c) => PersonalTemplateViewer(template: p),
        ),
      );

  Future<void> _blank(BuildContext context, WidgetRef ref) async {
    final l10n = context.l10n;
    final String? title = await showTitleDialog(
      context,
      heading: TemplatesStrings.blankDialogTitle(l10n),
      confirmLabel: TemplatesStrings.saveButton(l10n),
    );
    if (title == null || !context.mounted) return;
    final ScaffoldMessengerState m = ScaffoldMessenger.of(context);
    try {
      final PersonalTemplate p = await ref
          .read(templatesClientProvider)
          .createBlank(title);
      ref.invalidate(personalTemplatesProvider);
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text(TemplatesStrings.createdToast(l10n))),
        );
      if (context.mounted) await _open(context, p);
    } catch (e) {
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }

  Future<void> _rename(
    BuildContext context,
    WidgetRef ref,
    PersonalTemplate p,
  ) async {
    final l10n = context.l10n;
    final String? title = await showTitleDialog(
      context,
      heading: TemplatesStrings.renameTitle(l10n),
      confirmLabel: TemplatesStrings.rename(l10n),
      initial: p.title,
    );
    if (title == null || !context.mounted) return;
    final ScaffoldMessengerState m = ScaffoldMessenger.of(context);
    try {
      await ref
          .read(templatesClientProvider)
          .updatePersonal(p.id, title: title);
      ref.invalidate(personalTemplatesProvider);
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text(TemplatesStrings.renamedToast(l10n))),
        );
    } catch (e) {
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }

  Future<void> _delete(
    BuildContext context,
    WidgetRef ref,
    PersonalTemplate p,
  ) async {
    final l10n = context.l10n;
    final bool ok = await confirmDialog(
      context,
      title: TemplatesStrings.deleteTitle(l10n, p.title),
      body: TemplatesStrings.deleteBody(l10n),
      confirmLabel: TemplatesStrings.delete(l10n),
      destructive: true,
    );
    if (!ok || !context.mounted) return;
    final ScaffoldMessengerState m = ScaffoldMessenger.of(context);
    try {
      await ref.read(templatesClientProvider).deletePersonal(p.id);
      ref.invalidate(personalTemplatesProvider);
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text(TemplatesStrings.deletedToast(l10n, p.title))),
        );
    } catch (e) {
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }
}

/// "Saved" tab (spec §4.6 A): filled-in templates saved to the server.
class SavedDocumentsTab extends ConsumerWidget {
  const SavedDocumentsTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final AsyncValue<List<SavedDocument>> async = ref.watch(
      savedDocumentsProvider,
    );
    return async.when(
      loading: () => const Padding(
        padding: EdgeInsets.all(AppSpacing.md),
        child: QSkeletonRows(count: 3),
      ),
      error: (Object e, StackTrace s) => _ListError(
        error: e,
        onRetry: () => ref.invalidate(savedDocumentsProvider),
        forbiddenMessage: TemplatesStrings.savedByEnpOnly(l10n),
      ),
      data: (List<SavedDocument> rows) => QRefreshable(
        onRefresh: () => ref.refresh(savedDocumentsProvider.future),
        child: ListView(
          key: const Key('tpl-saved-list'),
          physics: const AlwaysScrollableScrollPhysics(),
          scrollCacheExtent: QRefreshable.unboundedCacheExtent,
          padding: const EdgeInsets.all(AppSpacing.md),
          children: <Widget>[
            _CountRow(used: rows.length, max: savedDocumentLimit),
            const SizedBox(height: AppSpacing.sm),
            if (rows.isEmpty)
              _EmptyState(
                icon: Icons.bookmark_border,
                message: TemplatesStrings.savedEmpty(l10n),
              )
            else
              QSoftGroup(
                children: <Widget>[
                  for (final SavedDocument d in rows)
                    _LibraryRow(
                      key: Key('tpl-saved-${d.id}'),
                      icon: Icons.bookmark_outline,
                      title: d.title,
                      detail: templateInfo(d.templateId, l10n)?.title,
                      stamp: _updated(l10n, d.updatedAt),
                      onTap: hasNativeSpec(d.templateId)
                          ? () => unawaited(openSavedDocument(context, ref, d))
                          : null,
                      onRename: () => unawaited(_rename(context, ref, d)),
                      onDelete: () => unawaited(_delete(context, ref, d)),
                      menuKey: Key('tpl-saved-menu-${d.id}'),
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _rename(
    BuildContext context,
    WidgetRef ref,
    SavedDocument d,
  ) async {
    final l10n = context.l10n;
    final String? title = await showTitleDialog(
      context,
      heading: TemplatesStrings.renameTitle(l10n),
      confirmLabel: TemplatesStrings.rename(l10n),
      initial: d.title,
    );
    if (title == null || !context.mounted) return;
    final ScaffoldMessengerState m = ScaffoldMessenger.of(context);
    try {
      await ref.read(templatesClientProvider).updateSaved(d.id, title: title);
      ref.invalidate(savedDocumentsProvider);
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text(TemplatesStrings.renamedToast(l10n))),
        );
    } catch (e) {
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }

  Future<void> _delete(
    BuildContext context,
    WidgetRef ref,
    SavedDocument d,
  ) async {
    final l10n = context.l10n;
    final bool ok = await confirmDialog(
      context,
      title: TemplatesStrings.deleteTitle(l10n, d.title),
      body: TemplatesStrings.deleteBody(l10n),
      confirmLabel: TemplatesStrings.delete(l10n),
      destructive: true,
    );
    if (!ok || !context.mounted) return;
    final ScaffoldMessengerState m = ScaffoldMessenger.of(context);
    try {
      await ref.read(templatesClientProvider).deleteSaved(d.id);
      ref.invalidate(savedDocumentsProvider);
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text(TemplatesStrings.deletedToast(l10n, d.title))),
        );
    } catch (e) {
      m
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }
}

class _CountRow extends StatelessWidget {
  const _CountRow({required this.used, required this.max, this.trailing});
  final int used;
  final int max;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Row(
      children: <Widget>[
        Expanded(
          child: Text(
            TemplatesStrings.slotsUsed(l10n, used, max),
            key: const Key('tpl-slots'),
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
        ),
        ?trailing,
      ],
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({
    required this.icon,
    required this.message,
    this.actions = const <Widget>[],
  });
  final IconData icon;
  final String message;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: AppSpacing.xl),
    child: Column(
      children: <Widget>[
        Container(
          width: 56,
          height: 56,
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.surfaceContainer,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Icon(icon, color: AppPalette.royalBlue, size: 28),
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(
          message,
          textAlign: TextAlign.center,
          key: const Key('tpl-empty-text'),
        ),
        for (final Widget a in actions) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          a,
        ],
      ],
    ),
  );
}

class _ListError extends StatelessWidget {
  const _ListError({
    required this.error,
    required this.onRetry,
    required this.forbiddenMessage,
  });
  final Object error;
  final VoidCallback onRetry;
  final String forbiddenMessage;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    if ('$error'.contains('403')) {
      return Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: QSoftCard(
          key: const Key('tpl-forbidden'),
          child: Text(forbiddenMessage),
        ),
      );
    }
    return Center(
      child: SingleChildScrollView(
        child: QErrorView(
          key: const Key('tpl-list-error'),
          failure: FailureMapper.map(error),
          onRetry: onRetry,
          alternativeLabel: TemplatesStrings.retry(l10n),
          onAlternative: onRetry,
        ),
      ),
    );
  }
}

/// One row of My templates / Saved: white tile, title, detail, date, and a ⋯ menu.
class _LibraryRow extends StatelessWidget {
  const _LibraryRow({
    super.key,
    required this.icon,
    required this.title,
    required this.onTap,
    required this.onRename,
    required this.onDelete,
    required this.menuKey,
    this.detail,
    this.stamp,
  });
  final IconData icon;
  final String title;
  final String? detail;
  final String? stamp;
  final VoidCallback? onTap;
  final VoidCallback onRename;
  final VoidCallback onDelete;
  final Key menuKey;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return InkWell(
      onTap: onTap,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 72),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.sm,
            AppSpacing.xxs,
            AppSpacing.sm,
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
                child: Icon(icon, color: AppPalette.royalBlue),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (detail != null && detail!.isNotEmpty)
                      Text(
                        detail!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    if (stamp != null && stamp!.isNotEmpty)
                      Text(
                        stamp!,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                  ],
                ),
              ),
              PopupMenuButton<String>(
                key: menuKey,
                tooltip: TemplatesStrings.moreTooltip(l10n),
                onSelected: (String v) =>
                    v == 'rename' ? onRename() : onDelete(),
                itemBuilder: (BuildContext c) => <PopupMenuEntry<String>>[
                  PopupMenuItem<String>(
                    value: 'rename',
                    child: Text(TemplatesStrings.rename(c.l10n)),
                  ),
                  PopupMenuItem<String>(
                    value: 'delete',
                    child: Text(TemplatesStrings.delete(c.l10n)),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ── Upload ────────────────────────────────────────────────────────────────────

String? docxProblem(AppL10n l10n, String name, int size) {
  final String n = name.toLowerCase();
  if (!n.endsWith('.docx')) {
    return n.endsWith('.doc')
        ? TemplatesStrings.docOld(l10n)
        : TemplatesStrings.docxOnly(l10n);
  }
  if (size > personalUploadMaxBytes) return TemplatesStrings.tooBig(l10n);
  return null;
}

String _titleFromFileName(String name) {
  final String t = name
      .replaceAll(RegExp(r'\.docx$', caseSensitive: false), '')
      .replaceAll('_', ' ')
      .trim();
  return t.length > savedTitleMax ? t.substring(0, savedTitleMax) : t;
}

/// The Upload Word template sheet (spec §4.6 C, FORM RULE): pick a .docx, title,
/// description. Returns true when a template was created.
Future<bool?> showUploadTemplateSheet(BuildContext context, WidgetRef ref) =>
    showModalBottomSheet<bool>(
      context: context,
      useRootNavigator: true,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Colors.white,
      builder: (BuildContext c) => const _UploadSheet(),
    );

class _UploadSheet extends ConsumerStatefulWidget {
  const _UploadSheet();

  @override
  ConsumerState<_UploadSheet> createState() => _UploadSheetState();
}

class _UploadSheetState extends ConsumerState<_UploadSheet> {
  AppL10n get l10n => context.l10n;

  PickedDocx? _file;
  final TextEditingController _title = TextEditingController();
  final TextEditingController _desc = TextEditingController();
  String? _fileError;
  String? _titleError;
  String? _serverError;
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    _desc.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final PickedDocx? f = await ref.read(docxPickerProvider)();
    if (f == null || !mounted) return;
    final String? problem = docxProblem(l10n, f.name, f.bytes.length);
    setState(() {
      _serverError = null;
      if (problem != null) {
        _file = null;
        _fileError = problem;
        return;
      }
      _file = f;
      _fileError = null;
      if (_title.text.trim().isEmpty) _title.text = _titleFromFileName(f.name);
    });
  }

  Future<void> _submit() async {
    final PickedDocx? f = _file;
    if (f == null) {
      setState(() => _fileError = TemplatesStrings.chooseFirst(l10n));
      return;
    }
    if (_title.text.trim().isEmpty) {
      setState(() => _titleError = TemplatesStrings.nameRequired(l10n));
      return;
    }
    setState(() {
      _busy = true;
      _serverError = null;
    });
    try {
      await ref
          .read(templatesClientProvider)
          .createFromDocx(
            title: _title.text.trim(),
            description: _desc.text,
            fileName: f.name,
            bytes: f.bytes,
          );
      ref.invalidate(personalTemplatesProvider);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _serverError = '${TemplatesStrings.uploadFailed(l10n)} ${enpError(e)}';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final double keyboard = MediaQuery.viewInsetsOf(context).bottom;
    final double maxBody =
        MediaQuery.sizeOf(context).height * 0.9 - keyboard;
    // ENP-012 / N-10: pad the sheet for the keyboard, scroll fields, keep Upload
    // sticky above the IME (do not double-count viewInsets in QStickyFooter).
    return Padding(
      padding: EdgeInsets.only(bottom: keyboard),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: maxBody.clamp(240, 900)),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Flexible(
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
                        TemplatesStrings.uploadTitle(l10n),
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QFormField(
                      label: TemplatesStrings.fileLabel(l10n),
                      required: true,
                      error: _fileError,
                      child: OutlinedButton.icon(
                        key: const Key('tpl-pick-docx'),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size.fromHeight(
                            AppSizing.minTouchTarget,
                          ),
                        ),
                        onPressed: _busy ? null : () => unawaited(_pick()),
                        icon: const Icon(Icons.attach_file),
                        label: Text(
                          _file?.name ?? TemplatesStrings.chooseDocx(l10n),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QFormField(
                      label: TemplatesStrings.titleLabel(l10n),
                      required: true,
                      error: _titleError,
                      child: TextField(
                        key: const Key('tpl-upload-title'),
                        controller: _title,
                        maxLength: savedTitleMax,
                        textInputAction: TextInputAction.next,
                        onChanged: (_) {
                          if (_titleError != null) {
                            setState(() => _titleError = null);
                          }
                        },
                        decoration: QFormField.decoration(
                          context,
                          hasError: _titleError != null,
                        ).copyWith(counterText: ''),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QFormField(
                      label:
                          '${TemplatesStrings.descriptionLabel(l10n)} (${TemplatesStrings.optional(l10n)})',
                      child: TextField(
                        key: const Key('tpl-upload-desc'),
                        controller: _desc,
                        minLines: 3,
                        maxLines: 5,
                        maxLength: personalDescriptionMax,
                        textInputAction: TextInputAction.done,
                        onEditingComplete: () =>
                            FocusManager.instance.primaryFocus?.unfocus(),
                        decoration: QFormField.decoration(context),
                      ),
                    ),
                    if (_serverError != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.sm),
                      Row(
                        children: <Widget>[
                          const Icon(
                            Icons.error_outline,
                            size: 16,
                            color: AppSurfaces.formError,
                          ),
                          const SizedBox(width: AppSpacing.xxs),
                          Expanded(
                            child: Text(
                              _serverError!,
                              key: const Key('tpl-upload-error'),
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: AppSurfaces.formError,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ),
            // Keyboard already applied on the outer Padding — zero the footer's
            // viewInsets so Upload stays fully visible above the IME.
            MediaQuery.removeViewInsets(
              context: context,
              removeBottom: true,
              child: QStickyFooter(
                children: <Widget>[
                  FilledButton(
                    key: const Key('tpl-upload-submit'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(AppSizing.actionHeight),
                    ),
                    onPressed: _busy ? null : () => unawaited(_submit()),
                    child: Text(
                      _busy
                          ? TemplatesStrings.uploading(l10n)
                          : TemplatesStrings.uploadButton(l10n),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Viewer ────────────────────────────────────────────────────────────────────

/// HTML of a converted Word document as readable text, one paragraph per block.
String htmlToPlainText(String html) {
  String s = html
      .replaceAll(
        RegExp(
          r'<(script|style)[^>]*>.*?</\1>',
          dotAll: true,
          caseSensitive: false,
        ),
        '',
      )
      .replaceAll(RegExp(r'<br\s*/?>', caseSensitive: false), '\n')
      .replaceAll(
        RegExp(r'</(p|div|h[1-6]|li|tr)>', caseSensitive: false),
        '\n',
      )
      .replaceAll(RegExp(r'<[^>]+>'), '');
  s = s
      .replaceAll('&nbsp;', ' ')
      .replaceAll('&amp;', '&')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&#39;', "'");
  return s.replaceAll(RegExp(r'\n{3,}'), '\n\n').trim();
}

String _xmlEscapeText(String s) => s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

/// Wraps plain paragraphs as simple HTML for `PATCH .../personal/{id}` `contentHtml`.
String plainTextToHtml(String text) {
  final List<String> parts = text
      .replaceAll('\r\n', '\n')
      .split(RegExp(r'\n{2,}'))
      .map((String p) => p.trim())
      .where((String p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '<p></p>';
  return parts
      .map(
        (String p) =>
            '<p>${_xmlEscapeText(p).replaceAll('\n', '<br/>')}</p>',
      )
      .join();
}

enum _PersonalSaveState { saved, dirty, saving, error }

/// Editable personal template (web TipTap editor → same `contentHtml` PATCH).
/// Plain-text body on mobile; rich tables/images stay web-side.
class PersonalTemplateViewer extends ConsumerStatefulWidget {
  const PersonalTemplateViewer({super.key, required this.template});
  final PersonalTemplate template;

  @override
  ConsumerState<PersonalTemplateViewer> createState() =>
      _PersonalTemplateViewerState();
}

class _PersonalTemplateViewerState
    extends ConsumerState<PersonalTemplateViewer> {
  AppL10n get l10n => context.l10n;

  late final Future<PersonalTemplate> _load = ref
      .read(templatesClientProvider)
      .getPersonal(widget.template.id);

  final TextEditingController _title = TextEditingController();
  final TextEditingController _body = TextEditingController();
  _PersonalSaveState _save = _PersonalSaveState.saved;
  Timer? _timer;
  bool _ready = false;
  String? _loadError;

  @override
  void initState() {
    super.initState();
    _title.text = widget.template.title;
    unawaited(_open());
  }

  Future<void> _open() async {
    try {
      final PersonalTemplate full = await _load;
      if (!mounted) return;
      _title.text = full.title;
      _body.text = htmlToPlainText(full.contentHtml ?? '');
      _title.addListener(_markDirty);
      _body.addListener(_markDirty);
      setState(() {
        _ready = true;
        _save = _PersonalSaveState.saved;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadError = TemplatesStrings.openFailed(l10n));
    }
  }

  void _markDirty() {
    if (!_ready) return;
    setState(() => _save = _PersonalSaveState.dirty);
    _timer?.cancel();
    _timer = Timer(const Duration(milliseconds: 1500), () {
      unawaited(_saveNow());
    });
  }

  Future<void> _saveNow() async {
    if (!_ready) return;
    _timer?.cancel();
    setState(() => _save = _PersonalSaveState.saving);
    try {
      await ref
          .read(templatesClientProvider)
          .updatePersonal(
            widget.template.id,
            title: _title.text.trim().isEmpty
                ? widget.template.title
                : _title.text.trim(),
            contentHtml: plainTextToHtml(_body.text),
          );
      ref.invalidate(personalTemplatesProvider);
      if (!mounted) return;
      setState(() => _save = _PersonalSaveState.saved);
    } catch (_) {
      if (!mounted) return;
      setState(() => _save = _PersonalSaveState.error);
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    if (_ready) {
      _title.removeListener(_markDirty);
      _body.removeListener(_markDirty);
    }
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  String get _saveLabel => switch (_save) {
    _PersonalSaveState.saved => TemplatesStrings.editorSaved(l10n),
    _PersonalSaveState.dirty => TemplatesStrings.editorDirty(l10n),
    _PersonalSaveState.saving => TemplatesStrings.editorSaving(l10n),
    _PersonalSaveState.error => TemplatesStrings.editorSaveFailed(l10n),
  };

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.sm,
                0,
              ),
              child: Row(
                children: <Widget>[
                  IconButton(
                    key: const Key('tpl-viewer-back'),
                    tooltip: MaterialLocalizations.of(
                      context,
                    ).backButtonTooltip,
                    icon: const Icon(Icons.arrow_back),
                    onPressed: () async {
                      if (_save == _PersonalSaveState.dirty ||
                          _save == _PersonalSaveState.error) {
                        await _saveNow();
                      }
                      if (context.mounted) Navigator.of(context).pop();
                    },
                  ),
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        TemplatesStrings.viewerTitle(l10n),
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            if (_loadError != null)
              Expanded(
                child: Center(
                  child: Text(
                    _loadError!,
                    key: const Key('tpl-viewer-error'),
                  ),
                ),
              )
            else if (!_ready)
              const Expanded(
                child: Padding(
                  padding: EdgeInsets.all(AppSpacing.md),
                  child: QSkeletonRows(count: 4),
                ),
              )
            else
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  children: <Widget>[
                    Text(
                      _saveLabel,
                      key: const Key('tpl-editor-save-state'),
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: AppSemanticColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    QFormField(
                      label: TemplatesStrings.titleLabel(l10n),
                      required: true,
                      child: TextField(
                        key: const Key('tpl-editor-title'),
                        controller: _title,
                        decoration: QFormField.decoration(context),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QFormField(
                      label: TemplatesStrings.editorBodyLabel(l10n),
                      helper: TemplatesStrings.editorBodyHelper(l10n),
                      child: TextField(
                        key: const Key('tpl-viewer-text'),
                        controller: _body,
                        minLines: 12,
                        maxLines: 24,
                        textAlignVertical: TextAlignVertical.top,
                        decoration: QFormField.decoration(
                          context,
                          hint: TemplatesStrings.viewerEmpty(l10n),
                        ),
                        style: const TextStyle(
                          fontFamily: 'Times New Roman',
                          fontFamilyFallback: <String>['serif'],
                          height: 1.5,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

