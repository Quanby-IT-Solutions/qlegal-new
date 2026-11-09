import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/payment/data/external_payment_client.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/widgets/external_payment_panel.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/quote_expiry_card.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

part 'external_payment_route.g.dart';

/// The proof upload and submission. Reachable because of BEN-1.
@Riverpod(keepAlive: true)
ExternalPaymentClient externalPaymentClient(Ref ref) =>
    HttpExternalPaymentClient(ref.watch(dioProvider));

/// The picker for the receipt. The documents feature's own implementation, so HEIC photos
/// are re-encoded the same way; a separate provider so a test can stand in for it without
/// touching the documents screens.
@Riverpod(keepAlive: true)
DocumentPicker externalProofPicker(Ref ref) => const PlatformDocumentPicker();

/// The photo-library pick for the receipt, offered first because a GCash, Maya or bank
/// app receipt is nearly always a screenshot. Its own provider for the same reason as
/// [externalProofPicker].
@Riverpod(keepAlive: true)
Future<DocumentChoice> Function() externalProofLibraryPicker(Ref ref) =>
    const PlatformDocumentPicker().fromLibrary;

/// Where a client pays a notary directly and uploads proof.
///
/// **Reached from the quote's Pay control**, for both a booking quote and a document-review
/// quote: the quote screen is keyed on the review request, and Pay hands over the quote's own
/// `quoteAppointmentId`, which is the appointment every payment route is keyed on.
///
/// **Refresh is by asking, not by socket.** The app holds no listener for
/// `appointments:payment-updated`, so the status is re-read when the screen opens, when the
/// app returns from the background (the moment a client has been off to their bank app and
/// the notary may have answered), and on "Check again".
class ExternalPaymentRoute extends ConsumerStatefulWidget {
  const ExternalPaymentRoute({
    super.key,
    required this.appointmentId,
    required this.onBack,
  });

  final String appointmentId;
  final VoidCallback onBack;

  @override
  ConsumerState<ExternalPaymentRoute> createState() =>
      _ExternalPaymentRouteState();
}

class _ExternalPaymentRouteState extends ConsumerState<ExternalPaymentRoute>
    with WidgetsBindingObserver {
  final TextEditingController _reference = TextEditingController();

  QuotePayment? _payment;

  /// When the server cancels this quote if unpaid (FLOW-3). Best-effort: a failed read
  /// draws no countdown rather than an error.
  DateTime? _expiresAt;

  /// Who to contact after paying (FLOW-6). Best-effort, as [_expiresAt].
  String? _secretaryContact;
  Object? _loadError;
  bool _loading = true;
  bool _checking = false;

  ExternalProofPhase _phase = ExternalProofPhase.idle;
  ChosenDocument? _file;

  /// [_file] came from the photo library or the camera rather than the file picker.
  bool _fileIsPhoto = false;

  /// The id of the upload that already succeeded for [_file], kept so a failed second step
  /// is retried without sending the receipt again.
  String? _uploadedId;
  String? _referenceError;
  String? _fileError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_load());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _reference.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        _payment != null &&
        _phase == ExternalProofPhase.idle) {
      unawaited(_load(quiet: true));
    }
  }

  Future<void> _load({bool quiet = false}) async {
    if (!quiet) setState(() => _loading = _payment == null);
    try {
      final QuotePayment next = await ref
          .read(requestClientProvider)
          .quotePaymentStatus(widget.appointmentId);
      ({DateTime? expiresAt, String? secretaryContact}) terms = (
        expiresAt: null,
        secretaryContact: null,
      );
      try {
        terms = await ref
            .read(externalPaymentClientProvider)
            .quoteTerms(widget.appointmentId);
      } on Object {
        // Neither is needed to pay; a failed read draws neither.
      }
      if (!mounted) return;
      setState(() {
        _payment = next;
        _expiresAt = next.isPaid ? null : terms.expiresAt;
        _secretaryContact = terms.secretaryContact;
        _loadError = null;
        _loading = false;
      });
    } on Object catch (error) {
      if (!mounted) return;
      // A quiet re-read that fails leaves what is already on screen alone.
      if (quiet && _payment != null) return;
      setState(() {
        _loadError = error;
        _loading = false;
      });
    }
  }

  Future<void> _checkAgain() async {
    setState(() => _checking = true);
    await _load(quiet: true);
    if (mounted) setState(() => _checking = false);
  }

  Future<void> _pick(DocumentSource source) => _take(
    () => ref.read(externalProofPickerProvider).choose(source),
    isPhoto: source == DocumentSource.photos,
  );

  Future<void> _pickFromLibrary() =>
      _take(ref.read(externalProofLibraryPickerProvider), isPhoto: true);

  Future<void> _take(
    Future<DocumentChoice> Function() choose, {
    required bool isPhoto,
  }) async {
    final AppL10n l10n = context.l10n;
    final DocumentChoice choice = await choose();
    if (!mounted) return;
    switch (choice) {
      case DocumentChoiceCancelled():
        return;
      case DocumentChoiceUnavailable():
        setState(() => _fileError = l10n.payExtErrorPicker);
      case ChosenDocument():
        setState(() {
          _uploadedId = null;
          if (!ExternalProofRules.acceptsType(choice.mimeType)) {
            _file = null;
            _fileError = l10n.payExtErrorFileType;
          } else if (choice.sizeBytes > ExternalProofRules.maxBytes) {
            _file = null;
            _fileError = l10n.payExtErrorFileTooLarge;
          } else {
            _file = choice;
            _fileIsPhoto = isPhoto;
            _fileError = null;
          }
        });
    }
  }

  Future<void> _submit() async {
    if (_phase != ExternalProofPhase.idle) return;
    final AppL10n l10n = context.l10n;
    final String reference = _reference.text.trim();
    final ChosenDocument? file = _file;
    setState(() {
      _referenceError = reference.isEmpty ? l10n.payExtErrorReference : null;
      _fileError = file == null
          ? (_fileError ?? l10n.payExtErrorFile)
          : _fileError;
    });
    if (reference.isEmpty || file == null) return;

    final ExternalPaymentClient client = ref.read(
      externalPaymentClientProvider,
    );
    try {
      String? fileId = _uploadedId;
      if (fileId == null) {
        setState(() => _phase = ExternalProofPhase.uploading);
        fileId = await client.uploadProof(widget.appointmentId, file);
        _uploadedId = fileId;
      }
      if (!mounted) return;
      setState(() => _phase = ExternalProofPhase.sending);
      final QuotePayment next = await client.submitProof(
        widget.appointmentId,
        proofFileObjectId: fileId,
        referenceNo: reference,
      );
      if (!mounted) return;
      setState(() {
        _payment = next;
        _file = null;
        _uploadedId = null;
        _reference.clear();
      });
      _say(l10n.payExtSent);
      // MQA-13 AB: the Requests row reads the proof's state, so the list is asked again
      // now; it kept "Open it to accept or decline" until pulled to refresh.
      unawaited(ref.read(documentListControllerProvider.notifier).refresh());
    } on Object catch (error) {
      if (!mounted) return;
      final DateTime? at = _expiresAt;
      if (at != null && !DateTime.now().isBefore(at)) return _expired();
      _say(FailureCopy.of(l10n, FailureMapper.map(error)).body);
    } finally {
      if (mounted) setState(() => _phase = ExternalProofPhase.idle);
    }
  }

  /// Says the quote expired and leaves for the request (FLOW-3). On 10/26 a proof sent at
  /// the deadline met a screen that did not change at all.
  void _expired() {
    if (!mounted) return;
    _say(context.l10n.reqQuoteExpired);
    unawaited(ref.read(documentListControllerProvider.notifier).refresh());
    widget.onBack();
  }

  void _say(String message) => ScaffoldMessenger.maybeOf(
    context,
  )?.showSnackBar(SnackBar(content: Text(message)));

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final QuotePayment? payment = _payment;

    if (_loading) {
      return Scaffold(body: QLoadingView.standard(context));
    }
    if (payment == null) {
      return Scaffold(
        body: QErrorView(
          failure: FailureMapper.map(
            _loadError ?? FailureMapper.of(FailureKind.server),
          ),
          onRetry: _load,
          alternativeLabel: l10n.commonBack,
          onAlternative: widget.onBack,
        ),
      );
    }
    // A quote that is neither paid nor set up for direct payment has nothing to show here:
    // saying so beats an empty form.
    if (payment.externalPayment == null && !payment.isPaid) {
      return Scaffold(
        body: QErrorView(
          failure: FailureMapper.of(FailureKind.server),
          onRetry: _load,
          alternativeLabel: l10n.commonBack,
          onAlternative: widget.onBack,
        ),
      );
    }

    final ExternalQuotePayment details =
        payment.externalPayment ??
        const ExternalQuotePayment(proofStatus: ExternalProofStatus.submitted);
    final bool isPaid = payment.isPaid;
    final bool showsForm = !isPaid && details.canSubmitProof;
    final bool busy = _phase != ExternalProofPhase.idle;

    return Scaffold(
      body: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppLayout.pageGutter,
                ),
                child: Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                    showLabel: false,
                  ),
                ),
              ),
              Expanded(
                child: QFormLayout(
                  primaryAction: showsForm
                      ? QButton.primary(
                          key: const Key('external-payment-submit'),
                          label: l10n.payExtSubmit,
                          onPressed: busy ? null : _submit,
                          isLoading: busy,
                          loadingLabel: _phase == ExternalProofPhase.uploading
                              ? l10n.payExtUploading
                              : l10n.payExtSending,
                          disabledReason: busy ? l10n.payExtSending : null,
                          analyticsAction: 'external_payment_submit',
                        )
                      : QButton.primary(
                          key: const Key('external-payment-back'),
                          label: l10n.payExtBack,
                          onPressed: widget.onBack,
                          analyticsAction: 'external_payment_back',
                        ),
                  secondaryAction: isPaid
                      ? null
                      : QButton.tertiary(
                          key: const Key('external-payment-check-again'),
                          label: l10n.payExtCheckAgain,
                          onPressed: busy || _checking ? null : _checkAgain,
                          disabledReason: busy || _checking
                              ? l10n.payExtSending
                              : null,
                          fullWidth: true,
                          analyticsAction: 'external_payment_check_again',
                        ),
                  children: <Widget>[
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.payExtTitle,
                        style: Theme.of(context).textTheme.displaySmall,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    if (_expiresAt case final DateTime expiresAt
                        when !isPaid) ...<Widget>[
                      QuoteExpiryCard(
                        expiresAt: expiresAt,
                        onExpired: _expired,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                    ],
                    if (_secretaryContact case final String contact
                        when payment.totalFeePhp > 0) ...<Widget>[
                      Text(
                        l10n.reqQuoteSecretaryContact(contact),
                        key: const Key('external-payment-secretary-contact'),
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                    ],
                    ExternalPaymentPanel(
                      payment: details,
                      amountText: PhFormats.currency(
                        payment.amountDuePhp ?? payment.totalFeePhp,
                      ),
                      isPaid: isPaid,
                      referenceController: _reference,
                      phase: _phase,
                      // **Deliberately `unawaited`** (`WN-291`): both hand off to the OS
                      // picker, which sometimes never answers. Handing `QSingleTap` that
                      // `Future` would hold the control shut for good, because it
                      // releases only when the action completes. This screen's own
                      // `_phase` is the guard, and it can be put back.
                      onPickFile: (DocumentSource source) =>
                          unawaited(_pick(source)),
                      onPickFromLibrary: () => unawaited(_pickFromLibrary()),
                      chosenFileName: _file?.displayName,
                      chosenIsPhoto: _fileIsPhoto,
                      referenceError: _referenceError,
                      fileError: _fileError,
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
}
