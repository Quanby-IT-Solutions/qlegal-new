import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notarisation request wizard (REQ-1, FR-REQ-01..05).
///
/// **One host, seven step bodies.** The progress indicator, the back control, the
/// analytics step and the "nothing is lost on Back" guarantee are properties of the host,
/// so a step cannot forget any of them — the same reasoning FND-4 gives for the support
/// affordance and NAV-1 for the shell.
class RequestWizardScreen extends StatelessWidget {
  const RequestWizardScreen({
    super.key,
    required this.step,
    required this.draft,
    required this.onBack,
    required this.onDraftChanged,
    required this.onAdvance,
    this.fee,
    this.onConfirm,
    this.isSubmitting = false,
    this.onAddDocument,
    this.instrumentTypes = const <String>[],
    this.onDocumentTypeChosen,
  });

  final RequestStep step;
  final RequestDraft draft;
  final VoidCallback onBack;
  final void Function(RequestDraft draft) onDraftChanged;
  final VoidCallback onAdvance;

  /// From `GET /appointments/directory`. Empty means assignment is automatic — the
  /// alternative FR-REQ-01 explicitly allows.

  /// Whether [notaries] came from the cache because the server could not be reached
  /// (WIR-1, NFR-OFF-04). Reuses DOC-2's staleness pattern rather than a second one.

  /// When the cached list was taken. Null when unknown — the notice says so rather than
  /// inventing a time.

  /// In UTC; rendered in Asia/Manila (NFR-LOC-02).

  /// `null` until the server quotes. **Never estimated here** (FR-REQ-05).
  final FeeBreakdown? fee;

  /// Client-owned, like ONB-10's review window. Omitted while unknown (`WN-045`).

  /// The signed-in user's address, so they cannot invite themselves.

  final VoidCallback? onConfirm;

  /// WIR-14 — what this notary will notarise, and what they charge (`GET
  /// /enp-document-types`). Fetched once the notary is known, because the prices are
  /// theirs and differ between ENPs.

  /// Records the picked type ids on the draft. Null leaves the list read-only.

  /// True while `POST /appointments` is in flight, so the action cannot be pressed twice —
  /// the cheapest half of not creating a duplicate booking.
  final bool isSubmitting;

  /// The instrument names offered on the document step (`WN-174`).
  final List<String> instrumentTypes;

  /// Records which instrument the upload is.
  final void Function(String type)? onDocumentTypeChosen;

  /// Opens DOC-1's add-document flow and returns with the file on the server.
  ///
  /// Null when the caller cannot provide it, which leaves the step showing its guidance
  /// and no button — never a button that does nothing (`WN-089`).
  final VoidCallback? onAddDocument;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'request',
      step: step.name,
      index: step.position,
      count: RequestStep.total,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.md,
                  AppSpacing.lg,
                  0,
                ),
                // FND-1's component (DES-24), as the technical note requires — the same
                // indicator onboarding uses, so the wizard reads as the same product.
                child: QStepProgressBar(
                  key: const Key('request-wizard-progress'),
                  currentStep: step.position,
                  totalSteps: RequestStep.total,
                  stepLabel: step.labelOf(l10n),
                ),
              ),
              Align(
                alignment: Alignment.centerLeft,
                child: Padding(
                  padding: const EdgeInsets.only(left: AppSpacing.sm),
                  child: QBackControl(
                    label: l10n.commonBack,
                    // SF-21 / SF-25 — Back never loses anything, because the draft is
                    // written on every change rather than on leaving.
                    onPressed: onBack,
                  ),
                ),
              ),
              Expanded(child: _body(context, l10n)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _body(BuildContext context, AppL10n l10n) => switch (step) {
    RequestStep.document => _DocumentStep(
      draft: draft,
      onAdvance: onAdvance,
      onAddDocument: onAddDocument,
      instrumentTypes: instrumentTypes,
      onDocumentTypeChosen: onDocumentTypeChosen,
    ),
    RequestStep.act => _ActStep(
      draft: draft,
      onChosen: (NotarialAct act) {
        onDraftChanged(draft.copyWith(act: act));
        onAdvance();
      },
    ),
    RequestStep.mode => _ModeStep(
      draft: draft,
      onChosen: (SessionMode mode) {
        onDraftChanged(draft.copyWith(mode: mode));
        onAdvance();
      },
    ),
    RequestStep.review => _ReviewStep(
      draft: draft,
      fee: fee,
      onConfirm: onConfirm,
      isSubmitting: isSubmitting,
    ),
  };
}

/// Step 1 — which document. DOC-1 owns the picker; this step names the choice already made
/// and sends the user there when there is none.
class _DocumentStep extends StatelessWidget {
  const _DocumentStep({
    required this.draft,
    required this.onAdvance,
    this.onAddDocument,
    this.instrumentTypes = const <String>[],
    this.onDocumentTypeChosen,
  });

  final RequestDraft draft;
  final VoidCallback onAdvance;
  final VoidCallback? onAddDocument;
  final List<String> instrumentTypes;
  final void Function(String type)? onDocumentTypeChosen;

  /// Asks for the document's name when it is not on the list.
  ///
  /// A dialog rather than a step of its own: the list answers for most people, and giving
  /// the minority their own screen would lengthen the wizard for everyone.
  Future<void> _askForInstrument(BuildContext context, AppL10n l10n) async {
    final String? typed = await showDialog<String>(
      context: context,
      builder: (BuildContext context) =>
          _InstrumentDialog(initialValue: draft.documentType ?? ''),
    );
    final String answer = (typed ?? '').trim();
    if (answer.isNotEmpty) onDocumentTypeChosen?.call(answer);
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return QFormLayout(
      primaryAction: QButton.primary(
        label: l10n.commonContinue,
        // **Both answers, not just the file.** `documents[].documentType` is required by
        // the create contract, so a document with no instrument cannot be sent — and being
        // told that at submit, four steps later, is the trap `WN-076` describes.
        onPressed: draft.isComplete(RequestStep.document) ? onAdvance : null,
        disabledReason: draft.isComplete(RequestStep.document)
            ? null
            : draft.documentId == null
            ? l10n.docAddIntro
            : l10n.reqInstrumentIntro,
        analyticsAction: 'request_document_chosen',
      ),
      children: <Widget>[
        Text(
          l10n.docAddTitle,
          style: Theme.of(context).textTheme.headlineMedium,
        ),
        const SizedBox(height: AppSpacing.md),
        if (draft.documentTitle != null)
          QCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  draft.documentTitle!,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                // **The format the server stored** (`WN-222`). The title above is the
                // picked filename with its extension removed — correct, because a `.docx`
                // is converted on the way in and the picked extension would name a file
                // that no longer exists (`WN-178`) — but on its own it left this card
                // showing a bare word. Shown only when the server reported a type: an
                // older server reports none, and a mixed-format capture has no single
                // answer to give.
                if (DocumentType.fromMime(draft.documentMimeType)
                    case final DocumentType type) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    type.labelOf(l10n),
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ],
            ),
          )
        else
          QGuidanceSlot(message: l10n.docAddIntro, tone: QCardTone.tinted),
        // **The step's own action, and the one thing it never had** (`WN-170`). Until this
        // existed nothing set `documentId`, so Continue was permanently disabled and no
        // request could be submitted — the wizard's first step was a dead end for every
        // user who had not arrived from a booking invitation.
        if (onAddDocument != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          QButton.secondary(
            label: draft.documentTitle == null
                ? l10n.docAddTitle
                : l10n.docCaptureRetake,
            onPressed: onAddDocument,
            analyticsAction: 'request_document_add',
          ),
        ],
        // **Which instrument this is** (`WN-174`). Offered only once there is a file,
        // because labelling a document nobody has chosen is a question about nothing.
        if (draft.documentId != null &&
            onDocumentTypeChosen != null) ...<Widget>[
          const SizedBox(height: AppSpacing.lg),
          Text(
            l10n.reqInstrumentTitle,
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            l10n.reqInstrumentIntro,
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.sm),
          for (final String type in instrumentTypes)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: QOptionTile(
                title: type,
                semanticLabel: type,
                trailing: draft.documentType == type
                    ? const QIcon(QIcons.success)
                    : null,
                onTap: () => onDocumentTypeChosen!(type),
              ),
            ),
          // **Always present, and not only when the list fails.** The catalogue is the
          // common instruments, not every one: a document that is not on it is ordinary,
          // and a user holding one must not be stuck.
          QOptionTile(
            title: l10n.reqInstrumentOther,
            semanticLabel: l10n.reqInstrumentOther,
            onTap: () => _askForInstrument(context, l10n),
          ),
        ],
      ],
    );
  }
}

/// Step 2 — the notarial act, in everyday terms (FR-REQ-02).
class _ActStep extends StatefulWidget {
  const _ActStep({required this.draft, required this.onChosen});

  final RequestDraft draft;
  final void Function(NotarialAct act) onChosen;

  @override
  State<_ActStep> createState() => _ActStepState();
}

class _ActStepState extends State<_ActStep> {
  bool _comparing = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(l10n.reqActTitle, style: theme.textTheme.headlineMedium),
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.reqActIntro, style: theme.textTheme.bodyLarge),
            const SizedBox(height: AppSpacing.md),

            // The comparison helper is **optional** — the criterion says so, and a
            // mandatory explainer between the user and their choice is a step, not a help.
            Align(
              alignment: Alignment.centerLeft,
              child: QTapTarget(
                child: TextButton.icon(
                  onPressed: () => setState(() => _comparing = !_comparing),
                  icon: QIcon(
                    _comparing ? QIcons.next : QIcons.help,
                    size: AppSizing.iconSm,
                  ),
                  label: Text(l10n.reqActCompare),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xs),

            for (final NotarialAct act in NotarialAct.values)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: QOptionTile(
                  title: act.labelOf(l10n),
                  description: _comparing
                      ? '${act.explanationOf(l10n)}\n${act.differenceOf(l10n)}'
                      : act.explanationOf(l10n),
                  semanticLabel:
                      '${act.labelOf(l10n)}. ${act.explanationOf(l10n)}'
                      '${_comparing ? ' ${act.differenceOf(l10n)}' : ''}',
                  onTap: () => widget.onChosen(act),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Step 3 — how to meet.
class _ModeStep extends StatelessWidget {
  const _ModeStep({required this.draft, required this.onChosen});

  final RequestDraft draft;
  final void Function(SessionMode mode) onChosen;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              l10n.reqModeTitle,
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: AppSpacing.md),
            for (final SessionMode mode in SessionMode.values)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: QOptionTile(
                  title: mode.labelOf(l10n),
                  description: mode.explanationOf(l10n),
                  semanticLabel:
                      '${mode.labelOf(l10n)}. ${mode.explanationOf(l10n)}',
                  leadingIcon: QIcon(switch (mode) {
                    SessionMode.remote => QIcons.videoSession,
                    SessionMode.inPerson => QIcons.appointment,
                    SessionMode.hybrid => QIcons.trackStatus,
                  }),
                  onTap: () => onChosen(mode),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Step 4 — what is being sent, and to whom it goes (`WN-174`).
///
/// **No notary is named here, because none has been chosen.** The documents go to the open
/// pool and a certified ENP claims them; the review says exactly that rather than showing an
/// empty "your notary" row.
class _ReviewStep extends StatelessWidget {
  const _ReviewStep({
    required this.draft,
    required this.fee,
    required this.onConfirm,
    this.isSubmitting = false,
  });

  final RequestDraft draft;
  final FeeBreakdown? fee;
  final VoidCallback? onConfirm;
  final bool isSubmitting;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final FeeBreakdown? quote = fee;

    return QFormLayout(
      primaryAction: QButton.primary(
        key: const Key('request-review-action'),
        // WIR-14 — this **asks**, it does not pay. The quote only exists once the notary
        // has sent one, which cannot happen before the appointment is created, so gating
        // submission on a price gated it on something that can never be true here. The
        // price gate is still absolute — it now sits on the quote screen, which is the
        // screen that actually precedes payment (FR-REQ-05, `WN-078`).
        //
        // **Gated on the draft, not on the ENP's price list** (`WN-174`). It used to
        // require `documentTypeIds`, which is the notary's own priced catalogue — a list
        // this flow no longer collects, because no notary has been chosen to price
        // anything. `WN-078` had already found one gate here that could never be true;
        // this was a second one, left behind when the catalogue step was removed, and it
        // disabled the button on every request.
        label: l10n.reqReviewSend,
        // SF-08: whenever this is not pressable it must say why — including while a
        // submission is in flight, and when no handler was supplied at all.
        onPressed: isSubmitting || !draft.isReadyForReview ? null : onConfirm,
        disabledReason: !draft.isReadyForReview
            ? l10n.reqInstrumentIntro
            : (isSubmitting || onConfirm == null)
            ? l10n.shellLoadingBody
            : null,
        analyticsAction: 'request_submitted',
      ),
      children: <Widget>[
        Text(l10n.reqReviewTitle, style: theme.textTheme.headlineMedium),
        const SizedBox(height: AppSpacing.md),

        KeyedSubtree(
          key: const Key('request-review-summary'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              _ReviewRow(
                label: l10n.reqReviewDocument,
                value: draft.documentTitle,
                icon: QIcons.file,
              ),
              _ReviewRow(
                label: l10n.reqReviewAct,
                value: draft.act?.labelOf(l10n),
                icon: QIcons.notary,
              ),
              _ReviewRow(
                label: l10n.reqReviewMode,
                value: draft.mode?.labelOf(l10n),
                icon: QIcons.videoSession,
              ),
              _ReviewRow(
                label: l10n.reqReviewNotary,
                value: draft.notaryName ?? l10n.reqNotaryAssignedTitle,
                icon: QIcons.lawyer,
              ),
              _ReviewRow(
                label: l10n.reqReviewWhen,
                value: draft.isOnDemand
                    ? l10n.reqScheduleOnDemand
                    : draft.scheduledAt == null
                    ? null
                    : PhFormats.dateTime(draft.scheduledAt!),
                icon: QIcons.calendar,
              ),
              _ReviewRow(
                label: l10n.reqReviewParties,
                value: <String>[
                  l10n.reqReviewYou,
                  ...draft.signers.map((AdditionalSigner s) => s.name),
                ].join('\n'),
                icon: QIcons.inviteSigner,
              ),
            ],
          ),
        ),

        const SizedBox(height: AppSpacing.lg),
        if (quote == null)
          QCard(
            tone: QCardTone.tinted,
            child: Text(
              l10n.reqReviewFeeUnavailable,
              style: theme.textTheme.bodyLarge,
            ),
          )
        else
          RequestFeeCard(key: const Key('request-review-fee'), fee: quote),
      ],
    );
  }
}

/// The notary's own priced list (WIR-14, FR-REQ-01).
///
/// **Their prices, and it says so.** The total a user is quoted later includes convenience,
/// processing and VAT that these lines do not, so presenting a sum here as "the price"
/// would be a number the receipt disagrees with. The lines are shown, the sum is not.
class _ReviewRow extends StatelessWidget {
  const _ReviewRow({
    required this.label,
    required this.value,
    required this.icon,
  });

  final String label;
  final String? value;
  final String icon;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    if (value == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: Semantics(
        label: '$label: $value',
        excludeSemantics: true,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            QIcon(icon, size: AppSizing.iconMd),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              flex: 4,
              child: Text(
                label,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              flex: 5,
              child: Text(
                value!,
                style: theme.textTheme.bodyMedium?.copyWith(
                  fontWeight: FontWeight.w600,
                  color: theme.colorScheme.onSurface,
                ),
                textAlign: TextAlign.end,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The server's fee, itemised (FR-REQ-05).
///
/// Public because WIR-14's quote screen shows the same breakdown, and two fee cards is how
/// one of them ends up rounding differently from the other.
class RequestFeeCard extends StatelessWidget {
  const RequestFeeCard({super.key, required this.fee});

  final FeeBreakdown fee;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          // **The itemisation is shown only when it adds up.** An incomplete breakdown is
          // worse than none: it invites the user to believe they have seen every charge.
          if (fee.isConsistent) ...<Widget>[
            _FeeLine(
              label: l10n.reqReviewFeeNotarial,
              amountPhp: fee.notarialFeePhp,
            ),
            _FeeLine(
              label: l10n.reqReviewFeeConvenience,
              amountPhp: fee.convenienceFeePhp,
            ),
            _FeeLine(
              label: fee.processingFeeLabel ?? l10n.reqReviewFeeProcessing,
              amountPhp: fee.processingFeePhp,
            ),
            _FeeLine(label: l10n.reqReviewFeeVat, amountPhp: fee.vatPhp),
            const Divider(),
          ],
          Semantics(
            key: const Key('request-fee-final-content'),
            label:
                '${l10n.reqReviewTotal}: ${PhFormats.currency(fee.totalPhp)}. '
                '${l10n.reqReviewTotalInclusive}',
            excludeSemantics: true,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const QIcon(QIcons.payment, size: AppSizing.iconLg),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        l10n.reqReviewTotal,
                        style: theme.textTheme.titleMedium,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        PhFormats.currency(fee.totalPhp),
                        style: theme.textTheme.headlineMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.reqReviewTotalInclusive,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _FeeLine extends StatelessWidget {
  const _FeeLine({required this.label, required this.amountPhp});

  final String label;
  final int amountPhp;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
      child: Row(
        children: <Widget>[
          Expanded(child: Text(label, style: theme.textTheme.bodyMedium)),
          Text(
            PhFormats.currency(amountPhp),
            style: theme.textTheme.bodyMedium,
          ),
        ],
      ),
    );
  }
}

/// The "name your document" dialog, which owns its own field controller.
///
/// **The controller has to outlive the dialog's exit animation.** This was a
/// `TextEditingController` created beside `showDialog` and disposed on the line after the
/// await — but the await returns when the route is *popped*, not when it is gone, and the
/// dialog keeps rebuilding all the way through its fade. The next frame reattached the
/// field's listeners to a controller that no longer existed:
///
///     A TextEditingController was used after being disposed.
///
/// Red screen, then a cascade of "deactivated widget's ancestor" as the half-built subtree
/// came apart. Reported from a device after backing out of Add Document.
///
/// Owning it in a `State` puts disposal where Flutter already sequences it — after the
/// route's transition finishes and the subtree is unmounted — rather than at a moment the
/// caller has to guess.
class _InstrumentDialog extends StatefulWidget {
  const _InstrumentDialog({required this.initialValue});

  final String initialValue;

  @override
  State<_InstrumentDialog> createState() => _InstrumentDialogState();
}

class _InstrumentDialogState extends State<_InstrumentDialog> {
  late final TextEditingController _controller = TextEditingController(
    text: widget.initialValue,
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return AlertDialog(
      title: Text(l10n.reqInstrumentPrompt),
      content: TextField(
        controller: _controller,
        autofocus: true,
        textCapitalization: TextCapitalization.sentences,
        onSubmitted: (String value) => Navigator.of(context).pop(value),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(l10n.commonCancel),
        ),
        TextButton(
          onPressed: () => Navigator.of(context).pop(_controller.text),
          child: Text(l10n.commonContinue),
        ),
      ],
    );
  }
}
