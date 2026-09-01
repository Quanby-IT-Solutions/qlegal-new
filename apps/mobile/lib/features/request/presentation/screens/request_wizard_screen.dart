import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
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
    this.notaries = const <NotaryOption>[],
    this.isDirectoryStale = false,
    this.directoryRetrievedAt,
    this.isDirectoryLoading = false,
    this.availableSlots = const <DateTime>[],
    this.fee,
    this.onDemandWindow,
    this.userEmail,
    this.onConfirm,
    this.documentTypes = const <RequestDocumentType>[],
    this.areTypesLoading = false,
    this.onTypesChanged,
    this.isSubmitting = false,
    this.onAddDocument,
  });

  final RequestStep step;
  final RequestDraft draft;
  final VoidCallback onBack;
  final void Function(RequestDraft draft) onDraftChanged;
  final VoidCallback onAdvance;

  /// From `GET /appointments/directory`. Empty means assignment is automatic — the
  /// alternative FR-REQ-01 explicitly allows.
  final List<NotaryOption> notaries;

  /// Whether [notaries] came from the cache because the server could not be reached
  /// (WIR-1, NFR-OFF-04). Reuses DOC-2's staleness pattern rather than a second one.
  final bool isDirectoryStale;

  /// When the cached list was taken. Null when unknown — the notice says so rather than
  /// inventing a time.
  final DateTime? directoryRetrievedAt;

  final bool isDirectoryLoading;

  /// In UTC; rendered in Asia/Manila (NFR-LOC-02).
  final List<DateTime> availableSlots;

  /// `null` until the server quotes. **Never estimated here** (FR-REQ-05).
  final FeeBreakdown? fee;

  /// Client-owned, like ONB-10's review window. Omitted while unknown (`WN-045`).
  final String? onDemandWindow;

  /// The signed-in user's address, so they cannot invite themselves.
  final String? userEmail;

  final VoidCallback? onConfirm;

  /// WIR-14 — what this notary will notarise, and what they charge (`GET
  /// /enp-document-types`). Fetched once the notary is known, because the prices are
  /// theirs and differ between ENPs.
  final List<RequestDocumentType> documentTypes;

  final bool areTypesLoading;

  /// Records the picked type ids on the draft. Null leaves the list read-only.
  final void Function(List<String> ids)? onTypesChanged;

  /// True while `POST /appointments` is in flight, so the action cannot be pressed twice —
  /// the cheapest half of not creating a duplicate booking.
  final bool isSubmitting;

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
    RequestStep.notary => _NotaryStep(
      draft: draft,
      notaries: notaries,
      isLoading: isDirectoryLoading,
      isStale: isDirectoryStale,
      retrievedAt: directoryRetrievedAt,
      onChosen: (NotaryOption? notary) {
        onDraftChanged(
          draft.copyWith(
            // Automatic assignment still records a decision, so the step counts as
            // complete and the wizard does not send the user back to it.
            notaryId: notary?.id ?? 'auto',
            notaryName: notary?.fullName,
          ),
        );
        onAdvance();
      },
    ),
    RequestStep.signers => _SignersStep(
      draft: draft,
      userEmail: userEmail,
      onChanged: onDraftChanged,
      onDone: onAdvance,
    ),
    RequestStep.schedule => _ScheduleStep(
      draft: draft,
      slots: availableSlots,
      onDemandWindow: onDemandWindow,
      onChanged: (RequestDraft next) {
        onDraftChanged(next);
        onAdvance();
      },
    ),
    RequestStep.review => _ReviewStep(
      draft: draft,
      fee: fee,
      onConfirm: onConfirm,
      documentTypes: documentTypes,
      areTypesLoading: areTypesLoading,
      onTypesChanged: onTypesChanged,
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
  });

  final RequestDraft draft;
  final VoidCallback onAdvance;
  final VoidCallback? onAddDocument;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return QFormLayout(
      primaryAction: QButton.primary(
        label: l10n.commonContinue,
        onPressed: draft.documentId == null ? null : onAdvance,
        disabledReason: draft.documentId == null ? l10n.docAddIntro : null,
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
            child: Text(
              draft.documentTitle!,
              style: Theme.of(context).textTheme.titleMedium,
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
                icon: Icon(
                  _comparing ? Icons.expand_less : Icons.help_outline,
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
                onTap: () => onChosen(mode),
              ),
            ),
        ],
      ),
    );
  }
}

/// Step 4 — the notary, chosen or assigned (FR-REQ-01).
class _NotaryStep extends StatelessWidget {
  const _NotaryStep({
    required this.draft,
    required this.notaries,
    required this.isLoading,
    required this.onChosen,
    this.isStale = false,
    this.retrievedAt,
  });

  final RequestDraft draft;
  final List<NotaryOption> notaries;
  final bool isLoading;
  final void Function(NotaryOption? notary) onChosen;
  final bool isStale;
  final DateTime? retrievedAt;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    if (isLoading) return QLoadingView.standard(context);

    // **The criterion's alternative, not a failure state.** Where the directory offers no
    // choice, the step says plainly that a commissioned ENP will be assigned — which is
    // what FR-REQ-01 asks for, and is different from an error.
    if (notaries.isEmpty) {
      return QFormLayout(
        primaryAction: QButton.primary(
          label: l10n.commonContinue,
          onPressed: () => onChosen(null),
          analyticsAction: 'request_notary_assigned',
        ),
        children: <Widget>[
          Text(
            l10n.reqNotaryAssignedTitle,
            style: theme.textTheme.headlineMedium,
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(l10n.reqNotaryAssignedBody, style: theme.textTheme.bodyLarge),
        ],
      );
    }

    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          // WIR-1 / NFR-OFF-04 — the list may be the cached one. **DOC-2's copy and
          // DOC-2's relative-time helper**, not a second pair: a user who has seen the
          // documents list should meet the same sentence here, and two staleness
          // vocabularies is how one of them ends up saying something different.
          if (isStale) ...<Widget>[
            Semantics(
              liveRegion: true,
              child: QCard(
                tone: QCardTone.tinted,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Icon(
                      Icons.cloud_off_outlined,
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: Text(
                        retrievedAt == null
                            // Never invents a time. "Last updated" with a made-up value is
                            // worse than admitting we do not know.
                            ? l10n.docListOfflineNoticeUnknown
                            : l10n.docListOfflineNotice(
                                DocumentListScreen.staleness(
                                  l10n,
                                  retrievedAt!,
                                  DateTime.now(),
                                ),
                              ),
                        style: theme.textTheme.bodyMedium,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
          ],
          Text(l10n.reqNotaryTitle, style: theme.textTheme.headlineMedium),
          const SizedBox(height: AppSpacing.md),
          // Single column, per the criterion: large cards, one per row, never a grid.
          for (final NotaryOption notary in notaries)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: _NotaryCard(notary: notary, onTap: () => onChosen(notary)),
            ),
        ],
      ),
    );
  }
}

class _NotaryCard extends StatelessWidget {
  const _NotaryCard({required this.notary, required this.onTap});

  final NotaryOption notary;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String fee = l10n.reqNotaryFee(PhFormats.currency(notary.baseFeePhp));
    final String? rating = notary.rating == null || notary.reviewCount == null
        ? null
        : l10n.reqNotaryRating(
            notary.rating!.toStringAsFixed(1),
            notary.reviewCount!,
          );

    return QCard(
      onTap: onTap,
      // One node: who, where, how much, and how well regarded. Four fragments read
      // separately is how a screen-reader user loses which notary they are on.
      semanticLabel: <String>[
        notary.fullName,
        notary.place,
        fee,
        ?rating,
      ].join('. '),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(notary.fullName, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            notary.place,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(fee, style: theme.textTheme.titleSmall),
          if (rating != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            // The rating in **words**, not a row of stars: SF-07, and a screen-reader
            // user gets nothing from five icons.
            Text(
              rating,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Step 5 — other signers, **one at a time** (FR-REQ-03).
class _SignersStep extends StatefulWidget {
  const _SignersStep({
    required this.draft,
    required this.userEmail,
    required this.onChanged,
    required this.onDone,
  });

  final RequestDraft draft;
  final String? userEmail;
  final void Function(RequestDraft draft) onChanged;
  final VoidCallback onDone;

  @override
  State<_SignersStep> createState() => _SignersStepState();
}

class _SignersStepState extends State<_SignersStep> {
  final TextEditingController _name = TextEditingController();
  final TextEditingController _email = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    super.dispose();
  }

  void _add() {
    final AppL10n l10n = context.l10n;
    final String name = _name.text.trim();
    final String email = EmailValidator.normalise(_email.text);

    if (name.isEmpty) {
      setState(() => _error = l10n.reqSignersNameLabel);
      return;
    }
    if (EmailValidator.validate(email) != null) {
      setState(() => _error = l10n.recoveryEmailInvalid);
      return;
    }
    // Inviting yourself produces an invitation you cannot accept — caught here rather
    // than discovered when the email arrives in your own inbox.
    if (widget.userEmail != null &&
        email == EmailValidator.normalise(widget.userEmail!)) {
      setState(() => _error = l10n.reqSignersSelf);
      return;
    }
    final AdditionalSigner signer = AdditionalSigner(name: name, email: email);
    if (widget.draft.signers.contains(signer)) {
      setState(() => _error = l10n.reqSignersDuplicate(email));
      return;
    }

    widget.onChanged(widget.draft.withSigner(signer));
    setState(() {
      _error = null;
      _name.clear();
      _email.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String pending = _name.text.trim();

    return QFormLayout(
      primaryAction: QButton.primary(
        label: widget.draft.signers.isEmpty
            // The common case is an answer, not an omission: offering "no one else"
            // stops the user wondering whether they may leave the step blank.
            ? l10n.reqSignersNone
            : l10n.commonContinue,
        onPressed: widget.onDone,
        analyticsAction: 'request_signers_done',
      ),
      children: <Widget>[
        Text(l10n.reqSignersTitle, style: theme.textTheme.headlineMedium),
        const SizedBox(height: AppSpacing.xs),
        Text(l10n.reqSignersIntro, style: theme.textTheme.bodyLarge),
        const SizedBox(height: AppSpacing.md),

        for (final AdditionalSigner signer in widget.draft.signers)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xs),
            child: QCard(
              tone: QCardTone.tinted,
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(signer.name, style: theme.textTheme.titleSmall),
                        Text(
                          signer.email,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                  QTapTarget(
                    child: IconButton(
                      onPressed: () => widget.onChanged(
                        widget.draft.withoutSigner(signer.email),
                      ),
                      icon: const Icon(Icons.close),
                      // Named, so "Remove" heard three times in a list is three
                      // distinguishable actions (SF-30).
                      tooltip: l10n.reqSignersRemove(signer.name),
                    ),
                  ),
                ],
              ),
            ),
          ),

        const SizedBox(height: AppSpacing.sm),
        QTextField(
          label: l10n.reqSignersNameLabel,
          controller: _name,
          textCapitalization: TextCapitalization.words,
          autocorrect: false,
          onChanged: (String _) => setState(() => _error = null),
        ),
        const SizedBox(height: AppSpacing.sm),
        QTextField(
          label: l10n.reqSignersEmailLabel,
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          textCapitalization: TextCapitalization.none,
          autocorrect: false,
          errorText: _error,
          onChanged: (String _) => setState(() => _error = null),
        ),

        if (pending.isNotEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          // FR-REQ-03 — what this person will receive and do, said **before** they are
          // added rather than after, and naming them so it reads as being about a person.
          QGuidanceSlot(
            message: l10n.reqSignersWhatHappens(pending),
            tone: QCardTone.tinted,
          ),
        ],

        const SizedBox(height: AppSpacing.sm),
        QButton.secondary(
          label: l10n.reqSignersAdd,
          onPressed: _add,
          analyticsAction: 'request_add_signer',
        ),
      ],
    );
  }
}

/// Step 6 — date, then time, in Asia/Manila (FR-REQ-04, NFR-LOC-02).
class _ScheduleStep extends StatefulWidget {
  const _ScheduleStep({
    required this.draft,
    required this.slots,
    required this.onDemandWindow,
    required this.onChanged,
  });

  final RequestDraft draft;
  final List<DateTime> slots;
  final String? onDemandWindow;
  final void Function(RequestDraft draft) onChanged;

  @override
  State<_ScheduleStep> createState() => _ScheduleStepState();
}

class _ScheduleStepState extends State<_ScheduleStep> {
  DateTime? _day;

  /// The distinct days available, in Manila time.
  ///
  /// **Grouped in Manila, not in UTC.** A slot at 00:30 Manila is 16:30 the previous day
  /// in UTC; grouping by the UTC date would file it under the wrong day and the user
  /// would tap a date and not find their slot.
  List<DateTime> get _days {
    final List<DateTime> days = <DateTime>[];
    for (final DateTime slot in widget.slots) {
      final DateTime manila = PhFormats.toManila(slot);
      final DateTime day = DateTime(manila.year, manila.month, manila.day);
      if (!days.contains(day)) days.add(day);
    }
    return days;
  }

  List<DateTime> _slotsOn(DateTime day) => widget.slots.where((DateTime slot) {
    final DateTime manila = PhFormats.toManila(slot);
    return manila.year == day.year &&
        manila.month == day.month &&
        manila.day == day.day;
  }).toList();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final List<DateTime> days = _days;

    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(l10n.reqScheduleTitle, style: theme.textTheme.headlineMedium),
          const SizedBox(height: AppSpacing.xs),
          // NFR-LOC-02 stated on the screen, so a user abroad is not left to work it out.
          Text(
            l10n.reqScheduleTimezone,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.md),

          QOptionTile(
            title: l10n.reqScheduleOnDemand,
            // The waiting time is Client-owned; the sentence is omitted entirely rather
            // than guessed (`WN-045`), exactly as ONB-10 handles its review window.
            description: widget.onDemandWindow == null
                ? null
                : l10n.reqScheduleOnDemandWait(widget.onDemandWindow!),
            semanticLabel: l10n.reqScheduleOnDemand,
            onTap: () => widget.onChanged(widget.draft.asOnDemand()),
          ),
          const SizedBox(height: AppSpacing.md),

          Text(l10n.reqScheduleDateLabel, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          // Single column throughout — the criterion says date **then** time, one after
          // the other, not a calendar grid a user has to aim at.
          for (final DateTime day in days)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: QOptionTile(
                title: PhFormats.dateLong(day),
                semanticLabel: PhFormats.dateLong(day),
                onTap: () => setState(() => _day = day),
              ),
            ),

          if (_day != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Text(l10n.reqScheduleTimeLabel, style: theme.textTheme.titleMedium),
            const SizedBox(height: AppSpacing.xs),
            if (_slotsOn(_day!).isEmpty)
              QGuidanceSlot(
                title: l10n.reqScheduleNoSlots,
                message: l10n.reqScheduleNoSlotsBody,
                tone: QCardTone.tinted,
              )
            else
              for (final DateTime slot in _slotsOn(_day!))
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                  child: QOptionTile(
                    // 12-hour AM/PM, per NFR-LOC-02 — `PhFormats.time` is where that is
                    // decided, so no screen can quietly show a 24-hour clock.
                    title: PhFormats.time(slot),
                    semanticLabel: PhFormats.time(slot),
                    onTap: () =>
                        widget.onChanged(widget.draft.scheduledFor(slot)),
                  ),
                ),
          ],
        ],
      ),
    );
  }
}

/// Step 7 — everything, in large type, with the full price (FR-REQ-05).
class _ReviewStep extends StatelessWidget {
  const _ReviewStep({
    required this.draft,
    required this.fee,
    required this.onConfirm,
    this.documentTypes = const <RequestDocumentType>[],
    this.areTypesLoading = false,
    this.onTypesChanged,
    this.isSubmitting = false,
  });

  final RequestDraft draft;
  final FeeBreakdown? fee;
  final VoidCallback? onConfirm;
  final List<RequestDocumentType> documentTypes;
  final bool areTypesLoading;
  final void Function(List<String> ids)? onTypesChanged;
  final bool isSubmitting;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final FeeBreakdown? quote = fee;

    return QFormLayout(
      primaryAction: QButton.primary(
        // WIR-14 — this **asks**, it does not pay. The quote only exists once the notary
        // has sent one, which cannot happen before the appointment is created, so gating
        // submission on a price gated it on something that can never be true here. The
        // price gate is still absolute — it now sits on the quote screen, which is the
        // screen that actually precedes payment (FR-REQ-05, `WN-078`).
        label: l10n.reqReviewSend,
        onPressed: isSubmitting || draft.documentTypeIds.isEmpty
            ? null
            : onConfirm,
        disabledReason: draft.documentTypeIds.isEmpty
            ? l10n.reqTypesRequired
            : null,
        analyticsAction: 'request_submitted',
      ),
      children: <Widget>[
        Text(l10n.reqReviewTitle, style: theme.textTheme.headlineMedium),
        const SizedBox(height: AppSpacing.md),

        _ReviewRow(label: l10n.reqReviewDocument, value: draft.documentTitle),
        _ReviewRow(label: l10n.reqReviewAct, value: draft.act?.labelOf(l10n)),
        _ReviewRow(label: l10n.reqReviewMode, value: draft.mode?.labelOf(l10n)),
        _ReviewRow(
          label: l10n.reqReviewNotary,
          value: draft.notaryName ?? l10n.reqNotaryAssignedTitle,
        ),
        _ReviewRow(
          label: l10n.reqReviewWhen,
          value: draft.isOnDemand
              ? l10n.reqScheduleOnDemand
              : draft.scheduledAt == null
              ? null
              : PhFormats.dateTime(draft.scheduledAt!),
        ),
        _ReviewRow(
          label: l10n.reqReviewParties,
          value: <String>[
            l10n.reqReviewYou,
            ...draft.signers.map((AdditionalSigner s) => s.name),
          ].join('\n'),
        ),

        const SizedBox(height: AppSpacing.lg),
        _DocumentTypePicker(
          types: documentTypes,
          selected: draft.documentTypeIds,
          isLoading: areTypesLoading,
          onChanged: onTypesChanged,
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
          RequestFeeCard(fee: quote),
      ],
    );
  }
}

/// The notary's own priced list (WIR-14, FR-REQ-01).
///
/// **Their prices, and it says so.** The total a user is quoted later includes convenience,
/// processing and VAT that these lines do not, so presenting a sum here as "the price"
/// would be a number the receipt disagrees with. The lines are shown, the sum is not.
class _DocumentTypePicker extends StatelessWidget {
  const _DocumentTypePicker({
    required this.types,
    required this.selected,
    required this.isLoading,
    required this.onChanged,
  });

  final List<RequestDocumentType> types;
  final List<String> selected;
  final bool isLoading;
  final void Function(List<String> ids)? onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    if (isLoading) return QLoadingView.standard(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(l10n.reqTypesTitle, style: theme.textTheme.titleMedium),
        const SizedBox(height: AppSpacing.xxs),
        Text(l10n.reqTypesBody, style: theme.textTheme.bodyMedium),
        const SizedBox(height: AppSpacing.sm),
        // An empty price list is a real state — a newly certified ENP has not filled one in
        // — and it names a way forward rather than leaving the user on a screen that
        // cannot be completed (SF-26).
        if (types.isEmpty)
          QCard(
            tone: QCardTone.tinted,
            child: Text(l10n.reqTypesNone, style: theme.textTheme.bodyLarge),
          )
        else
          for (final RequestDocumentType type in types)
            CheckboxListTile(
              value: selected.contains(type.id),
              // The price is in the subtitle rather than the label, so a screen reader
              // announces what the item *is* before what it costs.
              title: Text(type.name),
              subtitle: Text(PhFormats.currency(type.pricePhp)),
              controlAffinity: ListTileControlAffinity.leading,
              onChanged: onChanged == null
                  ? null
                  : (bool? on) {
                      final List<String> next = <String>[...selected];
                      if (on == true) {
                        if (!next.contains(type.id)) next.add(type.id);
                      } else {
                        next.remove(type.id);
                      }
                      onChanged!(next);
                    },
            ),
      ],
    );
  }
}

class _ReviewRow extends StatelessWidget {
  const _ReviewRow({required this.label, required this.value});

  final String label;
  final String? value;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    if (value == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Semantics(
        label: '$label: $value',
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
            const SizedBox(height: AppSpacing.xxs),
            // "Large type", per the criterion — the value is a title style, not body.
            Text(value!, style: theme.textTheme.titleLarge),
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
            label:
                '${l10n.reqReviewTotal}: ${PhFormats.currency(fee.totalPhp)}. '
                '${l10n.reqReviewTotalInclusive}',
            excludeSemantics: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(l10n.reqReviewTotal, style: theme.textTheme.titleMedium),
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
