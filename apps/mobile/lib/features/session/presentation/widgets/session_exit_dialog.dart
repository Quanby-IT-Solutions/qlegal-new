import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// ENP exit choices. Leaving is local; ending requires a second confirmation
/// and a successful server transition before disconnecting the caller.
class SessionExitDialog extends StatefulWidget {
  const SessionExitDialog({
    super.key,
    required this.onEndSession,
    this.isConsultation = false,
  });
  final Future<void> Function() onEndSession;

  /// A consultation has no notarization or signing to finish (CON-9).
  final bool isConsultation;

  @override
  State<SessionExitDialog> createState() => _SessionExitDialogState();
}

class _SessionExitDialogState extends State<SessionExitDialog> {
  bool _busy = false;
  String? _error;

  Future<void> _end() async {
    if (_busy) return;
    final l10n = context.l10n;
    final confirmed = await QConfirmationDialog.show(
      context,
      title: l10n.vidEndSessionTitle,
      consequence: widget.isConsultation
          ? l10n.vidEndSessionWarningConsultation
          : l10n.vidEndSessionWarning,
      confirmLabel: l10n.vidEndSession,
      cancelLabel: l10n.vidLeaveStay,
    );
    if (!confirmed || !mounted) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.onEndSession();
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      if (!mounted) return;
      // Only surface business-rule refusals, never raw transport/server errors.
      String? reason;
      if (error is DioException) {
        final status = error.response?.statusCode;
        final body = error.response?.data;
        if (status == 400 || status == 409 || status == 422) {
          final nested = body is Map ? body['error'] : null;
          final message = nested is Map
              ? nested['message']
              : body is Map
              ? body['message']
              : null;
          if (message is String &&
              message.trim().isNotEmpty &&
              message.length <= 500) {
            reason = message.trim();
          }
        }
      }
      setState(() {
        _busy = false;
        _error =
            reason ??
            (widget.isConsultation
                ? l10n.vidEndSessionFailedConsultation
                : l10n.vidEndSessionFailed);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return PopScope(
      canPop: !_busy,
      child: QReadableWidth(
        child: AlertDialog(
          scrollable: true,
          title: Text(l10n.vidEnpExitTitle),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                widget.isConsultation
                    ? l10n.vidEnpExitBodyConsultation
                    : l10n.vidEnpExitBody,
              ),
              if (_error != null) ...[
                const SizedBox(height: AppSpacing.md),
                Semantics(
                  liveRegion: true,
                  child: Text(
                    _error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ),
              ],
              const SizedBox(height: AppSpacing.xl),
              QButton.secondary(
                label: l10n.vidLeaveStay,
                onPressed: _busy
                    ? null
                    : () => Navigator.of(context).pop(false),
                disabledReason: _busy ? l10n.vidEndSessionBusy : null,
              ),
              const SizedBox(height: AppSpacing.md),
              QButton.secondary(
                label: l10n.vidLeaveConfirm,
                onPressed: _busy ? null : () => Navigator.of(context).pop(true),
                disabledReason: _busy ? l10n.vidEndSessionBusy : null,
              ),
              const SizedBox(height: AppSpacing.md),
              QButton.destructive(
                label: l10n.vidEndSession,
                onPressed: _end,
                isLoading: _busy,
                loadingLabel: l10n.vidEndSessionBusy,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
