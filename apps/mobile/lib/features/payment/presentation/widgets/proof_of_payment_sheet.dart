import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/payment/data/external_payment_client.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/screens/external_payment_route.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/upload_options_sheet.dart';

/// Opens the "Submit proof of payment" bottom sheet for a quote the notary asked to be
/// paid directly. Resolves the payment status the server returned on a successful
/// submit, or null when the sheet was dismissed.
Future<QuotePayment?> showProofOfPaymentSheet(
  BuildContext context, {
  required String appointmentId,
  ExternalQuotePayment? payment,
}) {
  return showModalBottomSheet<QuotePayment>(
    context: context,
    isScrollControlled: true,
    useRootNavigator: true,
    useSafeArea: true,
    backgroundColor: AppPalette.white,
    barrierColor: Colors.black.withValues(alpha: 0.45),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) =>
        ProofOfPaymentSheet(appointmentId: appointmentId, payment: payment),
  );
}

/// The client's proof of a direct payment: the reference number, the receipt (a photo or
/// a file, through the same upload options sheet as the request flow) and Submit.
///
/// Same rules and calls as web's `external-payment-panel.tsx` and the existing
/// [ExternalPaymentRoute]: the reference is required (1 to 100 characters), the receipt is
/// required (PDF, PNG, JPG or WEBP up to 10MB), the file is uploaded to
/// `POST /files/quote-payment-proof-upload`, then attached with
/// `POST /appointments/{id}/booking-quote/external-payment/proof`.
class ProofOfPaymentSheet extends ConsumerStatefulWidget {
  const ProofOfPaymentSheet({
    super.key,
    required this.appointmentId,
    this.payment,
  });

  final String appointmentId;

  /// The current direct-payment state, to show why the last proof was rejected.
  final ExternalQuotePayment? payment;

  @override
  ConsumerState<ProofOfPaymentSheet> createState() =>
      _ProofOfPaymentSheetState();
}

enum _Phase { idle, uploading, sending }

class _ProofOfPaymentSheetState extends ConsumerState<ProofOfPaymentSheet> {
  final TextEditingController _reference = TextEditingController();
  ChosenDocument? _file;
  bool _fileIsPhoto = false;

  /// The id of an upload that succeeded while the attach step did not, so a retry does
  /// not upload the same receipt twice.
  String? _uploadedId;
  String? _referenceError;
  String? _fileError;
  String? _submitError;
  _Phase _phase = _Phase.idle;

  bool get _busy => _phase != _Phase.idle;

  @override
  void dispose() {
    _reference.dispose();
    super.dispose();
  }

  Future<void> _attach() async {
    FocusScope.of(context).unfocus();
    final DocumentSource? source = await showUploadOptionsSheet(context);
    if (source == null || !mounted) return;
    final AppL10n l10n = context.l10n;
    final DocumentChoice choice = await ref
        .read(externalProofPickerProvider)
        .choose(source);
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
            _fileIsPhoto = source == DocumentSource.photos;
            _fileError = null;
          }
        });
    }
  }

  Future<void> _submit() async {
    if (_busy) return;
    final AppL10n l10n = context.l10n;
    final String reference = _reference.text.trim();
    final ChosenDocument? file = _file;
    setState(() {
      _submitError = null;
      _referenceError = reference.isEmpty ? l10n.payExtErrorReference : null;
      _fileError = file == null ? (_fileError ?? l10n.payExtErrorFile) : null;
    });
    if (reference.isEmpty || file == null) return;

    final ExternalPaymentClient client = ref.read(
      externalPaymentClientProvider,
    );
    try {
      String? fileId = _uploadedId;
      if (fileId == null) {
        setState(() => _phase = _Phase.uploading);
        fileId = await client.uploadProof(widget.appointmentId, file);
        _uploadedId = fileId;
      }
      if (!mounted) return;
      setState(() => _phase = _Phase.sending);
      final QuotePayment next = await client.submitProof(
        widget.appointmentId,
        proofFileObjectId: fileId,
        referenceNo: reference,
      );
      // The Requests row reads the proof's state (MQA-13 AB).
      ref.read(documentListControllerProvider.notifier).refresh().ignore();
      if (!mounted) return;
      Navigator.of(context).pop(next);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _phase = _Phase.idle;
        _submitError = FailureCopy.of(l10n, FailureMapper.map(error)).body;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final MediaQueryData media = MediaQuery.of(context);
    final double keyboard = media.viewInsets.bottom;
    final ExternalQuotePayment? payment = widget.payment;
    final ChosenDocument? file = _file;

    return Padding(
      padding: EdgeInsets.only(bottom: keyboard),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: media.size.height - media.padding.top - keyboard,
        ),
        child: SafeArea(
          top: false,
          child: Column(
            key: const Key('proof-of-payment-sheet'),
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              const SizedBox(height: 10),
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: AppSemanticColors.borderSubtle,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 8, 0),
                child: Row(
                  children: <Widget>[
                    Expanded(
                      child: Semantics(
                        header: true,
                        child: Text(
                          l10n.payExtSubmit,
                          style: theme.textTheme.titleLarge?.copyWith(
                            fontWeight: FontWeight.w700,
                            color: AppPalette.navy,
                          ),
                        ),
                      ),
                    ),
                    IconButton(
                      key: const Key('proof-sheet-close'),
                      tooltip: l10n.serviceSelectClose,
                      icon: const Icon(Icons.close),
                      onPressed: _busy
                          ? null
                          : () => Navigator.of(context).pop(),
                    ),
                  ],
                ),
              ),
              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 8),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      if (payment?.proofStatus ==
                          ExternalProofStatus.rejected) ...<Widget>[
                        _RejectedNote(
                          reason:
                              payment!.rejectionReason ??
                              l10n.payExtRejectedFallback,
                        ),
                        const SizedBox(height: 16),
                      ],
                      QTextField(
                        key: const Key('proof-sheet-reference'),
                        label: l10n.payExtReferenceLabel,
                        hintText: l10n.payExtReferenceHint,
                        controller: _reference,
                        errorText: _referenceError,
                        enabled: !_busy,
                        disabledReason: _busy ? l10n.payExtSending : null,
                        inputFormatters: <TextInputFormatter>[
                          LengthLimitingTextInputFormatter(
                            ExternalProofRules.maxReferenceLength,
                          ),
                        ],
                        textInputAction: TextInputAction.done,
                        onChanged: (String value) {
                          if (_referenceError != null &&
                              value.trim().isNotEmpty) {
                            setState(() => _referenceError = null);
                          }
                        },
                      ),
                      const SizedBox(height: 16),
                      Text(
                        l10n.payExtReceiptLabel,
                        style: theme.textTheme.labelMedium,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        l10n.payExtReceiptHelper,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: 8),
                      OutlinedButton.icon(
                        key: const Key('proof-sheet-attach'),
                        onPressed: _busy ? null : _attach,
                        icon: Icon(
                          file == null
                              ? Icons.attach_file
                              : Icons.check_circle_outline,
                        ),
                        label: Text(
                          file == null
                              ? l10n.proofSheetAttach
                              : l10n.proofSheetReplace,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size.fromHeight(48),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                      ),
                      if (file != null) ...<Widget>[
                        const SizedBox(height: 8),
                        Text(
                          _fileIsPhoto
                              ? l10n.payExtPhotoChosen
                              : l10n.payExtFileChosen(file.displayName),
                          key: const Key('proof-sheet-file-name'),
                          style: theme.textTheme.titleSmall,
                        ),
                      ],
                      if (_fileError != null) ...<Widget>[
                        const SizedBox(height: 8),
                        Text(
                          _fileError!,
                          key: const Key('proof-sheet-file-error'),
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: theme.colorScheme.error,
                          ),
                        ),
                      ],
                      if (_submitError != null) ...<Widget>[
                        const SizedBox(height: 8),
                        Text(
                          _submitError!,
                          key: const Key('proof-sheet-submit-error'),
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: theme.colorScheme.error,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
                // VD-29: rounded like Decline, no arrow; a long label shrinks to one line.
                // VD-29: full width.
                child: SizedBox(
                  height: 52,
                  width: double.infinity,
                  // QSingleTap: repeated taps submit once, as QButton did.
                  child: QSingleTap(
                    action: _busy ? null : _submit,
                    builder: (BuildContext context, VoidCallback? activate) =>
                        FilledButton(
                          key: const Key('proof-sheet-submit'),
                          onPressed: activate,
                          style: FilledButton.styleFrom(
                            shape: const StadiumBorder(),
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                          ),
                          child: _busy
                              ? Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    const SizedBox.square(
                                      dimension: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Flexible(
                                      child: FittedBox(
                                        fit: BoxFit.scaleDown,
                                        child: Text(
                                          _phase == _Phase.uploading
                                              ? l10n.payExtUploading
                                              : l10n.payExtSending,
                                          maxLines: 1,
                                          softWrap: false,
                                        ),
                                      ),
                                    ),
                                  ],
                                )
                              : FittedBox(
                                  fit: BoxFit.scaleDown,
                                  child: Text(
                                    l10n.proofSheetSubmit,
                                    maxLines: 1,
                                    softWrap: false,
                                  ),
                                ),
                        ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RejectedNote extends StatelessWidget {
  const _RejectedNote({required this.reason});

  final String reason;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Container(
      key: const Key('proof-sheet-rejected'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: theme.colorScheme.error.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            l10n.payExtRejectedTitle,
            style: theme.textTheme.titleSmall?.copyWith(
              color: theme.colorScheme.error,
            ),
          ),
          const SizedBox(height: 4),
          Text(reason, style: theme.textTheme.bodyMedium),
        ],
      ),
    );
  }
}

/// The transaction details of a quote the notary asked to be paid directly, shown on the
/// quote screen: Pay via, Bank (bank transfer), Account name, Mobile/Account number with
/// copy, and Amount — web's ExternalPaymentDetailsList — plus the notary's instructions
/// and, by state, the waiting or rejected notice.
class QuoteDirectPaymentDetails extends StatelessWidget {
  const QuoteDirectPaymentDetails({
    super.key,
    required this.payment,
    required this.amountText,
  });

  final ExternalQuotePayment payment;
  final String amountText;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final ExternalPaymentMethod? method = payment.method;
    final String? account = payment.accountNumber;
    final String? reference = payment.referenceNo;
    return Column(
      key: const Key('quote-direct-payment'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Container(
          key: const Key('quote-direct-payment-details'),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          decoration: BoxDecoration(
            border: Border.all(color: AppSemanticColors.borderSubtle),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            children: _separated(<Widget>[
              if (method != null)
                _DetailRow(
                  label: l10n.payExtRowPayVia,
                  value: switch (method) {
                    ExternalPaymentMethod.gcash => l10n.payExtMethodGcash,
                    ExternalPaymentMethod.maya => l10n.payExtMethodMaya,
                    ExternalPaymentMethod.bankTransfer => l10n.payExtMethodBank,
                  },
                ),
              if (payment.isBank && payment.bankName != null)
                _DetailRow(label: l10n.payExtRowBank, value: payment.bankName!),
              if (payment.accountName != null)
                _DetailRow(
                  label: l10n.payExtRowAccountName,
                  value: payment.accountName!,
                ),
              if (account != null)
                _DetailRow(
                  label: payment.isBank
                      ? l10n.payExtRowAccountNumber
                      : l10n.payExtRowMobile,
                  value: account,
                  copyLabel: payment.isBank
                      ? l10n.payExtCopyAccount
                      : l10n.payExtCopyMobile,
                ),
              _DetailRow(
                label: l10n.payExtRowAmount,
                value: amountText,
                emphasis: true,
              ),
            ]),
          ),
        ),
        if (payment.instructions != null) ...<Widget>[
          const SizedBox(height: 12),
          Text(l10n.payExtInstructionsLabel, style: theme.textTheme.titleSmall),
          const SizedBox(height: 2),
          Text(payment.instructions!, style: theme.textTheme.bodyMedium),
        ],
        if (payment.proofStatus == ExternalProofStatus.submitted) ...<Widget>[
          const SizedBox(height: 12),
          _Notice(
            key: const Key('quote-direct-payment-submitted'),
            icon: Icons.schedule,
            color: theme.colorScheme.primary,
            title: l10n.proofSheetWaiting,
            body: reference == null
                ? null
                : l10n.payExtSubmittedBody(reference),
          ),
        ],
        if (payment.proofStatus == ExternalProofStatus.rejected) ...<Widget>[
          const SizedBox(height: 12),
          _Notice(
            key: const Key('quote-direct-payment-rejected'),
            icon: Icons.error_outline,
            color: theme.colorScheme.error,
            title: l10n.payExtRejectedTitle,
            body: payment.rejectionReason ?? l10n.payExtRejectedFallback,
          ),
        ],
      ],
    );
  }
}

/// VD-29: a separator between the pay-via card's rows, at about 40% opacity.
List<Widget> _separated(List<Widget> rows) => <Widget>[
  for (final (int i, Widget row) in rows.indexed) ...<Widget>[
    if (i > 0)
      Divider(
        key: Key('quote-direct-payment-separator-$i'),
        height: 1,
        color: AppSemanticColors.borderSubtle.withValues(alpha: 0.4),
      ),
    row,
  ],
];

class _DetailRow extends StatelessWidget {
  const _DetailRow({
    required this.label,
    required this.value,
    this.copyLabel,
    this.emphasis = false,
  });

  final String label;
  final String value;
  final String? copyLabel;
  final bool emphasis;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  label,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                Text(
                  value,
                  style: emphasis
                      ? theme.textTheme.titleLarge
                      : theme.textTheme.titleMedium,
                ),
              ],
            ),
          ),
          if (copyLabel != null)
            IconButton(
              key: const Key('quote-direct-payment-copy'),
              tooltip: copyLabel,
              icon: const Icon(Icons.content_copy, size: 20),
              onPressed: () async {
                final ScaffoldMessengerState? messenger =
                    ScaffoldMessenger.maybeOf(context);
                final String copied = context.l10n.payExtCopied;
                await Clipboard.setData(ClipboardData(text: value));
                messenger?.showSnackBar(SnackBar(content: Text(copied)));
              },
            ),
        ],
      ),
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice({
    super.key,
    required this.icon,
    required this.color,
    required this.title,
    this.body,
  });

  final IconData icon;
  final Color color;
  final String title;
  final String? body;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      container: true,
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.08),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Icon(icon, color: color),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(color: color),
                  ),
                  if (body != null) ...<Widget>[
                    const SizedBox(height: 4),
                    Text(body!, style: theme.textTheme.bodyMedium),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
