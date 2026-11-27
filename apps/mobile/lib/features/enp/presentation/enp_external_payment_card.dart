import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_copy.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

/// Opens a link outside the app. A seam so a test can see what would have been opened.
typedef ProofLinkOpener = Future<bool> Function(Uri uri);

Future<bool> _openExternally(Uri uri) =>
    launchUrl(uri, mode: LaunchMode.externalApplication);

/// The lawyer's side of a quote paid directly: the client's proof, to confirm or reject.
///
/// Mirrors the web's `ExternalPaymentReviewCard`. It reads
/// `GET /appointments/{id}/booking-quote/payment`, whose `externalPayment` summary is
/// null unless the quote was sent for direct payment, so a quote paid through AltPayNet
/// draws nothing. It draws nothing either once the payment is `paid`, or when the status
/// cannot be read: a lawyer with no card still has the rest of the record.
///
/// [appointmentId] is the appointment that carries the payment: the record's own id for a
/// booking, and the review's `quoteAppointmentId` for a document review.
class EnpExternalPaymentCard extends ConsumerStatefulWidget {
  const EnpExternalPaymentCard({
    super.key,
    required this.appointmentId,
    this.onChanged,
    this.openLink = _openExternally,
  });
  final String appointmentId;

  /// Called after a confirm or reject, so the screen showing the record can re-read it:
  /// a confirmed payment books the appointment.
  final VoidCallback? onChanged;
  final ProofLinkOpener openLink;

  @override
  ConsumerState<EnpExternalPaymentCard> createState() => _CardState();
}

class _CardState extends ConsumerState<EnpExternalPaymentCard> {
  Map<String, dynamic>? _status;
  bool _busy = false, _fetching = false;

  EnpAppointmentsClient get _api => ref.read(enpAppointmentsClientProvider);

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(EnpExternalPaymentCard old) {
    super.didUpdateWidget(old);
    if (old.appointmentId != widget.appointmentId) {
      _status = null;
      unawaited(_load());
    }
  }

  Future<void> _load() async {
    if (_fetching) return;
    _fetching = true;
    try {
      final status = await _api.quotePaymentStatus(widget.appointmentId);
      if (mounted) setState(() => _status = status);
    } catch (_) {
      // A status that cannot be read draws no card; the socket or a refresh retries.
    } finally {
      _fetching = false;
    }
  }

  String _failure(Object error) => FailureCopy.of(
    context.l10n,
    failureOf(error) ?? FailureMapper.map(error),
  ).body;

  void _say(String message) {
    if (mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(message)));
    }
  }

  Future<void> _run(
    Future<void> Function() action,
    String Function(AppL10n l10n) done,
  ) async {
    if (_busy) return;
    final l10n = context.l10n;
    setState(() => _busy = true);
    try {
      await action();
      _say(done(l10n));
    } catch (e) {
      // No reply in time is not a failure: the server may have taken the action. The
      // reload below shows what it holds, so say that instead of "try again".
      _say(
        (failureOf(e) ?? FailureMapper.map(e)).kind == FailureKind.timeout
            ? l10n.enpExtPayUnconfirmed
            : _failure(e),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    // The server has moved either way: a confirm booked the appointment, a failure may
    // mean it already had been confirmed or rejected from another device.
    await _load();
    widget.onChanged?.call();
  }

  Future<void> _confirm() => _run(
    () => _api.confirmExternalPayment(widget.appointmentId),
    (l10n) => l10n.enpExtPayConfirmed,
  );

  Future<void> _reject() async {
    final reason = await showDialog<String>(
      context: context,
      builder: (_) => const ExternalPaymentRejectDialog(),
    );
    if (reason == null || !mounted) return;
    await _run(
      () => _api.rejectExternalPayment(widget.appointmentId, reason),
      (l10n) => l10n.enpExtPayRejected,
    );
  }

  /// Opens the receipt: an image in the app, anything else (a PDF) in the device's own
  /// viewer. The link is signed and short-lived, so it is fetched when tapped.
  Future<void> _viewProof() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final proof = await _api.externalPaymentProof(widget.appointmentId);
      final url = Uri.tryParse('${proof['url'] ?? ''}');
      if (url == null || !url.hasScheme) {
        throw const FormatException('Missing proof link');
      }
      if (!mounted) return;
      if ('${proof['mimeType'] ?? ''}'.startsWith('image/')) {
        await Navigator.of(context).push<void>(
          QPage.imperative<void>(builder: (_) => _ProofImageScreen(url: url)),
        );
      } else if (!await widget.openLink(url)) {
        throw const FormatException('Could not open proof link');
      }
    } catch (e) {
      _say(_failure(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    // A proof arriving, or a decision made on another device, changes the card.
    ref.listen(enpAppointmentEventsProvider, (_, next) {
      if (next is AsyncData<int>) unawaited(_load());
    });
    final status = _status;
    final summary = status?['externalPayment'];
    if (status == null || summary is! Map || status['paid'] == true) {
      return const SizedBox.shrink();
    }
    final l10n = context.l10n;
    final proofStatus = summary['proofStatus'];
    final submitted = proofStatus == 'submitted';
    final submittedAt = DateTime.tryParse('${summary['proofSubmittedAt']}');
    final reference = summary['referenceNo'];
    final theme = Theme.of(context);
    const touch = ButtonStyle(
      minimumSize: WidgetStatePropertyAll(Size(48, 48)),
      tapTargetSize: MaterialTapTargetSize.padded,
    );
    return Card(
      key: const Key('enp-external-payment-card'),
      margin: const EdgeInsets.symmetric(vertical: AppSpacing.md),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AppSpacing.sm,
          children: [
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.xs,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Semantics(
                  header: true,
                  child: QWordSafeText(
                    l10n.enpExtPayCardTitle,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                // Not a `Chip`: its label is measured before layout, which a word-safe
                // label cannot answer.
                DecoratedBox(
                  key: const Key('enp-external-payment-badge'),
                  decoration: BoxDecoration(
                    color: submitted
                        ? theme.colorScheme.primaryContainer
                        : theme.colorScheme.surfaceContainerHighest,
                    borderRadius: BorderRadius.circular(AppSpacing.md),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpacing.sm,
                      vertical: AppSpacing.xs,
                    ),
                    child: QWordSafeText(
                      submitted
                          ? l10n.enpExtPayBadgeSubmitted
                          : proofStatus == 'rejected'
                          ? l10n.enpExtPayBadgeRejected
                          : l10n.enpExtPayBadgeWaiting,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: submitted
                            ? theme.colorScheme.onPrimaryContainer
                            : theme.colorScheme.onSurface,
                      ),
                    ),
                  ),
                ),
              ],
            ),
            if (submitted) ...[
              if (reference is String && reference.isNotEmpty)
                _line(context, l10n.enpExtPayReferenceNo, reference),
              if (submittedAt != null)
                _line(
                  context,
                  l10n.enpExtPaySubmittedAt,
                  DateFormat(
                    'MMM d, yyyy · h:mm a',
                  ).format(submittedAt.toLocal()),
                ),
              QWordSafeText(l10n.enpExtPayCheckAmount),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  OutlinedButton(
                    key: const Key('enp-external-payment-view'),
                    style: touch,
                    onPressed: _busy ? null : _viewProof,
                    child: Text(l10n.enpExtPayViewProof),
                  ),
                  FilledButton(
                    key: const Key('enp-external-payment-confirm'),
                    style: touch,
                    onPressed: _busy ? null : _confirm,
                    child: Text(l10n.enpExtPayConfirmPayment),
                  ),
                  OutlinedButton(
                    key: const Key('enp-external-payment-reject'),
                    style: touch,
                    onPressed: _busy ? null : _reject,
                    child: Text(l10n.enpExtPayReject),
                  ),
                ],
              ),
            ] else
              QWordSafeText(
                proofStatus == 'rejected'
                    ? l10n.enpExtPayWaitingRejected
                    : l10n.enpExtPayWaitingNone,
              ),
            if (_busy) const LinearProgressIndicator(),
          ],
        ),
      ),
    );
  }

  /// A label above its value, so neither can be squeezed by the other at large text.
  Widget _line(BuildContext context, String label, String value) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(label, style: Theme.of(context).textTheme.bodySmall),
      Text(value),
    ],
  );
}

/// Asks the lawyer why the proof is being rejected (1 to 500 characters, as the server
/// requires) and pops the trimmed reason, or null on cancel.
class ExternalPaymentRejectDialog extends StatefulWidget {
  const ExternalPaymentRejectDialog({super.key});
  @override
  State<ExternalPaymentRejectDialog> createState() =>
      ExternalPaymentRejectDialogState();
}

class ExternalPaymentRejectDialogState
    extends State<ExternalPaymentRejectDialog> {
  final _reason = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  void _submit() {
    final text = _reason.text.trim();
    final l10n = context.l10n;
    if (text.isEmpty) {
      setState(() => _error = l10n.enpExtPayReasonRequired);
    } else if (text.length > 500) {
      setState(() => _error = l10n.enpExtPayReasonTooLong);
    } else {
      Navigator.pop(context, text);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return AlertDialog(
      title: Text(l10n.enpExtPayRejectTitle),
      // A fixed width: the dialog measures its content before layout, which the
      // word-safe text inside cannot answer.
      content: SizedBox(
        width: AppSizing.dialogContentWidth,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: AppSpacing.md,
            children: [
              QWordSafeText(l10n.enpExtPayRejectBody),
              TextFormField(
                key: const Key('enp-external-payment-reason'),
                controller: _reason,
                minLines: 2,
                maxLines: 4,
                onChanged: (_) {
                  if (_error != null) setState(() => _error = null);
                },
                decoration: InputDecoration(
                  labelText: l10n.enpExtPayReasonLabel,
                  errorText: _error,
                  errorMaxLines: 3,
                ),
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          style: const ButtonStyle(
            minimumSize: WidgetStatePropertyAll(Size(48, 48)),
          ),
          onPressed: () => Navigator.pop(context),
          child: Text(l10n.enpExtPayCancel),
        ),
        FilledButton(
          key: const Key('enp-external-payment-reject-send'),
          style: const ButtonStyle(
            minimumSize: WidgetStatePropertyAll(Size(48, 48)),
          ),
          onPressed: _submit,
          child: Text(l10n.enpExtPayRejectConfirm),
        ),
      ],
    );
  }
}

/// The client's receipt when it is an image: zoomable, with a words fallback if the
/// signed link has already expired or cannot be reached.
class _ProofImageScreen extends StatelessWidget {
  const _ProofImageScreen({required this.url});
  final Uri url;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Scaffold(
      appBar: AppBar(title: Text(l10n.enpExtPayProofTitle)),
      body: Center(
        child: InteractiveViewer(
          child: Image.network(
            url.toString(),
            semanticLabel: l10n.enpExtPayProofImageLabel,
            errorBuilder: (_, _, _) => Padding(
              padding: const EdgeInsets.all(AppSpacing.lg),
              child: Text(l10n.enpExtPayProofUnavailable),
            ),
          ),
        ),
      ),
    );
  }
}
