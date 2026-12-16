import 'dart:async';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/create/create_client_picker.dart';
import 'package:mobile/features/enp/presentation/create/create_document_details.dart';
import 'package:mobile/features/enp/presentation/create/create_strings.dart';
import 'package:mobile/features/enp/presentation/create/enp_upload_for_client_api.dart';
import 'package:mobile/features/enp/presentation/create/upload_document_draft.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// A file already on disk to pre-attach (Templates → Use in Upload for client).
class InitialUploadFile {
  const InitialUploadFile({required this.name, required this.path});
  final String name;
  final String path;
}

/// One attachment while it uploads, and after.
class _Attachment {
  _Attachment(this.name, this.path, {this.uploading = true});

  final String name;
  final String path;
  bool uploading;
  String? error;
  UploadedClientFile? uploaded;
}

/// Upload for client, opened from the + fan (spec §4.14, web `EnpUploadForClientDialog` /
/// `/appointments/create`): a 3-step full-screen flow on the FORM RULE (§1.2).
///
/// 1. Client and documents: pick the client, the session mode, attach the documents.
/// 2. Document details: type, notarial act, purpose and signers, one section per document.
/// 3. Set quote and send: the existing [EnpQuoteSheet], which ends in
///    `POST /document-review-requests/enp/upload-with-quote`.
class EnpUploadForClientScreen extends ConsumerStatefulWidget {
  const EnpUploadForClientScreen({
    super.key,
    this.initialFiles = const <InitialUploadFile>[],
    @visibleForTesting this.pick,
  });

  /// Files already prepared (e.g. a filled template PDF). Shown as attachments; they
  /// upload once a client is chosen.
  final List<InitialUploadFile> initialFiles;

  /// Replaces the file picker in tests.
  final Future<List<PlatformFile>> Function()? pick;

  @override
  ConsumerState<EnpUploadForClientScreen> createState() =>
      _EnpUploadForClientScreenState();
}

class _EnpUploadForClientScreenState
    extends ConsumerState<EnpUploadForClientScreen> {
  AppL10n get l10n => context.l10n;

  int _step = 1;
  EnpClientOption? _client;
  String _mode = 'remote';
  String _appearance = 'in_person';
  final TextEditingController _title = TextEditingController();
  final TextEditingController _note = TextEditingController();
  final List<_Attachment> _attachments = <_Attachment>[];
  final Map<String, UploadDocumentDraft> _drafts =
      <String, UploadDocumentDraft>{};
  final Map<String, Map<String, String>> _errors =
      <String, Map<String, String>>{};
  String? _banner;

  @override
  void initState() {
    super.initState();
    for (final InitialUploadFile f in widget.initialFiles) {
      _attachments.add(_Attachment(f.name, f.path, uploading: false));
    }
  }

  @override
  void dispose() {
    _title.dispose();
    _note.dispose();
    super.dispose();
  }

  bool get _uploading => _attachments.any((_Attachment a) => a.uploading);

  List<UploadedClientFile> get _files => <UploadedClientFile>[
    for (final _Attachment a in _attachments)
      if (a.uploaded case final UploadedClientFile f) f,
  ];

  bool get _dirty => _client != null || _attachments.isNotEmpty;

  Future<void> _pickClient() async {
    final EnpClientOption? picked = await showEnpClientPicker(context);
    if (picked == null || !mounted) return;
    final bool switched = _client != null && _client!.id != picked.id;
    setState(() {
      if (switched) {
        // Keep constructor-provided files; drop only user-picked uploads.
        _attachments.removeWhere(
          (_Attachment a) =>
              !widget.initialFiles.any(
                (InitialUploadFile f) => f.path == a.path,
              ),
        );
        for (final _Attachment a in _attachments) {
          a.uploaded = null;
          a.uploading = false;
          a.error = null;
        }
        _drafts.clear();
      }
      _client = picked;
      _banner = null;
    });
    await _uploadPending(picked);
  }

  Future<void> _uploadPending(EnpClientOption client) async {
    final List<_Attachment> pending = <_Attachment>[
      for (final _Attachment a in _attachments)
        if (a.uploaded == null && a.error == null) a,
    ];
    for (final _Attachment a in pending) {
      await _upload(a, client);
    }
  }

  Future<void> _addDocuments() async {
    final EnpClientOption? client = _client;
    if (client == null) {
      setState(() => _banner = UploadForClientStrings.errSelectClient(l10n));
      return;
    }
    final List<PlatformFile> picked =
        await (widget.pick ??
            () => FilePicker.pickFiles(
              type: FileType.custom,
              allowedExtensions: const <String>[
                'pdf',
                'doc',
                'docx',
                'jpg',
                'jpeg',
                'png',
              ],
            ))();
    if (!mounted || picked.isEmpty) return;
    final List<_Attachment> added = <_Attachment>[
      for (final PlatformFile f in picked)
        if (f.path != null) _Attachment(f.name, f.path!),
    ];
    setState(() {
      _attachments.addAll(added);
      _banner = null;
    });
    for (final _Attachment a in added) {
      await _upload(a, client);
    }
  }

  Future<void> _upload(_Attachment a, EnpClientOption client) async {
    setState(() {
      a.uploading = true;
      a.error = null;
    });
    try {
      final UploadedClientFile file = await ref
          .read(enpUploadForClientApiProvider)
          .uploadFile(
            path: a.path,
            name: a.name,
            mimeType: PlatformDocumentPicker.mimeTypeOf(a.path),
            clientUserId: client.id,
            clientEmail: client.email,
          );
      if (!mounted) return;
      setState(() {
        a.uploaded = file;
        a.uploading = false;
        _drafts[file.fileObjectId] = UploadDocumentDraft(file);
      });
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        a.uploading = false;
        a.error = enpError(error);
      });
    }
  }

  void _remove(_Attachment a) => setState(() {
    final String? id = a.uploaded?.fileObjectId;
    if (id != null) _drafts.remove(id);
    _attachments.remove(a);
  });

  void _toDetails() {
    if (_client == null) {
      setState(() => _banner = UploadForClientStrings.errSelectClient(l10n));
      return;
    }
    if (_uploading) {
      setState(() => _banner = UploadForClientStrings.errUploading(l10n));
      return;
    }
    if (_files.isEmpty) {
      setState(() => _banner = UploadForClientStrings.errAttach(l10n));
      return;
    }
    setState(() {
      _banner = null;
      _step = 2;
    });
  }

  List<UploadDocumentDraft> get _orderedDrafts => <UploadDocumentDraft>[
    for (final UploadedClientFile f in _files)
      if (_drafts[f.fileObjectId] case final UploadDocumentDraft d) d,
  ];

  bool _validateDetails() {
    bool ok = true;
    _errors.clear();
    for (final UploadDocumentDraft d in _orderedDrafts) {
      final Map<String, String> e = d.validate(
        typeMessage: UploadForClientStrings.errType(l10n),
        typeOtherMessage: UploadForClientStrings.errTypeOther(l10n),
        actMessage: UploadForClientStrings.errAct(l10n),
        purposeMessage: UploadForClientStrings.errPurpose(l10n),
        signersMessage: UploadForClientStrings.errSigners(l10n),
      );
      if (e.isNotEmpty) {
        _errors[d.file.fileObjectId] = e;
        ok = false;
      }
    }
    return ok;
  }

  Future<void> _toQuote() async {
    if (!_validateDetails()) {
      setState(() {});
      return;
    }
    UserProfile? profile;
    try {
      profile = await ref.read(currentProfileProvider.future);
    } on Object {
      profile = null;
    }
    if (!mounted) return;
    final EnpClientOption? client = _client;
    if (profile == null || client == null) {
      setState(() => _banner = UploadForClientStrings.errNoProfile(l10n));
      return;
    }
    final List<UploadDocumentDraft> drafts = _orderedDrafts;
    final String title = resolvedUploadTitle(_title.text, drafts);
    final String note = _note.text.trim();
    final EnpRecord draft = EnpRecord(
      buildDraftReview(
        enpUserId: profile.id,
        enpName: profile.name,
        client: client,
        title: title,
        note: note,
        sessionMode: _mode,
        appearance: _appearance,
        drafts: drafts,
      ),
    );
    final EnpAppointmentsClient appts = ref.read(enpAppointmentsClientProvider);
    final EnpUploadForClientApi api = ref.read(enpUploadForClientApiProvider);
    setState(() => _step = 3);
    final bool? sent = await Navigator.of(context).push<bool>(
      QPage.imperative<bool>(
        builder: (BuildContext _) => EnpQuoteSheet(
          record: draft,
          loadDocumentTypes: () => appts.quoteDocumentTypes(draft),
          loadSavedExternalPayment: appts.savedExternalPayment,
          loadBillingCompanies: appts.billingCompanies,
          onSend: (Map<String, dynamic> quote) async {
            await api.createWithQuote(
              buildUploadWithQuoteBody(
                quote: quote,
                client: client,
                title: title,
                note: note,
                sessionMode: _mode,
                appearance: _appearance,
                drafts: drafts,
              ),
            );
            if (mounted) Navigator.of(context).pop(true);
          },
        ),
      ),
    );
    if (!mounted) return;
    if (sent == true) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(UploadForClientStrings.sentTo(l10n, client.name))),
      );
      context.go(AppRoutes.enpAppointments);
      return;
    }
    setState(() => _step = 2);
  }

  Future<void> _leave() async {
    if (_step > 1) {
      setState(() => _step = _step - 1);
      return;
    }
    if (_dirty) {
      final bool? discard = await showDialog<bool>(
        context: context,
        builder: (BuildContext ctx) => AlertDialog(
          title: Text(UploadForClientStrings.leaveTitle(l10n)),
          content: Text(UploadForClientStrings.leaveBody(l10n)),
          actions: <Widget>[
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: Text(UploadForClientStrings.leaveKeep(l10n)),
            ),
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(true),
              child: Text(UploadForClientStrings.leaveDiscard(l10n)),
            ),
          ],
        ),
      );
      if (discard != true || !mounted) return;
    }
    if (!mounted) return;
    if (context.canPop()) {
      context.pop();
    } else {
      context.go(AppRoutes.enpAppointments);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final int shown = _step > 2 ? 2 : _step;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, Object? _) {
        if (!didPop) unawaited(_leave());
      },
      child: Scaffold(
        key: const Key('enp-upload-for-client'),
        backgroundColor: theme.colorScheme.surface,
        body: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              _Header(step: shown == 1 ? 1 : 2, onBack: _leave),
              Expanded(
                child: ListView(
                  key: const Key('enp-upload-scroll'),
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.sm,
                    AppSpacing.md,
                    AppSpacing.xl,
                  ),
                  children: <Widget>[
                    if (_banner != null) _Banner(message: _banner!),
                    if (shown == 1) _clientStep(theme) else _detailsStep(),
                  ],
                ),
              ),
              QStickyFooter(
                children: <Widget>[
                  OutlinedButton(
                    key: const Key('enp-upload-back'),
                    onPressed: _leave,
                    child: Text(
                      _step == 1
                          ? UploadForClientStrings.cancel(l10n)
                          : UploadForClientStrings.back(l10n),
                    ),
                  ),
                  FilledButton(
                    key: const Key('enp-upload-next'),
                    onPressed: _uploading
                        ? null
                        : (_step == 1 ? _toDetails : _toQuote),
                    child: Text(UploadForClientStrings.next(l10n)),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _clientStep(ThemeData theme) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: <Widget>[
      Text(
        UploadForClientStrings.intro(l10n),
        style: theme.textTheme.bodyMedium?.copyWith(
          color: AppSemanticColors.textSecondary,
        ),
      ),
      const SizedBox(height: AppSpacing.lg),
      _SectionHeading(UploadForClientStrings.clientLabel(l10n)),
      const SizedBox(height: AppSpacing.xs),
      _ClientField(client: _client, onTap: _pickClient),
      const SizedBox(height: AppSpacing.lg),
      _SectionHeading(UploadForClientStrings.sessionModeLabel(l10n)),
      const SizedBox(height: AppSpacing.xs),
      _ModeField(
        mode: _mode,
        appearance: _appearance,
        onMode: (String m) => setState(() {
          _mode = m;
          if (m != 'hybrid') _appearance = 'in_person';
        }),
        onAppearance: (String a) => setState(() => _appearance = a),
      ),
      const SizedBox(height: AppSpacing.lg),
      QFormField(
        label:
            '${UploadForClientStrings.titleLabel(l10n)} (${UploadForClientStrings.optional(l10n)})',
        child: TextField(
          key: const Key('enp-upload-title'),
          controller: _title,
          maxLength: 255,
          decoration: QFormField.decoration(
            context,
            hint: UploadForClientStrings.titleHint(l10n),
          ).copyWith(counterText: ''),
        ),
      ),
      const SizedBox(height: AppSpacing.md),
      QFormField(
        label:
            '${UploadForClientStrings.noteLabel(l10n)} (${UploadForClientStrings.optional(l10n)})',
        child: TextField(
          key: const Key('enp-upload-note'),
          controller: _note,
          maxLength: 2000,
          minLines: 3,
          maxLines: 5,
          decoration: QFormField.decoration(
            context,
            hint: UploadForClientStrings.noteHint(l10n),
          ).copyWith(counterText: ''),
        ),
      ),
      const SizedBox(height: AppSpacing.lg),
      Divider(height: 1, color: theme.colorScheme.outlineVariant),
      const SizedBox(height: AppSpacing.lg),
      _SectionHeading(UploadForClientStrings.documentsHeading(l10n)),
      const SizedBox(height: AppSpacing.xs),
      if (_client == null)
        Text(
          UploadForClientStrings.documentsSelectClientFirst(l10n),
          style: theme.textTheme.bodySmall?.copyWith(
            color: AppSemanticColors.textSecondary,
          ),
        )
      else ...<Widget>[
        if (_attachments.isNotEmpty)
          QSoftGroup(
            dividerInset: AppSpacing.md,
            children: <Widget>[
              for (final _Attachment a in _attachments)
                _AttachmentRow(
                  attachment: a,
                  onRemove: () => _remove(a),
                  onRetry: () => unawaited(_upload(a, _client!)),
                ),
            ],
          ),
        const SizedBox(height: AppSpacing.sm),
        OutlinedButton.icon(
          key: const Key('enp-upload-add'),
          onPressed: _addDocuments,
          icon: const Icon(Icons.upload_file_outlined),
          label: Text(
            _attachments.isEmpty
                ? UploadForClientStrings.addDocuments(l10n)
                : UploadForClientStrings.addMore(l10n),
          ),
        ),
      ],
    ],
  );

  Widget _detailsStep() => CreateDocumentDetails(
    drafts: _orderedDrafts,
    errors: _errors,
    onChanged: () => setState(() {}),
  );
}

class _Header extends StatelessWidget {
  const _Header({required this.step, required this.onBack});

  final int step;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final String title = step == 1
        ? UploadForClientStrings.stepClient(l10n)
        : UploadForClientStrings.stepDetails(l10n);
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xs,
        AppSpacing.xs,
        AppSpacing.md,
        AppSpacing.xs,
      ),
      child: Row(
        children: <Widget>[
          IconButton(
            key: const Key('enp-upload-close'),
            tooltip: MaterialLocalizations.of(context).backButtonTooltip,
            icon: const Icon(Icons.arrow_back),
            onPressed: onBack,
          ),
          Expanded(
            child: Semantics(
              header: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    UploadForClientStrings.stepOf(l10n, step),
                    key: const Key('enp-upload-step'),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                  Text(
                    title,
                    style: theme.textTheme.titleLarge?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.md),
    child: Semantics(
      liveRegion: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Icon(
            Icons.error_outline,
            size: 18,
            color: AppSurfaces.formError,
          ),
          const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: Text(
              message,
              key: const Key('enp-upload-banner'),
              style: Theme.of(
                context,
              ).textTheme.bodyMedium?.copyWith(color: AppSurfaces.formError),
            ),
          ),
        ],
      ),
    ),
  );
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(
      text,
      style: Theme.of(context).textTheme.titleMedium?.copyWith(
        color: AppPalette.navy,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

class _ClientField extends StatelessWidget {
  const _ClientField({required this.client, required this.onTap});

  final EnpClientOption? client;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final EnpClientOption? c = client;
    return Semantics(
      button: true,
      label: c == null
          ? UploadForClientStrings.clientPlaceholder(l10n)
          : '${UploadForClientStrings.clientLabel(l10n)}, ${c.name}, ${UploadForClientStrings.clientChange(l10n)}',
      excludeSemantics: true,
      child: InkWell(
        key: const Key('enp-upload-client'),
        borderRadius: BorderRadius.circular(AppRadius.field),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(
            minHeight: AppSizing.minTouchTarget,
          ),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppRadius.field),
            border: Border.all(color: theme.colorScheme.outline),
          ),
          child: Row(
            children: <Widget>[
              Expanded(
                child: c == null
                    ? Text(
                        UploadForClientStrings.clientPlaceholder(l10n),
                        style: theme.textTheme.bodyLarge?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      )
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            c.name,
                            style: theme.textTheme.bodyLarge?.copyWith(
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          if (c.email.isNotEmpty)
                            Text(
                              c.email,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: AppSemanticColors.textSecondary,
                              ),
                            ),
                        ],
                      ),
              ),
              Text(
                c == null ? '' : UploadForClientStrings.clientChange(l10n),
                style: theme.textTheme.labelLarge?.copyWith(
                  color: theme.colorScheme.primary,
                ),
              ),
              if (c == null) const Icon(Icons.keyboard_arrow_down),
            ],
          ),
        ),
      ),
    );
  }
}

class _ModeField extends StatelessWidget {
  const _ModeField({
    required this.mode,
    required this.appearance,
    required this.onMode,
    required this.onAppearance,
  });

  final String mode;
  final String appearance;
  final ValueChanged<String> onMode;
  final ValueChanged<String> onAppearance;

  Map<String, String> _labelsFor(AppL10n l10n) => <String, String>{
    'remote': UploadForClientStrings.modeRemote(l10n),
    'in_person': UploadForClientStrings.modeInPerson(l10n),
    'hybrid': UploadForClientStrings.modeHybrid(l10n),
  };

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final Map<String, String> labels = _labelsFor(l10n);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        RadioGroup<String>(
          groupValue: mode,
          onChanged: (String? v) {
            if (v != null) onMode(v);
          },
          child: Column(
            children: <Widget>[
              for (final String m in uploadSessionModes)
                RadioListTile<String>(
                  key: Key('enp-upload-mode-$m'),
                  value: m,
                  contentPadding: EdgeInsets.zero,
                  title: Text(labels[m]!),
                ),
            ],
          ),
        ),
        if (mode == 'hybrid') ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QFormField(
            label: UploadForClientStrings.appearanceLabel(l10n),
            child: DropdownButtonFormField<String>(
              key: const Key('enp-upload-appearance'),
              initialValue: appearance,
              decoration: QFormField.decoration(context),
              items: <DropdownMenuItem<String>>[
                DropdownMenuItem<String>(
                  value: 'in_person',
                  child: Text(UploadForClientStrings.appearanceInPerson(l10n)),
                ),
                DropdownMenuItem<String>(
                  value: 'remote',
                  child: Text(UploadForClientStrings.appearanceRemote(l10n)),
                ),
              ],
              onChanged: (String? v) {
                if (v != null) onAppearance(v);
              },
            ),
          ),
        ],
      ],
    );
  }
}

class _AttachmentRow extends StatelessWidget {
  const _AttachmentRow({
    required this.attachment,
    required this.onRemove,
    required this.onRetry,
  });

  final _Attachment attachment;
  final VoidCallback onRemove;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final String status = attachment.uploading
        ? UploadForClientStrings.uploading(l10n)
        : attachment.error != null
        ? UploadForClientStrings.uploadFailed(l10n)
        : attachment.uploaded != null
        ? UploadForClientStrings.uploaded(l10n)
        : 'Attached — choose a client to upload';
    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.xs,
      ),
      child: Row(
        children: <Widget>[
          const Icon(
            Icons.description_outlined,
            color: AppPalette.royalBlue,
            size: 24,
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  attachment.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(
                  attachment.error ?? status,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: attachment.error != null
                        ? AppSurfaces.formError
                        : AppSemanticColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          if (attachment.uploading)
            const SizedBox.square(
              dimension: 20,
              child: CircularProgressIndicator(strokeWidth: 2),
            )
          else ...<Widget>[
            if (attachment.error != null)
              TextButton(
                onPressed: onRetry,
                child: Text(UploadForClientStrings.retry(l10n)),
              ),
            IconButton(
              tooltip: UploadForClientStrings.remove(l10n),
              icon: const Icon(Icons.close),
              onPressed: onRemove,
            ),
          ],
        ],
      ),
    );
  }
}
