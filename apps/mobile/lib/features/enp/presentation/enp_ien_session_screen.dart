import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_ien_anchor.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';
import 'package:mobile/features/enp/presentation/ien/ien_document_card.dart';
import 'package:mobile/features/enp/presentation/ien/ien_progress.dart';
import 'package:mobile/features/enp/presentation/ien/ien_strings.dart';
import 'package:mobile/features/enp/presentation/ien/ien_widgets.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/edst_receipts_client.dart';
import 'package:mobile/features/session/data/http_session_liveness.dart';
import 'package:mobile/features/session/presentation/widgets/session_edst_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';

export 'package:mobile/features/enp/presentation/ien/ien_document_card.dart'
    show IenDocumentCard;

/// What the "Before you start" card knows. Every field is null until it has been read, and
/// stays null when a read fails: the row then says nothing rather than something false.
class _Checklist {
  const _Checklist({this.edst, this.liveness, this.anchorFresh});
  final EdstDocuments? edst;
  final bool? liveness;
  final bool? anchorFresh;
}

/// The IEN **session hub** (spec §4.17 screen 2): what the notary prepares before the
/// clients sit down, and one row per document with where it is in the seven steps. Tapping a
/// row, or the sticky "Continue" button, opens that document's stepper.
///
/// Built from the same reads the screen always made: the review (or the QuickSign project it
/// owns) and each document's project, so a notary who comes back later resumes in place.
///
/// Reached with a review request id (the appointment detail) or with a QuickSign project id
/// (a row on the In-person sessions tab, which carries no review id; the review is found by
/// the project it owns).
class EnpIenSessionScreen extends ConsumerStatefulWidget {
  const EnpIenSessionScreen({
    super.key,
    required this.sessionEnpEmail,
    this.reviewRequestId,
    this.projectId,
  }) : assert(
         reviewRequestId != null || projectId != null,
         'Open with a review request or a project',
       );

  /// The signed-in notary's email. The project lists them as a signer, so they are
  /// left out of the "extra notaries" count.
  final String sessionEnpEmail;
  final String? reviewRequestId;
  final String? projectId;

  @override
  ConsumerState<EnpIenSessionScreen> createState() =>
      _EnpIenSessionScreenState();
}

class _EnpIenSessionScreenState extends ConsumerState<EnpIenSessionScreen> {
  AppL10n get l10n => context.l10n;

  List<IenDocumentRow> _rows = const [];
  Map<String, IenProject> _projects = const {};
  EnpRecord? _review;
  _Checklist _checklist = const _Checklist();
  bool _loading = true;
  String? _error;
  String? _reviewId;
  bool _needsPrepare = false;
  bool _preparing = false;
  String? _prepareMessage;
  bool _prepareIsInfo = false;
  bool _startingLiveness = false;

  @override
  void initState() {
    super.initState();
    unawaited(Future<void>.microtask(_load));
  }

  Future<void> _load() async {
    if (!mounted) return;
    final l10n = context.l10n;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final api = ref.read(enpAppointmentsClientProvider);
      EnpRecord? review;
      final reviewId = widget.reviewRequestId;
      if (reviewId != null) {
        review = await api.review(reviewId);
      } else {
        final all = await api.reviews();
        for (final candidate in all) {
          final owns = candidate
              .objects('files')
              .any((f) => f['quicksignProjectId'] == widget.projectId);
          if (owns) {
            review = candidate;
            break;
          }
        }
      }
      final rows = review != null
          ? ienDocumentRows(
              review,
              fallbackTitle: (n) => l10n.enpIenDocumentFallback(n),
            )
          : [
              IenDocumentRow(
                projectId: widget.projectId!,
                title: l10n.enpIenDocumentFallback(1),
                notarizationType: 'acknowledgment',
                slots: IenQuoteSlots.fromRoles(const ['enp', 'principal']),
              ),
            ];
      final client = ref.read(enpIenSessionClientProvider);
      final projects = await Future.wait([
        for (final r in rows) client.project(r.projectId),
      ]);
      if (!mounted) return;
      setState(() {
        _review = review;
        _reviewId = review?.id;
        _needsPrepare = projects.any((p) => p.needsPrepare);
        _rows = rows;
        _projects = {for (final p in projects) p.id: p};
      });
      unawaited(_loadChecklist(projects));
    } on Object catch (e) {
      if (mounted) setState(() => _error = enpError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// The three "Before you start" reads. Each stands alone: one that fails leaves its row
  /// unread, never blocks the others, and never blocks the documents.
  Future<void> _loadChecklist(List<IenProject> projects) async {
    final reviewId = _reviewId;
    Future<T?> safe<T>(Future<T> Function() read) async {
      try {
        return await read();
      } on Object {
        return null;
      }
    }

    final String? appointmentId = projects
        .map((p) => p.appointmentId)
        .whereType<String>()
        .where((id) => id.isNotEmpty)
        .firstOrNull;
    final results = await Future.wait<Object?>([
      reviewId == null
          ? Future<Object?>.value()
          : safe(
              () => ref.read(reviewEdstReceiptsClientProvider).list(reviewId),
            ),
      safe(() => ref.read(dailyLivenessClientProvider).status()),
      appointmentId == null
          ? Future<Object?>.value()
          : safe(() => ref.read(enpAnchorClientProvider).status(appointmentId)),
    ]);
    if (!mounted) return;
    final liveness = results[1];
    final anchor = results[2];
    setState(() {
      _checklist = _Checklist(
        edst: results[0] as EdstDocuments?,
        liveness: liveness is SessionLiveness ? liveness.isVerified : null,
        anchorFresh: anchor is EnpAnchorStatus ? anchor.ready : null,
      );
    });
  }

  /// The web's "Initiate Signing Process", above the cards: nothing can be plotted until
  /// each document has a provider project.
  Future<void> _prepare() async {
    if (_preparing) return;
    final l10n = context.l10n;
    setState(() {
      _preparing = true;
      _prepareMessage = null;
    });
    try {
      final client = ref.read(enpIenSessionClientProvider);
      final reviewId = _reviewId;
      if (reviewId != null) {
        await client.prepareReview(reviewId);
      } else {
        await client.initiateProject(widget.projectId!);
      }
      await _load();
      if (mounted) {
        ScaffoldMessenger.maybeOf(
          context,
        )?.showSnackBar(SnackBar(content: Text(l10n.enpIenPrepareDone)));
      }
    } on Object catch (e) {
      final message = enpError(e);
      if (mounted) {
        setState(() {
          _prepareMessage = message;
          // Profile commission gaps are setup guidance, not failures (as on the web).
          _prepareIsInfo = RegExp(
            'roll number and NPN commission number',
            caseSensitive: false,
          ).hasMatch(message);
        });
      }
    } finally {
      if (mounted) setState(() => _preparing = false);
    }
  }

  Future<void> _startLiveness() async {
    if (_startingLiveness) return;
    setState(() => _startingLiveness = true);
    try {
      await ref.read(dailyLivenessControllerProvider.notifier).start();
    } on Object {
      // The anchor step explains a refused start; here the row simply stays as it was.
    } finally {
      if (mounted) setState(() => _startingLiveness = false);
    }
  }

  Future<void> _enterReceipts(EdstDocuments edst) async {
    final reviewId = _reviewId;
    if (reviewId == null) return;
    final reviewed = (_review?.text('detailsReviewedAt') ?? '').isNotEmpty;
    final unsaved = edst.documents.where((d) => !d.isSaved).toList();
    await SessionEdstSheet.show(
      context,
      client: ref.read(reviewEdstReceiptsClientProvider),
      appointmentId: reviewId,
      documents: !reviewed || unsaved.isEmpty ? edst.documents : unsaved,
    );
    if (mounted) await _load();
  }

  /// "Client · time" for the document pages.
  String? get _when {
    final review = _review;
    if (review == null) return null;
    final client = review.clientName;
    final at = _scheduled(review);
    final time = at == null
        ? null
        : MaterialLocalizations.of(
            context,
          ).formatTimeOfDay(TimeOfDay.fromDateTime(at));
    final parts = [if (client.isNotEmpty) client, ?time];
    return parts.isEmpty ? null : parts.join(' · ');
  }

  DateTime? _scheduled(EnpRecord review) {
    for (final key in const [
      'scheduledStart',
      'scheduledAt',
      'startsAt',
      'startTime',
    ]) {
      final at = review.date(key);
      if (at != null) return at;
    }
    return null;
  }

  Future<void> _open(IenDocumentRow row) async {
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (_) => IenDocumentCard(
          key: ValueKey(row.projectId),
          row: row,
          sessionEnpEmail: widget.sessionEnpEmail,
          when: _when,
        ),
      ),
    );
    if (mounted) await _load();
  }

  IenDocProgress? _progressOf(IenDocumentRow row) {
    final p = _projects[row.projectId];
    return p == null
        ? null
        : ienDocProgress(p, row.slots, widget.sessionEnpEmail);
  }

  IenDocumentRow? get _firstUnfinished {
    for (final row in _rows) {
      final progress = _progressOf(row);
      if (progress == null || !progress.isDone) return row;
    }
    return null;
  }

  // ---------------------------------------------------------------- build

  void _showGuide() {
    final l10n = context.l10n;
    unawaited(
      showDialog<void>(
        context: context,
        builder: (BuildContext ctx) => AlertDialog(
          title: Text(l10n.enpIenGuideTitle),
          content: SingleChildScrollView(child: Text(l10n.enpIenGuideBody)),
          actions: <Widget>[
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: Text(MaterialLocalizations.of(ctx).closeButtonLabel),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final first = _firstUnfinished;
    final ready = !_loading && _error == null && _rows.isNotEmpty;
    return Scaffold(
      backgroundColor: Theme.of(context).colorScheme.surface,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.md,
                AppSpacing.xs,
              ),
              child: QPageHeader.pushed(
                title: l10n.enpIenTitle,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.enpAppointments),
                trailing: QHeaderIconButton(
                  icon: Icons.help_outline,
                  tooltip: l10n.enpDailyGuide,
                  onPressed: _showGuide,
                ),
              ),
            ),
            Expanded(
              child: RefreshIndicator(
                onRefresh: _load,
                child: SingleChildScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: QReadableWidth(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_loading && _rows.isEmpty)
                          const QPageListSkeleton(
                            showStatStrip: false,
                            groups: 1,
                            rowsPerGroup: 3,
                          ),
                        if (_error != null)
                          QPageErrorState(message: _error!, onRetry: _load),
                        if (_rows.isNotEmpty) _summary(),
                        if (_needsPrepare) ...[
                          const SizedBox(height: AppSpacing.md),
                          _prepareStep(),
                        ],
                        if (_rows.isNotEmpty) ...[
                          IenSectionLabel(_beforeYouStartLabel(l10n)),
                          _checklistCard(),
                          IenSectionLabel(
                            IenStrings.documentsHeading(l10n, _rows.length),
                          ),
                          _documents(),
                          Padding(
                            padding: const EdgeInsets.only(
                              left: AppSpacing.xs,
                              top: AppSpacing.sm,
                            ),
                            child: Text(
                              IenStrings.hubFootnote(l10n),
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(
                                    color: AppSemanticColors.textSecondary,
                                  ),
                            ),
                          ),
                        ],
                        if (!_loading && _error == null && _rows.isEmpty)
                          QPageEmptyState(
                            icon: Icons.description_outlined,
                            title: l10n.enpIenNoDocuments,
                            hint: l10n.enpIenEmptyHint,
                            actionLabel: l10n.enpIenRetry,
                            onAction: _load,
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
      bottomNavigationBar: !ready
          ? null
          : QStickyFooter(
              children: [
                SizedBox(
                  height: AppSizing.actionHeight,
                  child: FilledButton(
                    onPressed: _preparing
                        ? null
                        : first == null
                        ? () => context.go(
                            '${AppRoutes.enpAppointments}?tab=in-person',
                          )
                        : () => _open(first),
                    child: Text(
                      first == null
                          ? l10n.enpIenCompletedDone
                          : IenStrings.continueWith(l10n, first.title),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
              ],
            ),
    );
  }

  Widget _summary() {
    final theme = Theme.of(context);
    final review = _review;
    final at = review == null ? null : _scheduled(review);
    final witnesses = _rows.fold<int>(
      0,
      (n, r) => n > r.slots.witnesses ? n : r.slots.witnesses,
    );
    final client = review?.clientName ?? '';
    return QSoftCard(
      child: Row(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainerLowest,
              borderRadius: BorderRadius.circular(AppRadius.field),
            ),
            alignment: Alignment.center,
            child: at == null
                ? const ExcludeSemantics(
                    child: Icon(
                      Icons.event_outlined,
                      color: AppSemanticColors.info,
                    ),
                  )
                : Padding(
                    padding: const EdgeInsets.all(4),
                    child: Text(
                      MaterialLocalizations.of(
                        context,
                      ).formatTimeOfDay(TimeOfDay.fromDateTime(at)),
                      textAlign: TextAlign.center,
                      style: theme.textTheme.labelMedium?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (client.isNotEmpty)
                  Text(
                    l10n.enpIenSummaryClientIen(client),
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                Text(
                  IenStrings.summaryLine(l10n, _rows.length, witnesses),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          if (review != null && review.status.isNotEmpty) ...[
            const SizedBox(width: AppSpacing.xs),
            QStatusBadge.enp(label: review.statusLabel, status: review.status),
          ],
        ],
      ),
    );
  }

  Widget _prepareStep() {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    return QSoftCard(
      key: const Key('enp-ien-prepare-card'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            header: true,
            child: Text(
              l10n.enpIenPrepareTitle,
              style: theme.textTheme.titleMedium?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(l10n.enpIenPrepareBody),
          if (_prepareMessage != null) ...[
            const SizedBox(height: AppSpacing.xs),
            Semantics(
              liveRegion: true,
              child: Text(
                _prepareMessage!,
                style: _prepareIsInfo
                    ? null
                    : TextStyle(color: AppSurfaces.formError),
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.xs),
          _preparing
              ? QButton.primary(
                  label: l10n.enpIenPrepareButton,
                  onPressed: _prepare,
                  isLoading: true,
                  loadingLabel: l10n.enpIenPreparingDocuments,
                )
              : FilledButton(
                  onPressed: _prepare,
                  child: Text(l10n.enpIenPrepareButton),
                ),
        ],
      ),
    );
  }

  // ----------------------------------------------------------- checklist

  ({int done, int total}) _checklistProgress() {
    final edst = _checklist.edst;
    final edstDocs = edst?.documents ?? const <EdstDocument>[];
    final reviewed = (_review?.text('detailsReviewedAt') ?? '').isNotEmpty;
    final bool edstDone = edst != null &&
        (edstDocs.isEmpty || (reviewed && edstDocs.every((d) => d.isSaved)));
    final bool livenessDone = _checklist.liveness == true;
    final bool anyPrepared = _projects.values.any((p) => p.prepared);
    final bool locationDone =
        anyPrepared && _checklist.anchorFresh == true;
    int done = 0;
    int total = 0;
    if (_reviewId != null) {
      total += 1;
      if (edstDone) done += 1;
    }
    total += 1;
    if (livenessDone) done += 1;
    total += 1;
    if (locationDone) done += 1;
    return (done: done, total: total);
  }

  String _beforeYouStartLabel(AppL10n l10n) {
    final ({int done, int total}) p = _checklistProgress();
    if (p.total == 0) return IenStrings.beforeYouStart(l10n);
    return l10n.enpIenBeforeDone(p.done, p.total);
  }

  Widget _checklistCard() {
    final edst = _checklist.edst;
    final edstDocs = edst?.documents ?? const <EdstDocument>[];
    final reviewed = (_review?.text('detailsReviewedAt') ?? '').isNotEmpty;
    final edstDone =
        edst != null &&
        (edstDocs.isEmpty || (reviewed && edstDocs.every((d) => d.isSaved)));
    final anyPrepared = _projects.values.any((p) => p.prepared);
    return QSoftGroup(
      dividerInset: AppSpacing.md,
      children: [
        if (_reviewId != null)
          _checkRow(
            icon: edst == null
                ? Icons.help_outline
                : edstDone
                ? Icons.check_circle_outline
                : Icons.error_outline,
            ok: edst == null ? null : edstDone,
            title: edstDone ? IenStrings.edstSaved(l10n) : IenStrings.edstUnknown(l10n),
            subtitle: edst == null
                ? null
                : edstDocs.isEmpty
                ? IenStrings.edstNone(l10n)
                : edstDone
                ? '${edstDocs.length} receipts · reviewed'
                : IenStrings.edstPending(l10n),
            action: edst != null && !edstDone && edst.editable
                ? IenStrings.actionAdd(l10n)
                : null,
            onAction: edst == null ? null : () => _enterReceipts(edst),
          ),
        _checkRow(
          icon: _checklist.liveness == null
              ? Icons.help_outline
              : _checklist.liveness!
              ? Icons.check_circle_outline
              : Icons.error_outline,
          ok: _checklist.liveness,
          title: IenStrings.livenessTitle(l10n),
          subtitle: _checklist.liveness == null
              ? null
              : _checklist.liveness!
              ? IenStrings.livenessDone(l10n)
              : IenStrings.livenessPending(l10n),
          action: _checklist.liveness == false ? IenStrings.actionStart(l10n) : null,
          onAction: _startingLiveness ? null : _startLiveness,
        ),
        _checkRow(
          icon: _checklist.anchorFresh == true
              ? Icons.check_circle_outline
              : Icons.location_off_outlined,
          ok: anyPrepared ? _checklist.anchorFresh : null,
          title: IenStrings.locationTitle(l10n),
          subtitle: !anyPrepared
              ? IenStrings.locationNeedsPrepare(l10n)
              : _checklist.anchorFresh == true
              ? IenStrings.locationSet(l10n)
              : IenStrings.locationPending(l10n),
          action: anyPrepared && _checklist.anchorFresh != true
              ? IenStrings.actionSet(l10n)
              : null,
          onAction: () {
            final prepared = _rows.firstWhere(
              (r) => _projects[r.projectId]?.prepared ?? false,
              orElse: () => _rows.first,
            );
            unawaited(_open(prepared));
          },
        ),
      ],
    );
  }

  Widget _checkRow({
    required IconData icon,
    required bool? ok,
    required String title,
    required String? subtitle,
    required String? action,
    required VoidCallback? onAction,
  }) {
    final theme = Theme.of(context);
    final Color tint = ok == true
        ? AppSemanticColors.success
        : ok == false
        ? const Color(0xFF7A3A06)
        : AppSemanticColors.textSecondary;
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.sm),
      child: Row(
        children: [
          IenIconTile(icon: icon, color: tint),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Semantics(
              container: true,
              label: [title, ?subtitle].join(', '),
              excludeSemantics: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (subtitle != null)
                    Text(
                      subtitle,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: AppSemanticColors.textSecondary,
                      ),
                    ),
                ],
              ),
            ),
          ),
          if (action != null)
            OutlinedButton(
              onPressed: onAction,
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(64, AppSizing.minTouchTarget),
              ),
              child: Text(action),
            ),
        ],
      ),
    );
  }

  // ----------------------------------------------------------- documents

  Widget _documents() => QSoftGroup(
    dividerInset: AppSpacing.md,
    children: [for (final row in _rows) _documentRow(row)],
  );

  Widget _documentRow(IenDocumentRow row) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final progress = _progressOf(row);
    // Per-document pills (mockup 09): only the first unfinished is "Next"; every other
    // unfinished document is "Waiting" (its own step bar still shows). Done stays Done.
    // "Waiting" also covers parties-signing on the first unfinished when links are out.
    final firstId = _firstUnfinished?.projectId;
    final (String pill, IenCalloutTone tone) = progress == null
        ? ('', IenCalloutTone.info)
        : progress.isDone
        ? (l10n.enpIenStatusDone, IenCalloutTone.success)
        : row.projectId == firstId && !progress.waiting
        ? (l10n.enpIenStatusNext, IenCalloutTone.info)
        : (l10n.enpIenStatusWaiting, IenCalloutTone.warning);
    final stepText = progress == null
        ? null
        : IenStrings.stepOf(l10n, 
            progress.stepNumber,
            IenDocProgress.total,
            progress.label(l10n),
          );
    return Semantics(
      button: true,
      container: true,
      label: [row.title, if (progress != null) '$pill, $stepText'].join(', '),
      excludeSemantics: true,
      child: InkWell(
        onTap: () => _open(row),
        child: ConstrainedBox(
          constraints: const BoxConstraints(
            minHeight: AppSizing.minTouchTarget,
          ),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              children: [
                const IenIconTile(icon: Icons.description_outlined),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        row.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      if (progress != null) ...[
                        const SizedBox(height: 4),
                        Wrap(
                          spacing: AppSpacing.xs,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            IenPill(label: pill, tone: tone),
                            Text(
                              stepText!,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: AppSemanticColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                        // Progress UI lives in QVerticalStepper on the document
                        // page only (clean-layout §2.10 — one stepper).
                      ],
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right, color: AppPalette.royalBlue),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
