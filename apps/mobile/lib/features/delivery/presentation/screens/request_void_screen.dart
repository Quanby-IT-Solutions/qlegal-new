import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Asking the notary to void a notarial book entry (`WN-246`).
///
/// **A request, not a deletion, and the screen says so before the reason is written.** A
/// client who expects the document to disappear will write a different reason from one who
/// understands that the entry is marked void and the sealed instrument stays exactly where
/// it is. The server records the client's words and the ENP decides; nothing here removes
/// anything.
///
/// The reason is bounded at 1..2000 characters by `RequestVoidDocumentSchema`, and refused
/// here rather than there — a 400 naming `reason` is not something a person who has just
/// written two paragraphs can act on.
class RequestVoidScreen extends StatefulWidget {
  const RequestVoidScreen({
    super.key,
    required this.documentTitle,
    required this.onSubmit,
    required this.onBack,
    this.isSubmitting = false,
    this.failure,
  });

  final String documentTitle;

  /// Called with a reason the contract will accept. The parent owns the round trip.
  final ValueChanged<String> onSubmit;

  final VoidCallback onBack;

  final bool isSubmitting;

  /// Approved copy for a refusal, from the shell (FND-6).
  final String? failure;

  @override
  State<RequestVoidScreen> createState() => _RequestVoidScreenState();
}

class _RequestVoidScreenState extends State<RequestVoidScreen> {
  final TextEditingController _reason = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  void _submit() {
    if (!VoidRequest.isAcceptableReason(_reason.text)) {
      setState(() => _error = context.l10n.voidReasonMissing);
      return;
    }
    setState(() => _error = null);
    widget.onSubmit(_reason.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool disabled = widget.isSubmitting;

    return Material(
      type: MaterialType.transparency,
      child: SafeArea(
        child: SingleChildScrollView(
          padding: AppLayout.pagePadding,
          child: QReadableWidth(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                QBackControl(label: l10n.commonBack, onPressed: widget.onBack),
                const SizedBox(height: AppSpacing.xs),
                Semantics(
                  header: true,
                  child: Text(
                    l10n.voidRequestTitle,
                    style: theme.textTheme.headlineMedium,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(l10n.voidRequestBody, style: theme.textTheme.bodyMedium),
                const SizedBox(height: AppSpacing.md),
                QCard(
                  tone: QCardTone.tinted,
                  child: Text(
                    l10n.ctcFormDocument(widget.documentTitle),
                    style: theme.textTheme.bodyMedium,
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                QTextField(
                  label: l10n.voidReasonLabel,
                  helperText: l10n.voidReasonHelper,
                  controller: _reason,
                  enabled: !disabled,
                  disabledReason: disabled ? l10n.voidSubmitting : null,
                  errorText: _error,
                  maxLines: 4,
                  onChanged: (String _) {
                    if (_error != null) setState(() => _error = null);
                  },
                ),
                if (widget.failure case final String message?) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      message,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.error,
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: AppSizing.destructiveNeighbourSpacing),
                QButton.destructive(
                  // SF-24 — the control names the verb and its object, never "OK".
                  label: l10n.voidSubmitAction,
                  onPressed: disabled ? null : _submit,
                  disabledReason: disabled ? l10n.voidSubmitting : null,
                  isLoading: disabled,
                  loadingLabel: l10n.voidSubmitting,
                  analyticsAction: 'void_submit_request',
                ),
                const SizedBox(height: AppSpacing.xl),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
