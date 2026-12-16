import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/enp_ien_anchor_step.dart';
import 'package:mobile/features/enp/presentation/enp_ien_link_handoff.dart';
import 'package:mobile/features/enp/presentation/enp_ien_seal_step.dart';
import 'package:mobile/features/enp/presentation/ien/ien_strings.dart';
import 'package:mobile/features/enp/presentation/ien/ien_widgets.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/presentation/widgets/enp_plotter_flow.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// How long "Checking the fields…" shows after the placement page closes (spec §4.17).
/// A provider so a test can make it instant.
final Provider<Duration> ienPlotCheckDelayProvider = Provider<Duration>(
  (Ref ref) => const Duration(seconds: 1),
);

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

/// Which action is in flight, so its own button shows the progress.
enum _Action { saveSigners, plot, finalise, send }

/// One document's page: the seven-step vertical stepper (spec §4.17 screen 3) around the
/// same steps and logic the card always had. The current step's one action is in the sticky
/// footer; each step **derives its state from the server's project**, so a notary who comes
/// back later resumes in place. Public so tests can pump it alone.
class IenDocumentCard extends ConsumerStatefulWidget {
  const IenDocumentCard({
    super.key,
    required this.row,
    required this.sessionEnpEmail,
    this.refreshTick = 0,
    this.locked = false,
    this.when,
  });
  final IenDocumentRow row;
  final String sessionEnpEmail;

  /// Changes when the list is pulled to refresh; the card reads its project again.
  final int refreshTick;

  /// The screen is preparing the projects, so this card's actions wait.
  final bool locked;

  /// "Client · time" under the title.
  final String? when;

  @override
  ConsumerState<IenDocumentCard> createState() => _IenDocumentCardState();
}

class _IenDocumentCardState extends ConsumerState<IenDocumentCard> {
  AppL10n get l10n => context.l10n;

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

  /// "Checking the fields…" while the project is read again after the plotter.
  bool _checkingPlot = false;

  /// The anchor step reports captured-and-fresh here (the web's `enpAnchorReady`).
  bool _anchorReady = false;
  final IenAnchorController _anchor = IenAnchorController();

  /// Pre-signed: every party has confirmed the statement, or the notary has sealed. Until
  /// then the card offers the anchor and the QR (IEN-7 on a pre-signed document).
  bool _preSignedCheckInDone = false;

  /// What the seal step last read (sign and seal, notarial book, ended).
  IenSealProgress? _seal;

  /// Sticky-footer actions for seal / book (spec §4.17 3.6–3.7).
  final IenSealController _sealCtrl = IenSealController();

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
    _anchor.addListener(_onAnchor);
    _sealCtrl.addListener(_onSealFooter);
    unawaited(Future<void>.microtask(_load));
  }

  void _onAnchor() {
    if (mounted) setState(() {});
  }

  void _onSealFooter() {
    if (mounted) setState(() {});
  }

  @override
  void didUpdateWidget(IenDocumentCard old) {
    super.didUpdateWidget(old);
    if (old.refreshTick != widget.refreshTick) unawaited(_load());
  }

  @override
  void dispose() {
    _anchor
      ..removeListener(_onAnchor)
      ..dispose();
    _sealCtrl
      ..removeListener(_onSealFooter)
      ..dispose();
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

  /// Opens the page that places this document's fields, and on return **re-reads the
  /// server's project** (spec §4.17): the outcome of the page is never trusted alone.
  ///
  /// The page saves and completes the fields itself, so nothing is recorded here. A QSIGN
  /// document is placed on the web's in-person workspace, before the session is prepared
  /// (the web's order: plot, then finalize). Another provider's plotter is reachable here
  /// only once the session has an appointment.
  Future<void> _plot() => _run(() async {
    final IenProject? project = _project;
    final String appointmentId = project?.appointmentId ?? '';
    final String documentFileId = project?.documentFileId ?? '';
    final QsignPages pages = ref.read(qsignPagesProvider);
    final Uri page;
    if (project?.isQsign ?? false) {
      page = pages.ienSession(widget.row.projectId);
    } else if (appointmentId.isNotEmpty && documentFileId.isNotEmpty) {
      page = pages.plot(
        appointmentId: appointmentId,
        documentFileId: documentFileId,
        documentName: widget.row.title,
      );
    } else {
      setState(() => _info = context.l10n.enpIenPlotOnWeb);
      return;
    }
    final Duration delay = ref.read(ienPlotCheckDelayProvider);
    final PlotterResult result;
    try {
      result = await ref.read(plotterRunnerProvider)(context, page);
    } on Object {
      if (mounted) setState(() => _error = context.l10n.enpIenPlotOpenFailed);
      return;
    }
    if (!mounted) return;
    setState(() => _checkingPlot = true);
    try {
      if (delay > Duration.zero) await Future<void>.delayed(delay);
      if (!mounted) return;
      await _load();
    } finally {
      if (mounted) setState(() => _checkingPlot = false);
    }
    if (!mounted) return;
    if (_project?.plotDone ?? false) {
      unawaited(HapticFeedback.lightImpact());
    } else if (result == PlotterResult.closed ||
        result == PlotterResult.finished) {
      setState(() => _info = IenStrings.plotKept(l10n));
    }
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

  /// The web's "Send sign links": finalize again without `prepareOnly`. On success the
  /// per-signer handoff opens full screen (spec §4.17 screen 4).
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
    await _openHandoff();
  }, _Action.send);

  List<IenSignerLink> _linksOf(IenProject p) => ienSignerLinks(
    p,
    sessionEnpEmail: widget.sessionEnpEmail,
    result: _sendResult,
  );

  /// The full-screen handoff. It re-reads the project on a timer so the roster follows
  /// the clients signing on their own phones.
  Future<void> _openHandoff() async {
    final project = _project;
    if (project == null || !mounted) return;
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (_) => IenLinkHandoffScreen(
          links: _linksOf(project),
          subtitle: widget.row.title,
          loadLinks: () async => _linksOf(await _client.project(project.id)),
        ),
      ),
    );
    if (mounted) unawaited(_load());
  }

  void _done() => context.go('${AppRoutes.enpAppointments}?tab=in-person');

  bool get _idle => !_busy && !widget.locked;

  bool get _ended => _seal?.ended ?? false;

  // ---------------------------------------------------------------- build

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final project = _project;
    final footer = project == null ? null : _footerAction(project);
    final steps = project == null ? null : _steps(project);
    final current = steps == null
        ? 0
        : steps.indexWhere((s) => s.state != QStepState.done);
    final stepNo = steps == null
        ? 1
        : current < 0
        ? steps.length
        : current + 1;
    final Widget? overflow = project == null ? null : _overflow(project);
    return Scaffold(
      backgroundColor: Theme.of(context).colorScheme.surface,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.md,
                AppSpacing.xs,
              ),
              child: QPageHeader.pushed(
                title: widget.row.title,
                onBack: () => Navigator.of(context).maybePop(),
                trailing: overflow,
              ),
            ),
            Expanded(
              child: RefreshIndicator(
                onRefresh: _load,
                child: SingleChildScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: QReadableWidth(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (steps != null)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: AppSpacing.sm,
                            ),
                            child: Text(
                              IenStrings.stepsHeader(
                                l10n,
                                widget.when ?? l10n.enpIenTitle,
                                stepNo,
                                steps.length,
                              ),
                              style: Theme.of(context).textTheme.bodyMedium
                                  ?.copyWith(
                                    color: AppSemanticColors.textSecondary,
                                  ),
                            ),
                          ),
                        if (_loading && project == null)
                          QPageLoadingState(label: IenStrings.hubLoading(l10n))
                        else if (project == null)
                          QPageErrorState(
                            message: l10n.enpIenRetry,
                            onRetry: () {
                              setState(() => _loading = true);
                              unawaited(_load());
                            },
                          )
                        else ...[
                          if (_ended) _completedPanel(),
                          QVerticalStepper(steps: steps!),
                          if (project.signersLocked &&
                              _slots.editable > 0) ...[
                            const SizedBox(height: AppSpacing.sm),
                            IenCallout(
                              text: l10n.enpIenSignersLocked,
                              tone: IenCalloutTone.warning,
                            ),
                          ],
                        ],
                        if (_error != null) ...[
                          const SizedBox(height: AppSpacing.sm),
                          IenCallout(
                            text: _error!,
                            tone: IenCalloutTone.error,
                            live: true,
                          ),
                        ],
                        if (_info != null) ...[
                          const SizedBox(height: AppSpacing.sm),
                          IenCallout(text: _info!, live: true),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
      bottomNavigationBar: footer == null
          ? null
          : QStickyFooter(children: [_footerButton(footer)]),
    );
  }

  /// Edit signers and Re-open plotter: secondary actions of steps that have collapsed.
  Widget? _overflow(IenProject p) {
    final l10n = context.l10n;
    final locked = p.signersLocked;
    final canEditSigners =
        _slots.editable > 0 && !locked && _signersSaved && !_dirty && !_editing;
    final plotLocked = p.prepared && !p.isPreSigned;
    final canReplot = p.plotDone && !plotLocked && p.plotReady;
    if (!canEditSigners && !canReplot) return null;
    return QHeaderOverflowButton(
      tooltip: MaterialLocalizations.of(context).showMenuTooltip,
      onSelected: (String v) {
        if (!_idle) return;
        if (v == 'edit') setState(() => _editing = true);
        if (v == 'replot') unawaited(_plot());
      },
      itemBuilder: (_) => <PopupMenuEntry<String>>[
        if (canEditSigners)
          PopupMenuItem<String>(
            value: 'edit',
            child: Text(l10n.enpIenEditSigners),
          ),
        if (canReplot)
          PopupMenuItem<String>(
            value: 'replot',
            child: Text(l10n.enpIenPlotReopen),
          ),
      ],
    );
  }

  // ---------------------------------------------------------------- steps

  /// Whether the signers step still asks for input.
  bool _signersOpen(IenProject p) =>
      _slots.editable > 0 && (!_signersSaved || _dirty || _editing);

  List<QStepperStep> _steps(IenProject p) {
    final l10n = context.l10n;
    final step = p.step(_slots, widget.sessionEnpEmail);
    final locked = p.signersLocked;
    final plotLocked = p.prepared && !p.isPreSigned;
    final signersReady = _signersSaved && !_dirty;
    final ended = _ended;
    final sent = p.linksSent;
    final preSigned = p.isPreSigned;
    final sealed = ended || (_seal?.enpSigned ?? false);
    final bookDone = ended || (_seal?.bookComplete ?? false);

    QStepState sealState() {
      if (sealed) return QStepState.done;
      if (!p.prepared) return QStepState.locked;
      return preSigned || sent ? QStepState.current : QStepState.locked;
    }

    final QStepState bookState = !sealed
        ? QStepState.locked
        : bookDone
        ? QStepState.done
        : QStepState.current;

    final signersDone = step != IenStep.signers && !_signersOpen(p);
    return [
      QStepperStep(
        title: IenStrings.stepSigners(l10n),
        state: signersDone ? QStepState.done : QStepState.current,
        summary: _slots.editable == 0
            ? l10n.enpIenSignersNone
            : _signerSummaryLines(),
        child: _signersBody(p, locked),
      ),
      QStepperStep(
        title: IenStrings.stepPlot(l10n),
        state: p.plotDone
            ? QStepState.done
            : step == IenStep.plot
            ? QStepState.current
            : QStepState.locked,
        summary: plotLocked
            ? '${l10n.enpIenPlotDone}\n${l10n.enpIenPlotLocked}'
            : l10n.enpIenPlotDone,
        lockReason: l10n.enpIenPlotSaveFirst,
        child: _plotBody(p, signersReady),
      ),
      QStepperStep(
        title: IenStrings.stepPrepare(l10n),
        state: p.prepared
            ? QStepState.done
            : step == IenStep.finalise
            ? QStepState.current
            : QStepState.locked,
        summary: l10n.enpIenFinalised,
        lockReason: l10n.enpIenFinaliseNeedsPlot,
        child: Text(l10n.enpIenFinalisePrompt),
      ),
      QStepperStep(
        title: IenStrings.stepLocation(l10n),
        state: !p.prepared
            ? QStepState.locked
            : (preSigned ? _preSignedCheckInDone : sent)
            ? QStepState.done
            : QStepState.current,
        summary: IenStrings.locationSummary(l10n),
        lockReason: IenStrings.prepareFirst(l10n),
        child: p.prepared ? _anchorBody(p) : null,
      ),
      QStepperStep(
        title: IenStrings.stepSend(l10n),
        state: !p.prepared
            ? QStepState.locked
            : (preSigned || sent)
            ? QStepState.done
            : _anchorReady
            ? QStepState.current
            : QStepState.locked,
        summary: IenStrings.sendSummary(l10n),
        lockReason: p.prepared
            ? l10n.enpIenSendNeedsAnchor
            : IenStrings.prepareFirst(l10n),
        child: Text(l10n.enpIenSendPrompt),
      ),
      QStepperStep(
        title: IenStrings.stepSeal(l10n),
        state: sealState(),
        summary: IenStrings.sealSummary(l10n),
        lockReason: p.prepared
            ? l10n.enpIenSealLockLinks
            : IenStrings.prepareFirst(l10n),
        child: p.prepared ? _sealBody(p, IenSealPart.seal) : null,
      ),
      QStepperStep(
        title: IenStrings.stepBook(l10n),
        state: bookState,
        summary: IenStrings.bookSummary(l10n),
        lockReason: l10n.enpIenBookAfterSeal,
        child: p.prepared && sealed ? _sealBody(p, IenSealPart.book) : null,
      ),
    ];
  }

  String _signerSummaryLines() {
    final l10n = context.l10n;
    final groups = <(String Function(int), List<_SignerFields>, int)>[
      (l10n.enpIenGroupClient, _principals, 2),
      (l10n.enpIenGroupWitness, _witnesses, 1),
      (l10n.enpIenGroupEnp, _enps, 2),
    ];
    return [
      for (final g in groups)
        for (var i = 0; i < g.$2.length; i++)
          l10n.enpIenSignerSummary(g.$1(i + g.$3), g.$2[i].value.displayName),
    ].join('\n');
  }

  Widget? _signersBody(IenProject p, bool locked) {
    final l10n = context.l10n;
    if (_slots.editable == 0) return null;
    final groups = <(String Function(int), List<_SignerFields>, int)>[
      (l10n.enpIenGroupClient, _principals, 2),
      (l10n.enpIenGroupWitness, _witnesses, 1),
      (l10n.enpIenGroupEnp, _enps, 2),
    ];
    if (locked) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l10n.enpIenSignersIntro),
        // FORM RULE (spec §1.2): plain headings and hairlines on white, never grey cards.
        for (final g in groups)
          for (var i = 0; i < g.$2.length; i++)
            _signerForm(g.$1(i + g.$3), g.$2[i]),
      ],
    );
  }

  Widget _signerForm(String title, _SignerFields f) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.md),
      child: Container(
        padding: const EdgeInsets.only(top: AppSpacing.sm),
        decoration: BoxDecoration(
          border: Border(
            top: BorderSide(color: theme.colorScheme.outlineVariant),
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Semantics(
              header: true,
              child: Text(
                title,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            QFormField(
              label: l10n.enpIenFirstName,
              required: true,
              child: TextField(
                controller: f.first,
                enabled: _idle,
                textInputAction: TextInputAction.next,
                textCapitalization: TextCapitalization.words,
                decoration: QFormField.decoration(context),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            QFormField(
              label: l10n.enpIenLastName,
              required: true,
              child: TextField(
                controller: f.last,
                enabled: _idle,
                textInputAction: TextInputAction.next,
                textCapitalization: TextCapitalization.words,
                decoration: QFormField.decoration(context),
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            QFormField(
              label: l10n.enpIenEmail,
              required: true,
              child: TextField(
                controller: f.email,
                enabled: _idle,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.done,
                decoration: QFormField.decoration(context),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _plotBody(IenProject p, bool signersReady) {
    final l10n = context.l10n;
    final plotLocked = p.prepared && !p.isPreSigned;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (!p.plotReady && !p.plotDone)
          Text(l10n.enpIenPlotNotReady)
        else if (p.plotDone)
          Text(l10n.enpIenPlotDone)
        else if (!signersReady)
          Text(l10n.enpIenPlotSaveFirst)
        else
          Text(p.isQsign ? l10n.enpIenPlotQsignIntro : l10n.enpIenPlotIntro),
        const SizedBox(height: AppSpacing.xs),
        if (plotLocked)
          Text(l10n.enpIenPlotLocked)
        else if (_checkingPlot)
          Semantics(
            liveRegion: true,
            child: Row(
              children: [
                const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(child: Text(IenStrings.plotChecking(l10n))),
              ],
            ),
          )
        else
          IenCallout(text: IenStrings.plotWebHint(l10n)),
      ],
    );
  }

  Widget _anchorBody(IenProject p) {
    final preSigned = p.isPreSigned;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        EnpIenAnchorStep(
          appointmentId: p.appointmentId!,
          locked: !_idle,
          controller: _anchor,
          onReady: (ready) {
            if (mounted) setState(() => _anchorReady = ready);
          },
        ),
        if (preSigned && _linksOf(p).isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          OutlinedButton(
            onPressed: _idle ? _openHandoff : null,
            child: Text(IenStrings.handoffOpen(l10n)),
          ),
        ],
      ],
    );
  }

  Widget _sealBody(IenProject p, IenSealPart part) {
    final preSigned = p.isPreSigned;
    final links = _linksOf(p);
    final sealed = _ended || (_seal?.enpSigned ?? false);
    final bookDone = _ended || (_seal?.bookComplete ?? false);
    // Only the current of seal/book owns the sticky footer (one controller).
    final ownsFooter = !_ended &&
        (part == IenSealPart.seal
            ? !sealed
            : sealed && !bookDone);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (part == IenSealPart.seal &&
            !preSigned &&
            p.linksSent &&
            links.isNotEmpty) ...[
          OutlinedButton(
            onPressed: _idle ? _openHandoff : null,
            child: Text(IenStrings.handoffOpen(l10n)),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
        EnpIenSealStep(
          key: ValueKey('seal-${p.id}-${part.name}'),
          project: p,
          sessionEnpEmail: widget.sessionEnpEmail,
          witnessCount: _slots.witnesses,
          sendResult: _sendResult,
          enabled: _idle,
          part: part,
          documentTitle: widget.row.title,
          controller: ownsFooter ? _sealCtrl : null,
          onChanged: () => unawaited(_load()),
          onProgress: (progress) {
            if (mounted && progress != _seal) {
              setState(() => _seal = progress);
            }
          },
          onDone: _done,
          onCheckInDone: preSigned
              ? (done) {
                  if (mounted && done != _preSignedCheckInDone) {
                    setState(() => _preSignedCheckInDone = done);
                  }
                }
              : null,
        ),
      ],
    );
  }

  Widget _completedPanel() {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: QSoftCard(
        child: Column(
          key: const Key('enp-ien-completed-panel'),
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const IenIconTile(
              icon: Icons.verified_outlined,
              color: AppSemanticColors.success,
            ),
            const SizedBox(height: AppSpacing.xs),
            Semantics(
              header: true,
              child: Text(
                l10n.enpIenCompletedTitle,
                style: theme.textTheme.titleMedium?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(l10n.enpIenCompletedBody),
            const SizedBox(height: AppSpacing.xs),
            IenCallout(
              text: IenStrings.completedRow(l10n, 
                widget.row.title,
                entryNumber: _seal?.entryNumber,
              ),
              tone: IenCalloutTone.success,
            ),
          ],
        ),
      ),
    );
  }

  // --------------------------------------------------------------- footer

  /// The current step's one action, for the sticky footer.
  _FooterAction? _footerAction(IenProject p) {
    final l10n = context.l10n;
    if (_ended) {
      return _FooterAction(label: l10n.enpIenCompletedDone, onPressed: _done);
    }
    final step = p.step(_slots, widget.sessionEnpEmail);
    final signersReady = _signersSaved && !_dirty;
    if (_signersOpen(p) && !p.signersLocked && step != IenStep.prepared) {
      return _FooterAction(
        label: l10n.enpIenSaveSigners,
        which: _Action.saveSigners,
        busyLabel: l10n.enpIenSavingSigners,
        onPressed: _idle && _formComplete && (_dirty || !_signersSaved)
            ? _saveSigners
            : null,
      );
    }
    switch (step) {
      case IenStep.signers:
      case IenStep.plot:
        if (p.prepared && !p.isPreSigned) break;
        return _FooterAction(
          label: p.plotDone ? l10n.enpIenPlotReopen : l10n.enpIenPlotButton,
          which: _Action.plot,
          busyLabel: l10n.enpIenOpeningPlotter,
          onPressed: _idle && p.plotReady && signersReady ? _plot : null,
        );
      case IenStep.finalise:
        return _FooterAction(
          label: l10n.enpIenFinaliseButton,
          which: _Action.finalise,
          busyLabel: l10n.enpIenPreparingSession,
          onPressed: _idle && p.plotDone && signersReady ? _finalise : null,
        );
      case IenStep.prepared:
        break;
    }
    if (!p.prepared) return null;
    if (p.isPreSigned) {
      if (!_preSignedCheckInDone && !(_anchor.captured && _anchorReady)) {
        return _captureAction(l10n);
      }
      // Seal / book footer after check-in (and while parties attest).
      return _sealFooterAction();
    }
    if (!p.linksSent) {
      if (!_anchorReady) return _captureAction(l10n);
      return _FooterAction(
        label: l10n.enpIenSendButton,
        which: _Action.send,
        busyLabel: l10n.enpIenSending,
        onPressed: _idle ? _send : null,
      );
    }
    // After links: Sign and seal / Start book / Show book QR (web mobile footer).
    return _sealFooterAction();
  }

  _FooterAction? _sealFooterAction() {
    if (!_sealCtrl.visible) return null;
    return _FooterAction(
      label: _sealCtrl.label,
      busy: _sealCtrl.busy,
      busyLabel: _sealCtrl.busyLabel,
      onPressed: _idle && _sealCtrl.canPress ? _sealCtrl.run : null,
    );
  }

  _FooterAction _captureAction(AppL10n l10n) => _FooterAction(
    label: l10n.enpIenAnchorCapture,
    busy: _anchor.capturing,
    busyLabel: l10n.enpIenAnchorCapturing,
    onPressed: _idle && _anchor.canCapture ? _anchor.capture : null,
  );

  Widget _footerButton(_FooterAction a) {
    final bool busy =
        a.busy || (a.which != null && _busy && _active == a.which);
    if (busy && a.busyLabel != null) {
      return QButton.primary(
        label: a.label,
        onPressed: () {},
        isLoading: true,
        loadingLabel: a.busyLabel!,
      );
    }
    return SizedBox(
      height: AppSizing.actionHeight,
      child: FilledButton(onPressed: a.onPressed, child: Text(a.label)),
    );
  }
}

class _FooterAction {
  const _FooterAction({
    required this.label,
    required this.onPressed,
    this.which,
    this.busy = false,
    this.busyLabel,
  });

  final String label;
  final VoidCallback? onPressed;
  final _Action? which;
  final bool busy;
  final String? busyLabel;
}
