import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_links.dart';
import 'package:mobile/features/enp/data/enp_ien_seal.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/enp_ien_link_handoff.dart';
import 'package:mobile/features/enp/presentation/ien/ien_strings.dart';
import 'package:mobile/features/enp/presentation/ien/ien_widgets.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

/// Opens the QSIGN signing page where the notary applies the seal to a pre-signed
/// document (`/appointments/:id/qsign-sign?role=enp`). A provider so a test can answer
/// without a web view. The page records the seal itself; the step re-reads afterwards.
final ienSealViewerRunnerProvider =
    Provider<Future<void> Function(BuildContext context, Uri page)>(
      (ref) => (context, page) async {
        await Navigator.of(context).push<void>(
          QPage.imperative<void>(
            fullscreenDialog: true,
            builder: (viewerContext) => Scaffold(
              body: SessionSigningSheet(
                title: viewerContext.l10n.enpIenApplySealButton,
                page: page,
                refusal: null,
                onFinished: () => Navigator.of(viewerContext).pop(),
                onClose: () => Navigator.of(viewerContext).pop(),
              ),
            ),
          ),
        );
      },
    );

enum _Act { apply, startBook }

/// Which part of the end of the card a [EnpIenSealStep] draws. The document stepper
/// (spec §4.17) shows "Sign and seal" and "Notarial book" as two steps; everything else
/// (and the tests) draws both in one column.
enum IenSealPart { both, seal, book }

/// Lets the document stepper's sticky footer drive seal / book primaries (spec §4.17
/// 3.6–3.7; web mobile footer `sign-document` / book QR). With no controller the step
/// keeps its own inline buttons (legacy / tests).
class IenSealController extends ChangeNotifier {
  VoidCallback? _run;
  String label = '';
  String? busyLabel;
  bool busy = false;
  bool canPress = false;
  bool visible = false;

  void run() => _run?.call();

  void _sync({
    required VoidCallback? run,
    required String label,
    required String? busyLabel,
    required bool busy,
    required bool canPress,
    required bool visible,
  }) {
    _run = run;
    if (this.label == label &&
        this.busyLabel == busyLabel &&
        this.busy == busy &&
        this.canPress == canPress &&
        this.visible == visible) {
      return;
    }
    this.label = label;
    this.busyLabel = busyLabel;
    this.busy = busy;
    this.canPress = canPress;
    this.visible = visible;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_disposed) notifyListeners();
    });
  }

  void _clear() => _sync(
    run: null,
    label: '',
    busyLabel: null,
    busy: false,
    canPress: false,
    visible: false,
  );

  bool _disposed = false;

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

/// What the step has read, for the stepper to place its current marker.
class IenSealProgress {
  const IenSealProgress({
    required this.enpSigned,
    required this.documentComplete,
    required this.bookComplete,
    required this.ended,
    this.entryNumber,
  });

  final bool enpSigned;
  final bool documentComplete;
  final bool bookComplete;
  final bool ended;

  /// `MeetingEnbSignatureRequestSchema.entryNumber` for this document, when known.
  final String? entryNumber;

  @override
  bool operator ==(Object other) =>
      other is IenSealProgress &&
      other.enpSigned == enpSigned &&
      other.documentComplete == documentComplete &&
      other.bookComplete == bookComplete &&
      other.ended == ended &&
      other.entryNumber == entryNumber;

  @override
  int get hashCode => Object.hash(
    enpSigned,
    documentComplete,
    bookComplete,
    ended,
    entryNumber,
  );
}

/// The end of an in-person card (IEN-8, PAL-140): sign and seal, the pre-signed seal, the
/// notarial book, and the completed state.
///
/// **Every lock is derived from the server's answers** ([EnpSealState.derive]) and shown
/// with its reason, so the notary is never left with a dead button. The page re-reads on a
/// timer while the session is open, because the other devices drive it: a client signs on
/// their phone and this card has to notice.
class EnpIenSealStep extends ConsumerStatefulWidget {
  const EnpIenSealStep({
    super.key,
    required this.project,
    required this.sessionEnpEmail,
    required this.witnessCount,
    required this.enabled,
    this.sendResult,
    this.onChanged,
    this.onCheckInDone,
    this.onDone,
    this.part = IenSealPart.both,
    this.onProgress,
    this.documentTitle,
    this.controller,
  });

  final IenProject project;
  final String sessionEnpEmail;

  /// How many witnesses the quote asks for, for the case where none is listed yet.
  final int witnessCount;

  /// Nothing else on the card is in flight.
  final bool enabled;

  /// What the last send answered; the link origin is read off it (as the QR handoff does).
  final IenSendResult? sendResult;

  /// Called after an action that changed the project, so the card reads it again.
  final VoidCallback? onChanged;

  /// Pre-signed: told after each read whether every party has confirmed the statement or
  /// the notary has already sealed, so the card can stop offering the anchor and the QR
  /// (the web's `!enpSigned && !partyAttestationsComplete`).
  final ValueChanged<bool>? onCheckInDone;

  /// The notary is finished with a completed session: back to their appointments.
  final VoidCallback? onDone;

  final IenSealPart part;

  /// Told after each read what the step now knows.
  final ValueChanged<IenSealProgress>? onProgress;

  /// The document's title, for the book handoff's signer card and entry-number match.
  final String? documentTitle;

  /// When set, the sticky footer owns Sign and seal / Apply seal / Start book / Show book QR.
  final IenSealController? controller;

  @override
  ConsumerState<EnpIenSealStep> createState() => _EnpIenSealStepState();
}

class _EnpIenSealStepState extends ConsumerState<EnpIenSealStep> {
  MeetingDocumentSigners? _roster;
  IenPartyAttestations? _parties;
  EnpBookStatus? _book;
  List<EnpBookParticipant> _participants = const [];
  List<EnpBookEntry> _entries = const [];
  bool _ended = false;
  bool _bookRead = false;
  bool _reading = false;
  Timer? _timer;
  _Act? _busy;
  String? _error;
  IenSealProgress? _reported;

  /// Reading the seal state again after the signing page closed.
  bool _checkingAfterSign = false;

  /// Footer owns the primary; the step body only keeps secondary / legacy inline actions.
  bool get _footerOwns => widget.controller != null;

  EnpIenSealClient get _client => ref.read(enpIenSealClientProvider);
  String get _appointmentId => widget.project.appointmentId ?? '';
  String get _documentId => widget.project.documentFileId ?? '';

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(
      ref.read(ienSignPollIntervalProvider),
      (_) => unawaited(_refresh()),
    );
    unawaited(Future<void>.microtask(_refresh));
  }

  @override
  void dispose() {
    _timer?.cancel();
    widget.controller?._clear();
    super.dispose();
  }

  @override
  void didUpdateWidget(EnpIenSealStep old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller) {
      old.controller?._clear();
    }
    if (old.project.appointmentId != widget.project.appointmentId) {
      unawaited(_refresh());
    } else {
      _syncFooter();
    }
  }

  EnpSealState get _seal => EnpSealState.derive(
    project: widget.project,
    sessionEnpEmail: widget.sessionEnpEmail,
    quoteWitnessCount: widget.witnessCount,
    roster: _roster,
    parties: _parties,
  );

  Future<T?> _safe<T>(Future<T> read) async {
    try {
      return await read;
    } on Object {
      // A read that fails says nothing; the next one asks again.
      return null;
    }
  }

  String? get _entryNumber => enpBookEntryNumberFor(
    _entries,
    documentTitle: widget.documentTitle ?? widget.project.title,
  );

  void _report() {
    final onProgress = widget.onProgress;
    if (onProgress == null || !mounted) return;
    final seal = _seal;
    final next = IenSealProgress(
      enpSigned: seal.enpSigned,
      documentComplete: seal.documentComplete,
      bookComplete:
          _book?.usesProviderSignature == true ||
          _book?.phase == EnbPhase.completed,
      ended: _ended,
      entryNumber: _entryNumber,
    );
    if (next == _reported) return;
    _reported = next;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) onProgress(next);
    });
  }

  void _syncFooter() {
    final ctrl = widget.controller;
    if (ctrl == null || !mounted) return;
    if (_ended) {
      ctrl._clear();
      return;
    }
    final seal = _seal;
    final idle = widget.enabled && _busy == null;
    final l10n = context.l10n;

    if (widget.part != IenSealPart.book && !seal.enpSigned) {
      final pre = seal.preSigned;
      ctrl._sync(
        run: pre ? _applySeal : _sign,
        label: pre ? l10n.enpIenApplySealButton : l10n.enpIenSealButton,
        busyLabel: pre ? l10n.enpIenApplyingSeal : null,
        busy: pre && _busy == _Act.apply,
        canPress: seal.canSign && idle,
        visible: true,
      );
      return;
    }

    if (widget.part != IenSealPart.seal && seal.documentComplete) {
      final book = _book;
      if (book != null &&
          !book.usesProviderSignature &&
          book.phase == EnbPhase.notStarted) {
        ctrl._sync(
          run: _startBook,
          label: l10n.enpIenBookStartButton,
          busyLabel: l10n.enpIenBookStarting,
          busy: _busy == _Act.startBook,
          canPress: idle && book.canStart,
          visible: true,
        );
        return;
      }
      if (book != null &&
          !book.usesProviderSignature &&
          book.phase == EnbPhase.active) {
        ctrl._sync(
          run: _showBookQr,
          label: IenStrings.handoffBookOpen,
          busyLabel: null,
          busy: false,
          canPress: idle,
          visible: true,
        );
        return;
      }
    }

    ctrl._clear();
  }

  Future<void> _refresh() async {
    if (_reading || !mounted || _appointmentId.isEmpty || _ended) return;
    _reading = true;
    try {
      final status = await _safe(_client.appointmentStatus(_appointmentId));
      final roster = _documentId.isEmpty
          ? null
          : await _safe(_client.roster(_appointmentId, _documentId));
      final parties = widget.project.isPreSigned && _documentId.isNotEmpty
          ? await _safe(_client.partyAttestations(_appointmentId, _documentId))
          : null;
      if (!mounted) return;
      final ended = status == 'ended';
      setState(() {
        _ended = ended || _ended;
        _roster = roster ?? _roster;
        _parties = parties ?? _parties;
      });
      _report();
      if (widget.project.isPreSigned && (_parties != null || _ended)) {
        widget.onCheckInDone?.call(
          _ended || _parties?.complete == true || _seal.enpSigned,
        );
      }
      if (ended) {
        _timer?.cancel();
        return;
      }
      if (_seal.documentComplete || ended) {
        final book = await _safe(_client.bookStatus(_appointmentId));
        // Entry numbers live on the request rows (web "Entry no."); load whenever the
        // book exists, including auto-provider and completed sessions.
        final rows = book != null
            ? await _safe(_client.bookRequestRows(_appointmentId))
            : null;
        if (!mounted) return;
        setState(() {
          _book = book ?? _book;
          _bookRead = _bookRead || book != null;
          if (rows != null) {
            _participants = enpBookParticipants(rows);
            _entries = enpBookEntries(rows);
          }
        });
        _report();
      }
    } finally {
      _reading = false;
      if (mounted) _syncFooter();
    }
  }

  Future<void> _sign() async {
    final project = widget.project;
    await openAppointmentSigning(
      context,
      ref,
      _appointmentId,
      documentFileId: project.documentFileId,
      role: ienSigningRoleNotary,
    );
    if (!mounted) return;
    setState(() => _checkingAfterSign = true);
    _syncFooter();
    try {
      await _refresh();
    } finally {
      if (mounted) {
        setState(() => _checkingAfterSign = false);
        _syncFooter();
      }
    }
    widget.onChanged?.call();
  }

  Future<void> _applySeal() async {
    if (_busy != null) return;
    setState(() {
      _busy = _Act.apply;
      _error = null;
    });
    _syncFooter();
    try {
      final String? documentFileId = widget.project.documentFileId;
      if (documentFileId == null || documentFileId.isEmpty) {
        throw const FormatException('No document to seal');
      }
      final Uri page = ref
          .read(qsignPagesProvider)
          .sign(
            appointmentId: _appointmentId,
            documentFileId: documentFileId,
            role: QsignSignRole.enp,
          );
      await ref.read(ienSealViewerRunnerProvider)(context, page);
    } on Object catch (e) {
      if (mounted) setState(() => _error = enpError(e));
    } finally {
      if (mounted) {
        setState(() => _busy = null);
        _syncFooter();
      }
    }
    if (!mounted) return;
    await _refresh();
    widget.onChanged?.call();
  }

  Future<void> _startBook() async {
    if (_busy != null) return;
    setState(() {
      _busy = _Act.startBook;
      _error = null;
    });
    _syncFooter();
    try {
      final status = await _client.startBook(_appointmentId);
      final rows = await _safe(_client.bookRequestRows(_appointmentId));
      if (!mounted) return;
      setState(() {
        _book = status;
        _bookRead = true;
        if (rows != null) {
          _participants = enpBookParticipants(rows);
          _entries = enpBookEntries(rows);
        }
      });
      _report();
    } on Object catch (e) {
      if (mounted) setState(() => _error = enpError(e));
    } finally {
      if (mounted) {
        setState(() => _busy = null);
        _syncFooter();
      }
    }
  }

  String _lockText(EnpSealState seal) {
    final l10n = context.l10n;
    return switch (seal.lock) {
      IenSignLock.none =>
        seal.preSigned ? l10n.enpIenSealReadyPre : l10n.enpIenSealReady,
      IenSignLock.unknown => l10n.enpIenSealChecking,
      IenSignLock.linksNotSent => l10n.enpIenSealLockLinks,
      IenSignLock.partiesPending => l10n.enpIenSealLockParties,
      IenSignLock.witnessesPending => l10n.enpIenSealLockWitnesses,
      IenSignLock.attestationsPending =>
        seal.pendingAttesters.isEmpty
            ? l10n.enpIenSealLockAttestAny
            : l10n.enpIenSealLockAttest(seal.pendingAttesters.join(', ')),
    };
  }

  /// A full-width action. The one in flight becomes the library's loading button.
  Widget _action({
    required String label,
    required bool filled,
    required VoidCallback? onPressed,
    _Act? which,
    String? busyLabel,
  }) {
    final Widget button;
    if (which != null && _busy == which && busyLabel != null) {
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

  Widget _heading(String title) => Padding(
    padding: const EdgeInsets.only(top: AppSpacing.sm, bottom: AppSpacing.xs),
    child: Semantics(
      header: true,
      child: Text(title, style: Theme.of(context).textTheme.titleSmall),
    ),
  );

  @override
  Widget build(BuildContext context) {
    _syncFooter();
    return QReadableWidth(child: _content(context));
  }

  /// Each party at the table, Signed or Waiting, from the server's roster.
  Widget _rosterCallout() {
    final signers = _roster?.signers ?? const <DocumentSigner>[];
    if (signers.isEmpty) return const SizedBox.shrink();
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerLowest,
          borderRadius: BorderRadius.circular(AppRadius.field),
          border: Border.all(color: theme.colorScheme.outlineVariant),
        ),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Column(
            children: [
              for (final s in signers)
                if (!s.isViewer || s.role != 'notary')
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 2),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            s.displayName.isNotEmpty ? s.displayName : s.email,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: AppPalette.navy,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        IenPill(
                          label:
                              s.turn == SignerTurn.signed ||
                                  (s.signedAt ?? '').isNotEmpty
                              ? IenStrings.handoffSignedPill
                              : IenStrings.handoffWaiting,
                          tone:
                              s.turn == SignerTurn.signed ||
                                  (s.signedAt ?? '').isNotEmpty
                              ? IenCalloutTone.success
                              : IenCalloutTone.warning,
                          icon:
                              s.turn == SignerTurn.signed ||
                                  (s.signedAt ?? '').isNotEmpty
                              ? Icons.check
                              : Icons.hourglass_empty,
                        ),
                      ],
                    ),
                  ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _content(BuildContext context) {
    final l10n = context.l10n;
    if (_ended) return _completed(context);

    final seal = _seal;
    final idle = widget.enabled && _busy == null;
    final open = seal.canSign && idle;
    final showSeal = widget.part != IenSealPart.book;
    final showBook = widget.part != IenSealPart.seal;
    // Sticky footer owns the primary; keep inline only when there is no controller
    // (legacy card / tests) or for the secondary Apply seal beside Sign and seal.
    final inlineSeal = !_footerOwns;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (showSeal) ...[
          if (widget.part == IenSealPart.both) _heading(l10n.enpIenStepSeal),
          if (seal.enpSigned)
            IenCallout(
              text: l10n.enpIenSealSigned,
              tone: IenCalloutTone.success,
            )
          else ...[
            _rosterCallout(),
            if (_checkingAfterSign)
              const IenCallout(text: IenStrings.sealChecking, live: true),
            IenCallout(
              text: _lockText(seal),
              tone: seal.canSign ? IenCalloutTone.success : IenCalloutTone.info,
              live: true,
            ),
            if (inlineSeal) ...[
              _action(
                label: l10n.enpIenSealButton,
                filled: true,
                onPressed: open ? _sign : null,
              ),
              if (seal.preSigned)
                _action(
                  label: l10n.enpIenApplySealButton,
                  filled: false,
                  which: _Act.apply,
                  busyLabel: l10n.enpIenApplyingSeal,
                  onPressed: open ? _applySeal : null,
                ),
            ],
          ],
        ],
        if (showBook) ..._bookSection(seal, idle),
        if (_error != null) ...[
          const SizedBox(height: AppSpacing.sm),
          IenCallout(text: _error!, tone: IenCalloutTone.error, live: true),
        ],
      ],
    );
  }

  Future<void> _showBookQr() async {
    final origin = ienLinkOrigin(widget.sendResult);
    final l10n = context.l10n;
    final links = ienBookLinks(
      _participants,
      origin: origin,
      appointmentId: _appointmentId,
    );
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (_) => IenLinkHandoffScreen(
          links: links,
          title: l10n.enpIenBookHandoffTitle,
          qrLabel: l10n.enpIenBookQrLabel,
          lockedText: l10n.enpIenBookHandoffLocked,
          subtitle: widget.documentTitle,
          loadLinks: () async {
            final people = await _client.bookParticipants(_appointmentId);
            return ienBookLinks(
              people,
              origin: origin,
              appointmentId: _appointmentId,
            );
          },
        ),
      ),
    );
  }

  /// The notarial book. Web shows it once the document is finished and, in live mode, not
  /// at all when the parties' provider signatures are copied in at the seal.
  List<Widget> _bookSection(EnpSealState seal, bool idle) {
    final l10n = context.l10n;
    if (!seal.documentComplete) {
      return [_heading(l10n.enpIenBookTitle), Text(l10n.enpIenBookAfterSeal)];
    }
    final book = _book;
    final heading = _heading(l10n.enpIenBookTitle);
    if (book == null) {
      return [
        heading,
        Text(_bookRead ? l10n.enpIenBookUnavailable : l10n.enpIenBookLoading),
      ];
    }
    if (book.usesProviderSignature) {
      return [
        heading,
        Text(l10n.enpIenBookAuto),
        if (_entryNumber case final String entry)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.xs),
            child: Text(
              IenStrings.completedRow(
                widget.documentTitle ?? widget.project.title,
                entryNumber: entry,
              ),
            ),
          ),
      ];
    }
    switch (book.phase) {
      case EnbPhase.notStarted:
        return [
          heading,
          Text(
            book.canStart ? l10n.enpIenBookStartPrompt : l10n.enpIenBookWaiting,
          ),
          if (!_footerOwns)
            _action(
              label: l10n.enpIenBookStartButton,
              filled: true,
              which: _Act.startBook,
              busyLabel: l10n.enpIenBookStarting,
              onPressed: idle && book.canStart ? _startBook : null,
            ),
        ];
      case EnbPhase.completed:
        return [
          heading,
          Text(l10n.enpIenBookComplete),
          if (_entryNumber case final String entry)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: Text(
                IenStrings.completedRow(
                  widget.documentTitle ?? widget.project.title,
                  entryNumber: entry,
                ),
              ),
            ),
        ];
      case EnbPhase.active:
        final origin = ienLinkOrigin(widget.sendResult);
        final links = ienBookLinks(
          _participants,
          origin: origin,
          appointmentId: _appointmentId,
        );
        return [
          heading,
          Text(
            l10n.enpIenBookProgress(
              book.signedCount,
              book.assignedCount < 1 ? 1 : book.assignedCount,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          LinearProgressIndicator(
            value:
                book.signedCount /
                (book.assignedCount < 1 ? 1 : book.assignedCount),
            minHeight: 6,
            borderRadius: BorderRadius.circular(3),
          ),
          const SizedBox(height: AppSpacing.sm),
          if (links.isEmpty)
            Text(l10n.enpIenBookNone)
          else if (_footerOwns)
            const SizedBox.shrink()
          else if (widget.part == IenSealPart.book)
            _action(
              label: IenStrings.handoffBookOpen,
              filled: true,
              onPressed: idle ? _showBookQr : null,
            )
          else
            IenLinkHandoff(
              links: links,
              title: l10n.enpIenBookHandoffTitle,
              qrLabel: l10n.enpIenBookQrLabel,
              lockedText: l10n.enpIenBookHandoffLocked,
            ),
        ];
    }
  }

  Widget _completed(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final title = widget.documentTitle ?? widget.project.title;
    return Column(
      key: const Key('enp-ien-completed'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Center(
          child: IenIconTile(
            icon: Icons.verified_outlined,
            color: AppSemanticColors.success,
          ),
        ),
        _heading(l10n.enpIenCompletedTitle),
        Text(
          l10n.enpIenCompletedBody,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: AppSemanticColors.textBody,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        IenCallout(
          text: IenStrings.completedRow(title, entryNumber: _entryNumber),
          tone: IenCalloutTone.success,
        ),
        if (widget.onDone case final VoidCallback done)
          if (!_footerOwns)
            _action(
              label: l10n.enpIenCompletedDone,
              filled: true,
              onPressed: done,
            ),
      ],
    );
  }
}
