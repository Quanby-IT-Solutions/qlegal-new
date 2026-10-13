import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';
import 'package:mobile/core/theme/app_tokens.dart';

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
  });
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
      final participants = await widget.api.participants(widget.meetingId);
      final saved = await widget.api.assignments(widget.meetingId, doc);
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

  Future<void> _plot(String doc) async {
    await _run(() async {
      final link = await widget.api.plotLink(widget.meetingId, doc);
      if (!mounted) return;
      setState(() => _editing = true);
      final returned = await Navigator.of(context).push<String>(
        MaterialPageRoute(
          fullscreenDialog: true,
          builder: (plotContext) => Scaffold(
            body: SessionSigningSheet(
              title: plotContext.l10n.enpSessionDocsPlotFields,
              isPlotting: true,
              signUrl: link,
              refusal: null,
              onOutcome: (_) {},
              onProviderReturn: (url) => Navigator.of(plotContext).pop(url),
              onClose: () => Navigator.of(plotContext).pop(),
            ),
          ),
        ),
      );
      if (!mounted) return;
      final ending = returned == null ? null : DocusignReturn.parse(returned);
      // Save/cancel/discard must never send the envelope via plot-complete.
      if (ending?.event != null && !plotReturnSent(returned!)) {
        setState(
          () =>
              _error = context.l10n.enpSessionDocsPlottingClosedWithoutSending,
        );
        return;
      }
      final sent = returned != null && plotReturnSent(returned);
      final confirm =
          sent ||
          await showDialog<bool>(
                context: context,
                builder: (ctx) => AlertDialog(
                  title: Text(ctx.l10n.enpSessionDocsConfirmPlotTitle),
                  content: Text(ctx.l10n.enpSessionDocsConfirmPlotBody),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.pop(ctx, false),
                      child: Text(ctx.l10n.enpSessionDocsNotYet),
                    ),
                    FilledButton(
                      onPressed: () => Navigator.pop(ctx, true),
                      child: Text(ctx.l10n.enpSessionDocsYesSent),
                    ),
                  ],
                ),
              ) ==
              true;
      if (!mounted || !confirm) return;
      setState(() => _editing = false);
      await widget.api.confirmPlot(widget.meetingId, doc);
      await _load();
    });
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SizedBox(
      height: MediaQuery.sizeOf(context).height * .9,
      child: Column(
        children: [
          ListTile(
            title: Text(context.l10n.enpSessionDocsTitle),
            trailing: IconButton(
              tooltip: context.l10n.enpSessionDocsClose,
              onPressed: _busy ? null : () => Navigator.pop(context),
              icon: const Icon(Icons.close),
            ),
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
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              doc['documentName'] as String? ??
                  context.l10n.enpSessionDocsDocument,
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              complete
                  ? context.l10n.enpSessionDocsSigningComplete
                  : plotted
                  ? context.l10n.enpSessionDocsSignatureFieldsSaved
                  : context.l10n.enpSessionDocsPrepareSignatureFieldsFor,
            ),
            for (final signer in signers)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: Text(
                  '${signer.displayName} · ${signer.role} · ${_statusWord(signer.turn)}',
                ),
              ),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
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
                        : () => _plot(id),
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

/// The server's own word for a signer's place, as this panel has always shown it.
String _statusWord(SignerTurn turn) => switch (turn) {
  SignerTurn.signed => 'signed',
  SignerTurn.current => 'current',
  SignerTurn.waiting => 'pending',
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
        ListTile(
          title: Text(context.l10n.enpSessionDocsAssignSigners),
          subtitle: Text(context.l10n.enpSessionDocsAssignHelp),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            children: [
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
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (!_canSave)
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                  child: Text(context.l10n.enpSessionDocsSelectRequired),
                ),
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
                      DropdownMenuItem(value: role, child: Text(role)),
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
