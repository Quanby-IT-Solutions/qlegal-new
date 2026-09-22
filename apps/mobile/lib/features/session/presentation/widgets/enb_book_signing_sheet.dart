import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Signing the Electronic Notarial Book entry, over the session (`WN-218`).
///
/// **The second half of the act, and the half the app did not have.** Rule §4 has the
/// parties sign the book entry as well as the document, and the server enforces it: the
/// notary's own "end session" control stays disabled until every assigned principal has
/// done both. A signer on a phone could finish the document, watch nothing else happen,
/// and leave an appointment that could not be closed.
///
/// Two shapes, and the server decides which:
///
///   * **Live IEN/REN** — the party already signed on the signing provider, and the server
///     reuses that mark. There is no pad: acknowledging is the whole act. Drawing a second,
///     different signature would put two marks behind one entry.
///   * **Pre-signed** — the parties never touched the provider, so the pad *is* the
///     signature and the server refuses the entry without one.
class EnbBookSigningSheet extends StatefulWidget {
  const EnbBookSigningSheet({
    super.key,
    required this.status,
    required this.onSign,
    required this.onClose,
    this.isBusy = false,
    this.failure,
  });

  /// What the book phase owes this signer, from the server.
  final EnbSigningStatus status;

  /// Submits the entry. The image is null when the server takes the signature from the
  /// signing provider — see [EnbSigningStatus.usesProviderSignature].
  final void Function(String requestId, QSignature? signature) onSign;

  final VoidCallback onClose;

  final bool isBusy;

  /// Approved copy for a refusal, from the shell (FND-6). Null when nothing has failed.
  final String? failure;

  @override
  State<EnbBookSigningSheet> createState() => _EnbBookSigningSheetState();
}

class _EnbBookSigningSheetState extends State<EnbBookSigningSheet> {
  final QSignatureController _controller = QSignatureController();

  /// The mark the user confirmed with the pad's own confirm action.
  ///
  /// Held rather than read at submission time so that FND-1's "confirming before
  /// submission" still means something: the signature that gets filed is the one the user
  /// looked at and accepted, not whatever happened to be on the canvas.
  QSignature? _captured;

  bool _acknowledged = false;

  @override
  void initState() {
    super.initState();
    // Drawing again after confirming withdraws the confirmation. Without this the user
    // could accept a mark, keep drawing, and file the earlier one.
    _controller.addListener(_onStrokesChanged);
  }

  void _onStrokesChanged() {
    if (_captured == null) return;
    setState(() => _captured = null);
  }

  @override
  void dispose() {
    _controller.removeListener(_onStrokesChanged);
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final EnbSignatureRequest? entry = widget.status.myPending.firstOrNull;

    return QProtectedSurface(
      // SEC-06 — a notarial book entry under signature is document content, and the
      // matrix already covers the session it happens inside.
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
                          l10n.enbTitle,
                          style: theme.textTheme.titleMedium,
                        ),
                      ),
                    ),
                    QTapTarget(
                      child: IconButton(
                        onPressed: widget.onClose,
                        icon: const Icon(Icons.close),
                        tooltip: l10n.enbClose,
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: entry == null
                    ? _message(theme, l10n.enbNothingPending)
                    : _entry(theme, l10n, entry),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _entry(ThemeData theme, AppL10n l10n, EnbSignatureRequest entry) {
    final bool needsDrawing = widget.status.usesProviderSignature == false;

    /// Why Submit cannot be used, or null when it can.
    ///
    /// **One expression decides both** (`WN-184`, `WN-235`). This was a `ready` flag for
    /// `onPressed` and a separate ladder for `disabledReason`, and they disagreed on the
    /// state a signer reaches by doing everything right: acknowledged, signature drawn,
    /// Submit tapped — `isBusy` disabled the control while the ladder returned null,
    /// because both of the reasons it knows about had been satisfied. The SF-08 assertion
    /// fired as a red screen mid-act, which is the same fault the attestation sheet had
    /// one step earlier in this flow.
    ///
    /// Ordered as the user should be told: what is happening, then what is missing.
    final String? blocked = widget.isBusy
        ? l10n.enbSubmitting
        : !_acknowledged
        ? l10n.enbNeedsAcknowledgement
        : needsDrawing && _captured == null
        ? l10n.enbNeedsSignature
        : null;

    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            entry.isWitness ? l10n.enbRoleWitness : l10n.enbRolePrincipal,
            style: theme.textTheme.labelLarge,
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            l10n.enbEntryOf(entry.entryNumber, entry.documentTitle),
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.md),

          // The statement itself. Shown in full rather than summarised: it is what the
          // signer is about to file in their own name.
          QCard(
            child: Text(
              EnbAcknowledgment.text,
              style: theme.textTheme.bodyMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.md),

          // Signing one entry signs every entry this user owes — the server loops over
          // their whole pending set. A signer with three documents deserves to be told
          // that once rather than asked three times.
          if (widget.status.coversMultipleEntries) ...<Widget>[
            Text(
              l10n.enbCoversAll(widget.status.myPending.length),
              style: theme.textTheme.bodySmall,
            ),
            const SizedBox(height: AppSpacing.md),
          ],

          _AcknowledgeControl(
            value: _acknowledged,
            label: l10n.enbAcknowledge,
            onChanged: widget.isBusy
                ? null
                : (bool? next) => setState(() => _acknowledged = next ?? false),
          ),
          const SizedBox(height: AppSpacing.md),

          if (needsDrawing)
            QSignaturePad(
              controller: _controller,
              instruction: l10n.vidSignInstruction,
              clearLabel: l10n.vidSignClear,
              confirmLabel: l10n.vidSignConfirm,
              emptyConfirmReason: l10n.vidSignEmptyReason,
              semanticLabel: l10n.vidSignSemantics,
              // SF-14/SF-35 — offered from the start, not after a failure. The notary is
              // on the call; a signer who cannot draw asks them.
              tapAlternative: QTapEquivalent(
                label: l10n.vidSignTapAlternative,
                onTap: widget.onClose,
              ),
              onConfirmed: (QSignature signature) =>
                  setState(() => _captured = signature),
            )
          else
            // No pad, and the reason said out loud. A screen that simply omitted it would
            // read as a missing step to someone who signed on the previous screen.
            Text(
              l10n.enbUsesDocumentSignature,
              style: theme.textTheme.bodyMedium,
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
            // As in the attestation sheet: `enbSubmitting` is the reason, not a second
            // label, or the same sentence renders twice.
            label: l10n.enbSubmit,
            // SF-08 — a disabled control says why, and names the *next* thing to do
            // rather than restating that it is disabled.
            onPressed: blocked != null
                ? null
                : () => widget.onSign(entry.id, _captured),
            disabledReason: blocked,
            analyticsAction: 'enb_book_sign',
          ),
          const SizedBox(height: AppSpacing.sm),
          // AC3's deferral, named at last (`QA-SESS-3` F2).
          //
          // **The behaviour already existed; nothing said so.** Closing this sheet defers
          // the entry — it stays in `myPending` and the notary can raise it again — and the
          // criterion asks for a "sign later" that defers. The control it asks for does
          // exist, on `ReviewAndSignScreen`, which nothing in the app constructs: a
          // `git grep` for it returns the class declaration and two lines of test. So the
          // only way to defer was to dismiss a sheet and hope, which is not an offer.
          //
          // Deliberately the same action as the close button rather than a new one. A
          // second way to defer would be a second thing that can drift from the first;
          // this is the existing behaviour given a name and a sentence.
          QButton.secondary(
            label: l10n.vidSignLater,
            // Withheld only while the signature is being recorded — leaving mid-write is
            // the one moment deferring is not free. SF-08: the reason is the same sentence
            // the submit control gives, because it is the same wait.
            onPressed: widget.isBusy ? null : widget.onClose,
            disabledReason: widget.isBusy ? l10n.enbSubmitting : null,
            analyticsAction: 'enb_sign_later',
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            l10n.enbSignLaterNotice,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }

  Widget _message(ThemeData theme, String text) => Center(
    child: Padding(
      padding: AppLayout.pagePadding,
      child: Text(
        text,
        textAlign: TextAlign.center,
        style: theme.textTheme.bodyMedium,
      ),
    ),
  );
}

/// A checkbox rather than a switch: a switch reads as a preference that can be left as it
/// was found, and acknowledging a notarial statement is an act. The whole row is the
/// target (SF-10), and the label is the accessible name so a screen reader announces what
/// is being agreed to rather than "checkbox, checked".
///
/// The same control as onboarding's consent row, and deliberately the same shape.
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
