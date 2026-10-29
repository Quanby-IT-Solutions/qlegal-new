import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/screens/external_payment_route.dart';
import 'package:mobile/features/payment/presentation/widgets/external_payment_panel.dart';
import 'package:mobile/features/session/data/meeting_extension_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The client's receipt for a ₱50 extension paid directly to the notary (FLOW-4).
///
/// **The quote's direct-payment panel, not a second one.** The account, the reference
/// field and the file choice are [ExternalPaymentPanel]; the file goes up through the
/// same upload web uses for both (`uploadQuotePaymentProof`), and the receipt is then sent
/// to the extension's own route rather than the quote's. Opened over the room, so the
/// call stays up underneath; [onDone] says whether a receipt went.
class ExtensionReceiptRoute extends ConsumerStatefulWidget {
  const ExtensionReceiptRoute({
    super.key,
    required this.appointmentId,
    required this.extension,
    required this.onDone,
  });

  final String appointmentId;
  final MeetingExtension extension;
  final ValueChanged<bool> onDone;

  @override
  ConsumerState<ExtensionReceiptRoute> createState() =>
      _ExtensionReceiptRouteState();
}

class _ExtensionReceiptRouteState extends ConsumerState<ExtensionReceiptRoute> {
  final TextEditingController _reference = TextEditingController();
  ExternalProofPhase _phase = ExternalProofPhase.idle;
  ChosenDocument? _file;
  bool _fileIsPhoto = false;

  /// The upload that already succeeded for [_file], so a failed second step does not
  /// send the receipt twice.
  String? _uploadedId;
  String? _referenceError;
  String? _fileError;

  @override
  void dispose() {
    _reference.dispose();
    super.dispose();
  }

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
    try {
      String? fileId = _uploadedId;
      if (fileId == null) {
        setState(() => _phase = ExternalProofPhase.uploading);
        fileId = await ref
            .read(externalPaymentClientProvider)
            .uploadProof(widget.appointmentId, file);
        _uploadedId = fileId;
      }
      if (!mounted) return;
      setState(() => _phase = ExternalProofPhase.sending);
      await ref
          .read(meetingExtensionClientProvider)
          .submitProof(
            widget.appointmentId,
            proofFileObjectId: fileId,
            referenceNo: reference,
          );
      if (!mounted) return;
      ScaffoldMessenger.maybeOf(
        context,
      )?.showSnackBar(SnackBar(content: Text(l10n.payExtSent)));
      widget.onDone(true);
    } on Object catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(FailureCopy.of(l10n, FailureMapper.map(error)).body),
        ),
      );
    } finally {
      if (mounted) setState(() => _phase = ExternalProofPhase.idle);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool busy = _phase != ExternalProofPhase.idle;
    final ExternalQuotePayment details =
        widget.extension.direct ??
        const ExternalQuotePayment(
          proofStatus: ExternalProofStatus.awaitingProof,
        );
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
                    onPressed: () => widget.onDone(false),
                    showLabel: false,
                  ),
                ),
              ),
              Expanded(
                child: QFormLayout(
                  primaryAction: QButton.primary(
                    key: const Key('extension-receipt-submit'),
                    label: l10n.payExtSubmit,
                    onPressed: busy ? null : _submit,
                    isLoading: busy,
                    loadingLabel: _phase == ExternalProofPhase.uploading
                        ? l10n.payExtUploading
                        : l10n.payExtSending,
                    disabledReason: busy ? l10n.payExtSending : null,
                    analyticsAction: 'session_ext_receipt_submit',
                  ),
                  children: <Widget>[
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.vidExtTitle(widget.extension.amountPhp),
                        style: Theme.of(context).textTheme.displaySmall,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    ExternalPaymentPanel(
                      payment: details,
                      intro: l10n.vidExtReceiptIntro,
                      amountText: PhFormats.currency(
                        widget.extension.amountPhp,
                      ),
                      isPaid: false,
                      referenceController: _reference,
                      phase: _phase,
                      // Not awaited, as on the quote's screen (`WN-291`): the OS picker
                      // sometimes never answers, and `_phase` is the guard.
                      onPickFile: (DocumentSource source) => unawaited(
                        _take(
                          () => ref
                              .read(externalProofPickerProvider)
                              .choose(source),
                          isPhoto: source == DocumentSource.photos,
                        ),
                      ),
                      onPickFromLibrary: () => unawaited(
                        _take(
                          ref.read(externalProofLibraryPickerProvider),
                          isPhoto: true,
                        ),
                      ),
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
