import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/enp_ien_anchor_step.dart';
import 'package:mobile/features/enp/presentation/enp_ien_link_handoff.dart';
import 'package:mobile/features/enp/presentation/enp_ien_seal_step.dart';
import 'package:mobile/features/session/presentation/widgets/enp_plotter_flow.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notary prepares an in-person session on the phone (IEN-6, PAL-138).
///
/// One card per document, in the review's own order, mirroring the web's
/// `IenReviewDocumentsPanel` and `IenReviewDocumentCard`. Each card walks three steps
/// (save signers, place signature fields, prepare the session) and **derives its current
/// step from the server's project**, so a notary who comes back later resumes in place.
///
/// Reached with a review request id (the appointment detail) or with a QuickSign project id
/// (a row on the In-person sessions tab, which carries no review id; the review is found by
/// the project it owns).
class EnpIenSessionScreen extends ConsumerStatefulWidget {
  const EnpIenSessionScreen({
    super.key,
    required this.sessionEnpEmail,
    this.reviewRequestId,
    this.projectId,
  }) : assert(
         reviewRequestId != null || projectId != null,
         'Open with a review request or a project',
       );

  /// The signed-in notary's email. The project lists them as a signer, so they are
  /// left out of the "extra notaries" count.
  final String sessionEnpEmail;
  final String? reviewRequestId;
  final String? projectId;

  @override
  ConsumerState<EnpIenSessionScreen> createState() =>
      _EnpIenSessionScreenState();
}

class _EnpIenSessionScreenState extends ConsumerState<EnpIenSessionScreen> {
  List<IenDocumentRow> _rows = const [];
  bool _loading = true;
  String? _error;
  int _refresh = 0;
  String? _reviewId;
  bool _needsPrepare = false;
  bool _preparing = false;
  String? _prepareMessage;
  bool _prepareIsInfo = false;

  @override
  void initState() {
    super.initState();
    unawaited(Future<void>.microtask(_load));
  }

  Future<void> _load() async {
    if (!mounted) return;
    final l10n = context.l10n;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final api = ref.read(enpAppointmentsClientProvider);
      EnpRecord? review;
      final reviewId = widget.reviewRequestId;
      if (reviewId != null) {
        review = await api.review(reviewId);
      } else {
        final all = await api.reviews();
        for (final candidate in all) {
          final owns = candidate
              .objects('files')
              .any((f) => f['quicksignProjectId'] == widget.projectId);
          if (owns) {
            review = candidate;
            break;
          }
        }
      }
      final rows = review != null
          ? ienDocumentRows(
              review,
              fallbackTitle: (n) => l10n.enpIenDocumentFallback(n),
            )
          : [
              IenDocumentRow(
                projectId: widget.projectId!,
                title: l10n.enpIenDocumentFallback(1),
                notarizationType: 'acknowledgment',
                slots: IenQuoteSlots.fromRoles(const ['enp', 'principal']),
              ),
            ];
      final client = ref.read(enpIenSessionClientProvider);
      final projects = await Future.wait([
        for (final r in rows) client.project(r.projectId),
      ]);
      if (!mounted) return;
      setState(() {
        _reviewId = review?.id;
        _needsPrepare = projects.any((p) => p.needsPrepare);
        _rows = rows;
        _refresh++;
      });
    } on Object catch (e) {
      if (mounted) setState(() => _error = enpError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// The web's "Initiate Signing Process", above the cards: nothing can be plotted until
  /// each document has a provider project.
  Future<void> _prepare() async {
    if (_preparing) return;
    final l10n = context.l10n;
    setState(() {
      _preparing = true;
      _prepareMessage = null;
    });
    try {
      final client = ref.read(enpIenSessionClientProvider);
      final reviewId = _reviewId;
      if (reviewId != null) {
        await client.prepareReview(reviewId);
      } else {
        await client.initiateProject(widget.projectId!);
      }
      await _load();
      if (mounted) {
        ScaffoldMessenger.maybeOf(
          context,
        )?.showSnackBar(SnackBar(content: Text(l10n.enpIenPrepareDone)));
      }
    } on Object catch (e) {
      final message = enpError(e);
      if (mounted) {
        setState(() {
          _prepareMessage = message;
          // Profile commission gaps are setup guidance, not failures (as on the web).
          _prepareIsInfo = RegExp(
            'roll number and NPN commission number',
            caseSensitive: false,
          ).hasMatch(message);
        });
      }
    } finally {
      if (mounted) setState(() => _preparing = false);
    }
  }

  Widget _prepareStep() {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Semantics(
              header: true,
              child: Text(
                l10n.enpIenPrepareTitle,
                style: theme.textTheme.titleMedium,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.enpIenPrepareBody),
            if (_prepareMessage != null) ...[
              const SizedBox(height: AppSpacing.xs),
              Semantics(
                liveRegion: true,
                child: Text(
                  _prepareMessage!,
                  style: _prepareIsInfo
                      ? null
                      : TextStyle(color: theme.colorScheme.error),
                ),
              ),
            ],
            const SizedBox(height: AppSpacing.xs),
            _preparing
                ? QButton.primary(
                    label: l10n.enpIenPrepareButton,
                    onPressed: _prepare,
                    isLoading: true,
                    loadingLabel: l10n.enpIenPreparingDocuments,
                  )
                : FilledButton(
                    onPressed: _prepare,
                    child: Text(l10n.enpIenPrepareButton),
                  ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.enpIenTitle)),
      body: RefreshIndicator(
        onRefresh: _load,
        // A column in a scroll view, not a lazy list: a card scrolled out of sight must
        // keep what the notary has typed and not yet saved.
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(AppSpacing.md),
          child: QReadableWidth(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_loading && _rows.isEmpty)
                  const Center(child: CircularProgressIndicator()),
                if (_error != null) ...[
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      _error!,
                      style: TextStyle(color: theme.colorScheme.error),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  OutlinedButton(
                    onPressed: _loading ? null : _load,
                    child: Text(l10n.enpIenRetry),
                  ),
                ],
                if (_needsPrepare)
                  // The same gap the document cards keep below them: the card theme has no
                  // margin, so without it the two cards touch.
                  Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.md),
                    child: _prepareStep(),
                  ),
                if (!_loading && _error == null && _rows.isEmpty)
                  Text(l10n.enpIenNoDocuments),
                for (final row in _rows)
                  Padding(
                    padding: const EdgeInsets.only(bottom: AppSpacing.md),
                    child: IenDocumentCard(
                      key: ValueKey(row.projectId),
                      row: row,
                      sessionEnpEmail: widget.sessionEnpEmail,
                      refreshTick: _refresh,
                      locked: _preparing,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Three text fields for one signer.
class _SignerFields {
  _SignerFields(VoidCallback onChanged)
    : first = TextEditingController(),
      last = TextEditingController(),
      email = TextEditingController() {
    first.addListener(onChanged);
    last.addListener(onChanged);
    email.addListener(onChanged);
  }
  final TextEditingController first, last, email;

  IenSigner get value =>
      IenSigner(firstName: first.text, lastName: last.text, email: email.text);

  void set(IenSigner s) {
    first.text = s.firstName;
    last.text = s.lastName;
    email.text = s.email;
  }

  void dispose() {
    first.dispose();
    last.dispose();
    email.dispose();
  }
}

enum _StepState { done, next, waiting }

/// Which action is in flight, so its own button shows the progress.
enum _Action { saveSigners, plot, finalise, send }

/// One document's card. Public so tests can pump it alone.
class IenDocumentCard extends ConsumerStatefulWidget {
  const IenDocumentCard({
    super.key,
    required this.row,
    required this.sessionEnpEmail,
    this.refreshTick = 0,
    this.locked = false,
  });
  final IenDocumentRow row;
  final String sessionEnpEmail;

  /// Changes when the list is pulled to refresh; the card reads its project again.
  final int refreshTick;

  /// The screen is preparing the projects, so this card's actions wait.
  final bool locked;

  @override
  ConsumerState<IenDocumentCard> createState() => _IenDocumentCardState();
}

class _IenDocumentCardState extends ConsumerState<IenDocumentCard> {
  IenProject? _project;
  bool _loading = true;
  bool _busy = false;
  _Action? _active;
  bool _dirty = false;
  bool _hydrating = false;
  bool _editing = false;
  String? _error;

  /// A calm note under the steps, for an outcome that is not a failure.
  String? _info;

  /// The anchor step reports captured-and-fresh here (the web's `enpAnchorReady`).
  bool _anchorReady = false;

  /// Pre-signed: every party has confirmed the statement, or the notary has sealed. Until
  /// then the card offers the anchor and the QR (IEN-7 on a pre-signed document).
  bool _preSignedCheckInDone = false;

  /// What the last send answered, which carries the server-built sign links.
  IenSendResult? _sendResult;

  late final List<_SignerFields> _principals = _fields(
    widget.row.slots.additionalPrincipals,
  );
  late final List<_SignerFields> _enps = _fields(
    widget.row.slots.additionalEnps,
  );
  late final List<_SignerFields> _witnesses = _fields(
    widget.row.slots.witnesses,
  );

  List<_SignerFields> _fields(int n) => [
    for (var i = 0; i < n; i++) _SignerFields(_onField),
  ];

  void _onField() {
    if (_hydrating || !mounted) return;
    setState(() => _dirty = true);
  }

  EnpIenSessionClient get _client => ref.read(enpIenSessionClientProvider);
  IenQuoteSlots get _slots => widget.row.slots;

  @override
  void initState() {
    super.initState();
    unawaited(Future<void>.microtask(_load));
  }

  @override
  void didUpdateWidget(IenDocumentCard old) {
    super.didUpdateWidget(old);
    if (old.refreshTick != widget.refreshTick) unawaited(_load());
  }

  @override
  void dispose() {
    for (final f in [..._principals, ..._enps, ..._witnesses]) {
      f.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final project = await _client.project(widget.row.projectId);
      if (!mounted) return;
      setState(() {
        _project = project;
        _error = null;
        _hydrate(project);
      });
    } on Object catch (e) {
      if (mounted) setState(() => _error = _message(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// Fills the forms from the saved project, unless the notary is mid-edit.
  void _hydrate(IenProject p) {
    if (_dirty) return;
    _hydrating = true;
    void fill(List<_SignerFields> forms, List<IenSigner> saved) {
      for (var i = 0; i < forms.length; i++) {
        forms[i].set(i < saved.length ? saved[i] : const IenSigner());
      }
    }

    fill(_principals, p.savedAdditionalPrincipals());
    fill(_enps, p.savedAdditionalEnps(widget.sessionEnpEmail));
    fill(_witnesses, p.savedWitnesses());
    _hydrating = false;
  }

  String _message(Object e) => ienErrorCode(e) == 'SIGNER_NOT_REGISTERED'
      ? context.l10n.enpIenSignerNotRegistered
      : enpError(e);

  Future<void> _run(Future<void> Function() action, [_Action? which]) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _active = which;
      _error = null;
      _info = null;
    });
    try {
      await action();
    } on Object catch (e) {
      if (mounted) setState(() => _error = _message(e));
    } finally {
      if (mounted) {
        setState(() {
          _busy = false;
          _active = null;
        });
      }
    }
  }

  bool get _formComplete => [
    ..._principals,
    ..._enps,
    ..._witnesses,
  ].every((f) => f.value.isComplete);

  bool get _signersSaved =>
      _project?.signersSavedFor(_slots, widget.sessionEnpEmail) ?? false;

  Future<void> _saveSigners() => _run(() async {
    final saved = await _client.setQuoteSigners(
      widget.row.projectId,
      additionalPrincipals: [for (final f in _principals) f.value],
      additionalEnps: [for (final f in _enps) f.value],
      witnesses: [for (final f in _witnesses) f.value],
    );
    if (!mounted) return;
    final l10n = context.l10n;
    setState(() {
      _project = saved;
      _dirty = false;
      _editing = false;
      _hydrate(saved);
    });
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(l10n.enpIenSignersSaved)));
  }, _Action.saveSigners);

  Future<void> _plot() => _run(() async {
    final id = widget.row.projectId;
    final String link;
    try {
      link = await _client.plotLink(id);
    } on Object catch (e) {
      // The server passes DocOnChain's refusal through as text, e.g. "Could not open
      // DocOnChain plotter: DC plot link 400: {"message":{"message":"Project has already
      // been sent."}}". Never show that raw.
      final raw = enpError(e);
      if (!mounted) return;
      final l10n = context.l10n;
      if (raw.contains('already been sent')) {
        // Sent already (from the web, or before the app heard back): the fields are
        // placed and the provider will not reopen them, so the step is done.
        try {
          await _client.plotComplete(id);
        } on Object {
          // Already recorded, or the reload below says what the server holds.
        }
        await _load();
        if (mounted) setState(() => _info = l10n.enpIenPlotAlreadySent);
        return;
      }
      if (raw.startsWith('Could not open DocOnChain plotter')) {
        setState(() => _error = l10n.enpIenPlotOpenFailed);
        return;
      }
      rethrow;
    }
    if (!mounted) return;
    final result = await ref.read(plotterRunnerProvider)(context, link);
    if (!mounted) return;
    if (result == PlotterResult.closedWithoutSending) {
      setState(
        () => _error = context.l10n.enpSessionDocsPlottingClosedWithoutSending,
      );
      return;
    }
    if (result != PlotterResult.confirmed) return;
    await _client.plotComplete(id);
    await _load();
  }, _Action.plot);

  Future<void> _finalise() => _run(() async {
    final id = widget.row.projectId;
    try {
      await _client.finalizePrepare(
        id,
        title: widget.row.title,
        notarizationType: widget.row.notarizationType,
      );
    } on Object {
      // The endpoint can book the appointment and still throw. If the project now
      // carries one, the session is prepared and a second tap would be wrong (the web
      // card does the same).
      final again = await _client.project(id);
      if (!again.prepared) rethrow;
    }
    await _load();
    if (!mounted) return;
    final l10n = context.l10n;
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(l10n.enpIenFinalised)));
  }, _Action.finalise);

  /// The web's "Send sign links": finalize again without `prepareOnly`.
  Future<void> _send() => _run(() async {
    final id = widget.row.projectId;
    IenSendResult? result;
    try {
      result = await _client.sendLinks(
        id,
        title: widget.row.title,
        notarizationType: widget.row.notarizationType,
      );
    } on Object {
      // The endpoint can send the links and still throw. If the project now says they
      // went out, a second tap would be wrong (the web card does the same).
      final again = await _client.project(id);
      if (!again.linksSent) rethrow;
    }
    if (mounted) setState(() => _sendResult = result);
    await _load();
    if (!mounted) return;
    final l10n = context.l10n;
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(l10n.enpIenLinksSent)));
  }, _Action.send);

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final project = _project;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Semantics(
              header: true,
              child: Text(widget.row.title, style: theme.textTheme.titleMedium),
            ),
            const SizedBox(height: AppSpacing.sm),
            if (_loading && project == null)
              const LinearProgressIndicator()
            else if (project == null)
              OutlinedButton(
                onPressed: () {
                  setState(() => _loading = true);
                  unawaited(_load());
                },
                child: Text(l10n.enpIenRetry),
              )
            else
              ..._steps(project),
            if (_error != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Semantics(
                liveRegion: true,
                child: Text(
                  _error!,
                  style: TextStyle(color: theme.colorScheme.error),
                ),
              ),
            ],
            if (_info != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Semantics(
                liveRegion: true,
                child: Text(
                  _info!,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  String _stateWord(_StepState s) => switch (s) {
    _StepState.done => context.l10n.enpIenStatusDone,
    _StepState.next => context.l10n.enpIenStatusNext,
    _StepState.waiting => context.l10n.enpIenStatusWaiting,
  };

  Widget _heading(String title, _StepState state) => Padding(
    padding: const EdgeInsets.only(top: AppSpacing.sm, bottom: AppSpacing.xs),
    child: Semantics(
      header: true,
      label: '$title, ${_stateWord(state)}',
      excludeSemantics: true,
      child: Row(
        children: [
          Expanded(
            child: Text(title, style: Theme.of(context).textTheme.titleSmall),
          ),
          Text(
            _stateWord(state),
            style: Theme.of(context).textTheme.labelMedium,
          ),
        ],
      ),
    ),
  );

  List<Widget> _steps(IenProject p) {
    final l10n = context.l10n;
    final step = p.step(_slots, widget.sessionEnpEmail);
    final signersState = step == IenStep.signers
        ? _StepState.next
        : _StepState.done;
    final plotState = p.plotDone
        ? _StepState.done
        : step == IenStep.plot
        ? _StepState.next
        : _StepState.waiting;
    final finaliseState = p.prepared
        ? _StepState.done
        : step == IenStep.finalise
        ? _StepState.next
        : _StepState.waiting;
    final locked = p.signersLocked;
    final plotLocked = p.prepared && !p.isPreSigned;
    final signersReady = _signersSaved && !_dirty;

    return [
      _heading(l10n.enpIenStepSigners, signersState),
      ..._signersBody(p, locked),
      _heading(l10n.enpIenStepPlot, plotState),
      if (!p.plotReady && !p.plotDone)
        Text(l10n.enpIenPlotNotReady)
      else if (p.plotDone)
        Text(l10n.enpIenPlotDone)
      else if (!signersReady)
        Text(l10n.enpIenPlotSaveFirst)
      else
        Text(l10n.enpIenPlotIntro),
      if (plotLocked)
        Text(l10n.enpIenPlotLocked)
      else
        _action(
          label: p.plotDone ? l10n.enpIenPlotReopen : l10n.enpIenPlotButton,
          filled: !p.plotDone,
          onPressed: _idle && p.plotReady && signersReady ? _plot : null,
          which: _Action.plot,
          busyLabel: l10n.enpIenOpeningPlotter,
        ),
      _heading(l10n.enpIenStepFinalise, finaliseState),
      if (p.prepared)
        Text(l10n.enpIenFinalised)
      else if (!p.plotDone)
        Text(l10n.enpIenFinaliseNeedsPlot)
      else
        Text(l10n.enpIenFinalisePrompt),
      if (!p.prepared)
        _action(
          label: l10n.enpIenFinaliseButton,
          filled: true,
          onPressed: _idle && p.plotDone && signersReady ? _finalise : null,
          which: _Action.finalise,
          busyLabel: l10n.enpIenPreparingSession,
        )
      else if (p.isPreSigned)
        ..._preSignedAfterPrepare(p)
      else
        ..._liveAfterPrepare(p),
    ];
  }

  /// Sign and seal, the pre-signed seal, the notarial book and the completed state
  /// (IEN-8, PAL-140). The step reads the roster itself and keeps reading while the
  /// session is open.
  Widget _sealStep(IenProject p) => EnpIenSealStep(
    key: ValueKey('seal-${p.id}'),
    project: p,
    sessionEnpEmail: widget.sessionEnpEmail,
    witnessCount: _slots.witnesses,
    sendResult: _sendResult,
    enabled: _idle,
    onChanged: () => unawaited(_load()),
    // Miguel, 2026-10-14: a finished session needs a way back, to the in-person list
    // where it now reads completed.
    onDone: () => context.go('${AppRoutes.enpAppointments}?tab=in-person'),
    onCheckInDone: p.isPreSigned
        ? (done) {
            if (mounted && done != _preSignedCheckInDone) {
              setState(() => _preSignedCheckInDone = done);
            }
          }
        : null,
  );

  /// A pre-signed document after prepare: the server counts its links as sent already,
  /// but every party still checks in against the notary's anchor before the seal. So, as on
  /// the web, the anchor step and the QR handoff stay up until every party has confirmed
  /// the statement; without the anchor the server refuses each check-in (`anchor_missing`).
  List<Widget> _preSignedAfterPrepare(IenProject p) {
    final l10n = context.l10n;
    final open = !_preSignedCheckInDone;
    return [
      if (open) ...[
        _heading(
          l10n.enpIenStepAnchor,
          _anchorReady ? _StepState.done : _StepState.next,
        ),
        EnpIenAnchorStep(
          appointmentId: p.appointmentId!,
          locked: !_idle,
          onReady: (ready) {
            if (mounted) setState(() => _anchorReady = ready);
          },
        ),
        const SizedBox(height: AppSpacing.sm),
        IenLinkHandoff(
          links: ienSignerLinks(
            p,
            sessionEnpEmail: widget.sessionEnpEmail,
            result: _sendResult,
          ),
        ),
      ],
      _sealStep(p),
    ];
  }

  /// Steps four and five of a live document: the location anchor, then sending the links
  /// and handing each signer their QR (IEN-7, PAL-139). The web rule: links cannot go out
  /// in live mode until the anchor is captured and fresh.
  List<Widget> _liveAfterPrepare(IenProject p) {
    final l10n = context.l10n;
    final sent = p.linksSent;
    final anchorState = sent || _anchorReady
        ? _StepState.done
        : _StepState.next;
    final sendState = sent
        ? _StepState.done
        : _anchorReady
        ? _StepState.next
        : _StepState.waiting;
    return [
      _heading(l10n.enpIenStepAnchor, anchorState),
      if (!sent)
        EnpIenAnchorStep(
          appointmentId: p.appointmentId!,
          locked: !_idle,
          onReady: (ready) {
            if (mounted) setState(() => _anchorReady = ready);
          },
        ),
      _heading(l10n.enpIenStepSend, sendState),
      if (sent) ...[
        Text(l10n.enpIenLinksSent),
        const SizedBox(height: AppSpacing.sm),
        IenLinkHandoff(
          links: ienSignerLinks(
            p,
            sessionEnpEmail: widget.sessionEnpEmail,
            result: _sendResult,
          ),
        ),
      ] else ...[
        Text(_anchorReady ? l10n.enpIenSendPrompt : l10n.enpIenSendNeedsAnchor),
        _action(
          label: l10n.enpIenSendButton,
          filled: true,
          onPressed: _idle && _anchorReady ? _send : null,
          which: _Action.send,
          busyLabel: l10n.enpIenSending,
        ),
      ],
      // Nothing to sign until the links are out: the lock reason would only say so.
      if (sent) _sealStep(p),
    ];
  }

  /// True when nothing is in flight here or on the screen above.
  bool get _idle => !_busy && !widget.locked;

  /// An action button. While [which] is the call in flight it becomes the library's
  /// loading button (spinner, the busy label, announced to a screen reader); every other
  /// action stays disabled.
  Widget _action({
    required String label,
    required bool filled,
    required VoidCallback? onPressed,
    _Action? which,
    String? busyLabel,
  }) {
    final Widget button;
    if (which != null && _busy && _active == which && busyLabel != null) {
      button = filled
          ? QButton.primary(
              label: label,
              onPressed: () {},
              isLoading: true,
              loadingLabel: busyLabel,
            )
          : QButton.secondary(
              label: label,
              onPressed: () {},
              isLoading: true,
              loadingLabel: busyLabel,
            );
    } else {
      button = SizedBox(
        width: double.infinity,
        child: filled
            ? FilledButton(onPressed: onPressed, child: Text(label))
            : OutlinedButton(onPressed: onPressed, child: Text(label)),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs),
      child: button,
    );
  }

  List<Widget> _signersBody(IenProject p, bool locked) {
    final l10n = context.l10n;
    if (_slots.editable == 0) return [Text(l10n.enpIenSignersNone)];
    final saved = _signersSaved && !_dirty;
    final showForm = !saved || _editing;
    final groups = <(String Function(int), List<_SignerFields>)>[
      (l10n.enpIenGroupClient, _principals),
      (l10n.enpIenGroupWitness, _witnesses),
      (l10n.enpIenGroupEnp, _enps),
    ];
    String label(String Function(int) f, int i, int firstNumber) =>
        f(i + firstNumber);
    if (!showForm || locked) {
      return [
        if (locked) Text(l10n.enpIenSignersLocked),
        for (final g in groups)
          for (var i = 0; i < g.$2.length; i++)
            Text(
              l10n.enpIenSignerSummary(
                // Clients and notaries count from 2: the first is already on the project.
                label(g.$1, i, identical(g.$2, _witnesses) ? 1 : 2),
                g.$2[i].value.displayName,
              ),
            ),
        if (!locked)
          _action(
            label: l10n.enpIenEditSigners,
            filled: false,
            onPressed: _idle ? () => setState(() => _editing = true) : null,
          ),
      ];
    }
    return [
      Text(l10n.enpIenSignersIntro),
      for (final g in groups)
        for (var i = 0; i < g.$2.length; i++)
          _signerForm(
            label(g.$1, i, identical(g.$2, _witnesses) ? 1 : 2),
            g.$2[i],
          ),
      _action(
        label: l10n.enpIenSaveSigners,
        filled: true,
        which: _Action.saveSigners,
        busyLabel: l10n.enpIenSavingSigners,
        onPressed: _idle && _formComplete && (_dirty || !_signersSaved)
            ? _saveSigners
            : null,
      ),
    ];
  }

  Widget _signerForm(String title, _SignerFields f) {
    final l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            header: true,
            child: Text(title, style: Theme.of(context).textTheme.labelLarge),
          ),
          const SizedBox(height: AppSpacing.xs),
          TextField(
            controller: f.first,
            enabled: _idle,
            textInputAction: TextInputAction.next,
            textCapitalization: TextCapitalization.words,
            decoration: InputDecoration(labelText: l10n.enpIenFirstName),
          ),
          const SizedBox(height: AppSpacing.xs),
          TextField(
            controller: f.last,
            enabled: _idle,
            textInputAction: TextInputAction.next,
            textCapitalization: TextCapitalization.words,
            decoration: InputDecoration(labelText: l10n.enpIenLastName),
          ),
          const SizedBox(height: AppSpacing.xs),
          TextField(
            controller: f.email,
            enabled: _idle,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.done,
            decoration: InputDecoration(labelText: l10n.enpIenEmail),
          ),
        ],
      ),
    );
  }
}
