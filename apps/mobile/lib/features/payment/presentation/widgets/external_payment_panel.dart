import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Which request the submit control is waiting on. Two phases because they are two
/// requests (upload, then attach), and the button names the one that is running.
enum ExternalProofPhase { idle, uploading, sending }

/// The client's side of "pay the notary directly" (GCash, Maya, bank transfer).
///
/// **Stateless on purpose.** The route owns the field, the chosen file and the errors, so
/// that the one primary action can sit pinned in the screen's `QFormLayout` (DES-28: one
/// per screen) while the form it submits scrolls above it.
///
/// Four states, from `proofStatus` and `paid`: awaiting proof (form), submitted (a
/// waiting card), rejected (an error card, then the form again) and paid.
class ExternalPaymentPanel extends StatelessWidget {
  const ExternalPaymentPanel({
    super.key,
    required this.payment,
    required this.amountText,
    required this.isPaid,
    required this.referenceController,
    required this.phase,
    required this.onPickFile,
    this.onPickFromLibrary,
    this.chosenFileName,
    this.chosenIsPhoto = false,
    this.referenceError,
    this.fileError,
    this.intro,
  });

  final ExternalQuotePayment payment;

  /// The amount due, already formatted (₱1,120).
  final String amountText;

  /// The server has the payment as settled, whatever the proof status says.
  final bool isPaid;

  final TextEditingController referenceController;
  final ExternalProofPhase phase;
  final ValueChanged<DocumentSource> onPickFile;

  /// Picks a screenshot from the photo library. Null hides the option.
  final VoidCallback? onPickFromLibrary;
  final String? chosenFileName;

  /// The file came from the photo library or the camera, whose names are the picker's
  /// own (`image_picker_<uuid>.png` on iOS, a media number like `35.jpg` on Android) and
  /// mean nothing to the person who chose it.
  final bool chosenIsPhoto;
  final String? referenceError;
  final String? fileError;

  /// The opening line. Null is the quote's own, which ends "so they can confirm your
  /// booking"; a session extension passes its own (FLOW-4 walk, 10/29).
  final String? intro;

  bool get _busy => phase != ExternalProofPhase.idle;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final String? reference = payment.referenceNo;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (isPaid)
          _StatusCard(
            key: const Key('external-payment-paid'),
            icon: QIcons.success,
            title: l10n.payExtPaidTitle,
            body: reference == null
                ? l10n.payExtPaidBodyNoReference
                : l10n.payExtPaidBody(reference),
          )
        else ...<Widget>[
          QWordSafeText(
            intro ?? l10n.payExtIntro,
            style: theme.textTheme.bodyLarge?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          _DetailsCard(payment: payment, amountText: amountText),
          if (payment.instructions != null) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Semantics(
              container: true,
              label: QSemantics.spoken(<String>[
                l10n.payExtInstructionsLabel,
                payment.instructions!,
              ]),
              excludeSemantics: true,
              child: QCard(
                tone: QCardTone.tinted,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      l10n.payExtInstructionsLabel,
                      style: theme.textTheme.titleSmall,
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      payment.instructions!,
                      style: theme.textTheme.bodyMedium,
                    ),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          if (payment.proofStatus == ExternalProofStatus.submitted)
            _StatusCard(
              key: const Key('external-payment-submitted'),
              icon: QIcons.trackStatus,
              title: l10n.payExtSubmittedTitle,
              body: reference == null
                  ? l10n.payExtSubmittedBody('-')
                  : l10n.payExtSubmittedBody(reference),
            ),
          if (payment.proofStatus == ExternalProofStatus.rejected) ...<Widget>[
            _StatusCard(
              key: const Key('external-payment-rejected'),
              icon: QIcons.error,
              title: l10n.payExtRejectedTitle,
              body: payment.rejectionReason ?? l10n.payExtRejectedFallback,
              isError: true,
            ),
            const SizedBox(height: AppSpacing.md),
          ],
          if (payment.canSubmitProof) _form(context, l10n, theme),
        ],
      ],
    );
  }

  Widget _form(BuildContext context, AppL10n l10n, ThemeData theme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        QTextField(
          key: const Key('external-payment-reference'),
          label: l10n.payExtReferenceLabel,
          hintText: l10n.payExtReferenceHint,
          controller: referenceController,
          errorText: referenceError,
          enabled: !_busy,
          disabledReason: _busy ? l10n.payExtSending : null,
          inputFormatters: <TextInputFormatter>[
            LengthLimitingTextInputFormatter(
              ExternalProofRules.maxReferenceLength,
            ),
          ],
          textInputAction: TextInputAction.done,
        ),
        const SizedBox(height: AppSpacing.md),
        Text(l10n.payExtReceiptLabel, style: theme.textTheme.labelMedium),
        const SizedBox(height: AppSpacing.xxs),
        QWordSafeText(
          l10n.payExtReceiptHelper,
          style: theme.textTheme.bodyMedium?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        if (chosenFileName != null) ...<Widget>[
          QWordSafeText(
            chosenIsPhoto || _isPickerTempName(chosenFileName!)
                ? l10n.payExtPhotoChosen
                : l10n.payExtFileChosen(chosenFileName!),
            style: theme.textTheme.titleSmall,
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
        if (onPickFromLibrary != null) ...<Widget>[
          QButton.secondary(
            key: const Key('external-payment-choose-photo'),
            label: l10n.payExtChoosePhoto,
            icon: Icons.photo_library_outlined,
            onPressed: _busy ? null : onPickFromLibrary,
            disabledReason: _busy ? l10n.payExtSending : null,
            analyticsAction: 'external_payment_choose_photo',
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
        QButton.secondary(
          key: const Key('external-payment-choose-file'),
          label: l10n.payExtChooseFile,
          icon: Icons.attach_file,
          onPressed: _busy ? null : () => onPickFile(DocumentSource.deviceFile),
          disabledReason: _busy ? l10n.payExtSending : null,
          analyticsAction: 'external_payment_choose_file',
        ),
        const SizedBox(height: AppSpacing.xs),
        QButton.tertiary(
          key: const Key('external-payment-take-photo'),
          label: l10n.payExtTakePhoto,
          icon: Icons.photo_camera_outlined,
          onPressed: _busy ? null : () => onPickFile(DocumentSource.photos),
          disabledReason: _busy ? l10n.payExtSending : null,
          analyticsAction: 'external_payment_take_photo',
        ),
        if (fileError != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          Semantics(
            liveRegion: true,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                QIcon(
                  QIcons.error,
                  size: AppSizing.iconMd,
                  color: theme.colorScheme.error,
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: QWordSafeText(
                    fileError!,
                    key: const Key('external-payment-file-error'),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.error,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

/// The payment's facts as label and value rows, so a screen reader and a thumb both get one
/// row at a time.
class _DetailsCard extends StatelessWidget {
  const _DetailsCard({required this.payment, required this.amountText});

  final ExternalQuotePayment payment;
  final String amountText;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ExternalPaymentMethod? method = payment.method;
    final String? account = payment.accountNumber;

    return QCard(
      key: const Key('external-payment-details'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (method != null)
            _Row(
              label: l10n.payExtRowPayVia,
              value: switch (method) {
                ExternalPaymentMethod.gcash => l10n.payExtMethodGcash,
                ExternalPaymentMethod.maya => l10n.payExtMethodMaya,
                ExternalPaymentMethod.bankTransfer => l10n.payExtMethodBank,
              },
            ),
          if (payment.isBank && payment.bankName != null)
            _Row(label: l10n.payExtRowBank, value: payment.bankName!),
          if (payment.accountName != null)
            _Row(label: l10n.payExtRowAccountName, value: payment.accountName!),
          if (account != null)
            _Row(
              label: payment.isBank
                  ? l10n.payExtRowAccountNumber
                  : l10n.payExtRowMobile,
              value: account,
              copyLabel: payment.isBank
                  ? l10n.payExtCopyAccount
                  : l10n.payExtCopyMobile,
            ),
          _Row(label: l10n.payExtRowAmount, value: amountText, emphasis: true),
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({
    required this.label,
    required this.value,
    this.copyLabel,
    this.emphasis = false,
  });

  final String label;
  final String value;

  /// Present on the row whose value the client has to type into their bank app.
  final String? copyLabel;
  final bool emphasis;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: <Widget>[
          Expanded(
            child: Semantics(
              container: true,
              label: QSemantics.spoken(<String>[label, value]),
              excludeSemantics: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    label,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  QWordSafeText(
                    value,
                    style: emphasis
                        ? theme.textTheme.titleLarge
                        : theme.textTheme.titleMedium,
                  ),
                ],
              ),
            ),
          ),
          if (copyLabel != null)
            IconButton(
              key: const Key('external-payment-copy'),
              tooltip: copyLabel,
              icon: const Icon(Icons.content_copy),
              constraints: const BoxConstraints(
                minWidth: AppSizing.minTouchTarget,
                minHeight: AppSizing.minTouchTarget,
              ),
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

class _StatusCard extends StatelessWidget {
  const _StatusCard({
    super.key,
    required this.icon,
    required this.title,
    required this.body,
    this.isError = false,
  });

  final String icon;
  final String title;
  final String body;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color? accent = isError ? theme.colorScheme.error : null;

    return Semantics(
      container: true,
      liveRegion: true,
      label: QSemantics.spoken(<String>[title, body]),
      excludeSemantics: true,
      child: QCard(
        tone: isError ? QCardTone.surface : QCardTone.neutral,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            QIcon(icon, size: AppSizing.iconLg, color: accent),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Semantics(
                    header: true,
                    child: QWordSafeText(
                      title,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: accent,
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  QWordSafeText(body, style: theme.textTheme.bodyMedium),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Whether [name] is the temporary name the photo picker gives a copy of a photo
/// (`image_picker_2C78E300-....png`) rather than a name the person chose.
bool _isPickerTempName(String name) =>
    name.startsWith('image_picker') || looksLikeRawId(name);
