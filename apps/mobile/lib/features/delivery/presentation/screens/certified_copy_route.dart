import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/auth/data/models/user_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/delivery/data/certified_copy_client.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/domain/enp_commission_status.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/request_certified_copy_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/request_void_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/verify_commission_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/verify_document_screen.dart';
import 'package:mobile/features/delivery/presentation/widgets/notarized_document_actions.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

part 'certified_copy_route.g.dart';

/// The post-notarization lifecycle's transport (NPR-6, wired by `WN-246`).
///
/// A real client. `/signed/*` is bearer-guarded and BEN-1 holds the token, so unlike
/// DEL-1's downloader there is nothing here that has to refuse.
@Riverpod(keepAlive: true)
CertifiedCopyClient certifiedCopyClient(Ref ref) =>
    HttpCertifiedCopyClient(ref.watch(dioProvider));

/// The client's finished documents and where each lifecycle has got to.
///
/// **One list for every document screen.** The payload is small, the surfaces that need it
/// are several, and a per-document fetch would issue the same request once per row a user
/// opens. Kept alive so returning to a document does not re-spin; refreshed explicitly
/// after anything that changes it.
@Riverpod(keepAlive: true)
class SignedDocuments extends _$SignedDocuments {
  /// When the server last answered. Null until it has.
  DateTime? _readAt;

  /// How long an answer is trusted before a revisit re-reads it.
  ///
  /// The same window web's query uses. Long enough that opening three documents in a row
  /// costs one request; short enough that coming back to a document after reading an
  /// email from your notary shows the grant.
  static const Duration staleAfter = Duration(seconds: 30);

  @override
  Future<List<SignedDocumentRecord>> build() async {
    final List<SignedDocumentRecord> rows = await ref
        .read(certifiedCopyClientProvider)
        .documents();
    _readAt = DateTime.now();
    return rows;
  }

  /// Re-reads the list from the server.
  ///
  /// **The old rows stay on screen while it runs.** Every caller is a user who has just
  /// acted — requested a copy, paid a fee, asked for a void — and replacing their document
  /// with a spinner to tell them it worked is the wrong answer to a successful action.
  Future<void> refresh() async {
    final List<SignedDocumentRecord> next = await ref
        .read(certifiedCopyClientProvider)
        .documents();
    _readAt = DateTime.now();
    state = AsyncValue<List<SignedDocumentRecord>>.data(next);
  }

  /// Re-reads only when what we hold has aged past [staleAfter].
  ///
  /// **Because this provider is `keepAlive`, and that was the defect** (`WN-249`). The
  /// list was read once per launch and kept forever, refreshed only by the client's own
  /// actions — so an ENP granting a certified true copy on their own device changed
  /// nothing on the phone. Reopening the document did not help; the provider had already
  /// built. Only killing the app did.
  Future<void> refreshIfStale() async {
    final DateTime? at = _readAt;
    if (at != null && DateTime.now().difference(at) < staleAfter) return;
    await refresh();
  }

  /// Replaces one row's certified-copy state, leaving the rest of the row alone.
  ///
  /// Used after a wallet debit: the payment route answers with the money and nothing else,
  /// and taking its whole reply as the row would empty the registry fields the compliance
  /// prefill comes from.
  void applyCtc(String recordId, CertifiedCopyRequest? ctc) {
    final List<SignedDocumentRecord>? current = state.value;
    if (current == null) return;
    state = AsyncValue<List<SignedDocumentRecord>>.data(<SignedDocumentRecord>[
      for (final SignedDocumentRecord row in current)
        if (row.id == recordId) row.withCtc(ctc) else row,
    ]);
  }
}

/// The sealed PDF's password, for a document whose copy has been granted (`WN-251`).
///
/// **Fetched, not stumbled upon.** The password reached the screen only as a side effect
/// of pressing Open — `_fetchDocumentFile` read it off the roster on its way to the share
/// sheet — so a client looking at their granted document saw no password at all, and the
/// viewer they eventually handed the file to asked for one they had never been shown. It
/// is a fact about the document, so it is read like one.
///
/// **`autoDispose`, deliberately.** This is a credential. It lives while the screen that
/// needs it is open and leaves with it, rather than sitting in a keep-alive provider for
/// the rest of the session (FR-AU-08).
///
/// Null unless the sealed PDF actually exists and carries a password — only a sealed
/// document has one, and only the sealed fetch proves we hold it.
@riverpod
Future<String?> notarizedDocumentPassword(
  Ref ref, {
  required String appointmentId,
  required String documentFileId,
}) async {
  final MeetingDocumentSigners roster = await ref
      .watch(ienSigningClientProvider)
      .signers(meetingId: appointmentId, documentId: documentFileId);
  if (!roster.notarizedPdfReady) return null;
  return roster.isPasswordProtected ? roster.documentPassword!.trim() : null;
}

/// The money behind one certified-copy request (`WN-253`).
///
/// **`GET /signed/ctc/{id}/payment` is the only route that reports a wallet balance.** The
/// signed-documents list carries the fee and whether it is settled, and nothing about what
/// the client can afford — so a quote read from the list alone could never resolve to
/// "payment due", only to "insufficient balance" with no figure in it and no control to
/// pay with. Web's payment panel reads this same route for the same reason.
///
/// Asked for only where there is something to pay: a granted, settled or unquoted request
/// spends a round trip to be told nothing.
@riverpod
Future<CertifiedCopyRequest?> ctcPaymentStatus(Ref ref, String requestId) =>
    ref.watch(certifiedCopyClientProvider).paymentStatus(requestId);

/// The server's row for one document, or null when it has none.
///
/// **Shared by the section and the file gate, so the two cannot disagree** (`WN-247`). The
/// section decides what may be *asked for*; the gate decides whether the sealed file may be
/// *opened*. Resolving the row twice by two rules is how a screen ends up offering a
/// certified copy of one document while unlocking another.
///
/// One appointment can carry several documents, so the title breaks the tie. It is a
/// tie-break and not a filter: where nothing matches by title the appointment's single row
/// is still the right one, and requiring an exact match would hide the section from every
/// document the user has since renamed.
SignedDocumentRecord? matchSignedRow(
  List<SignedDocumentRecord> rows, {
  required String appointmentId,
  required String documentTitle,
  String? documentFileId,
}) {
  final List<SignedDocumentRecord> mine = rows
      .where((SignedDocumentRecord r) => r.appointmentId == appointmentId)
      .toList();
  if (mine.isEmpty) return null;
  // The file, when the caller knows it (MUL-5): two documents of one appointment can
  // share a title, and the title match below would hand both the first one's row.
  if (documentFileId != null) {
    for (final SignedDocumentRecord row in mine) {
      if (row.documentFileId == documentFileId) return row;
    }
  }
  final String wanted = documentTitle.trim().toLowerCase();
  for (final SignedDocumentRecord row in mine) {
    if (row.documentTitle.trim().toLowerCase() == wanted) return row;
  }
  return mine.first;
}

/// The post-notarization section, wired, for one document (`WN-246`).
///
/// Mounted on DOC-3's document screen. **Renders nothing unless the server has a row for
/// this document** — `GET /signed/documents` is the authority on whether the lifecycle is
/// offered at all, and a document with no row is one the client may not ask a certified
/// copy of. Inferring the answer from the list row's status instead would put controls on
/// documents the server refuses.
class NotarizedDocumentSection extends ConsumerStatefulWidget {
  const NotarizedDocumentSection({
    super.key,
    required this.appointmentId,
    required this.documentTitle,
    required this.onGetHelp,
  });

  /// The row's id, which for an appointment row is the appointment the document was
  /// notarized under — the same id `/signed/documents` reports.
  final String appointmentId;

  /// Used only to pick between several documents notarized in one appointment.
  final String documentTitle;

  final VoidCallback onGetHelp;

  @override
  ConsumerState<NotarizedDocumentSection> createState() =>
      _NotarizedDocumentSectionState();
}

class _NotarizedDocumentSectionState
    extends ConsumerState<NotarizedDocumentSection>
    with WidgetsBindingObserver {
  /// How often to ask again while the ENP still owes an answer.
  ///
  /// Only while this section is on screen and only while something is actually
  /// outstanding — a granted or refused request stops it. Twenty seconds is matched to
  /// the act being waited on: a notary reading a request and signing a grant is a human
  /// taking minutes, not a machine taking milliseconds.
  static const Duration _pollWhileWaiting = Duration(seconds: 20);

  bool _paying = false;
  bool _refreshing = false;
  String? _failure;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // **Asked for on arrival, because nothing else will bring it.** The grant is the
    // ENP's act on another device and the server emits no event for it, so opening the
    // document is the moment to find out. Stale-guarded, so opening several documents in
    // a row is still one request.
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (mounted) unawaited(_refreshQuietly(ifStale: true));
    });
  }

  /// The same moment web refetches on: the user has come back, and what they went away to
  /// do — read a notification, talk to their notary — is exactly what may have changed
  /// this.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) {
      unawaited(_refreshQuietly(ifStale: true));
    }
  }

  @override
  void dispose() {
    _poll?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Runs the poll only while there is something to wait for.
  ///
  /// Idempotent: called from `build`, which runs again on every answer the poll produces.
  void _pollWhile(bool waiting) {
    if (waiting == (_poll != null)) return;
    if (!waiting) {
      _poll?.cancel();
      _poll = null;
      return;
    }
    _poll = Timer.periodic(
      _pollWhileWaiting,
      (Timer _) => unawaited(_refreshQuietly()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AsyncValue<List<SignedDocumentRecord>> rows = ref.watch(
      signedDocumentsProvider,
    );

    return rows.when(
      // Nothing while it loads. This is a supplementary section on a screen whose job is
      // reading a document; a spinner under the page would read as the document itself
      // still arriving.
      loading: () => const SizedBox.shrink(),
      error: (Object error, StackTrace _) => Padding(
        padding: const EdgeInsets.only(top: AppSpacing.md),
        child: QReadableWidth(
          child: QGuidanceSlot(
            // Says so rather than hiding. With the list unread we cannot tell whether a
            // certified copy may be asked for, and silently omitting the section would
            // look like a document that does not have the option.
            message: FailureCopy.of(
              context.l10n,
              FailureMapper.map(error),
            ).body,
            action: QButton.secondary(
              label: context.l10n.commonRefresh,
              icon: Icons.refresh,
              fullWidth: false,
              onPressed: () => ref.invalidate(signedDocumentsProvider),
              analyticsAction: 'ctc_retry_lifecycle',
            ),
          ),
        ),
      ),
      data: (List<SignedDocumentRecord> value) {
        final SignedDocumentRecord? record = matchSignedRow(
          value,
          appointmentId: widget.appointmentId,
          documentTitle: widget.documentTitle,
        );
        _pollWhile(record?.awaitsDecision ?? false);
        if (record == null) return const SizedBox.shrink();

        // **The balance the list does not carry.** Only fetched where a quote is actually
        // outstanding; a failure or a pending answer leaves the row as the list gave it,
        // which the card renders as "checking your wallet" rather than as a shortfall it
        // cannot name.
        final CertifiedCopyRequest? ctc = record.ctc;
        SignedDocumentRecord resolved = record;
        if (ctc != null && ctc.paymentOutstanding) {
          final CertifiedCopyRequest? money = ref
              .watch(ctcPaymentStatusProvider(ctc.id))
              .value;
          if (money != null) resolved = record.withCtc(ctc.withMoney(money));
        }

        return Padding(
          padding: const EdgeInsets.only(top: AppSpacing.md),
          child: NotarizedDocumentActions(
            record: resolved,
            isPaying: _paying,
            isRefreshing: _refreshing,
            failure: _failure,
            onRequestCertifiedCopy: () => _openRequestForm(resolved),
            onPayCheckout: () => _pay(resolved),
            onVerify: () => _openVerify(resolved),
            onRequestVoid: () => _openVoidForm(resolved),
            // **A control, as well as the poll.** Several stage sentences already tell the
            // user to refresh; until now the screen had no way for them to do it.
            onRefresh: () => _refreshNow(),
          ),
        );
      },
    );
  }

  /// Starts AltPayNet checkout for the quoted fee and hands the client to it.
  ///
  /// **Nothing is announced as paid here.** This used to debit the wallet, where a
  /// succeeded reply *was* the payment, so it announced one. Opening a gateway page is not
  /// a payment: the money settles out of band, and saying otherwise would tell a user who
  /// then abandoned the page that they had paid. The resume hook and the `paymentDue` poll
  /// are what notice the settlement, which is why that stage is in `awaitsDecision`.
  ///
  /// **A repeat tap is a refresh, not a second charge.** The server keys the intent to the
  /// request and limits it to one succeeded CTC payment, so the control is disabled for the
  /// duration and an interrupted reply is reconciled by reading the state again.
  Future<void> _pay(SignedDocumentRecord record) async {
    final CertifiedCopyRequest? ctc = record.ctc;
    if (ctc == null || _paying) return;

    setState(() {
      _paying = true;
      // A previous attempt's failure is not this one's, and left on screen it would sit
      // under a checkout that had just opened.
      _failure = null;
    });
    try {
      final CertifiedCopyRequest? started = await ref
          .read(certifiedCopyClientProvider)
          .startPayment(ctc.id);
      if (!mounted) return;
      ref.read(signedDocumentsProvider.notifier).applyCtc(record.id, started);
      ref.invalidate(ctcPaymentStatusProvider);

      // **The server's URL, never one built here.** No checkout page means there is
      // nothing to hand the client to, which is a refusal rather than a silent no-op.
      final String? checkoutUrl = started?.checkoutUrl;
      if (checkoutUrl == null || checkoutUrl.trim().isEmpty) {
        setState(() => _failure = context.l10n.ctcPayCouldNotOpen);
        return;
      }
      final bool opened = await launchUrl(
        Uri.parse(checkoutUrl),
        mode: LaunchMode.externalApplication,
      );
      if (!mounted) return;
      if (!opened) {
        setState(() => _failure = context.l10n.ctcPayCouldNotOpen);
        return;
      }
      // The grant is the ENP's and the settlement is the gateway's; the authoritative row
      // is the server's, so it is re-read rather than inferred from the checkout reply.
      unawaited(_refreshQuietly());
    } on Object catch (error) {
      if (!mounted) return;
      setState(
        () => _failure = FailureCopy.of(
          context.l10n,
          FailureMapper.map(error),
        ).body,
      );
    } finally {
      if (mounted) setState(() => _paying = false);
    }
  }

  /// Re-reads the list, and says nothing if it cannot.
  ///
  /// The action it follows has already succeeded and already been reported, or nobody
  /// asked for it at all. A failure here means the screen is a few seconds stale, which is
  /// not something to put an error in front of someone for — and a poll that raised a
  /// banner every time a train went into a tunnel would be worse than no poll.
  Future<void> _refreshQuietly({bool ifStale = false}) async {
    try {
      final SignedDocuments notifier = ref.read(
        signedDocumentsProvider.notifier,
      );
      await (ifStale ? notifier.refreshIfStale() : notifier.refresh());
      // The balance lives in its own provider, so refreshing the list alone would leave a
      // stale wallet beside a fresh quote.
      ref.invalidate(ctcPaymentStatusProvider);
    } on Object {
      return;
    }
  }

  /// The user asked. **So this one is neither quiet nor stale-guarded**: they pressed
  /// Refresh because they believe something has changed, and answering with a cached list
  /// or a silent failure is how a control teaches people it does nothing.
  Future<void> _refreshNow() async {
    if (_refreshing) return;
    setState(() {
      _refreshing = true;
      _failure = null;
    });
    try {
      await ref.read(signedDocumentsProvider.notifier).refresh();
      ref.invalidate(ctcPaymentStatusProvider);
    } on Object catch (error) {
      if (!mounted) return;
      setState(
        () => _failure = FailureCopy.of(
          context.l10n,
          FailureMapper.map(error),
        ).body,
      );
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  Future<void> _openRequestForm(SignedDocumentRecord record) async {
    final UserModel? user = ref.read(currentUserProvider);
    final bool? sent = await Navigator.of(context).push<bool>(
      QPage.imperative<bool>(
        builder: (BuildContext _) => _RequestCertifiedCopyRoute(
          record: record,
          requesterName: user?.name ?? '',
          onGetHelp: widget.onGetHelp,
        ),
      ),
    );
    if (sent != true || !mounted) return;
    QSemantics.announce(context, context.l10n.ctcRequestSent(record.enpName));
    await _refreshQuietly();
  }

  Future<void> _openVoidForm(SignedDocumentRecord record) async {
    final bool? sent = await Navigator.of(context).push<bool>(
      QPage.imperative<bool>(
        builder: (BuildContext _) => _RequestVoidRoute(record: record),
      ),
    );
    if (sent != true || !mounted) return;
    QSemantics.announce(context, context.l10n.voidRequestSent);
    await _refreshQuietly();
  }

  /// Answers the push, so the control that opened it stays held while it is open — a
  /// `void` here releases the guard as soon as the screen *starts* opening, which is the
  /// window a second press lands in (see `_openPreview` on the documents list).
  ///
  /// **Opens on this document's own code** where the server sent one (Miguel, 2026-10-30,
  /// replacing WN-246's empty field): the user pressed Verify on this document, so the
  /// check runs on it the way a scanned QR does, and the field stays editable.
  Future<void> _openVerify(SignedDocumentRecord record) {
    final String? code = record.documentCode?.trim();
    return Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (BuildContext _) => VerifyDocumentRoute(
          initialCode: (code == null || code.isEmpty) ? null : code,
        ),
      ),
    );
  }
}

/// The compliance form, wired. Owns the round trip; pops `true` once the server has it.
class _RequestCertifiedCopyRoute extends ConsumerStatefulWidget {
  const _RequestCertifiedCopyRoute({
    required this.record,
    required this.requesterName,
    required this.onGetHelp,
  });

  final SignedDocumentRecord record;
  final String requesterName;
  final VoidCallback onGetHelp;

  @override
  ConsumerState<_RequestCertifiedCopyRoute> createState() =>
      _RequestCertifiedCopyRouteState();
}

class _RequestCertifiedCopyRouteState
    extends ConsumerState<_RequestCertifiedCopyRoute> {
  bool _submitting = false;
  String? _failure;

  @override
  Widget build(BuildContext context) => RequestCertifiedCopyScreen(
    record: widget.record,
    requesterName: widget.requesterName,
    isSubmitting: _submitting,
    failure: _failure,
    onBack: () => Navigator.of(context).pop(false),
    onGetHelp: widget.onGetHelp,
    onSubmit:
        ({
          required String requesterAddress,
          required CtcComplianceForm compliance,
          required QSignature signature,
        }) => _submit(
          requesterAddress: requesterAddress,
          compliance: compliance,
          signature: signature,
        ),
  );

  Future<void> _submit({
    required String requesterAddress,
    required CtcComplianceForm compliance,
    required QSignature signature,
  }) async {
    if (_submitting) return;
    setState(() {
      _submitting = true;
      _failure = null;
    });

    try {
      // Strokes are the right shape for drawing and the wrong shape for filing. The
      // encoder applies the contract's own size bound and falls back to a smaller render
      // rather than producing something the server would reject.
      final String? image = await encodeSignatureAsPngDataUrl(signature);
      if (!mounted) return;
      if (image == null) {
        setState(() {
          _submitting = false;
          _failure = context.l10n.ctcFormSignatureMissing;
        });
        return;
      }

      await ref
          .read(certifiedCopyClientProvider)
          .request(
            appointmentId: widget.record.appointmentId,
            documentFileId: widget.record.documentFileId,
            requesterAddress: requesterAddress,
            signatureImageData: image,
            compliance: compliance,
          );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _failure = FailureCopy.of(context.l10n, FailureMapper.map(error)).body;
      });
    }
  }
}

/// The void request, wired. Pops `true` once the server has it.
class _RequestVoidRoute extends ConsumerStatefulWidget {
  const _RequestVoidRoute({required this.record});

  final SignedDocumentRecord record;

  @override
  ConsumerState<_RequestVoidRoute> createState() => _RequestVoidRouteState();
}

class _RequestVoidRouteState extends ConsumerState<_RequestVoidRoute> {
  bool _submitting = false;
  String? _failure;

  @override
  Widget build(BuildContext context) => RequestVoidScreen(
    documentTitle: widget.record.documentTitle,
    isSubmitting: _submitting,
    failure: _failure,
    onBack: () => Navigator.of(context).pop(false),
    // **Returned, not `unawaited`** — this one asks for a certified copy, which is a
    // write and a fee. `unawaited` answers void, so `QSingleTap` had nothing to hold the
    // button with; see the signing route's note.
    onSubmit: (String reason) => _submit(reason),
  );

  Future<void> _submit(String reason) async {
    if (_submitting) return;
    setState(() {
      _submitting = true;
      _failure = null;
    });
    try {
      await ref
          .read(certifiedCopyClientProvider)
          .requestVoid(
            appointmentId: widget.record.appointmentId,
            documentFileId: widget.record.documentFileId,
            reason: reason,
          );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _failure = FailureCopy.of(context.l10n, FailureMapper.map(error)).body;
      });
    }
  }
}

/// The registry check, wired. Reuses DEL-1's verifier, which is anonymous.
///
/// **Public, because the scanner needs somewhere to send a document code.** It used to be
/// reachable from exactly one place — the actions on a notarized document the user already
/// had — so a code read off a page the app had never seen had nowhere to go.
class VerifyDocumentRoute extends ConsumerStatefulWidget {
  const VerifyDocumentRoute({super.key, this.initialCode});

  /// A code read from a QR, checked on arrival rather than typed in again.
  final String? initialCode;

  @override
  ConsumerState<VerifyDocumentRoute> createState() => _VerifyRouteState();
}

class _VerifyRouteState extends ConsumerState<VerifyDocumentRoute> {
  bool _checking = false;
  VerificationResult? _result;

  @override
  void initState() {
    super.initState();
    final String? code = widget.initialCode?.trim();
    if (code == null || code.isEmpty) return;
    // After the first frame, so the screen is on the tree and its busy state is something
    // the user watches rather than a gap before the page appears.
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => unawaited(_check(code)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ConnectivityMonitor connectivity = ref.watch(
      connectivityMonitorProvider,
    );
    return VerifyDocumentScreen(
      initialReference: widget.initialCode,
      isOffline: connectivity.isOffline,
      onScan: () => _scan(context),
      isChecking: _checking,
      result: _result,
      onBack: () => Navigator.of(context).pop(),
      onCheck: (String reference) => _check(reference),
      // The seal's other check, typed. Offered unconditionally: unlike the scanner, it
      // needs no camera, so there is no device state that makes it a dead control.
      onVerifyCommission: () =>
          unawaited(_openCommission(Navigator.of(context), null)),
    );
  }

  /// The commission verdict, on its own screen.
  ///
  /// Pushed rather than folded into this one: it answers a different question about a
  /// different subject, and a verdict about a notary sitting under a verdict about a
  /// document is two legal claims the user has to tell apart by reading carefully.
  Future<void> _openCommission(
    NavigatorState navigator,
    EnpCommissionRef? initial, {
    bool scanned = false,
  }) => navigator.push<void>(
    QPage.imperative<void>(
      builder: (BuildContext _) =>
          VerifyCommissionRoute(initial: initial, wasScanned: scanned),
    ),
  );

  /// Opens the camera and answers with the code the QR carried.
  ///
  /// The scanner screen is pushed rather than sheeted: it owns a live camera feed and a
  /// full viewport is what makes a QR on a page findable. It answers with a code and never
  /// a verdict — the check that follows is the same one a typed reference runs.
  Future<String?> _scan(BuildContext context) async {
    final NavigatorState navigator = Navigator.of(context);
    final Object? read = await navigator.push<Object>(
      QPage.imperative<Object>(
        builder: (BuildContext context) => ScanDocumentCodeScreen(
          onCode: (String code) => Navigator.of(context).pop(code),
          // **The seal carries a commission QR too**, and aiming at it is not a mis-scan:
          // it is the page's other check, which this app had no destination for. It used
          // to arrive here as the document "code" `enp-commission` and fail verification
          // on a perfectly good instrument.
          onCommission: (EnpCommissionRef ref) =>
              Navigator.of(context).pop(ref),
          // Both leave with nothing and land back on the field, which already has focus
          // and a keyboard waiting.
          onTypeInstead: () => Navigator.of(context).pop(),
          onBack: () => Navigator.of(context).pop(),
        ),
      ),
    );

    if (read is EnpCommissionRef) {
      if (!mounted) return null;
      await _openCommission(navigator, read, scanned: true);
      // Null, not the pair: the reference field is for a document code, and the question
      // the user asked has already been answered on the screen that just opened.
      return null;
    }
    return read is String ? read : null;
  }

  Future<void> _check(String reference) async {
    if (_checking || reference.isEmpty) return;
    setState(() {
      _checking = true;
      // The previous verdict is cleared before the new check. Leaving "Confirmed
      // notarized" on screen while a re-check runs would show an answer that is no longer
      // being claimed.
      _result = null;
    });
    // The verifier never throws: every transport failure is `couldNotCheck`, never
    // `notVerified`. See `HttpDocumentVerifier`.
    final VerificationResult result = await ref
        .read(documentVerifierProvider)
        .verifyByCode(reference);
    if (!mounted) return;
    setState(() {
      _checking = false;
      _result = result;
    });
  }
}

/// The commission check, wired.
///
/// **Auto-checks a scanned pair, exactly as web does.** `verify-enp-commission-content.tsx`
/// reads `commission` and `roll` from the URL and looks them up on arrival, so a QR there
/// lands on an answer. A scan is the same arrival, and making the user press a button to
/// ask the question they already asked by pointing the camera would be a worse version of
/// the same flow.
class VerifyCommissionRoute extends ConsumerStatefulWidget {
  const VerifyCommissionRoute({
    super.key,
    this.initial,
    this.wasScanned = false,
  });

  final EnpCommissionRef? initial;
  final bool wasScanned;

  @override
  ConsumerState<VerifyCommissionRoute> createState() => _CommissionRouteState();
}

class _CommissionRouteState extends ConsumerState<VerifyCommissionRoute> {
  bool _checking = false;
  EnpCommissionStatus? _status;

  @override
  void initState() {
    super.initState();
    final EnpCommissionRef? initial = widget.initial;
    if (initial == null) return;
    // After the first frame: the screen is on the tree and its busy state is visible, so
    // the lookup is something the user watches rather than a gap before the page appears.
    WidgetsBinding.instance.addPostFrameCallback(
      (_) => unawaited(_check(initial)),
    );
  }

  @override
  Widget build(BuildContext context) => VerifyCommissionScreen(
    initial: widget.initial,
    wasScanned: widget.wasScanned,
    isChecking: _checking,
    status: _status,
    onBack: () => Navigator.of(context).pop(),
    onCheck: (EnpCommissionRef commission) => _check(commission),
  );

  /// The parameter is `commission`, not `ref`: `ref` is Riverpod's, and shadowing it here
  /// would hide the only way to reach the verifier.
  Future<void> _check(EnpCommissionRef commission) async {
    if (_checking) return;
    setState(() {
      _checking = true;
      // The previous verdict goes before the new request. Leaving "Commission on record"
      // up while a different pair is being looked up would show an answer nobody is
      // claiming any more.
      _status = null;
    });
    // The verifier never throws: a request that did not arrive is `couldNotCheck`, never
    // `notFound`. See `HttpEnpCommissionVerifier`.
    final EnpCommissionStatus status = await ref
        .read(enpCommissionVerifierProvider)
        .lookup(commission);
    if (!mounted) return;
    setState(() {
      _checking = false;
      _status = status;
    });
  }
}
