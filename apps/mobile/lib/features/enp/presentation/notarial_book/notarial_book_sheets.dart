import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart' show enpError;
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_client.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_model.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Opens a white form sheet (spec §1.2: forms are white, never grey cards) above the nav
/// bar. Returns what the sheet pops.
Future<T?> showNbSheet<T>(BuildContext context, WidgetBuilder builder) =>
    showModalBottomSheet<T>(
      context: context,
      useRootNavigator: true,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Theme.of(context).colorScheme.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppRadius.sheet),
        ),
      ),
      builder: builder,
    );

/// The frame every form sheet shares: heading, scrolling body, sticky footer.
class _SheetFrame extends StatelessWidget {
  const _SheetFrame({
    required this.title,
    required this.body,
    required this.footer,
    this.intro,
  });

  final String title;
  final String? intro;
  final List<Widget> body;
  final List<Widget> footer;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return ConstrainedBox(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.sizeOf(context).height * 0.92,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            child: Semantics(
              header: true,
              child: Text(
                title,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.xs,
                AppSpacing.md,
                AppSpacing.md + MediaQuery.viewInsetsOf(context).bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  if (intro != null) ...<Widget>[
                    Text(
                      intro!,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: AppSemanticColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],
                  ...body,
                ],
              ),
            ),
          ),
          QStickyFooter(children: footer),
        ],
      ),
    );
  }
}

InputDecoration _decoration(
  BuildContext context, {
  String? hint,
  bool error = false,
}) => QFormField.decoration(context, hint: hint, hasError: error);

// ---------------------------------------------------------------------------
// Submit book

/// "Submit book": the web's submit sheet. Emails the monthly book to ENF accreditation
/// and uploads it to the Supreme Court (`POST /registry/monthly-book/email`).
Future<bool?> showSubmitBookSheet(
  BuildContext context, {
  required NotarialBookClient client,
  required String bookKey,
  required int entryCount,
  required String enpName,
  String? enpEmail,
}) => showNbSheet<bool>(
  context,
  (BuildContext _) => _SubmitBookSheet(
    client: client,
    bookKey: bookKey,
    entryCount: entryCount,
    enpName: enpName,
    enpEmail: enpEmail,
  ),
);

class _SubmitBookSheet extends StatefulWidget {
  const _SubmitBookSheet({
    required this.client,
    required this.bookKey,
    required this.entryCount,
    required this.enpName,
    this.enpEmail,
  });

  final NotarialBookClient client;
  final String bookKey;
  final int entryCount;
  final String enpName;
  final String? enpEmail;

  @override
  State<_SubmitBookSheet> createState() => _SubmitBookSheetState();
}

class _SubmitBookSheetState extends State<_SubmitBookSheet> {
  AppL10n get l10n => context.l10n;

  late final TextEditingController _subject;
  late final TextEditingController _body;
  bool _busy = false;
  String? _error;
  bool _seeded = false;

  @override
  void initState() {
    super.initState();
    _subject = TextEditingController();
    _body = TextEditingController();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_seeded) return;
    _seeded = true;
    final AppL10n l10n = this.l10n;
    final String label = bookMonthLabel(widget.bookKey, l10n);
    final String who = widget.enpName.trim().isEmpty
        ? l10n.enpNbSubmitWhoFallback
        : (widget.enpEmail == null
              ? widget.enpName.trim()
              : '${widget.enpName.trim()} (${widget.enpEmail})');
    final String entries = widget.entryCount == 1
        ? l10n.enpNbEntryOne
        : l10n.enpNbEntryMany(widget.entryCount);
    _subject.text = l10n.enpNbSubmitEmailSubject(label);
    _body.text = l10n.enpNbSubmitBodyTemplate(who, label, entries);
  }

  @override
  void dispose() {
    _subject.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final String subject = _subject.text.trim();
    final String body = _body.text.trim();
    if (subject.isEmpty || body.isEmpty) {
      setState(() => _error = NbStrings.submitNeedText(l10n));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final MonthlySubmitResult result = await widget.client.emailMonthlyBook(
        bookKey: widget.bookKey,
        subject: subject,
        body: body,
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(
            result.message.isEmpty ? NbStrings.submitSend(l10n) : result.message,
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _message(e, NbStrings.submitFailed(l10n));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return _SheetFrame(
      title: NbStrings.submitTitle(l10n),
      intro: '${bookMonthLabel(widget.bookKey, l10n)}. ${NbStrings.submitIntro(l10n)}',
      body: <Widget>[
        QFormField(
          label: NbStrings.submitTo(l10n),
          child: TextField(
            key: const Key('nb-submit-to'),
            controller: TextEditingController(text: NbStrings.enfEmail(l10n)),
            readOnly: true,
            decoration: _decoration(context),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        QFormField(
          label: NbStrings.submitSubject(l10n),
          required: true,
          child: TextField(
            key: const Key('nb-submit-subject'),
            controller: _subject,
            enabled: !_busy,
            decoration: _decoration(context),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        QFormField(
          label: NbStrings.submitBody(l10n),
          required: true,
          child: TextField(
            key: const Key('nb-submit-body'),
            controller: _body,
            enabled: !_busy,
            minLines: 6,
            maxLines: 10,
            decoration: _decoration(context),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        Text(
          NbStrings.submitAttachment(l10n),
          style: theme.textTheme.labelLarge?.copyWith(
            color: AppPalette.navy,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        QSoftCard(
          child: Row(
            children: <Widget>[
              const Icon(
                Icons.picture_as_pdf_outlined,
                color: AppPalette.royalBlue,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  'notarial-book-${widget.bookKey}.pdf\n'
                  '${l10n.enpNbSubmitAttachmentMeta(widget.entryCount)}',
                  style: theme.textTheme.bodyMedium,
                ),
              ),
            ],
          ),
        ),
        if (_error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          _InlineError(message: _error!),
        ],
      ],
      footer: <Widget>[
        QButton.secondary(
          label: NbStrings.cancel(l10n),
          onPressed: _busy ? null : () => Navigator.of(context).pop(false),
          disabledReason: NbStrings.submitSending(l10n),
        ),
        QButton.primary(
          key: const Key('nb-submit-send'),
          label: NbStrings.submitSend(l10n),
          onPressed: _send,
          isLoading: _busy,
          loadingLabel: NbStrings.submitSending(l10n),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// Bulk sync

/// "Bulk SC sync": submits every pending entry (`POST /registry/sc-sync`).
Future<bool?> showBulkSyncSheet(
  BuildContext context, {
  required NotarialBookClient client,
  required List<EnbAct> pending,
}) => showNbSheet<bool>(
  context,
  (BuildContext _) => _BulkSyncSheet(client: client, pending: pending),
);

class _BulkSyncSheet extends StatefulWidget {
  const _BulkSyncSheet({required this.client, required this.pending});

  final NotarialBookClient client;
  final List<EnbAct> pending;

  @override
  State<_BulkSyncSheet> createState() => _BulkSyncSheetState();
}

class _BulkSyncSheetState extends State<_BulkSyncSheet> {
  AppL10n get l10n => context.l10n;

  bool _busy = false;
  String? _error;

  /// The acts the server can take: expired storage and a missing notarized file cannot
  /// sync (web `ScSyncButton`), so they are listed but not sent.
  List<EnbAct> get _eligible =>
      widget.pending.where((EnbAct a) => a.canSync).toList();

  Future<void> _run() async {
    final List<String> ids = _eligible.map((EnbAct a) => a.id).toList();
    if (ids.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final BulkSyncResult r = await widget.client.bulkSync(ids);
      if (!mounted) return;
      Navigator.of(context).pop(true);
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(
            r.failed == 0
                ? NbStrings.syncSubmitted(l10n)
                : '${r.submitted} submitted, ${r.failed} failed.',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _message(e, NbStrings.syncFailedSnack(l10n));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final List<EnbAct> eligible = _eligible;
    final int skipped = widget.pending.length - eligible.length;
    return _SheetFrame(
      title: NbStrings.bulkTitle(l10n),
      intro: widget.pending.isEmpty ? NbStrings.bulkNone(l10n) : NbStrings.bulkIntro(l10n),
      body: <Widget>[
        if (widget.pending.isNotEmpty)
          QSoftGroup(
            dividerInset: AppSpacing.md,
            children: <Widget>[
              for (final EnbAct a in widget.pending)
                Padding(
                  padding: const EdgeInsets.all(AppSpacing.sm),
                  child: Row(
                    children: <Widget>[
                      Expanded(
                        child: Text(
                          '${a.entryNo}  ${a.displayTitle}',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.bodyMedium,
                        ),
                      ),
                      if (!a.canSync)
                        const Icon(
                          Icons.block,
                          size: 18,
                          color: AppSemanticColors.warning,
                        ),
                    ],
                  ),
                ),
            ],
          ),
        if (skipped > 0) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          Text(
            '$skipped skipped: ${NbStrings.syncNeedsPdf(l10n)}',
            style: theme.textTheme.bodySmall?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
        ],
        if (_error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          _InlineError(message: _error!),
        ],
      ],
      footer: <Widget>[
        QButton.secondary(
          label: NbStrings.cancel(l10n),
          onPressed: _busy ? null : () => Navigator.of(context).pop(false),
          disabledReason: NbStrings.bulkRunning(l10n),
        ),
        QButton.primary(
          key: const Key('nb-bulk-run'),
          label: '${NbStrings.bulkAction(l10n)} ${eligible.length}',
          onPressed: eligible.isEmpty ? null : _run,
          disabledReason: NbStrings.bulkNone(l10n),
          isLoading: _busy,
          loadingLabel: NbStrings.bulkRunning(l10n),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// Record incomplete act

/// "Record incomplete act" (ENB rule b): `POST /registry/incomplete`.
Future<bool?> showIncompleteActSheet(
  BuildContext context, {
  required NotarialBookClient client,
}) => showNbSheet<bool>(
  context,
  (BuildContext _) => _IncompleteActSheet(client: client),
);

class _IncompleteActSheet extends StatefulWidget {
  const _IncompleteActSheet({required this.client});

  final NotarialBookClient client;

  @override
  State<_IncompleteActSheet> createState() => _IncompleteActSheetState();
}

class _IncompleteActSheetState extends State<_IncompleteActSheet> {
  AppL10n get l10n => context.l10n;

  final TextEditingController _title = TextEditingController();
  final TextEditingController _principal = TextEditingController();
  final TextEditingController _reason = TextEditingController();
  final TextEditingController _circumstances = TextEditingController();
  String _actType = 'other';
  bool _busy = false;
  bool _submitted = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _principal.dispose();
    _reason.dispose();
    _circumstances.dispose();
    super.dispose();
  }

  String? _need(TextEditingController c) =>
      _submitted && c.text.trim().isEmpty ? NbStrings.incRequired(l10n) : null;

  Future<void> _save() async {
    setState(() => _submitted = true);
    if (_title.text.trim().isEmpty ||
        _principal.text.trim().isEmpty ||
        _reason.text.trim().isEmpty ||
        _circumstances.text.trim().isEmpty) {
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.client.recordIncomplete(
        title: _title.text.trim(),
        actType: _actType,
        principalName: _principal.text.trim(),
        reason: _reason.text.trim(),
        circumstances: _circumstances.text.trim(),
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(NbStrings.incDone(l10n))));
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _message(e, NbStrings.incFailed(l10n));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return _SheetFrame(
      title: NbStrings.incTitle(l10n),
      intro: NbStrings.incIntro(l10n),
      body: <Widget>[
        QFormField(
          label: NbStrings.incDocTitle(l10n),
          required: true,
          error: _need(_title),
          child: TextField(
            key: const Key('nb-inc-title'),
            controller: _title,
            enabled: !_busy,
            onChanged: (_) => setState(() {}),
            decoration: _decoration(
              context,
              hint: NbStrings.incDocHint(l10n),
              error: _need(_title) != null,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        QFormField(
          label: NbStrings.incActType(l10n),
          child: DropdownButtonFormField<String>(
            key: const Key('nb-inc-type'),
            initialValue: _actType,
            isExpanded: true,
            decoration: _decoration(context),
            items: <DropdownMenuItem<String>>[
              for (final MapEntry<String, String> e
                  in actTypeLabels(l10n).entries)
                DropdownMenuItem<String>(value: e.key, child: Text(e.value)),
            ],
            onChanged: _busy
                ? null
                : (String? v) => setState(() => _actType = v ?? 'other'),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        QFormField(
          label: NbStrings.incPrincipal(l10n),
          required: true,
          error: _need(_principal),
          child: TextField(
            key: const Key('nb-inc-principal'),
            controller: _principal,
            enabled: !_busy,
            textCapitalization: TextCapitalization.words,
            onChanged: (_) => setState(() {}),
            decoration: _decoration(
              context,
              hint: NbStrings.incPrincipalHint(l10n),
              error: _need(_principal) != null,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        QFormField(
          label: NbStrings.incReason(l10n),
          required: true,
          error: _need(_reason),
          child: TextField(
            key: const Key('nb-inc-reason'),
            controller: _reason,
            enabled: !_busy,
            minLines: 3,
            maxLines: 5,
            onChanged: (_) => setState(() {}),
            decoration: _decoration(context, error: _need(_reason) != null),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        QFormField(
          label: NbStrings.incCircumstances(l10n),
          required: true,
          error: _need(_circumstances),
          child: TextField(
            key: const Key('nb-inc-circumstances'),
            controller: _circumstances,
            enabled: !_busy,
            minLines: 4,
            maxLines: 6,
            onChanged: (_) => setState(() {}),
            decoration: _decoration(
              context,
              error: _need(_circumstances) != null,
            ),
          ),
        ),
        if (_error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          _InlineError(message: _error!),
        ],
      ],
      footer: <Widget>[
        QButton.secondary(
          label: NbStrings.cancel(l10n),
          onPressed: _busy ? null : () => Navigator.of(context).pop(false),
          disabledReason: NbStrings.incSaving(l10n),
        ),
        QButton.primary(
          key: const Key('nb-inc-save'),
          label: NbStrings.incSave(l10n),
          onPressed: _save,
          isLoading: _busy,
          loadingLabel: NbStrings.incSaving(l10n),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// Void

/// "Mark as void" with a reason: `POST /registry/{id}/void`. Pops true once the entry
/// is void. When the client asked for the void, their reason is shown and pre-filled.
Future<bool?> showVoidSheet(
  BuildContext context, {
  required NotarialBookClient client,
  required EnbAct act,
}) => showNbSheet<bool>(
  context,
  (BuildContext _) => _VoidSheet(client: client, act: act),
);

class _VoidSheet extends StatefulWidget {
  const _VoidSheet({required this.client, required this.act});

  final NotarialBookClient client;
  final EnbAct act;

  @override
  State<_VoidSheet> createState() => _VoidSheetState();
}

class _VoidSheetState extends State<_VoidSheet> {
  AppL10n get l10n => context.l10n;

  late final TextEditingController _reason = TextEditingController(
    text: widget.act.voidRequestReason ?? widget.act.voidReason ?? '',
  );
  bool _busy = false;
  bool _tried = false;
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _confirm() async {
    final String reason = _reason.text.trim();
    if (reason.isEmpty) {
      setState(() => _tried = true);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.client.voidAct(widget.act.id, reason);
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _message(e, NbStrings.voidFailed(l10n));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final EnbAct act = widget.act;
    return _SheetFrame(
      title: NbStrings.voidTitle(l10n),
      intro: NbStrings.voidBody(l10n),
      body: <Widget>[
        if (act.hasPendingVoidRequest) ...<Widget>[
          QSoftCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  NbStrings.voidClientReason(l10n).toUpperCase(),
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                    letterSpacing: 0.6,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  act.voidRequestReason ?? '',
                  style: theme.textTheme.bodyMedium,
                ),
                if (act.voidRequestedAt != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    '${NbStrings.detailAccessRequested(l10n)} '
                    '${formatManilaDateTime(act.voidRequestedAt!, l10n)}',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
        ],
        QFormField(
          label: NbStrings.voidReasonLabel(l10n),
          required: true,
          error: _tried && _reason.text.trim().isEmpty
              ? NbStrings.voidNeedReason(l10n)
              : null,
          child: TextField(
            key: const Key('nb-void-reason'),
            controller: _reason,
            enabled: !_busy,
            minLines: 3,
            maxLines: 5,
            maxLength: 2000,
            onChanged: (_) => setState(() {}),
            decoration: _decoration(
              context,
              hint: NbStrings.voidReasonHint(l10n),
              error: _tried && _reason.text.trim().isEmpty,
            ),
          ),
        ),
        if (_error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          _InlineError(message: _error!),
        ],
      ],
      footer: <Widget>[
        QButton.secondary(
          label: NbStrings.cancel(l10n),
          onPressed: _busy ? null : () => Navigator.of(context).pop(false),
          disabledReason: NbStrings.voidWorking(l10n),
        ),
        QButton.destructive(
          key: const Key('nb-void-confirm'),
          label: NbStrings.voidConfirm(l10n),
          onPressed: _confirm,
          isLoading: _busy,
          loadingLabel: NbStrings.voidWorking(l10n),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// ENB signature

/// "ENB signature": draws or clears the signature printed on the register
/// (`PUT /registry/ledger-signature`).
Future<bool?> showEnbSignatureSheet(
  BuildContext context, {
  required NotarialBookClient client,
  required EnbLedgerSignature current,
}) => showNbSheet<bool>(
  context,
  (BuildContext _) => _SignatureSheet(client: client, current: current),
);

class _SignatureSheet extends StatefulWidget {
  const _SignatureSheet({required this.client, required this.current});

  final NotarialBookClient client;
  final EnbLedgerSignature current;

  @override
  State<_SignatureSheet> createState() => _SignatureSheetState();
}

class _SignatureSheetState extends State<_SignatureSheet> {
  AppL10n get l10n => context.l10n;

  final QSignatureController _controller = QSignatureController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _save(String? dataUrl) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.client.saveLedgerSignature(dataUrl);
      if (!mounted) return;
      Navigator.of(context).pop(true);
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(
            dataUrl == null ? NbStrings.sigRemoved(l10n) : NbStrings.sigSaved(l10n),
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _message(e, NbStrings.sigFailed(l10n));
      });
    }
  }

  void _removeSaved({required bool hasSaved}) {
    if (hasSaved && !_busy) unawaited(_save(null));
  }

  Future<void> _saveDrawn() async {
    final String? png = await encodeSignatureAsPngDataUrl(_controller.value);
    if (png == null) {
      if (mounted) setState(() => _error = NbStrings.sigEmpty(l10n));
      return;
    }
    await _save(png);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final String? shown = widget.current.ledger ?? widget.current.resolved;
    return _SheetFrame(
      title: NbStrings.sigTitle(l10n),
      intro: NbStrings.sigIntro(l10n),
      body: <Widget>[
        Text(
          shown == null ? NbStrings.sigNone(l10n) : NbStrings.sigCurrent(l10n),
          style: theme.textTheme.labelLarge?.copyWith(
            color: AppPalette.navy,
            fontWeight: FontWeight.w600,
          ),
        ),
        if (shown != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          Container(
            height: 96,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: theme.colorScheme.surface,
              border: Border.all(color: theme.colorScheme.outlineVariant),
              borderRadius: BorderRadius.circular(AppRadius.field),
            ),
            child: NbSignatureImage(dataUrl: shown, height: 80),
          ),
        ],
        const SizedBox(height: AppSpacing.lg),
        Text(
          NbStrings.sigDraw(l10n),
          style: theme.textTheme.labelLarge?.copyWith(
            color: AppPalette.navy,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        QSignaturePad(
          controller: _controller,
          instruction: NbStrings.sigDraw(l10n),
          clearLabel: NbStrings.sigClear(l10n),
          confirmLabel: NbStrings.sigSave(l10n),
          emptyConfirmReason: NbStrings.sigEmpty(l10n),
          semanticLabel: NbStrings.sigDraw(l10n),
          tapAlternative: QTapEquivalent(
            label: NbStrings.sigRemove(l10n),
            onTap: () => _removeSaved(hasSaved: shown != null),
          ),
          onConfirmed: (QSignature _) => unawaited(_saveDrawn()),
        ),
        if (_error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          _InlineError(message: _error!),
        ],
      ],
      footer: <Widget>[
        QButton.secondary(
          label: NbStrings.close(l10n),
          onPressed: _busy ? null : () => Navigator.of(context).pop(false),
          disabledReason: NbStrings.incSaving(l10n),
        ),
      ],
    );
  }
}

/// A signature image from a `data:image/...;base64,` URL; nothing when it does not decode.
class NbSignatureImage extends StatelessWidget {
  const NbSignatureImage({super.key, required this.dataUrl, this.height = 64});

  final String dataUrl;
  final double height;

  @override
  Widget build(BuildContext context) {
    final int comma = dataUrl.indexOf(',');
    if (!dataUrl.startsWith('data:image/') || comma < 0) {
      return const SizedBox.shrink();
    }
    try {
      final UriData data = UriData.parse(dataUrl);
      if (data.mimeType.contains('svg')) {
        return const SizedBox.shrink();
      }
      return Image.memory(
        data.contentAsBytes(),
        height: height,
        fit: BoxFit.contain,
        excludeFromSemantics: true,
        errorBuilder: (BuildContext _, Object _, StackTrace? _) =>
            const SizedBox.shrink(),
      );
    } on FormatException {
      return const SizedBox.shrink();
    }
  }
}

// ---------------------------------------------------------------------------
// Access request decision

/// Grants or refuses an inspect/copy request (`POST /registry/enb-access-requests/decide`).
/// Granting needs the ENP's signature, taken from the saved ENB signature.
Future<bool?> showDecideAccessSheet(
  BuildContext context, {
  required NotarialBookClient client,
  required EnbAccessRequest request,
  required String? signature,
}) => showNbSheet<bool>(
  context,
  (BuildContext _) =>
      _DecideSheet(client: client, request: request, signature: signature),
);

class _DecideSheet extends StatefulWidget {
  const _DecideSheet({
    required this.client,
    required this.request,
    required this.signature,
  });

  final NotarialBookClient client;
  final EnbAccessRequest request;
  final String? signature;

  @override
  State<_DecideSheet> createState() => _DecideSheetState();
}

class _DecideSheetState extends State<_DecideSheet> {
  AppL10n get l10n => context.l10n;

  final TextEditingController _reason = TextEditingController();
  bool _busy = false;
  bool _refusing = false;
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _decide({required bool grant}) async {
    if (grant && widget.signature == null) {
      setState(() => _error = NbStrings.decideSignatureNeed(l10n));
      return;
    }
    if (!grant && _reason.text.trim().isEmpty) {
      setState(() => _error = NbStrings.decideRefusalNeed(l10n));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.client.decideAccessRequest(
        id: widget.request.id,
        grant: grant,
        refusalReason: grant ? null : _reason.text.trim(),
        signatureImage: grant ? widget.signature : null,
      );
      if (!mounted) return;
      Navigator.of(context).pop(true);
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(
            grant ? NbStrings.decideGranted(l10n) : NbStrings.decideRefused(l10n),
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _message(e, NbStrings.decideFailed(l10n));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final EnbAccessRequest r = widget.request;
    return _SheetFrame(
      title: NbStrings.decideTitle(l10n),
      body: <Widget>[
        QSoftCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                r.requesterName,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                '${accessTypeLabel(l10n, r.requestType)} · '
                '${NbStrings.detailAccessRequested(l10n)} ${formatManilaDate(r.requestedAt, l10n)}',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: AppSemanticColors.textSecondary,
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(r.lawfulPurpose, style: theme.textTheme.bodyMedium),
            ],
          ),
        ),
        if (_refusing) ...<Widget>[
          const SizedBox(height: AppSpacing.lg),
          QFormField(
            label: NbStrings.decideRefusalLabel(l10n),
            required: true,
            child: TextField(
              key: const Key('nb-decide-reason'),
              controller: _reason,
              enabled: !_busy,
              minLines: 3,
              maxLines: 5,
              decoration: _decoration(context),
            ),
          ),
        ] else if (widget.signature != null) ...<Widget>[
          const SizedBox(height: AppSpacing.lg),
          Text(
            NbStrings.sigCurrent(l10n),
            style: theme.textTheme.labelLarge?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          NbSignatureImage(dataUrl: widget.signature!, height: 64),
        ],
        if (_error != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          _InlineError(message: _error!),
        ],
      ],
      footer: _refusing
          ? <Widget>[
              QButton.secondary(
                label: NbStrings.cancel(l10n),
                onPressed: _busy
                    ? null
                    : () => setState(() => _refusing = false),
                disabledReason: NbStrings.incSaving(l10n),
              ),
              QButton.destructive(
                key: const Key('nb-decide-refuse-confirm'),
                label: NbStrings.decideRefuse(l10n),
                onPressed: () => _decide(grant: false),
                isLoading: _busy,
                loadingLabel: NbStrings.incSaving(l10n),
              ),
            ]
          : <Widget>[
              QButton.secondary(
                key: const Key('nb-decide-refuse'),
                label: NbStrings.decideRefuse(l10n),
                onPressed: _busy
                    ? null
                    : () => setState(() => _refusing = true),
                disabledReason: NbStrings.incSaving(l10n),
              ),
              QButton.primary(
                key: const Key('nb-decide-grant'),
                label: NbStrings.decideGrant(l10n),
                onPressed: () => _decide(grant: true),
                isLoading: _busy,
                loadingLabel: NbStrings.incSaving(l10n),
              ),
            ],
    );
  }
}

/// "Inspect", "Copy" or "Disposal".
String accessTypeLabel(AppL10n l10n, String type) => switch (type) {
  'copy' => NbStrings.requestCopy(l10n),
  'disposal' => NbStrings.requestDisposal(l10n),
  _ => NbStrings.requestInspect(l10n),
};

// ---------------------------------------------------------------------------

/// An error line with an icon, never colour alone (FORM RULE).
class _InlineError extends StatelessWidget {
  const _InlineError({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        const Icon(Icons.error_outline, size: 18, color: AppSurfaces.formError),
        const SizedBox(width: AppSpacing.xs),
        Expanded(
          child: Text(
            message,
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: AppSurfaces.formError),
          ),
        ),
      ],
    ),
  );
}

/// The server's sentence when it gave one, else [fallback].
String _message(Object error, String fallback) {
  if (error is BulkSyncException) return error.message;
  if (error is DioException) {
    final String m = enpError(error);
    return m.trim().isEmpty ? fallback : m;
  }
  return fallback;
}
