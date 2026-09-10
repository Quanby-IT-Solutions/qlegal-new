import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The statement a signer acknowledges before signing (`WN-219`).
///
/// **The words are the server's, and this screen does not own a single one of them.**
/// `resolveAttestationText` picks them per notarisation type, session mode, signing mode
/// and role, and an ENP may override any of those with a template of their own; it then
/// files whatever it picked. A screen that composed its own sentence — or rendered a
/// client-side copy of the default — would show a signer one statement and record a
/// different one under their name. The original note on `AttestationText` said exactly
/// this: the wording "belongs to whoever is accountable for the act". It was right, and
/// nothing was reading it.
///
/// So the body text here arrives in [attestation] and is displayed verbatim. What this
/// screen owns is the chrome around it: the heading, the capacity, the confirmation
/// control and the reason it is unavailable.
class SigningAttestationSheet extends StatefulWidget {
  const SigningAttestationSheet({
    super.key,
    required this.attestation,
    required this.onConfirm,
    required this.onClose,
    this.isBusy = false,
    this.failure,
  });

  final SignerAttestation attestation;

  /// Records the acknowledgement. Fires only from the explicit confirm action.
  final VoidCallback onConfirm;

  final VoidCallback onClose;

  final bool isBusy;

  /// Approved copy for a refusal, from the shell (FND-6).
  final String? failure;

  @override
  State<SigningAttestationSheet> createState() =>
      _SigningAttestationSheetState();
}

class _SigningAttestationSheetState extends State<SigningAttestationSheet> {
  bool _acknowledged = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final SignerAttestation attestation = widget.attestation;

    return QProtectedSurface(
      // SEC-06 — the statement names the document and the act, and the matrix already
      // covers the notarial session it happens inside.
      surfaceId: 'notarial_session',
      child: ColoredBox(
        color: theme.colorScheme.surface,
        child: SafeArea(
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.md,
                  vertical: AppSpacing.sm,
                ),
                child: Row(
                  children: <Widget>[
                    Expanded(
                      child: Semantics(
                        header: true,
                        child: Text(
                          l10n.vidSignAcknowledgeTitle,
                          style: theme.textTheme.titleMedium,
                        ),
                      ),
                    ),
                    QTapTarget(
                      child: IconButton(
                        onPressed: widget.onClose,
                        icon: const Icon(Icons.close),
                        tooltip: l10n.vidSignAcknowledgeClose,
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(child: _body(theme, l10n, attestation)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _body(ThemeData theme, AppL10n l10n, SignerAttestation attestation) {
    final String text = attestation.text ?? '';

    /// Why Confirm cannot be used, or null when it can.
    ///
    /// **One expression decides both** (`WN-184`, `WN-235`). This was two — a condition
    /// for `onPressed` and a separate ladder for `disabledReason` — and they disagreed on
    /// the one state a signer reaches by succeeding: ticking the box and tapping Confirm
    /// set `isBusy`, which disabled the control while the ladder still returned null,
    /// because `_acknowledged` was true. The SF-08 assertion then fired as a red screen,
    /// mid-act, at the exact moment the acknowledgement was being recorded.
    ///
    /// `vidSignAcknowledging` was written for this branch — "why the acknowledge button is
    /// briefly unavailable" — and was only ever used as the label.
    ///
    /// Ordered as the user should be told: what is happening, then what is missing.
    final String? blocked = widget.isBusy
        ? l10n.vidSignAcknowledging
        : !_acknowledged
        ? l10n.enbNeedsAcknowledgement
        : null;
    if (text.isEmpty) {
      // The notary has configured no statement for this role. The session cannot proceed,
      // and inventing a sentence to unblock it would be the one thing this screen must
      // never do — so it says so and names the person who can fix it. This is what
      // `vidSignAcknowledgeMissing` was written for, three tickets before anything read it.
      return Center(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: Text(
            l10n.vidSignAcknowledgeMissing,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.error,
            ),
          ),
        ),
      );
    }

    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (_roleLabel(l10n, attestation.role)
              case final String label) ...<Widget>[
            Text(label, style: theme.textTheme.labelLarge),
            const SizedBox(height: AppSpacing.sm),
          ],

          // The statement, verbatim and in full. Not truncated behind a "read more":
          // this is the thing the signer is confirming they have read.
          QCard(child: Text(text, style: theme.textTheme.bodyMedium)),
          const SizedBox(height: AppSpacing.md),

          _AcknowledgeControl(
            value: _acknowledged,
            label: l10n.enbAcknowledge,
            onChanged: widget.isBusy
                ? null
                : (bool? next) => setState(() => _acknowledged = next ?? false),
          ),

          if (widget.failure != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Text(
              widget.failure!,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ],

          const SizedBox(height: AppSpacing.lg),
          QButton.primary(
            // **The label holds still and the reason does the talking.** Swapping the
            // label to `vidSignAcknowledging` *and* using it as the reason printed the
            // same sentence twice, one above the other. That string was written as "why
            // the acknowledge button is briefly unavailable" — a reason, not a label.
            label: l10n.vidSignAcknowledgeConfirm,
            onPressed: blocked != null ? null : widget.onConfirm,
            disabledReason: blocked,
            analyticsAction: 'signing_attestation_confirm',
          ),
        ],
      ),
    );
  }

  /// The capacity being acknowledged in, when it is one the signer's app can be in.
  ///
  /// Returns null for `enp` rather than inventing a label: this app is used by clients and
  /// guest signers, so a notary role here would mean something has gone wrong upstream and
  /// a confident label would hide it.
  String? _roleLabel(AppL10n l10n, String? role) => switch (role) {
    'principal' => l10n.enbRolePrincipal,
    'witness' => l10n.enbRoleWitness,
    _ => null,
  };
}

/// A checkbox rather than a switch: a switch reads as a preference that can be left as it
/// was found, and acknowledging a notarial statement is an act. The whole row is the
/// target (SF-10), and the label is the accessible name.
class _AcknowledgeControl extends StatelessWidget {
  const _AcknowledgeControl({
    required this.value,
    required this.label,
    required this.onChanged,
  });

  final bool value;
  final String label;
  final ValueChanged<bool?>? onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final ValueChanged<bool?>? onChanged = this.onChanged;

    return Semantics(
      checked: value,
      label: label,
      excludeSemantics: true,
      child: QTapTarget(
        child: InkWell(
          onTap: onChanged == null ? null : () => onChanged(!value),
          borderRadius: AppRadius.mdAll,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Checkbox(value: value, onChanged: onChanged),
                const SizedBox(width: AppSpacing.sm),
                Expanded(child: Text(label, style: theme.textTheme.bodyMedium)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
