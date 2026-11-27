import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/cancel_reason.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// What the client chose, when they went through with it.
class AppointmentCancellation {
  const AppointmentCancellation({required this.reason, required this.code});

  /// The free-text `reason` the contract requires.
  final String reason;

  /// The preset `reasonCode` for analytics.
  final String code;
}

/// Cancelling a **booked** appointment, consequence first (NPR-2, SF-24).
///
/// **Not the quote-decline flow, and deliberately a different shape.** Declining a quote
/// costs nothing because nothing has been agreed, so that flow states its consequence in a
/// sentence. By the time an appointment is booked the client may have paid, a cancellation
/// fee may be due on their next quote, and any money already taken becomes wallet credit
/// rather than a refund. None of that can be stated from the client:
/// `GET /appointments/{id}/cancel-preview` is the only authority, so this sheet **fetches
/// the preview before it offers the action** and refuses to proceed if it cannot be read.
///
/// The preview and the mutation both existed on `RequestClient` and neither was reachable
/// from any client surface — the gap NPR-2 records.
///
/// **A consultation is cancelled under the same rules, read from the server, not assumed**
/// (CON-16). The reasons are one client list chosen by who cancels
/// (`packages/contracts/src/modules/v1/appointments/appointment-cancel-reasons.ts`). The fee
/// is `WalletService.getClientCancelPreview` (`apps/backend/src/modules/v1/wallet/
/// wallet.service.ts`): first cancellation free, then `CLIENT_CANCELLATION_FEE_PHP` deferred
/// to the next quote, decided by the client's cancellation count alone. No line on the
/// client preview or cancel path reads `appointmentPurpose`. So the sheet differs only in
/// words ([isConsultation]), and the consequence it states is still the server's preview.
class AppointmentCancelSheet extends StatefulWidget {
  const AppointmentCancelSheet({
    super.key,
    required this.appointmentId,
    required this.loadPreview,
    this.isConsultation = false,
  });

  final String appointmentId;

  /// Words the reasons for a consultation (the other party is a lawyer, not a notary).
  final bool isConsultation;

  /// Reads `GET /appointments/{id}/cancel-preview`.
  final Future<CancelPreview> Function(String appointmentId) loadPreview;

  /// Opens the sheet and answers with what the client chose, or null if they kept it.
  static Future<AppointmentCancellation?> show(
    BuildContext context, {
    required String appointmentId,
    required Future<CancelPreview> Function(String appointmentId) loadPreview,
    bool isConsultation = false,
  }) => showModalBottomSheet<AppointmentCancellation>(
    context: context,
    isScrollControlled: true,
    // Dismissible: backing out is the same answer as "Keep it" (SF-26).
    builder: (BuildContext sheetContext) => AppointmentCancelSheet(
      appointmentId: appointmentId,
      loadPreview: loadPreview,
      isConsultation: isConsultation,
    ),
  );

  @override
  State<AppointmentCancelSheet> createState() => _AppointmentCancelSheetState();
}

class _AppointmentCancelSheetState extends State<AppointmentCancelSheet> {
  late Future<CancelPreview> _preview = widget.loadPreview(
    widget.appointmentId,
  );

  /// Null until the client picks one. Confirm stays blocked until they do — the contract
  /// requires a reason, and defaulting one would put words in their mouth.
  ClientCancelReason? _reason;

  void _retry() =>
      setState(() => _preview = widget.loadPreview(widget.appointmentId));

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: QReadableWidth(
          child: FutureBuilder<CancelPreview>(
            future: _preview,
            builder: (BuildContext context, AsyncSnapshot<CancelPreview> snap) {
              if (snap.connectionState != ConnectionState.done) {
                return QLoadingView.standard(context);
              }
              if (!snap.hasData) {
                // **The action is not offered at all** (SF-24). Letting someone cancel a
                // booked appointment without seeing what it costs is the exact failure the
                // preview exists to prevent, so a failed read blocks rather than degrades.
                return Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      l10n.apptCancelPreviewFailed,
                      style: theme.textTheme.bodyLarge,
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QButton.secondary(
                      label: l10n.commonRefresh,
                      onPressed: _retry,
                      analyticsAction: 'appointment_cancel_preview_retry',
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    QButton.tertiary(
                      label: l10n.apptCancelKeep,
                      onPressed: () => Navigator.of(context).pop(),
                      analyticsAction: 'appointment_cancel_kept',
                    ),
                  ],
                );
              }

              final CancelPreview preview = snap.data!;
              return SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.apptCancelTitle,
                        style: theme.textTheme.headlineSmall,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),

                    // **Every figure is the server's** (NPR-2). The client states no fee,
                    // no credit and no refund it was not told about.
                    QCard(
                      tone: QCardTone.tinted,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          if (preview.isFree)
                            Text(
                              l10n.apptCancelFree,
                              style: theme.textTheme.bodyMedium,
                            )
                          else
                            Text(
                              l10n.apptCancelFeeDeferred(
                                PhFormats.currency(
                                  preview.deferFeeToNextQuotePhp > 0
                                      ? preview.deferFeeToNextQuotePhp
                                      : preview.cancellationFeePhp,
                                ),
                              ),
                              style: theme.textTheme.bodyMedium,
                            ),
                          if (preview.creditToTokenPhp > 0) ...<Widget>[
                            const SizedBox(height: AppSpacing.xs),
                            Text(
                              l10n.apptCancelCredit(
                                PhFormats.currency(preview.creditToTokenPhp),
                              ),
                              style: theme.textTheme.bodyMedium,
                            ),
                          ],
                        ],
                      ),
                    ),

                    const SizedBox(height: AppSpacing.md),
                    Text(
                      l10n.apptCancelReasonPrompt,
                      style: theme.textTheme.titleMedium,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    for (final ClientCancelReason reason
                        in ClientCancelReason.values)
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                        child: QOptionTile(
                          title: reason.labelOf(
                            l10n,
                            isConsultation: widget.isConsultation,
                          ),
                          semanticLabel: reason.labelOf(
                            l10n,
                            isConsultation: widget.isConsultation,
                          ),
                          trailing: _reason == reason
                              ? const Icon(Icons.check)
                              : null,
                          onTap: () => setState(() => _reason = reason),
                        ),
                      ),

                    const SizedBox(height: AppSpacing.md),
                    // SF-24 — the safe option first, and the destructive one named for
                    // what it does.
                    QButton.tertiary(
                      label: l10n.apptCancelKeep,
                      onPressed: () => Navigator.of(context).pop(),
                      analyticsAction: 'appointment_cancel_kept',
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    QButton.primary(
                      label: l10n.apptCancelConfirm,
                      onPressed: _reason == null
                          ? null
                          : () => Navigator.of(context).pop(
                              AppointmentCancellation(
                                reason: _reason!.reasonTextOf(
                                  l10n,
                                  isConsultation: widget.isConsultation,
                                ),
                                code: _reason!.code,
                              ),
                            ),
                      // SF-08 — a disabled control says why.
                      disabledReason: _reason == null
                          ? l10n.apptCancelReasonPrompt
                          : null,
                      analyticsAction: 'appointment_cancelled',
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}
