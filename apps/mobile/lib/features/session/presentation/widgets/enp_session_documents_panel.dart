import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/presentation/widgets/enp_plotter_flow.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/features/session/presentation/widgets/session_sheet_chrome.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Document preparation stays over the meeting so the media room stays connected.
///
/// **The rosters are the session's, not the panel's** (MUL-10). The panel used to read and
/// keep its own copy of every document's signers, beside the copy the signer's queue reads
/// on the same screen, and the session had to throw its copy away whenever the ENP chose a
/// document here so the two would not disagree. Now [readRoster] asks the session to read
/// one, and [rosterOf] reads what the session holds, so both lists draw one answer.
class EnpSessionDocumentsPanel extends StatefulWidget {
  const EnpSessionDocumentsPanel({
    super.key,
    required this.api,
    required this.meetingId,
    required this.onSelectDocument,
    required this.rosterOf,
    required this.readRoster,
    this.refresh,
    this.pages,
    this.plotter,
  });

  /// Where the QSIGN pages are. Null is this build's web portal.
  final QsignPages? pages;

  /// Opens the plotting page. Null is [runPlotter].
  final PlotterRunner? plotter;
  final EnpSessionDocuments api;
  final String meetingId;
  final ValueChanged<String> onSelectDocument;

  /// The session's roster for a document, or null before it has been read.
  final MeetingDocumentSigners? Function(String documentId) rosterOf;

  /// Has the session re-read a document's roster, reconciled with the signing provider.
  final Future<void> Function(String documentId) readRoster;

  /// Fires when the booking client shares a document into this meeting (CON-10): the list
  /// is read again, without the lawyer leaving the panel.
  final Listenable? refresh;

  @override
  State<EnpSessionDocumentsPanel> createState() =>
      _EnpSessionDocumentsPanelState();
}

class _EnpSessionDocumentsPanelState extends State<EnpSessionDocumentsPanel> {
  QsignPages get _pages => widget.pages ?? QsignPages.forBuild();
  PlotterRunner get _runPlotter => widget.plotter ?? runPlotter;

  List<Map<String, dynamic>> _documents = [];
  bool _busy = true;
  bool _editing = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    widget.refresh?.addListener(_onRefresh);
    _load();
  }

  /// Not while the lawyer is mid-edit: a reload would close the signer picker under them.
  void _onRefresh() {
    if (!mounted || _editing) return;
    unawaited(_load());
  }

  @override
  void dispose() {
    widget.refresh?.removeListener(_onRefresh);
    super.dispose();
  }

  Future<void> _load() async {
    await _run(() async {
      final docs = await widget.api.documents(widget.meetingId);
      for (final doc in docs) {
        await widget.readRoster(doc['fileObjectId'] as String);
      }
      if (mounted) setState(() => _documents = docs);
    });
  }

  Future<void> _run(Future<void> Function() action) async {
    if (mounted) {
      setState(() {
        _busy = true;
        _error = null;
      });
    }
    try {
      await action();
    } on Object catch (error) {
      if (mounted) {
        setState(
          () => _error = FailureCopy.of(
            context.l10n,
            FailureMapper.map(error),
          ).body,
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
          _editing = false;
        });
      }
    }
  }

  Future<void> _assign(String doc) async {
    await _run(() async {
      final everyone = await widget.api.participants(
        widget.meetingId,
        documentId: doc,
      );
      // "I'm not a signer" on this document: the uploader is not a choice, and an
      // assignment saved before that must not carry them back in (web's picker).
      final excluded = {
        for (final p in everyone)
          if (p['documentUploaderRequesterOnly'] == true) p['userId'],
      };
      final participants = [
        for (final p in everyone)
          if (!excluded.contains(p['userId'])) p,
      ];
      final saved = [
        for (final s in await widget.api.assignments(widget.meetingId, doc))
          if (!excluded.contains(s['userId'])) s,
      ];
      if (!mounted) return;
      setState(() => _editing = true);
      final selection = await showModalBottomSheet<List<Map<String, dynamic>>>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => _SignerPicker(participants: participants, saved: saved),
      );
      if (!mounted || selection == null) return;
      setState(() => _editing = false);
      await widget.api.assign(widget.meetingId, doc, selection);
      await _load();
    });
  }

  Future<void> _showClientId(String doc) async {
    await _run(() async {
      final id = await widget.api.clientKycId(widget.meetingId, doc);
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (_) => _ClientIdDialog(id: id),
      );
    });
  }

  /// Opens the QSIGN plotting page for [doc], then re-reads the document.
  ///
  /// The page saves and completes the fields itself; whichever way the visit ended, the
  /// roster is what says where the document stands.
  Future<void> _plot(String doc, String? name) async {
    await _run(() async {
      final Uri page = _pages.plot(
        appointmentId: widget.meetingId,
        documentFileId: doc,
        documentName: name,
      );
      setState(() => _editing = true);
      await _runPlotter(context, page);
      if (!mounted) return;
      setState(() => _editing = false);
      await _load();
    });
  }

  static bool _hasNoProject(
    Map<String, dynamic> doc,
    MeetingDocumentSigners? roster,
  ) =>
      (roster?.signingProjectId ??
          doc['doconchainProjectUuid'] ??
          doc['quicksignProjectId']) ==
      null;

  /// Web's "Initiate all": one signing project per document still without one.
  Future<void> _initiateAll(List<String> ids) => _run(() async {
    for (final String id in ids) {
      await widget.api.createProject(widget.meetingId, id);
    }
    await _load();
  });

  Future<void> _editFee(Map<String, dynamic> doc) async {
    final ({int fee, String? remarks})? entered =
        await showDialog<({int fee, String? remarks})>(
          context: context,
          builder: (_) => _FeeDialog(
            fee: (doc['feePhp'] as num?)?.toInt(),
            remarks: doc['feeRemarks'] as String?,
          ),
        );
    if (entered == null) return;
    await _run(() async {
      await widget.api.setFee(
        widget.meetingId,
        doc['fileObjectId'] as String,
        feePhp: entered.fee,
        remarks: entered.remarks,
      );
      await _load();
    });
  }

  Future<void> _delete(Map<String, dynamic> doc) async {
    final String name =
        doc['documentName'] as String? ?? context.l10n.enpSessionDocsDocument;
    final bool yes = await QConfirmationDialog.show(
      context,
      title: 'Delete document?',
      consequence:
          'Remove "$name" from this session. This cannot be undone. You can '
          'only delete documents that do not have signers assigned yet.',
      confirmLabel: 'Delete document',
      cancelLabel: 'Keep it',
    );
    if (!yes) return;
    await _run(() async {
      await widget.api.remove(widget.meetingId, doc['fileObjectId'] as String);
      await _load();
    });
  }

  List<String> get _uninitiated => <String>[
    for (final doc in _documents)
      if (_hasNoProject(doc, widget.rosterOf(doc['fileObjectId'] as String)))
        doc['fileObjectId'] as String,
  ];

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SizedBox(
      height: MediaQuery.sizeOf(context).height * .9,
      child: Column(
        children: [
          SessionSheetHeader(
            icon: QIcons.documents,
            title: context.l10n.enpSessionDocsTitle,
            closeTooltip: context.l10n.enpSessionDocsClose,
            hasClose: true,
            onClose: _busy ? null : () => Navigator.pop(context),
          ),
          if (_busy && !_editing) const LinearProgressIndicator(),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Text(
                _error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(AppSpacing.md),
                children: [
                  if (_documents.isEmpty && !_busy)
                    Text(context.l10n.enpSessionDocsEmpty),
                  if (_uninitiated.length > 1)
                    FilledButton(
                      key: const Key('session-initiate-all'),
                      onPressed: _busy
                          ? null
                          : () => _initiateAll(_uninitiated),
                      child: Text('Initiate all (${_uninitiated.length})'),
                    ),
                  for (final doc in _documents) _card(doc),
                  TextButton.icon(
                    onPressed: _busy ? null : _load,
                    icon: const Icon(Icons.refresh),
                    label: Text(context.l10n.enpSessionDocsRefresh),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _card(Map<String, dynamic> doc) {
    final id = doc['fileObjectId'] as String;
    final roster = widget.rosterOf(id) ?? const MeetingDocumentSigners.empty();
    final hasProject =
        (roster.signingProjectId ??
            doc['doconchainProjectUuid'] ??
            doc['quicksignProjectId']) !=
        null;
    final signers = roster.signers;
    final plotted = roster.plotCompletedAt != null;
    final complete = roster.completed;
    final ThemeData theme = Theme.of(context);
    final Color statusInk = complete
        ? context.semanticColors.success
        : theme.colorScheme.onSurfaceVariant;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.sm),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ExcludeSemantics(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: theme.colorScheme.surfaceContainerHighest,
                      borderRadius: AppRadius.controlAll,
                    ),
                    child: const Padding(
                      padding: EdgeInsets.all(AppSpacing.xs),
                      child: QIcon(QIcons.file, size: AppSizing.iconMd),
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        doc['documentName'] as String? ??
                            context.l10n.enpSessionDocsDocument,
                        style: theme.textTheme.titleMedium,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        complete
                            ? context.l10n.enpSessionDocsSigningComplete
                            : plotted
                            ? context.l10n.enpSessionDocsSignatureFieldsSaved
                            : context
                                  .l10n
                                  .enpSessionDocsPrepareSignatureFieldsFor,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: statusInk,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            for (final signer in signers)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: Text(
                  '${signer.displayName} · ${_roleWord(context.l10n, signer.role)} · ${_statusWord(context.l10n, signer.turn)}',
                ),
              ),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton(
                  key: Key('session-client-id-$id'),
                  onPressed: _busy ? null : () => _showClientId(id),
                  child: const Text('View client ID'),
                ),
                if (!complete)
                  TextButton(
                    key: Key('session-edit-fee-$id'),
                    onPressed: _busy ? null : () => _editFee(doc),
                    child: const Text('Edit fee'),
                  ),
                if (signers.isEmpty && !complete)
                  TextButton(
                    key: Key('session-delete-document-$id'),
                    onPressed: _busy ? null : () => _delete(doc),
                    child: const Text('Delete'),
                  ),
                if (!hasProject)
                  FilledButton(
                    onPressed: _busy
                        ? null
                        : () => _run(() async {
                            await widget.api.createProject(
                              widget.meetingId,
                              id,
                            );
                            await _load();
                          }),
                    child: Text(context.l10n.enpSessionDocsCreateProject),
                  ),
                if (hasProject && !plotted && !complete)
                  OutlinedButton(
                    onPressed: _busy ? null : () => _assign(id),
                    child: Text(context.l10n.enpSessionDocsAssignSigners),
                  ),
                if (hasProject && !complete)
                  FilledButton(
                    onPressed: _busy || signers.isEmpty
                        ? null
                        : () => _plot(id, doc['documentName'] as String?),
                    child: Text(context.l10n.enpSessionDocsPlotFields),
                  ),
                if (plotted || complete)
                  OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () {
                            widget.onSelectDocument(id);
                            Navigator.pop(context);
                          },
                    child: Text(context.l10n.enpSessionDocsOpenStatus),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// A document's notarization fee. Zero needs a note for the notarial book.
class _FeeDialog extends StatefulWidget {
  const _FeeDialog({this.fee, this.remarks});

  final int? fee;
  final String? remarks;

  @override
  State<_FeeDialog> createState() => _FeeDialogState();
}

class _FeeDialogState extends State<_FeeDialog> {
  late final TextEditingController _fee = TextEditingController(
    text: widget.fee?.toString() ?? '',
  );
  late final TextEditingController _remarks = TextEditingController(
    text: widget.remarks ?? '',
  );

  @override
  void dispose() {
    _fee.dispose();
    _remarks.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final int? fee = int.tryParse(_fee.text.trim());
    final String remarks = _remarks.text.trim();
    final bool valid =
        fee != null && fee >= 0 && (fee > 0 || remarks.isNotEmpty);
    return AlertDialog(
      scrollable: true,
      title: const Text('Notarization fee'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        spacing: AppSpacing.sm,
        children: <Widget>[
          TextField(
            key: const Key('session-fee-amount'),
            controller: _fee,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(labelText: 'Fee (PHP)'),
            onChanged: (_) => setState(() {}),
          ),
          TextField(
            key: const Key('session-fee-remarks'),
            controller: _remarks,
            maxLength: 500,
            decoration: const InputDecoration(
              labelText: 'Note (required when the fee is zero)',
            ),
            onChanged: (_) => setState(() {}),
          ),
        ],
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        FilledButton(
          key: const Key('session-fee-save'),
          onPressed: valid
              ? () => Navigator.of(
                  context,
                ).pop((fee: fee, remarks: remarks.isEmpty ? null : remarks))
              : null,
          child: const Text('Save fee'),
        ),
      ],
    );
  }
}

/// The client's ID scans, from short-lived signed links. Screen capture is blocked, as
/// on the meeting behind it.
class _ClientIdDialog extends StatelessWidget {
  const _ClientIdDialog({required this.id});

  final Map<String, dynamic> id;

  @override
  Widget build(BuildContext context) {
    final sides = <(String, String)>[
      for (final (label, key) in const [('Front', 'front'), ('Back', 'back')])
        if (id[key] case {'url': final String url}) (label, url),
    ];
    final type = id['governmentIdType'] as String?;
    return QProtectedSurface(
      surfaceId: 'notarial_session',
      child: AlertDialog(
        scrollable: true,
        title: Text(id['clientName'] as String? ?? 'Client ID'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (type != null && type.isNotEmpty) Text(type),
            if (sides.isEmpty) const Text('No ID on file for this document.'),
            for (final (label, url) in sides) ...[
              const SizedBox(height: AppSpacing.sm),
              Text(label),
              SizedBox(
                width: double.maxFinite,
                child: Image.network(
                  url,
                  fit: BoxFit.contain,
                  semanticLabel: 'Client ID, ${label.toLowerCase()}',
                  errorBuilder: (_, _, _) =>
                      const Text('This image could not be loaded.'),
                ),
              ),
            ],
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }
}

/// The server's own word for a signer's place, as this panel has always shown it.
/// A signer's turn, in the words web uses for the same list (MQA-10, iOS 11/3: these
/// were raw English, outside the catalogue).
String _statusWord(AppL10n l10n, SignerTurn turn) => switch (turn) {
  SignerTurn.signed => l10n.enpSessionDocsTurnSigned,
  SignerTurn.current => l10n.enpSessionDocsTurnCurrent,
  SignerTurn.waiting => l10n.enpSessionDocsTurnWaiting,
};

/// A signer role as the user reads it; the wire value is the key (it showed as
/// "principal" in the signer picker and the list).
String _roleWord(AppL10n l10n, String role) => switch (role) {
  'principal' => l10n.enbRolePrincipal,
  'witness' => l10n.enbRoleWitness,
  'notary' => l10n.ienSignRoleNotary,
  _ => role,
};

class _SignerPicker extends StatefulWidget {
  const _SignerPicker({required this.participants, required this.saved});
  final List<Map<String, dynamic>> participants;
  final List<Map<String, dynamic>> saved;
  @override
  State<_SignerPicker> createState() => _SignerPickerState();
}

class _SignerPickerState extends State<_SignerPicker> {
  late final List<Map<String, dynamic>> _selected = [
    for (final s
        in [...widget.saved]..sort(
          (a, b) =>
              (a['signingOrder'] as int).compareTo(b['signingOrder'] as int),
        ))
      {
        'userId': s['userId'],
        'role': s['role'],
        if (s['appearanceMode'] != null) 'appearanceMode': s['appearanceMode'],
      },
  ];

  @override
  void initState() {
    super.initState();
    // Match the web picker: the session ENP is always included as notary.
    for (final p in widget.participants.where((p) => p['role'] == 'enp')) {
      final existing = _selected.where((s) => s['userId'] == p['userId']);
      if (existing.isEmpty) {
        _selected.add({'userId': p['userId'], 'role': 'notary'});
      } else {
        existing.first['role'] = 'notary';
      }
    }
    _normalizeOrder();
  }

  // Keep selection order within each role while fixing the role boundaries.
  void _normalizeOrder() {
    final ordered = [
      ..._selected.where((s) => s['role'] == 'principal'),
      ..._selected.where((s) => s['role'] == 'witness'),
      ..._selected.where((s) => s['role'] == 'notary'),
    ];
    _selected
      ..clear()
      ..addAll(ordered);
  }

  bool _isNotary(Map<String, dynamic> p) =>
      p['role'] == 'enp' ||
      _selected.any((s) => s['userId'] == p['userId'] && s['role'] == 'notary');

  bool _canMove(int index, int offset) {
    final target = index + offset;
    return target >= 0 &&
        target < _selected.length &&
        _selected[index]['role'] != 'notary' &&
        _selected[index]['role'] == _selected[target]['role'];
  }

  bool get _canSave =>
      _selected.any((s) => s['role'] == 'principal') &&
      _selected.any((s) => s['role'] == 'notary');

  @override
  Widget build(BuildContext context) => SizedBox(
    height: MediaQuery.sizeOf(context).height * .85,
    child: Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            children: [
              // In the list, not above it (MQA-10, 200% on 375x667): pinned, the heading
              // and its help took the sheet's whole height and the column overflowed.
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(context.l10n.enpSessionDocsAssignSigners),
                subtitle: Text(context.l10n.enpSessionDocsAssignHelp),
              ),
              // Why Save is off, read before the list rather than pinned over it: at 200%
              // the pinned line and the button alone outgrew the sheet.
              if (!_canSave)
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                  child: Text(context.l10n.enpSessionDocsSelectRequired),
                ),
              for (final p in [
                ...widget.participants.where((p) => !_isNotary(p)),
                ...widget.participants.where(_isNotary),
              ])
                CheckboxListTile(
                  title: Text(p['displayName'] as String? ?? ''),
                  subtitle: Text(
                    _isNotary(p)
                        ? context.l10n.enpSessionDocsNotaryAlwaysSignsLast
                        : p['pendingJoin'] == true
                        ? context.l10n.enpSessionDocsWaitingForThisParticipant
                        : p['email'] as String? ?? '',
                  ),
                  value: _selected.any((s) => s['userId'] == p['userId']),
                  onChanged: p['pendingJoin'] == true || _isNotary(p)
                      ? null
                      : (checked) => setState(() {
                          if (checked == true) {
                            _selected.add({
                              'userId': p['userId'],
                              'role': p['role'] == 'enp'
                                  ? 'notary'
                                  : p['intendedSignerRole'] ?? 'principal',
                              if (p['appearanceMode'] != null)
                                'appearanceMode': p['appearanceMode'],
                            });
                          } else {
                            _selected.removeWhere(
                              (s) => s['userId'] == p['userId'],
                            );
                          }
                          _normalizeOrder();
                        }),
                ),
              const Divider(),
              for (var i = 0; i < _selected.length; i++) _selectedRow(i),
            ],
          ),
        ),
        Padding(
          // The bottom inset too (MQA-10 walk, 10/29): `useSafeArea` pads only the top and
          // sides, and the help pill floating there cut Save to "Save signer assign".
          padding: EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.md + MediaQuery.paddingOf(context).bottom,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              FilledButton(
                onPressed: !_canSave
                    ? null
                    : () {
                        _normalizeOrder();
                        Navigator.pop(context, _selected);
                      },
                child: Text(context.l10n.enpSessionDocsSaveAssignments),
              ),
            ],
          ),
        ),
      ],
    ),
  );
  Widget _selectedRow(int i) {
    final s = _selected[i];
    final matches = widget.participants.where(
      (p) => p['userId'] == s['userId'],
    );
    final person = matches.isEmpty ? null : matches.first;
    return Padding(
      key: ValueKey('signer-order-${s['userId']}'),
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.l10n.enpSessionDocsSignerPosition(
              i + 1,
              '${person?['displayName'] ?? s['userId']}',
            ),
          ),
          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  initialValue: s['role'] as String,
                  items: [
                    for (final role
                        in (person?['role'] == 'enp' || s['role'] == 'notary')
                            ? ['notary']
                            : ['principal', 'witness'])
                      DropdownMenuItem(
                        value: role,
                        child: Text(_roleWord(context.l10n, role)),
                      ),
                  ],
                  onChanged: (value) {
                    if (value != null) {
                      setState(() {
                        s['role'] = value;
                        _normalizeOrder();
                      });
                    }
                  },
                ),
              ),
              IconButton(
                tooltip: context.l10n.enpSessionDocsMoveEarlier,
                onPressed: !_canMove(i, -1)
                    ? null
                    : () => setState(() {
                        _selected.insert(i - 1, _selected.removeAt(i));
                      }),
                icon: const Icon(Icons.arrow_upward),
              ),
              IconButton(
                tooltip: context.l10n.enpSessionDocsMoveLater,
                onPressed: !_canMove(i, 1)
                    ? null
                    : () => setState(() {
                        _selected.insert(i + 1, _selected.removeAt(i));
                      }),
                icon: const Icon(Icons.arrow_downward),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
