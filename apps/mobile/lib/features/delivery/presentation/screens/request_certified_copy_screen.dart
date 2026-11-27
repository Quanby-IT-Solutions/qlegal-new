import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The ENB compliance form a certified-copy request must carry (`WN-246`).
///
/// **A form, not a button.** Rule 24-10-14-SC governs who may be given a copy of a
/// notarial record and on what showing, and `CtcComplianceFormSchema` is that showing:
/// how the requester's identity was checked, the date of the act, the principals, the
/// lawful purpose, the entry, and — where the requester is law enforcement — the court
/// order. Web has asked all of it since the CTC work landed. A phone that submitted a bare
/// request would be asking a notary to breach the rule on the client's behalf.
///
/// Every answer here is the requester's own. The screen prefills only what the server
/// already told us about *this* document — its type, its registry entry — and the account
/// name; it invents nothing, and it locks the entry field where the server named one, so a
/// client cannot ask about an entry other than the one they opened.
class RequestCertifiedCopyScreen extends StatefulWidget {
  const RequestCertifiedCopyScreen({
    super.key,
    required this.record,
    required this.requesterName,
    required this.onSubmit,
    required this.onBack,
    required this.onGetHelp,
    this.isSubmitting = false,
    this.failure,
  });

  /// The document being asked about, as the server reports it.
  final SignedDocumentRecord record;

  /// The signed-in account's name.
  ///
  /// Context and a prefill, **not a field**: `CtcComplianceFormSchema` has no requester
  /// name — the server takes it from the session — so an editable box here would be one
  /// whose value is discarded on submission.
  final String requesterName;

  /// Called with a complete, validated request. The parent owns the round trip, and
  /// reports it back through [isSubmitting] and [failure].
  final void Function({
    required String requesterAddress,
    required CtcComplianceForm compliance,
    required QSignature signature,
  })
  onSubmit;

  final VoidCallback onBack;

  /// SUP-1. Reached from the signature pad's SF-14 alternative — the person who cannot
  /// draw needs somewhere to go, and there is no notary on the call here.
  final VoidCallback onGetHelp;

  final bool isSubmitting;

  /// Approved copy for a refusal, from the shell (FND-6).
  final String? failure;

  @override
  State<RequestCertifiedCopyScreen> createState() =>
      _RequestCertifiedCopyScreenState();
}

class _RequestCertifiedCopyScreenState
    extends State<RequestCertifiedCopyScreen> {
  final QSignatureController _signature = QSignatureController();

  late final TextEditingController _address = TextEditingController();
  late final TextEditingController _identityCheck = TextEditingController();
  // Prefilled from the server's record of the act (MQA-6), in the `YYYY-MM-DD` shape
  // web's date input stores, and still editable: the client may know it differently.
  late final TextEditingController _actDate = TextEditingController(
    text: switch (widget.record.completedAt?.toLocal()) {
      final DateTime at =>
        '${at.year.toString().padLeft(4, '0')}-'
            '${at.month.toString().padLeft(2, '0')}-'
            '${at.day.toString().padLeft(2, '0')}',
      null => '',
    },
  );
  late final TextEditingController _documentType = TextEditingController(
    text: _prefilledDocumentType,
  );
  late final TextEditingController _principals = TextEditingController(
    text: widget.requesterName.trim(),
  );
  late final TextEditingController _witnesses = TextEditingController();
  late final TextEditingController _purpose = TextEditingController();
  late final TextEditingController _entry = TextEditingController(
    text: widget.record.registryEntryHint?.trim() ?? '',
  );
  late final TextEditingController _courtOrderNotes = TextEditingController();

  CtcPaymentMethod _paymentMethod = CtcPaymentMethod.cash;
  bool _courtOrderAttached = false;

  /// The mark the user confirmed with the pad's own confirm action.
  ///
  /// Held rather than read at submission time, so what is filed is the signature the user
  /// looked at and accepted rather than whatever was last on the canvas.
  QSignature? _captured;

  String? _error;

  /// Whether Send has been refused once. From then on the message is worked out again on
  /// every edit (MQA-6): it used to stay up, unchanged, after the blank was filled.
  bool _refused = false;

  /// `Deed of Sale — Mabini lot`, the way web composes it: the server's document type
  /// qualified by the title, or the title alone where there is no type.
  String get _prefilledDocumentType {
    final String type = widget.record.documentType?.trim() ?? '';
    final String title = widget.record.documentTitle.trim();
    if (type.isEmpty) return title;
    if (title.isEmpty) return type;
    return '$type — $title';
  }

  /// Whether the server named the entry, and so whether the client may name a different
  /// one.
  bool get _entryLocked =>
      (widget.record.registryEntryHint ?? '').trim().isNotEmpty;

  @override
  void initState() {
    super.initState();
    // Drawing again after confirming withdraws the confirmation — otherwise a user could
    // accept a mark, keep drawing, and file the earlier one.
    _signature.addListener(_onStrokesChanged);
    for (final TextEditingController controller in _answers) {
      controller.addListener(_recheck);
    }
  }

  List<TextEditingController> get _answers => <TextEditingController>[
    _address,
    _identityCheck,
    _actDate,
    _documentType,
    _principals,
    _witnesses,
    _purpose,
    _entry,
    _courtOrderNotes,
  ];

  void _onStrokesChanged() {
    if (_captured == null) return;
    setState(() => _captured = null);
    _recheck();
  }

  void _recheck() {
    if (!_refused) return;
    final String? next = _problem(context.l10n);
    if (next != _error) setState(() => _error = next);
  }

  @override
  void dispose() {
    _signature.removeListener(_onStrokesChanged);
    _signature.dispose();
    for (final TextEditingController controller in _answers) {
      controller.removeListener(_recheck);
      controller.dispose();
    }
    super.dispose();
  }

  /// Builds the payload the contract accepts, or explains what is missing.
  ///
  /// **Refused here, in the form's own words.** A server validation error naming
  /// `lawEnforcementNotes` is not something a person reading a form can act on, and the
  /// round trip spends their data to tell them so.
  void _submit() {
    final String? problem = _problem(context.l10n);
    final QSignature? signature = _captured;
    if (problem != null || signature == null) {
      setState(() {
        _refused = true;
        _error = problem;
      });
      return;
    }

    setState(() => _error = null);
    widget.onSubmit(
      requesterAddress: _address.text.trim(),
      compliance: _compliance,
      signature: signature,
    );
  }

  CtcComplianceForm get _compliance => CtcComplianceForm(
    requestingPartyIdentityCheck: _identityCheck.text,
    notarialActDate: _actDate.text,
    documentType: _documentType.text,
    principalNames: _principals.text,
    witnessNames: _witnesses.text,
    purposeOfRequest: _purpose.text,
    entryRequested: _entry.text,
    lawEnforcementCourtOrderAttached: _courtOrderAttached,
    lawEnforcementNotes: _courtOrderNotes.text,
    paymentMethod: _paymentMethod,
  );

  /// What stops the request being sent, or null when nothing does.
  ///
  /// Ordered as the user should be told: the field they can see is empty, then the one
  /// cross-field rule, then the signature at the bottom of the screen. **Blank answers are
  /// named by their labels** (MQA-6): "Please answer every question above" left the person
  /// scrolling a ten-question form for the one they missed.
  String? _problem(AppL10n l10n) {
    final String address = _address.text.trim();
    if (address.isEmpty || address.length > 1000) {
      return l10n.ctcFormAddressMissing;
    }
    if (_courtOrderAttached && _courtOrderNotes.text.trim().isEmpty) {
      return l10n.ctcFormCourtOrderMissing;
    }
    final List<String> blank = <(String, TextEditingController)>[
      (l10n.ctcFieldIdentityCheck, _identityCheck),
      (l10n.ctcFieldActDate, _actDate),
      (l10n.ctcFieldDocumentType, _documentType),
      (l10n.ctcFieldPrincipals, _principals),
      (l10n.ctcFieldPurpose, _purpose),
      (l10n.ctcFieldEntry, _entry),
    ].where((e) => e.$2.text.trim().isEmpty).map((e) => e.$1).toList();
    if (blank.isNotEmpty) return l10n.ctcFormMissingFields(blank.join(', '));
    // Nothing blank but still refused: an answer over the contract's length bound.
    if (!_compliance.isComplete) return l10n.ctcFormIncomplete;
    if (_captured == null) return l10n.ctcFormSignatureMissing;
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool disabled = widget.isSubmitting;

    return QProtectedSurface(
      // The same surface as the document it is about: this screen carries the notarial
      // register entry, the principals and a signature (SEC-06).
      surfaceId: 'document_preview',
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.ctcFormTitle,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.ctcFormIntro(widget.record.enpName),
                    style: theme.textTheme.bodyMedium,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // What is being asked about, restated where the answers are given. A
                  // form filled in against the wrong document is the one mistake here that
                  // cannot be undone by editing.
                  QCard(
                    tone: QCardTone.tinted,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          l10n.ctcFormDocument(widget.record.documentTitle),
                          style: theme.textTheme.bodyMedium,
                        ),
                        if (_entryLocked) ...<Widget>[
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            l10n.ctcFormEntry(
                              widget.record.registryEntryHint!.trim(),
                            ),
                            style: theme.textTheme.bodyMedium,
                          ),
                        ],
                        const SizedBox(height: AppSpacing.xxs),
                        Text(
                          '${l10n.ctcFieldRequester}: ${widget.requesterName}',
                          style: theme.textTheme.bodyMedium,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QTextField(
                    label: l10n.ctcFieldAddress,
                    helperText: l10n.ctcFieldAddressHelper,
                    controller: _address,
                    enabled: !disabled,
                    disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                    maxLines: 2,
                    textCapitalization: TextCapitalization.words,
                    autocorrect: false,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QTextField(
                    label: l10n.ctcFieldIdentityCheck,
                    controller: _identityCheck,
                    enabled: !disabled,
                    disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QTextField(
                    label: l10n.ctcFieldActDate,
                    controller: _actDate,
                    enabled: !disabled,
                    disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QTextField(
                    label: l10n.ctcFieldDocumentType,
                    controller: _documentType,
                    enabled: !disabled,
                    disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                    maxLines: 2,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QTextField(
                    label: l10n.ctcFieldPrincipals,
                    controller: _principals,
                    enabled: !disabled,
                    disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                    maxLines: 2,
                    textCapitalization: TextCapitalization.words,
                    // Autocorrect rewrites surnames it does not recognise, and these
                    // names go onto a notarial record.
                    autocorrect: false,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QTextField(
                    label: l10n.ctcFieldWitnesses,
                    controller: _witnesses,
                    enabled: !disabled,
                    disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                    maxLines: 2,
                    textCapitalization: TextCapitalization.words,
                    autocorrect: false,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QTextField(
                    label: l10n.ctcFieldPurpose,
                    controller: _purpose,
                    enabled: !disabled,
                    disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                    maxLines: 3,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QTextField(
                    label: l10n.ctcFieldEntry,
                    controller: _entry,
                    hintText: _entryLocked ? null : l10n.ctcFieldEntryHint,
                    helperText: _entryLocked ? l10n.ctcFieldEntryLocked : null,
                    // Locked to the server's own answer. SF-08 is satisfied by the helper
                    // above rather than a disabled-looking field with nothing to say.
                    enabled: !disabled && !_entryLocked,
                    disabledReason: disabled
                        ? l10n.ctcFormSubmitting
                        : _entryLocked
                        ? l10n.ctcFieldEntryLocked
                        : null,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _PaymentChoice(
                    value: _paymentMethod,
                    onChanged: disabled
                        ? null
                        : (CtcPaymentMethod next) =>
                              setState(() => _paymentMethod = next),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _CourtOrderControl(
                    value: _courtOrderAttached,
                    label: l10n.ctcFieldCourtOrder,
                    onChanged: disabled
                        ? null
                        : (bool? next) => setState(
                            () => _courtOrderAttached = next ?? false,
                          ),
                  ),
                  if (_courtOrderAttached) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    QTextField(
                      label: l10n.ctcFieldCourtOrderNotes,
                      controller: _courtOrderNotes,
                      enabled: !disabled,
                      disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                      maxLines: 3,
                    ),
                  ],
                  const SizedBox(height: AppSpacing.lg),

                  Semantics(
                    header: true,
                    child: Text(
                      l10n.ctcSignatureHeading,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  QSignaturePad(
                    controller: _signature,
                    instruction: l10n.vidSignInstruction,
                    clearLabel: l10n.vidSignClear,
                    confirmLabel: l10n.vidSignConfirm,
                    emptyConfirmReason: l10n.vidSignEmptyReason,
                    semanticLabel: l10n.vidSignSemantics,
                    // SF-14's alternative, and **not** the session's. There is no notary
                    // on a call here to ask, so the person who cannot draw is sent to
                    // support rather than to nobody.
                    tapAlternative: QTapEquivalent(
                      label: l10n.ctcSignTapAlternative,
                      onTap: widget.onGetHelp,
                    ),
                    onConfirmed: (QSignature signature) {
                      setState(() => _captured = signature);
                      _recheck();
                    },
                    confirmed: _captured == null
                        ? null
                        : QSignatureConfirmed(
                            label: l10n.vidSignConfirmed,
                            note: l10n.vidSignConfirmedNote,
                          ),
                  ),

                  if (_error case final String problem?) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        problem,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.error,
                        ),
                      ),
                    ),
                  ],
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

                  const SizedBox(height: AppSpacing.lg),
                  QButton.primary(
                    label: l10n.ctcFormSubmit,
                    // Enabled with the form incomplete, deliberately: the control that
                    // says *what* is missing is more use than one that cannot be pressed
                    // and will not say why (SF-08). Only the round trip disables it.
                    onPressed: disabled ? null : _submit,
                    disabledReason: disabled ? l10n.ctcFormSubmitting : null,
                    isLoading: disabled,
                    loadingLabel: l10n.ctcFormSubmitting,
                    analyticsAction: 'ctc_submit_request',
                  ),
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Cash or online, as two rows rather than a dropdown.
///
/// **The consequence is on the row, not behind it.** Choosing "online" is choosing to be
/// billed through the wallet later; choosing "cash" is choosing to settle with the notary
/// in person. A picker showing two words makes those look like the same kind of decision.
class _PaymentChoice extends StatelessWidget {
  const _PaymentChoice({required this.value, required this.onChanged});

  final CtcPaymentMethod value;
  final ValueChanged<CtcPaymentMethod>? onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(l10n.ctcFieldPayment, style: theme.textTheme.titleMedium),
        const SizedBox(height: AppSpacing.xs),
        _ChoiceRow(
          label: l10n.ctcPaymentCash,
          description: l10n.ctcPaymentCashDetail,
          selected: value == CtcPaymentMethod.cash,
          onTap: onChanged == null
              ? null
              : () => onChanged!(CtcPaymentMethod.cash),
        ),
        const SizedBox(height: AppSpacing.xs),
        _ChoiceRow(
          label: l10n.ctcPaymentOnline,
          description: l10n.ctcPaymentOnlineDetail,
          selected: value == CtcPaymentMethod.online,
          onTap: onChanged == null
              ? null
              : () => onChanged!(CtcPaymentMethod.online),
        ),
      ],
    );
  }
}

/// One exclusive choice. Icon and words, never a coloured ring alone (SF-07).
class _ChoiceRow extends StatelessWidget {
  const _ChoiceRow({
    required this.label,
    required this.description,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final String description;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      checked: selected,
      inMutuallyExclusiveGroup: true,
      label: '$label. $description',
      excludeSemantics: true,
      child: QTapTarget(
        child: InkWell(
          onTap: onTap,
          borderRadius: AppRadius.mdAll,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Icon(
                  selected
                      ? Icons.radio_button_checked
                      : Icons.radio_button_unchecked,
                  color: theme.colorScheme.onSurfaceVariant,
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(label, style: theme.textTheme.bodyLarge),
                      Text(
                        description,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A checkbox rather than a switch: a switch reads as a preference that may be left as it
/// was found, and declaring a court order is an act. The same shape the ENB book sheet
/// uses for its acknowledgement, deliberately.
class _CourtOrderControl extends StatelessWidget {
  const _CourtOrderControl({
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
