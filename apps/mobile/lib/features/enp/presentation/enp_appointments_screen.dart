import 'dart:async';
import 'package:mobile/features/enp/presentation/deck_turn_countdown.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/enp/presentation/enp_ctc_note.dart';
import 'package:mobile/features/enp/presentation/enp_ien_session_screen.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'dart:io';
import 'dart:ui' show ImageFilter;
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart'
    show currentProfileProvider;
import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/features/enp/presentation/calendar/enp_appointments_calendar_view.dart';
import 'package:mobile/features/enp/presentation/enp_proof_waiting_badge.dart';

/// The row's booked document, for the notary's signing link. Null lets the sign page use the
/// appointment's first booked document (IEN-8).
String? _documentFileOf(EnpRecord row) {
  final id = row.text('documentFileId');
  return id.isEmpty ? null : id;
}

class EnpAppointmentsScreen extends StatelessWidget {
  const EnpAppointmentsScreen({
    super.key,
    required this.profile,
    this.initialTab = 1,
  });
  final int initialTab;
  final UserProfile profile;
  @override
  Widget build(BuildContext context) => Theme(
    data: EnpTheme.from(Theme.of(context)),
    child: _EnpAppointmentsBody(profile: profile, initialTab: initialTab),
  );
}

/// One review request or appointment on the ENP's detail screen, with the inbox's own
/// actions, for a row opened from outside the inbox (the Documents list).
class EnpRecordDetailScreen extends ConsumerWidget {
  const EnpRecordDetailScreen({
    super.key,
    required this.id,
    required this.review,
  });
  final String id;
  final bool review;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<UserProfile?> profile = ref.watch(currentProfileProvider);
    final UserProfile? held = profile.value;
    if (held == null) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(
          child: profile.isLoading
              ? const CircularProgressIndicator()
              : TextButton(
                  onPressed: () => ref.invalidate(currentProfileProvider),
                  child: Text(context.l10n.shellRetryAction),
                ),
        ),
      );
    }
    return Theme(
      data: EnpTheme.from(Theme.of(context)),
      child: _EnpAppointmentsBody(
        profile: held,
        initialTab: review ? 1 : 0,
        detail: (id: id, review: review),
      ),
    );
  }
}

/// ENP inbox. All data and mutations use the app's existing authenticated Dio.
class _EnpAppointmentsBody extends ConsumerStatefulWidget {
  const _EnpAppointmentsBody({
    required this.profile,
    required this.initialTab,
    this.detail,
  });
  final int initialTab;

  /// Set to show only that record's detail screen: no inbox is fetched or polled.
  final ({String id, bool review})? detail;
  final UserProfile profile;
  @override
  ConsumerState<_EnpAppointmentsBody> createState() =>
      _EnpAppointmentsScreenState();
}

class _EnpAppointmentsScreenState extends ConsumerState<_EnpAppointmentsBody>
    with WidgetsBindingObserver {
  int _tab = 1, _page = 1, _pages = 1, _generation = 0;
  String _status = 'all';
  UploadPeriod _period = UploadPeriod.all;
  bool _loading = true;

  /// List / calendar toggle (ENP spec §3.2). The calendar is built out by a later phase.
  bool _calendar = false;
  Timer? _pollTimer, _eventDebounce;
  bool _refreshQueued = false;
  bool _fetching = false;
  bool _foreground = true;

  bool get _visible =>
      mounted &&
      _foreground &&
      TickerMode.valuesOf(context).enabled &&
      (ModalRoute.of(context)?.isCurrent ?? true);

  void _refreshQuietly() {
    if (!_visible) return;
    if (_fetching) {
      _refreshQueued = true;
      return;
    }
    unawaited(_load(silent: true));
  }

  void _onServerUpdate() {
    _eventDebounce?.cancel();
    _eventDebounce = Timer(const Duration(milliseconds: 250), _refreshQuietly);
  }

  List<EnpRecord> _rows = [];
  Map<String, int> _counts = {};
  Set<String> _ctcIds = {};
  String? _error;
  final Set<String> _busy = {};
  final Map<String, Future<Map<String, dynamic>>> _estimates = {};

  /// The last estimate that arrived for each record. `_load` drops [_estimates] on every
  /// refresh (a 20 second poll and every server event), and each drop sent the card back
  /// to "Loading estimate…" while the same figure was re-fetched. The card keeps showing
  /// this until the new answer replaces it.
  final Map<String, Map<String, dynamic>> _lastEstimates = {};
  EnpAppointmentsClient get _api => ref.read(enpAppointmentsClientProvider);
  @override
  void initState() {
    super.initState();
    _tab = widget.initialTab;
    WidgetsBinding.instance.addObserver(this);
    if (widget.detail != null) return;
    unawaited(_load());
    _pollTimer = Timer.periodic(
      const Duration(seconds: 20),
      (_) => _refreshQuietly(),
    );
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _eventDebounce?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) {
      ref.invalidate(enpAppointmentEventsProvider);
      _refreshQuietly();
    }
  }

  @override
  void didUpdateWidget(_EnpAppointmentsBody oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialTab != widget.initialTab) {
      _changeTab(widget.initialTab);
    }
    if (oldWidget.profile.id != widget.profile.id ||
        oldWidget.profile.appointmentsModuleEnabled !=
            widget.profile.appointmentsModuleEnabled) {
      ref.invalidate(enpAppointmentEventsProvider);
      _fetching = false;
      _refreshQueued = false;
      _rows = [];
      _counts = {};
      _estimates.clear();
      unawaited(_load());
    }
  }

  Future<void> _load({bool silent = false}) async {
    if (widget.detail != null) return;
    final generation = ++_generation;
    if (!widget.profile.isEnp || !widget.profile.appointmentsModuleEnabled) {
      if (mounted) setState(() => _loading = false);
      return;
    }
    _fetching = true;
    setState(() {
      if (!silent) _loading = true;
      _error = null;
    });
    try {
      List<EnpRecord> rows;
      Map<String, int> counts = {};
      int pages = 1;
      if (_tab == 1) {
        rows = (await _api.reviews())
            .where(
              (r) =>
                  r.text('clientId') != widget.profile.id &&
                  (widget.profile.accountRoleBadge != 'lawyer' ||
                      r.isConsultation),
            )
            .toList();
        rows.sort((a, b) => b.text('createdAt').compareTo(a.text('createdAt')));
      } else if (_tab == 0) {
        final result = await _api.sessions(page: _page, status: _status);
        rows = sessionsNewestFirst(sessionsForDisplay(result.items));
        counts = result.counts;
        pages = result.totalPages;
      } else {
        rows = await _api.inPerson();
        rows.sort((a, b) => b.text('updatedAt').compareTo(a.text('updatedAt')));
      }
      // Read with the rows, so a CTC's appointment never shows actions for a moment.
      // A failed read fails the load: better no list than a CTC with live buttons.
      var ctcIds = <String>{};
      if (_tab == 2 ? rows.isNotEmpty : _tab == 0 && rows.any(mayBeCtc)) {
        ctcIds = ctcLinkedIds(await _api.reviews());
      }
      if (!mounted || generation != _generation) return;
      setState(() {
        _ctcIds = ctcIds;
        _rows = rows;
        _counts = counts;
        _pages = pages;
        _estimates.clear();
      });
    } catch (e) {
      if (mounted && generation == _generation) {
        setState(() => _error = enpError(e));
      }
    } finally {
      if (mounted && generation == _generation) {
        _fetching = false;
        setState(() => _loading = false);
        if (_refreshQueued) {
          _refreshQueued = false;
          _refreshQuietly();
        }
      }
    }
  }

  void _changeTab(int tab) {
    if (tab == _tab) return;
    setState(() {
      _tab = tab;
      _status = 'all';
      _page = 1;
      _rows = [];
      _counts = {};
    });
    unawaited(_load());
  }

  /// Shows a snackbar, resolving its words only once the screen is known to be mounted,
  /// so a call after an `await` never reads a stale [BuildContext].
  void _say(String Function(AppL10n l10n) message) {
    if (mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(message(context.l10n))));
    }
  }

  bool _blocked(EnpRecord r) => enpCommissionBlocks(widget.profile, r);

  /// Opens the in-person preparation screen for a QuickSign row (IEN-6, PAL-138).
  /// Rows on this tab are QuickSign projects, so the row id is the project id.
  Future<void> _prepare(EnpRecord row) async {
    await Navigator.of(context, rootNavigator: true).push<void>(
      QPage.imperative<void>(
        builder: (_) => Theme(
          data: EnpTheme.from(Theme.of(context)),
          child: EnpIenSessionScreen(
            sessionEnpEmail: widget.profile.email,
            projectId: row.id,
          ),
        ),
      ),
    );
    if (mounted) unawaited(_load());
  }

  Future<void> _act(String key, Future<void> Function() action) async {
    if (_busy.contains(key)) return;
    setState(() => _busy.add(key));
    try {
      await action();
    } catch (e) {
      _say((_) => enpError(e));
    } finally {
      if (mounted) setState(() => _busy.remove(key));
    }
  }

  Future<void> _quote(EnpRecord row) async {
    if (!mounted) return;
    await Navigator.of(context).push<bool>(
      QPage.imperative<bool>(
        builder: (_) => EnpQuoteSheet(
          record: row,
          loadDocumentTypes: () => _api.quoteDocumentTypes(row),
          loadSavedExternalPayment: _api.savedExternalPayment,
          loadBillingCompanies: _api.billingCompanies,
          onSend: (body) async {
            await _api.reviewAction(row.id, 'send-quote', body);
          },
        ),
      ),
    );
    if (mounted) await _load();
  }

  /// Decline this notary's exclusive deck turn; the pool rotates immediately.
  Future<void> _pass(EnpRecord row) => _act(row.id, () async {
    await _api.passDeckOffer(row.id);
    await _load();
    _say((l10n) => l10n.enpApptsPassedToNext);
  });

  Future<void> _claim(EnpRecord row) => _act(row.id, () async {
    final fresh = await _api.review(row.id);
    if (!fresh.canClaim || _blocked(fresh)) {
      await _load();
      _say((l10n) => l10n.enpApptsThisUploadIsNo);
      return;
    }
    final estimate = await _api.estimate(row.id);
    if ((estimate['totalTokens'] as num) >
            (estimate['availableTokens'] as num) ||
        (estimate['tokenDebt'] as num) > 0) {
      _say((l10n) => l10n.enpApptsYouNeedMoreQredits);
      return;
    }
    final claimed = await _api.claim(row.id);
    if (!mounted) return;
    setState(() => _status = 'pending');
    await _load();
    if (mounted) {
      _say((l10n) => l10n.enpApptsUploadApprovedSendYour);
      await _quote(claimed);
    }
  });
  Future<void> _message(EnpRecord row) => _act(row.id, () async {
    final conversation = await ref
        .read(qChatProvider)
        .open(row.text('clientId'));
    if (mounted) {
      await context.push(
        '${AppRoutes.messages}?conversation=${Uri.encodeComponent(conversation.id)}',
      );
    }
  });
  Future<String?> _reason(String title) async {
    final controller = TextEditingController();
    final form = GlobalKey<FormState>();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: Form(
          key: form,
          child: TextFormField(
            controller: controller,
            autofocus: true,
            maxLength: 2000,
            maxLines: 3,
            decoration: InputDecoration(labelText: ctx.l10n.enpApptsReason),
            validator: (v) => v == null || v.trim().isEmpty
                ? context.l10n.enpApptsEnterAReason
                : null,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(ctx.l10n.enpApptsKeepRequest),
          ),
          FilledButton(
            onPressed: () {
              if (form.currentState!.validate()) {
                Navigator.pop(ctx, controller.text.trim());
              }
            },
            child: Text(ctx.l10n.enpApptsConfirm),
          ),
        ],
      ),
    );
    // The dialog transition may still read its controller after pop.
    await Future<void>.delayed(const Duration(milliseconds: 300));
    controller.dispose();
    return reason;
  }

  Future<void> _reject(EnpRecord row) async {
    final reason = await _reason(
      row.status == 'quote_sent'
          ? context.l10n.enpApptsCancelThisQuote
          : context.l10n.enpApptsRejectThisRequest,
    );
    if (reason == null || !mounted) return;
    await _act(row.id, () async {
      await _api.reviewAction(row.id, 'reject', {'rejectionReason': reason});
      await _load();
      _say((l10n) => l10n.enpApptsRequestReleasedBackTo);
    });
  }

  Future<void> _file(Map<String, dynamic> file, {bool download = false}) =>
      _act('file:${file['fileObjectId']}', () async {
        final bytes = await _api.file(file['fileObjectId'] as String);
        if (!mounted) return;
        final name = file['displayName'] as String? ?? 'document.pdf';
        if (download) {
          final box = context.findRenderObject() as RenderBox?;
          await SharePlus.instance.share(
            ShareParams(
              files: [
                XFile.fromData(
                  bytes,
                  mimeType: file['mimeType'] as String? ?? 'application/pdf',
                ),
              ],
              fileNameOverrides: [name.replaceAll(RegExp(r'[/\\]'), '_')],
              sharePositionOrigin: box == null
                  ? null
                  : box.localToGlobal(Offset.zero) & box.size,
            ),
          );
          return;
        }
        if ((file['mimeType'] as String? ?? '').startsWith('image/')) {
          await Navigator.of(context).push<void>(
            QPage.imperative<void>(
              builder: (ctx) => Scaffold(
                appBar: AppBar(title: Text(name)),
                body: Center(
                  child: InteractiveViewer(
                    child: Image.memory(
                      bytes,
                      semanticLabel: ctx.l10n.enpApptsDocumentImageLabel(name),
                    ),
                  ),
                ),
              ),
            ),
          );
          return;
        }
        final directory = await (await getTemporaryDirectory()).createTemp(
          'enp-review-',
        );
        try {
          final local = File('${directory.path}/document.pdf');
          await local.writeAsBytes(bytes, flush: true);
          if (!mounted) return;
          await Navigator.of(context).push<void>(
            QPage.imperative<void>(
              builder: (ctx) => Scaffold(
                body: NotarizedPdfViewerScreen(
                  path: local.path,
                  title: name,
                  onBack: () => Navigator.pop(ctx),
                ),
              ),
            ),
          );
        } finally {
          await directory.delete(recursive: true);
        }
      });
  Future<void> _sessionQuote(EnpRecord row) => _act(row.id, () async {
    final files = await _api.attachments(row.id);
    if (!mounted) return;
    await Navigator.of(context).push<bool>(
      QPage.imperative<bool>(
        builder: (_) => EnpQuoteSheet(
          record: EnpRecord({
            ...row.data,
            'files': files
                .map(
                  (f) => {
                    ...f,
                    'displayName':
                        f['documentName'] ??
                        f['documentType'] ??
                        context.l10n.enpApptsDocument,
                  },
                )
                .toList(),
          }),
          bookingQuote: true,
          loadDocumentTypes: () =>
              _api.quoteDocumentTypes(row, bookingQuote: true),
          loadSavedExternalPayment: _api.savedExternalPayment,
          loadBillingCompanies: _api.billingCompanies,
          onSend: (body) => _api.quoteSession(row.id, body),
        ),
      ),
    );
    if (mounted) await _load();
  });
  Future<void> _confirmSession(EnpRecord row) async {
    final accepted = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(ctx.l10n.enpApptsConfirmTitle),
        content: Text(
          ctx.l10n.enpApptsConfirmBody(
            row.clientName,
            _date(row.date('scheduledAt')),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(ctx.l10n.commonBack),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(ctx.l10n.enpApptsConfirm),
          ),
        ],
      ),
    );
    if (accepted != true || !mounted) return;
    await _act(row.id, () async {
      await _api.confirmSession(row.id);
      await _load();
      _say((l10n) => l10n.enpApptsAppointmentConfirmed);
    });
  }

  Future<void> _cancelSession(EnpRecord row) async {
    final reasons = {
      'schedule_conflict': context.l10n.enpApptsScheduleConflict,
      'client_unresponsive': context.l10n.enpApptsClientUnresponsive,
      'incomplete_documents': context.l10n.enpApptsIncompleteDocuments,
      'cannot_notarize': context.l10n.enpApptsCannotNotarizeThisInstrument,
      'personal_emergency': context.l10n.enpApptsPersonalEmergency,
      'other': context.l10n.enpApptsOther,
    };
    String? selected;
    final other = TextEditingController();
    final form = GlobalKey<FormState>();
    final result = await showDialog<Map<String, String>>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => AlertDialog(
          title: Text(ctx.l10n.enpApptsCancelAppointment),
          content: SingleChildScrollView(
            child: Form(
              key: form,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(ctx.l10n.enpApptsCancelBody(row.clientName, row.title)),
                  const SizedBox(height: AppSpacing.md),
                  DropdownButtonFormField<String>(
                    isExpanded: true,
                    decoration: InputDecoration(
                      labelText: ctx.l10n.enpApptsReason,
                    ),
                    items: reasons.entries
                        .map(
                          (e) => DropdownMenuItem(
                            value: e.key,
                            child: Text(e.value),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => update(() => selected = v),
                    validator: (v) =>
                        v == null ? context.l10n.enpApptsSelectAReason : null,
                  ),
                  if (selected == 'other')
                    TextFormField(
                      controller: other,
                      maxLines: 3,
                      maxLength: 2000,
                      decoration: InputDecoration(
                        labelText: ctx.l10n.enpApptsTellUsMore,
                      ),
                      validator: (v) => v == null || v.trim().isEmpty
                          ? context.l10n.enpApptsEnterAReason
                          : null,
                    ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text(ctx.l10n.enpApptsKeepAppointment),
            ),
            FilledButton(
              onPressed: () {
                if (form.currentState!.validate()) {
                  Navigator.pop(ctx, {
                    'reason': selected == 'other'
                        ? other.text.trim()
                        : reasons[selected]!,
                    'reasonCode': selected!,
                  });
                }
              },
              child: Text(ctx.l10n.enpApptsCancelAppointment),
            ),
          ],
        ),
      ),
    );
    await Future<void>.delayed(const Duration(milliseconds: 300));
    other.dispose();
    if (result == null || !mounted) return;
    await _act(row.id, () async {
      await _api.cancelSession(
        row.id,
        result['reason']!,
        reasonCode: result['reasonCode']!,
      );
      await _load();
      _say((l10n) => l10n.enpApptsAppointmentCancelled);
    });
  }

  Future<void> _details(EnpRecord row) async {
    final tab = _tab;
    if (tab != 2 || row.text('appointmentId').isNotEmpty) {
      await Navigator.of(context).push<void>(
        QPage.imperative<void>(
          builder: (_) => Theme(
            data: EnpTheme.from(Theme.of(context)),
            child: EnpAppointmentDetailScreen(
              id: tab == 2 ? row.text('appointmentId') : row.id,
              review: tab == 1,
              profile: widget.profile,
              onClaim: _claim,
              onQuote: _quote,
              onCancel: _cancelSession,
              fileBuilder: _fileTile,
            ),
          ),
        ),
      );
      if (mounted) await _load();
      return;
    }
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (ctx) => Scaffold(
          appBar: AppBar(title: Text(ctx.l10n.enpApptsDetailsTitle)),
          body: ListView(
            padding: const EdgeInsets.all(AppSpacing.md),
            children: [
              Text(row.title, style: Theme.of(ctx).textTheme.headlineSmall),
              const SizedBox(height: AppSpacing.md),
              _badge(row.statusLabel),
              const SizedBox(height: AppSpacing.md),
              if (row.clientName.isNotEmpty)
                Text(ctx.l10n.enpApptsDetailClient(row.clientName)),
              Text(ctx.l10n.enpApptsDetailSession(row.modeLabel)),
              for (final key in ['scheduledAt', 'createdAt', 'updatedAt'])
                if (row.date(key) != null)
                  Text(
                    '${{'scheduledAt': ctx.l10n.enpApptsDateLabelScheduled, 'createdAt': ctx.l10n.enpApptsDateLabelUploaded, 'updatedAt': ctx.l10n.enpApptsDateLabelUpdated}[key]}: ${_date(row.date(key))}',
                  ),
              if (row.data['quoteTotalPhp'] != null)
                Text(
                  ctx.l10n.enpApptsDetailQuotedTotal(
                    row.number('quoteTotalPhp').toString(),
                  ),
                ),
              for (final key in [
                'note',
                'description',
                'notes',
                'quoteNotes',
                'rejectionReason',
                'declineReason',
                'location',
              ])
                if (row.text(key).isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: AppSpacing.xs,
                    ),
                    child: Text(row.text(key)),
                  ),
              if (tab == 2) ...[
                const Divider(),
                Text(
                  ctx.l10n.enpApptsSigningProgress,
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                ...row
                    .objects('signatories')
                    .map(
                      (s) => ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(
                          s['signedAt'] == null
                              ? Icons.schedule
                              : Icons.check_circle_outline,
                        ),
                        title: Text(
                          s['name'] as String? ??
                              s['email'] as String? ??
                              context.l10n.enpApptsSigner,
                        ),
                        subtitle: Text(
                          ctx.l10n.enpApptsSignerRoleStatus(
                            '${s['role']}',
                            s['signedAt'] == null
                                ? ctx.l10n.enpApptsPending
                                : ctx.l10n.vidDocsStateSigned,
                          ),
                        ),
                      ),
                    ),
                OutlinedButton.icon(
                  onPressed: () => _file({
                    'fileObjectId': row.text('documentFileId'),
                    'displayName': '${row.title}.pdf',
                    'mimeType': 'application/pdf',
                  }),
                  icon: const Icon(Icons.description_outlined),
                  label: Text(ctx.l10n.enpApptsReviewDocument),
                ),
                if (_isCtcSession(row))
                  const EnpCtcNote()
                else
                  FilledButton(
                    onPressed: () => _prepare(row),
                    child: Text(ctx.l10n.enpApptsPrepareSession),
                  ),
                if (!_isCtcSession(row) && row.text('appointmentId').isNotEmpty)
                  OutlinedButton(
                    onPressed: () => openAppointmentSigning(
                      context,
                      ref,
                      row.text('appointmentId'),
                      documentFileId: _documentFileOf(row),
                      role: ienSigningRoleNotary,
                    ),
                    child: Text(ctx.l10n.enpApptsOpenSigning),
                  ),
                if (row.text('appointmentId').isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: AppSpacing.md,
                    ),
                    child: Text(ctx.l10n.enpApptsSessionPreparing),
                  ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  String _date(DateTime? d) =>
      d == null ? '—' : DateFormat('MMM d, yyyy · h:mm a').format(d);

  /// Web's status pills: waiting is a blue wash, review is amber, approved green,
  /// confirmed blue, a sent quote grey, and a closed request only outlined.
  Widget _badge(String label, {bool outlined = false, String? status}) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final (Color fill, Color ink) = switch (status) {
      'open' => (AppPalette.lightBlue, scheme.primary),
      'pending' => (AppSemanticColors.warning, AppPalette.white),
      'quote_sent' => (AppPalette.warmGray, AppPalette.navy),
      'approved' ||
      'in_session' => (AppSemanticColors.success, AppPalette.white),
      'completed' || 'ended' => (
        AppSemanticColors.successContainer,
        AppSemanticColors.success,
      ),
      'rejected' ||
      'declined' ||
      'cancelled' => (AppPalette.white, scheme.onSurface),
      _ when outlined => (AppPalette.white, scheme.onSurface),
      _ => (scheme.primary, scheme.onPrimary),
    };
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.xs,
        vertical: AppSpacing.xxs,
      ),
      decoration: BoxDecoration(
        color: fill,
        border: fill == AppPalette.white
            ? Border.all(color: EnpTheme.border)
            : null,
        borderRadius: AppRadius.pillAll,
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: AppTypeScale.sizeMicro,
          fontWeight: FontWeight.w500,
          color: ink,
        ),
      ),
    );
  }

  /// The "Proof submitted" badge for a quoted request, or null when nothing can be
  /// waiting. Same id rule as the detail screen: a review's payment lives on its
  /// `quoteAppointmentId`, a booking's on its own id.
  Widget? _proofBadge(EnpRecord row, {required bool review}) {
    if (row.status != 'quote_sent') return null;
    final id = review ? row.text('quoteAppointmentId') : row.id;
    if (id.isEmpty) return null;
    return EnpProofWaitingBadge(
      key: ValueKey('proof-badge-$id'),
      appointmentId: id,
      badge: _badge,
    );
  }

  Widget _cardHeading(String title, IconData icon) =>
      Text(title, style: Theme.of(context).textTheme.titleMedium);

  Future<void> _showFilters(
    Map<String, String> statuses,
    Map<String, int> counts,
  ) async {
    final selected = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: AppPalette.white,
      shape: const RoundedRectangleBorder(
        side: BorderSide(color: EnpTheme.accent),
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppRadius.card),
        ),
      ),
      builder: (sheet) => BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 3, sigmaY: 3),
        child: SafeArea(
          top: false,
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(sheet).height * .8,
            ),
            child: SingleChildScrollView(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            _tab == 1
                                ? context.l10n.enpApptsFilterUploads
                                : context.l10n.enpApptsFilterSessions,
                            style: TextStyle(
                              fontSize: AppTypeScale.bodyMedium.fontSize,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ),
                        IconButton(
                          tooltip: context.l10n.enpApptsCloseFilters,
                          onPressed: () => Navigator.pop(sheet),
                          icon: const Icon(Icons.close, size: 18),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.lg),
                    for (final status in statuses.entries)
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                        child: Material(
                          color: AppPalette.white,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(
                              AppRadius.control,
                            ),
                            side: const BorderSide(color: EnpTheme.border),
                          ),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(
                              AppRadius.control,
                            ),
                            onTap: () => Navigator.pop(sheet, status.key),
                            child: Semantics(
                              selected: _status == status.key,
                              inMutuallyExclusiveGroup: true,
                              child: Padding(
                                padding: const EdgeInsets.all(AppSpacing.sm),
                                child: Row(
                                  children: [
                                    Container(
                                      width: AppSpacing.lg,
                                      height: 20,
                                      decoration: BoxDecoration(
                                        color: _status == status.key
                                            ? EnpTheme.primary
                                            : AppPalette.white,
                                        border: Border.all(
                                          color: EnpTheme.border,
                                        ),
                                        borderRadius: BorderRadius.circular(
                                          AppRadius.control,
                                        ),
                                      ),
                                      child: _status == status.key
                                          ? const Icon(
                                              Icons.check,
                                              color: AppPalette.white,
                                              size: 14,
                                            )
                                          : null,
                                    ),
                                    const SizedBox(width: AppSpacing.sm),
                                    Expanded(
                                      child: Text(
                                        status.value,
                                        style: TextStyle(
                                          fontSize:
                                              AppTypeScale.caption.fontSize,
                                        ),
                                      ),
                                    ),
                                    if (counts.containsKey(status.key))
                                      _badge('${counts[status.key]}'),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
    if (!mounted || selected == null) return;
    setState(() {
      _status = selected;
      _page = 1;
      if (_tab == 0) _rows = [];
    });
    if (_tab == 0) unawaited(_load());
  }

  Widget _tabs() {
    final tabs = {
      0: context.l10n.enpApptsSessions,
      1: context.l10n.enpApptsDocumentReviews,
      2: context.l10n.enpApptsInPersonSession,
    };
    // At large text the three tabs cannot share one row: "Sessions" was shrunk to fit its
    // narrow segment while the other two grew (MQA-10, iOS 11/3 at 200%). Stacked, each
    // takes the full width at the reader's size.
    final stacked = MediaQuery.textScalerOf(context).scale(1) >= 1.5;
    Widget tab(int key, String label) => Semantics(
      selected: _tab == key,
      child: TextButton(
        style: TextButton.styleFrom(
          foregroundColor: _tab == key
              ? Theme.of(context).colorScheme.onPrimary
              : EnpTheme.muted,
          backgroundColor: _tab == key
              ? Theme.of(context).colorScheme.primary
              : Colors.transparent,
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.xs,
            vertical: AppSpacing.xs,
          ),
        ),
        onPressed: () => _changeTab(key),
        // MQA-10: the first segment is narrower than "Sessions" with its
        // padding on a 375 dp phone, and a plain Text split the word.
        child: QWordSafeText(label, textAlign: TextAlign.center),
      ),
    );
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.xxs),
        decoration: BoxDecoration(
          color: AppPalette.warmGray,
          borderRadius: BorderRadius.circular(AppRadius.card),
        ),
        child: stacked
            ? Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final entry in tabs.entries) tab(entry.key, entry.value),
                ],
              )
            : Row(
                mainAxisSize: MainAxisSize.max,
                children: [
                  for (final entry in tabs.entries)
                    Flexible(
                      flex: entry.key == 0 ? 7 : 13,
                      child: tab(entry.key, entry.value),
                    ),
                ],
              ),
      ),
    );
  }

  Widget _uploaded() => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    child: Row(
      children: [
        Text(
          context.l10n.enpApptsUploaded,
          style: const TextStyle(
            color: EnpTheme.muted,
            fontSize: AppTypeScale.sizeCompact,
          ),
        ),
        const SizedBox(width: AppSpacing.xs),
        for (final entry in {
          UploadPeriod.all: context.l10n.enpApptsAllTime,
          UploadPeriod.today: context.l10n.enpApptsToday,
          UploadPeriod.yesterday: context.l10n.enpApptsYesterday,
          UploadPeriod.week: context.l10n.enpApptsPastWeek,
        }.entries)
          Padding(
            padding: const EdgeInsets.only(right: AppSpacing.xxs),
            child: TextButton(
              style: TextButton.styleFrom(
                backgroundColor: _period == entry.key
                    ? EnpTheme.primary
                    : Colors.transparent,
                foregroundColor: _period == entry.key
                    ? AppPalette.white
                    : Theme.of(context).colorScheme.onSurface,
              ),
              onPressed: () => setState(() => _period = entry.key),
              child: Text(entry.value),
            ),
          ),
      ],
    ),
  );

  void _guides() => showModalBottomSheet<void>(
    context: context,
    useSafeArea: true,
    builder: (ctx) => Padding(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            ctx.l10n.enpApptsGuideTitle,
            style: Theme.of(ctx).textTheme.titleLarge,
          ),
          const SizedBox(height: AppSpacing.md),
          Text(ctx.l10n.enpApptsGuideBody),
          const SizedBox(height: AppSpacing.md),
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(ctx.l10n.enpApptsClose),
          ),
        ],
      ),
    ),
  );
  Widget _fileTile(Map<String, dynamic> f) => Container(
    margin: const EdgeInsets.only(top: AppSpacing.xs),
    padding: const EdgeInsets.all(AppSpacing.sm),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLow,
      borderRadius: BorderRadius.circular(AppRadius.control),
      border: Border.all(color: EnpTheme.border),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Container(
              padding: const EdgeInsets.all(AppSpacing.xs),
              decoration: const BoxDecoration(
                color: AppSemanticColors.errorContainer,
                borderRadius: AppRadius.controlAll,
              ),
              child: const Icon(
                Icons.picture_as_pdf_outlined,
                size: AppSizing.iconSm,
                color: AppSemanticColors.error,
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Text(
                f['displayName'] as String? ?? context.l10n.enpApptsDocument,
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
            ),
          ],
        ),
        // FLOW-5: the client's purpose, as the quote sheet and web's card show it. It is
        // what the notarial register records, so the notary reads it before quoting.
        if ((f['purposeOfNotarization'] as String? ?? '').trim().isNotEmpty)
          Text(
            context.l10n.enpQuotePurpose(
              (f['purposeOfNotarization'] as String).trim(),
            ),
          ),
        Text(
          context.l10n.enpApptsFileSizeKb(
            ((f['sizeBytes'] as num? ?? 0) / 1024).toStringAsFixed(1),
          ),
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: AppSpacing.xs),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: _busy.contains('file:${f['fileObjectId']}')
                    ? null
                    : () => _file(f),
                child: Text(context.l10n.enpApptsReview),
              ),
            ),
            IconButton(
              tooltip: context.l10n.enpApptsDownloadShare,
              onPressed: _busy.contains('file:${f['fileObjectId']}')
                  ? null
                  : () => _file(f, download: true),
              icon: const Icon(Icons.download_outlined),
            ),
          ],
        ),
      ],
    ),
  );

  /// How long the Qredit estimate may take before the card says it is unavailable.
  ///
  /// The shared client times a request out after ten seconds, but a response that is not
  /// the estimate (no `totalTokens`, a `breakdown` that is not a list) used to throw inside
  /// the card's builder, and nothing at all bounded a request the client never gave up on.
  /// The card now always ends in a value or in "unavailable, try again".
  static const Duration _estimateTimeout = Duration(seconds: 15);

  Future<Map<String, dynamic>> _loadEstimate(String id) =>
      _api.estimate(id).timeout(_estimateTimeout).then((estimate) {
        if (estimate['totalTokens'] is! num ||
            estimate['availableTokens'] is! num ||
            (estimate['breakdown'] != null && estimate['breakdown'] is! List)) {
          throw const FormatException('Unexpected Qredit estimate');
        }
        _lastEstimates[id] = estimate;
        return estimate;
      });

  Widget _qredits(EnpRecord r) {
    if (!['open', 'pending', 'quote_sent', 'approved'].contains(r.status)) {
      return const SizedBox.shrink();
    }
    final future = _estimates.putIfAbsent(r.id, () => _loadEstimate(r.id));
    return FutureBuilder<Map<String, dynamic>>(
      future: future,
      builder: (ctx, snapshot) {
        final p = snapshot.data ?? _lastEstimates[r.id];
        return Container(
          margin: const EdgeInsets.only(top: AppSpacing.md),
          padding: const EdgeInsets.all(AppSpacing.md),
          decoration: BoxDecoration(
            border: Border.all(
              color: Theme.of(ctx).dividerColor.withValues(alpha: .3),
            ),
            borderRadius: BorderRadius.circular(AppRadius.card),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                ctx.l10n.enpApptsEstimateTitle,
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: AppSpacing.xs),
              if (p == null && snapshot.hasError) ...[
                Text(ctx.l10n.enpApptsEstimateUnavailable),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    // The failed future is dropped so the next build asks again; it used
                    // to stay cached until a whole-list refresh.
                    onPressed: () => setState(() {
                      _estimates.remove(r.id);
                    }),
                    child: Text(ctx.l10n.enpDashTryAgain),
                  ),
                ),
              ] else if (p == null)
                Text(ctx.l10n.enpApptsEstimateLoading)
              else ...[
                ...mapList(p['breakdown'] ?? []).map(
                  (b) => Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: AppSpacing.xxs,
                    ),
                    child: Row(
                      children: [
                        Expanded(child: Text(b['label'].toString())),
                        Text(b['tokens'].toString()),
                      ],
                    ),
                  ),
                ),
                const Divider(),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        ctx.l10n.enpApptsTotal,
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                    // Flexible: at 200% text the amount shares the row instead of
                    // overflowing it.
                    Flexible(
                      child: Text(
                        ctx.l10n.enpApptsQreditsAmount(
                          p['totalTokens'].toString(),
                        ),
                        textAlign: TextAlign.end,
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
                if (p['meetingTimeNote'] is String)
                  Text(
                    p['meetingTimeNote'] as String,
                    style: Theme.of(ctx).textTheme.bodySmall,
                  ),
                const SizedBox(height: AppSpacing.xs),
                Text(ctx.l10n.enpApptsBalance(p['availableTokens'].toString())),
                if ((p['tokenDebt'] as num? ?? 0) > 0)
                  Text(
                    ctx.l10n.enpApptsOutstanding(p['tokenDebt'].toString()),
                    style: TextStyle(color: Theme.of(ctx).colorScheme.error),
                  ),
              ],
            ],
          ),
        );
      },
    );
  }

  /// A session or in-person row that a CTC review owns (see [ctcLinkedIds]).
  bool _isCtcSession(EnpRecord row) =>
      _ctcIds.contains(row.id) || _ctcIds.contains(row.text('appointmentId'));

  Widget _reviewCard(EnpRecord row) {
    final busy = _busy.contains(row.id);
    final owned = row.ownedBy(widget.profile.id);
    final disabled = busy || _blocked(row);
    return _card(
      Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _cardHeading(
            row.title,
            row.isConsultation
                ? Icons.forum_outlined
                : Icons.description_outlined,
          ),
          const SizedBox(height: AppSpacing.xs),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              if (row.isConsultation)
                _badge(context.l10n.enpApptsConsultation, outlined: true),
              if (row.isCtc) _badge(context.l10n.enpCtcBadge, outlined: true),
              _badge(
                row.reviewCompleted
                    ? context.l10n.enpDetailCompleted
                    : row.statusLabel,
                status: row.reviewCompleted ? 'completed' : row.status,
              ),
              if (row.deckTurnActive())
                _badge(context.l10n.enpApptsYourTurn, outlined: true),
              if (_proofBadge(row, review: true) case final Widget w) w,
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            context.l10n.enpApptsReviewMeta(
              row.clientName,
              row.status == 'open' ? context.l10n.enpApptsSharedPoolSuffix : '',
              _date(row.date('createdAt')),
              row.modeLabel,
              row.data['quoteTotalPhp'] != null
                  ? context.l10n.enpApptsQuotedSuffix(
                      row.number('quoteTotalPhp').toString(),
                    )
                  : '',
            ),
            style: Theme.of(context).textTheme.bodySmall,
          ),
          // What the concern is about, so a lawyer can tell from the queue whether a
          // consultation is theirs to take, as the web card shows beside the schedule.
          if (row.isConsultation &&
              row.legalSpecializations.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            Text(
              context.l10n.enpApptsLegalFields(
                row.legalSpecializations.join(', '),
              ),
              key: const Key('enp-review-legal-fields'),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
          // Decking (WN-pool): this upload is reserved for this notary alone until
          // the countdown ends; the deck then advances, so the clock is the ask.
          if (row.deckTurnActive() &&
              row.deckOfferExpiresAt != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            DeckTurnCountdown(
              key: Key('enp-deck-countdown-${row.id}'),
              expiresAt: row.deckOfferExpiresAt!,
              // At 0:00 pull the real state so the card leaves (or reverts to a
              // plain open card) without the user having to refresh by hand.
              onExpired: _load,
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: [
              if (row.text('clientId').isNotEmpty)
                OutlinedButton(
                  onPressed: busy ? null : () => _message(row),
                  child: Text(context.l10n.enpApptsMessages),
                ),
              OutlinedButton(
                onPressed: busy ? null : () => _details(row),
                child: Text(context.l10n.enpApptsViewDetails),
              ),

              if (row.status == 'open' && row.deckTurnActive())
                OutlinedButton(
                  onPressed: busy ? null : () => _pass(row),
                  child: Text(context.l10n.enpApptsPass),
                ),
              if (row.status == 'open')
                FilledButton(
                  onPressed: disabled || !row.canClaim
                      ? null
                      : () => _claim(row),
                  child: Text(
                    busy
                        ? context.l10n.enpApptsApproving
                        : context.l10n.enpApptsApprove,
                  ),
                ),
              if (owned && row.status == 'pending' && !row.isCtc)
                FilledButton(
                  onPressed: disabled
                      ? null
                      : () => _act(row.id, () async {
                          final r = await _api.review(row.id);
                          if (r.status == 'pending' &&
                              !r.isCtc &&
                              r.ownedBy(widget.profile.id)) {
                            await _quote(r);
                          } else {
                            await _load();
                            _say((l10n) => l10n.enpApptsThisRequestHasChanged);
                          }
                        }),
                  child: Text(context.l10n.enpApptsSendQuote),
                ),
              if (owned &&
                  !row.isCtc &&
                  ['pending', 'quote_sent'].contains(row.status))
                TextButton(
                  onPressed: busy ? null : () => _reject(row),
                  child: Text(
                    row.status == 'quote_sent'
                        ? context.l10n.enpApptsCancelQuote
                        : context.l10n.enpApptsReject,
                  ),
                ),
              if (row.status == 'approved' &&
                  row.text('approvedAppointmentId').isNotEmpty &&
                  row.text('approvedPath') == 'meeting')
                FilledButton(
                  onPressed: disabled
                      ? null
                      : () => context.push(
                          AppRoutes.sessionLobbyFor(
                            row.text('approvedAppointmentId'),
                          ),
                        ),
                  // Sealed, the session shows the notarized document, so the
                  // button says so instead of offering to open it (MQA-10, 11/3).
                  child: Text(
                    row.reviewCompleted
                        ? context.l10n.enpApptsViewNotarizedDocument
                        : context.l10n.enpApptsOpenSession,
                  ),
                ),
              if (row.status == 'approved' &&
                  row.text('approvedPath') == 'quicksign')
                OutlinedButton(
                  onPressed: () => _changeTab(2),
                  child: Text(context.l10n.enpApptsInPersonSessions),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          if (row.isCtc) EnpCtcNote(heading: row.ctcHeading),
          if (row.status == 'open')
            Container(
              padding: const EdgeInsets.all(AppSpacing.sm),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.surfaceContainerLow,
                borderRadius: BorderRadius.circular(AppRadius.control),
                border: Border.all(color: EnpTheme.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.l10n.enpApptsNewUploadTitle,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  Text(context.l10n.enpApptsNewUploadBody),
                ],
              ),
            ),
          if (row.flag('alreadyApprovedByViewer'))
            Text(context.l10n.enpApptsAlreadyApproved),
          if (row.flag('viewerBusyWithExclusiveUpload'))
            Text(context.l10n.enpApptsFinishActiveApproval),
          ...[...row.objects('files').map(_fileTile), _qredits(row)],
          const SizedBox(height: AppSpacing.sm),
        ],
      ),
    );
  }

  Widget _card(Widget child) => Container(
    margin: const EdgeInsets.only(bottom: AppSpacing.md),
    padding: const EdgeInsets.all(AppSpacing.md),
    decoration: BoxDecoration(
      color: AppPalette.white,
      border: Border.all(color: EnpTheme.border),
      borderRadius: BorderRadius.circular(AppRadius.card),
      boxShadow: AppShadow.card(Theme.of(context).colorScheme.shadow),
    ),
    child: child,
  );
  Widget _sessionCard(EnpRecord row) => _card(
    Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _cardHeading(
          row.title,
          _tab == 2 ? Icons.people_outline : Icons.calendar_month_outlined,
        ),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: 6,
          runSpacing: 4,
          children: [
            _badge(row.statusLabel, status: row.status),
            if (_proofBadge(row, review: false) case final Widget w) w,
          ],
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          _tab == 2
              ? context.l10n.enpApptsUpdated(_date(row.date('updatedAt')))
              : '${row.clientName} · ${row.modeLabel}',
        ),
        if (_tab == 0)
          Text(
            context.l10n.enpApptsSessionTimeAndDuration(
              _date(row.date('scheduledAt')),
              row.number('durationMinutes'),
            ),
          ),
        if (_tab == 2)
          ...row
              .objects('signatories')
              .map(
                (s) => Text(
                  context.l10n.enpApptsSignatoryLine(
                    '${s['name']}',
                    s['signedAt'] == null
                        ? context.l10n.enpApptsPendingSignature
                        : context.l10n.vidDocsStateSigned,
                  ),
                ),
              ),
        const SizedBox(height: AppSpacing.sm),
        if (_isCtcSession(row)) const EnpCtcNote(),
        Wrap(
          spacing: AppSpacing.xs,
          children: [
            OutlinedButton(
              onPressed: () => _details(row),
              child: Text(context.l10n.enpApptsViewDetails),
            ),
            if (_tab == 0 && row.status == 'pending' && !_isCtcSession(row))
              FilledButton(
                onPressed:
                    _busy.contains(row.id) ||
                        _blocked(row) ||
                        !widget.profile.identityStatus.isVerified
                    ? null
                    : () => row.number('documentsCount') > 0
                          ? _sessionQuote(row)
                          : _confirmSession(row),
                child: Text(
                  row.number('documentsCount') > 0
                      ? context.l10n.enpApptsSendQuote2
                      : context.l10n.enpApptsConfirm2,
                ),
              ),
            if (_tab == 0 &&
                !_isCtcSession(row) &&
                [
                  'pending',
                  'quote_sent',
                  'confirmed',
                  'in_session',
                ].contains(row.status))
              TextButton(
                onPressed:
                    _busy.contains(row.id) ||
                        _blocked(row) ||
                        !widget.profile.identityStatus.isVerified
                    ? null
                    : () => _cancelSession(row),
                child: Text(context.l10n.commonCancel),
              ),
            if (_tab == 0 && row.text('clientId').isNotEmpty)
              OutlinedButton(
                onPressed: _busy.contains(row.id) ? null : () => _message(row),
                child: Text(context.l10n.enpApptsMessages),
              ),
            if (_tab == 0 &&
                (row.text('sessionMode') == 'remote' ||
                    row.text('sessionMode') == 'hybrid') &&
                ((row.status == 'confirmed' && row.flag('canStart')) ||
                    (row.status == 'in_session' && row.flag('canRejoin'))))
              FilledButton(
                onPressed: _blocked(row)
                    ? null
                    : () => context.push(AppRoutes.sessionLobbyFor(row.id)),
                child: Text(
                  row.flag('canRejoin')
                      ? context.l10n.enpApptsRejoinSession
                      : context.l10n.enpApptsStartSession,
                ),
              ),
            if (_tab == 2 && !_isCtcSession(row))
              FilledButton(
                onPressed: _blocked(row) ? null : () => _prepare(row),
                child: Text(context.l10n.enpApptsPrepareSession),
              ),
            if (_tab == 2 &&
                !_isCtcSession(row) &&
                row.text('appointmentId').isNotEmpty)
              OutlinedButton(
                onPressed: _blocked(row)
                    ? null
                    : () => openAppointmentSigning(
                        context,
                        ref,
                        row.text('appointmentId'),
                        documentFileId: _documentFileOf(row),
                        role: ienSigningRoleNotary,
                      ),
                child: Text(context.l10n.enpApptsOpenSigning),
              ),
          ],
        ),
      ],
    ),
  );
  @override
  Widget build(BuildContext context) {
    if (widget.detail case final detail?) {
      return EnpAppointmentDetailScreen(
        id: detail.id,
        review: detail.review,
        profile: widget.profile,
        onClaim: _claim,
        onQuote: _quote,
        onCancel: _cancelSession,
        fileBuilder: _fileTile,
      );
    }
    if (widget.profile.isEnp && widget.profile.appointmentsModuleEnabled) {
      ref.listen(enpAppointmentEventsProvider, (_, next) {
        if (next is AsyncData<int>) _onServerUpdate();
      });
    }
    final scoped = _tab == 1 ? filterReviews(_rows, period: _period) : _rows;
    final visible = _tab == 1 ? filterReviews(scoped, status: _status) : scoped;
    final counts = _tab == 1
        ? {
            for (final key in reviewStatuses.keys)
              key: filterReviews(scoped, status: key).length,
          }
        : _counts;
    final statuses = _tab == 1 ? reviewStatuses : sessionStatuses;
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: !widget.profile.isEnp
            ? Center(child: Text(context.l10n.enpApptsNotEnp))
            : !widget.profile.appointmentsModuleEnabled
            ? Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.xl),
                  child: Text(context.l10n.enpApptsPaused),
                ),
              )
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  // Top as every other tab (`AppLayout.pagePadding`): at 16 pt the header,
                  // and the profile button in it, sat 8 pt higher than on Notifications
                  // and Help and jumped when switching tabs (MQA-13 I).
                  padding: EdgeInsets.fromLTRB(
                    AppLayout.pageGutter,
                    AppLayout.pagePadding.top,
                    AppLayout.pageGutter,
                    AppSpacing.xxl,
                  ),
                  physics: const AlwaysScrollableScrollPhysics(),
                  children: [
                    // The same header as the client tabs (`QScreenHeader`): logo left, the
                    // account's initials right, opening account settings.
                    QScreenHeader(
                      onOpenProfile: () => context.push(AppRoutes.settings),
                      initials: QScreenHeader.initialsFrom(widget.profile.name),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    // Word-safe, as the tabs below are (MQA-10): at 200% on a 375 dp phone
                    // the heading broke as "Appointmen" / "ts".
                    QWordSafeText(
                      context.l10n.enpApptsTitle,
                      style: theme.textTheme.headlineMedium?.copyWith(
                        fontSize: AppTypeScale.headingLarge.fontSize,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      // Neutral (CON copy sweep): this list holds consultations as well as
                      // notarisations, and a lawyer's holds nothing else.
                      context.l10n.enpApptsSubtitle,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        fontSize: AppTypeScale.caption.fontSize,
                        color: EnpTheme.muted,
                      ),
                    ),
                    if (widget.profile.commissionBlocked)
                      Padding(
                        padding: const EdgeInsets.only(top: AppSpacing.sm),
                        child: Text(
                          widget.profile.commissionBlockReason ??
                              context.l10n.enpApptsYourCommissionIsNot,
                          style: TextStyle(color: theme.colorScheme.error),
                        ),
                      ),
                    const SizedBox(height: AppSpacing.lg),
                    _tabs(),
                    const SizedBox(height: AppSpacing.sm),
                    Align(
                      alignment: Alignment.centerRight,
                      child: OutlinedButton.icon(
                        onPressed: _guides,
                        icon: const Icon(Icons.help_outline, size: 14),
                        label: Text(context.l10n.enpApptsGuides),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Align(
                      alignment: Alignment.centerRight,
                      child: IconButton.filledTonal(
                        key: const Key('enp-appts-view-toggle'),
                        tooltip: _calendar
                            ? context.l10n.enpApptsViewList
                            : context.l10n.enpApptsViewCalendar,
                        icon: Icon(
                          _calendar
                              ? Icons.view_list_outlined
                              : Icons.calendar_month_outlined,
                        ),
                        onPressed: () => setState(() => _calendar = !_calendar),
                      ),
                    ),
                    if (_calendar)
                      const Padding(
                        padding: EdgeInsets.only(top: AppSpacing.xl),
                        child: EnpAppointmentsCalendarView(),
                      )
                    else ...[
                      const SizedBox(height: AppSpacing.xl),
                      if (_tab == 1) _uploaded(),
                      const SizedBox(height: AppSpacing.xl),
                      if (_tab != 2)
                        Align(
                          alignment: Alignment.centerLeft,
                          child: OutlinedButton.icon(
                            onPressed: () => _showFilters(statuses, counts),
                            icon: const Icon(Icons.tune, size: 14),
                            label: Text(
                              context.l10n.enpApptsFilterLabel(
                                statuses[_status] ??
                                    context.l10n.docListFilterAll,
                              ),
                            ),
                          ),
                        ),
                      const SizedBox(height: AppSpacing.xl),
                      if (_tab == 2)
                        Padding(
                          padding: const EdgeInsets.symmetric(
                            vertical: AppSpacing.md,
                          ),
                          child: Text(context.l10n.enpApptsInPersonHint),
                        ),
                      if (_loading)
                        const Padding(
                          padding: EdgeInsets.symmetric(
                            vertical: AppSpacing.md,
                          ),
                          child: LinearProgressIndicator(),
                        ),
                      if (_error != null)
                        _card(
                          Column(
                            children: [
                              Text(_error!),
                              TextButton(
                                onPressed: _load,
                                child: Text(context.l10n.shellRetryAction),
                              ),
                            ],
                          ),
                        ),
                      if (!_loading && _error == null && visible.isEmpty)
                        _card(
                          Padding(
                            padding: const EdgeInsets.symmetric(
                              vertical: AppSpacing.xl,
                            ),
                            child: Column(
                              children: [
                                Icon(
                                  Icons.event_note_outlined,
                                  size: 40,
                                  color: theme.colorScheme.primary,
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Text(
                                  _tab == 1
                                      ? context
                                            .l10n
                                            .enpApptsNoDocumentReviewsFound
                                      : context.l10n.enpApptsNoSessionsFound,
                                  style: theme.textTheme.titleMedium,
                                ),
                                Text(context.l10n.enpApptsTryAnotherFilter),
                              ],
                            ),
                          ),
                        ),
                      ...visible.map(_tab == 1 ? _reviewCard : _sessionCard),
                      if (_tab == 0 && _pages > 1)
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            TextButton(
                              onPressed: _loading || _page <= 1
                                  ? null
                                  : () {
                                      setState(() => _page--);
                                      unawaited(_load());
                                    },
                              child: Text(context.l10n.enpApptsPrevious),
                            ),
                            Text(context.l10n.enpApptsPageOf(_page, _pages)),
                            TextButton(
                              onPressed: _loading || _page >= _pages
                                  ? null
                                  : () {
                                      setState(() => _page++);
                                      unawaited(_load());
                                    },
                              child: Text(context.l10n.enpApptsNext),
                            ),
                          ],
                        ),
                    ],
                  ],
                ),
              ),
      ),
    );
  }
}
