import 'dart:async';
import 'package:mobile/features/enp/presentation/deck_turn_countdown.dart';
import 'package:mobile/features/enp/presentation/enp_appointment_detail_screen.dart';
import 'package:mobile/features/enp/presentation/enp_ctc_note.dart';
import 'package:mobile/features/enp/presentation/enp_ien_session_screen.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'dart:io';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show HapticFeedback;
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
import 'package:mobile/features/documents/data/device_downloads.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/daily/daily_widgets.dart';
import 'package:mobile/features/enp/presentation/daily/enp_system_downloads.dart';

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
  AppL10n get l10n => context.l10n;

  int _tab = 1, _page = 1, _pages = 1, _generation = 0;
  String _status = 'all';

  /// Search over the loaded rows (client, title, document names).
  String _query = '';
  final TextEditingController _search = TextEditingController();

  /// Later pages of the Sessions list, appended by "Load more" (spec §4: infinite scroll
  /// with a Load more fallback; the server's page API is kept). Page 1 is [_rows] and is
  /// what the 20 s poll refreshes.
  List<EnpRecord> _more = [];
  bool _loadingMore = false;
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
    _search.dispose();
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
    if (!silent) {
      _more = [];
      _page = 1;
    }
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
        final result = await _api.sessions(page: 1, status: _status);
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
      _more = [];
      _query = '';
      _search.clear();
      _period = UploadPeriod.all;
    });
    unawaited(_load());
  }

  /// Appends the next page of the Sessions list.
  Future<void> _loadMore() async {
    if (_loadingMore || _tab != 0 || _page >= _pages) return;
    final generation = _generation;
    setState(() => _loadingMore = true);
    try {
      final result = await _api.sessions(page: _page + 1, status: _status);
      final fresh = sessionsNewestFirst(sessionsForDisplay(result.items));
      var ctcIds = _ctcIds;
      if (fresh.any(mayBeCtc)) {
        ctcIds = {...ctcIds, ...ctcLinkedIds(await _api.reviews())};
      }
      if (!mounted || generation != _generation) return;
      setState(() {
        final known = {
          for (final r in [..._rows, ..._more]) r.id,
        };
        _more = [
          ..._more,
          for (final r in fresh)
            if (!known.contains(r.id)) r,
        ];
        _page++;
        _pages = result.totalPages;
        _ctcIds = ctcIds;
      });
    } catch (e) {
      _say((_) => enpError(e));
    } finally {
      if (mounted) setState(() => _loadingMore = false);
    }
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

  Future<void> _file(
    Map<String, dynamic> file, {
    bool download = false,
    bool share = false,
  }) => _act('file:${file['fileObjectId']}', () async {
        final bytes = await _api.file(file['fileObjectId'] as String);
        if (!mounted) return;
        final name = file['displayName'] as String? ?? 'document.pdf';
        if (download) {
          // Android: system Downloads via DeviceDownloads MethodChannel.
          // iOS: app Documents (Files). Snackbar names where it landed.
          final EnpSavedDownload saved = await enpSaveToSystemDownloads(
            bytes: bytes,
            fileName: name,
            l10n: context.l10n,
            deviceDownloads: ref.read(deviceDownloadsProvider),
          );
          _say((_) => saved.message);
          return;
        }
        if (share) {
          final box = context.findRenderObject() as RenderBox?;
          await SharePlus.instance.share(
            ShareParams(
              files: [
                XFile.fromData(
                  bytes,
                  mimeType: file['mimeType'] as String? ?? 'application/pdf',
                  name: name.replaceAll(RegExp(r'[/\\]'), '_'),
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

  /// A status pill through the shared [QStatusBadge]: a known ENP [status] takes its tone
  /// (spec §6.1); anything else is a neutral pill.
  Widget _badge(String label, {bool outlined = false, String? status}) =>
      status != null
      ? QStatusBadge.enp(label: label, status: status)
      : QStatusBadge(label: label, tone: QStatusTone.neutral, wordSafe: true);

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

  int get _activeFilters =>
      (_status != 'all' ? 1 : 0) +
      (_tab == 1 && _period != UploadPeriod.all ? 1 : 0);

  String _periodLabel(UploadPeriod p) => switch (p) {
    UploadPeriod.all => context.l10n.enpApptsAllTime,
    UploadPeriod.today => context.l10n.enpApptsToday,
    UploadPeriod.yesterday => context.l10n.enpApptsYesterday,
    UploadPeriod.week => context.l10n.enpApptsPastWeek,
  };

  void _clearFilters() {
    setState(() {
      _status = 'all';
      _period = UploadPeriod.all;
      _page = 1;
      _more = [];
    });
    if (_tab == 0) unawaited(_load());
  }

  Future<void> _showFilters(
    Map<String, String> statuses,
    Map<String, int> counts,
  ) async {
    var status = _status;
    var period = _period;
    final applied = await showQFilterSheet(
      context: context,
      title: _tab == 1
          ? context.l10n.enpApptsFilterUploads
          : context.l10n.enpApptsFilterSessions,
      onApply: () {},
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, update) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              DailyStrings.statusSection(l10n),
              style: Theme.of(sheet).textTheme.titleSmall?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            for (final entry in statuses.entries)
              Semantics(
                selected: status == entry.key,
                inMutuallyExclusiveGroup: true,
                child: InkWell(
                  borderRadius: BorderRadius.circular(AppRadius.control),
                  onTap: () => update(() => status = entry.key),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(
                      minHeight: AppSizing.minTouchTarget,
                    ),
                    child: Row(
                      children: [
                        Icon(
                          status == entry.key
                              ? Icons.radio_button_checked
                              : Icons.radio_button_unchecked,
                          color: status == entry.key
                              ? AppPalette.royalBlue
                              : AppPalette.navy,
                        ),
                        const SizedBox(width: AppSpacing.sm),
                        Expanded(child: Text(entry.value)),
                        if (counts.containsKey(entry.key))
                          _badge('${counts[entry.key]}'),
                      ],
                    ),
                  ),
                ),
              ),
            if (_tab == 1) ...[
              const SizedBox(height: AppSpacing.lg),
              Text(
                context.l10n.enpApptsUploaded,
                style: Theme.of(sheet).textTheme.titleSmall?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Wrap(
                spacing: AppSpacing.xs,
                runSpacing: AppSpacing.xs,
                children: [
                  for (final p in UploadPeriod.values)
                    ChoiceChip(
                      label: Text(_periodLabel(p)),
                      selected: period == p,
                      onSelected: (_) => update(() => period = p),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
    if (!mounted || applied != true) return;
    setState(() {
      _status = status;
      _period = period;
      _page = 1;
      _more = [];
      if (_tab == 0) _rows = [];
    });
    if (_tab == 0) unawaited(_load());
  }

  /// Search pill + filter button + removable chips (spec §4).
  Widget _searchBar(Map<String, String> statuses, Map<String, int> counts) {
    final chips = <String>[
      if (_status != 'all')
        DailyStrings.statusChip(l10n, statuses[_status] ?? _status),
      if (_tab == 1 && _period != UploadPeriod.all) _periodLabel(_period),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        QSearchFilterBar(
          hint: DailyStrings.searchHint(l10n),
          controller: _search,
          onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
          onFilter: _tab == 2 ? null : () => _showFilters(statuses, counts),
          activeFilters: _activeFilters,
        ),
        if (chips.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.sm),
          QFilterChips(
            labels: chips,
            onRemove: (i) {
              final label = chips[i];
              setState(() {
                if (label == _periodLabel(_period) && _tab == 1) {
                  _period = UploadPeriod.all;
                } else {
                  _status = 'all';
                  _page = 1;
                  _more = [];
                }
              });
              if (_tab == 0) unawaited(_load());
            },
            onClearAll: _clearFilters,
          ),
        ],
      ],
    );
  }

  bool _matchesQuery(EnpRecord r) {
    if (_query.isEmpty) return true;
    final hay = [
      r.title,
      r.clientName,
      r.id,
      for (final f in r.objects('files'))
        '${f['displayName'] ?? f['documentName'] ?? ''}',
    ].join(' ').toLowerCase();
    return hay.contains(_query);
  }

  /// Reviews awaiting this notary's action (a quote to send), for the tab's count.
  int get _awaitingReviews => _tab == 1
      ? _rows
            .where(
              (r) =>
                  r.status == 'pending' &&
                  r.ownedBy(widget.profile.id) &&
                  !r.isCtc,
            )
            .length
      : 0;

  Widget _tabs() {
    final tabs = {
      0: context.l10n.enpApptsSessions,
      1: context.l10n.enpApptsDocumentReviews,
      2: context.l10n.enpApptsInPersonSession,
    };
    final scheme = Theme.of(context).colorScheme;
    // At large text the three tabs cannot share one row: stacked, each takes the full
    // width at the reader's size (MQA-10, iOS 11/3 at 200%).
    final stacked = MediaQuery.textScalerOf(context).scale(1) >= 1.5;
    Widget tab(int key, String label) => Semantics(
      selected: _tab == key,
      child: TextButton(
        style: TextButton.styleFrom(
          foregroundColor: AppPalette.navy,
          backgroundColor: _tab == key
              ? scheme.surfaceContainerLowest
              : Colors.transparent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.search),
          ),
          minimumSize: const Size(0, AppSizing.minTouchTarget),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.xs,
            vertical: AppSpacing.xs,
          ),
          textStyle: TextStyle(
            fontWeight: _tab == key ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
        onPressed: () {
          HapticFeedback.selectionClick();
          _changeTab(key);
        },
        // MQA-10: the first segment is narrower than "Sessions" with its padding on a
        // 375 dp phone, and a plain Text split the word.
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            Flexible(child: QWordSafeText(label, textAlign: TextAlign.center)),
            if (key == 1 && _awaitingReviews > 0) ...[
              const SizedBox(width: AppSpacing.xs),
              Badge(
                key: const Key('enp-reviews-count'),
                label: Text('$_awaitingReviews'),
                backgroundColor: AppPalette.royalBlue,
              ),
            ],
          ],
        ),
      ),
    );
    return Container(
      padding: const EdgeInsets.all(AppSpacing.xxs),
      decoration: BoxDecoration(
        color: scheme.surfaceContainer,
        borderRadius: BorderRadius.circular(AppRadius.search),
      ),
      child: stacked
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final entry in tabs.entries) tab(entry.key, entry.value),
              ],
            )
          : Row(
              children: [
                for (final entry in tabs.entries)
                  Expanded(
                    flex: entry.key == 0 ? 7 : 13,
                    child: tab(entry.key, entry.value),
                  ),
              ],
            ),
    );
  }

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
              tooltip: DailyStrings.download(l10n),
              onPressed: _busy.contains('file:${f['fileObjectId']}')
                  ? null
                  : () => _file(f, download: true),
              icon: const Icon(Icons.download_outlined),
            ),
            IconButton(
              tooltip: DailyStrings.share(l10n),
              onPressed: _busy.contains('file:${f['fileObjectId']}')
                  ? null
                  : () => _file(f, share: true),
              icon: const Icon(Icons.ios_share_outlined),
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

  /// The grey card of a list row (spec §1.1): no border, no shadow.
  Widget _card(Widget child) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Material(
      color: Theme.of(context).colorScheme.surfaceContainer,
      borderRadius: AppRadius.cardAll,
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: child,
      ),
    ),
  );

  Widget _tile(IconData icon) => Container(
    width: 40,
    height: 40,
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLowest,
      borderRadius: BorderRadius.circular(12),
    ),
    child: Icon(icon, color: AppPalette.royalBlue),
  );

  Widget _rowTitle(String text) => Text(
    text,
    maxLines: 2,
    overflow: TextOverflow.ellipsis,
    style: Theme.of(context).textTheme.titleSmall?.copyWith(
      color: AppPalette.navy,
      fontWeight: FontWeight.w700,
    ),
  );

  Widget _modePill(EnpRecord row) => QStatusBadge(
    label: switch (row.text('sessionMode')) {
      'remote' => l10n.enpApptModeRen,
      'hybrid' => l10n.enpApptModeHybrid,
      _ => l10n.enpApptModeIen,
    },
    tone: QStatusTone.neutral,
    wordSafe: true,
  );

  /// The ⋯ menu of a row: secondary actions only (spec §4.2).
  Widget _rowMenu(
    EnpRecord row,
    List<({String key, String label, VoidCallback? onTap})> items,
  ) => items.isEmpty
      ? const SizedBox.shrink()
      : PopupMenuButton<String>(
          key: Key('enp-row-more-${row.id}'),
          tooltip: DailyStrings.moreActions(l10n),
          icon: const Icon(Icons.more_horiz),
          onSelected: (key) =>
              items.firstWhere((e) => e.key == key).onTap?.call(),
          itemBuilder: (_) => [
            for (final i in items)
              PopupMenuItem<String>(
                value: i.key,
                enabled: i.onTap != null,
                height: AppSizing.minTouchTarget,
                child: Text(i.label),
              ),
          ],
        );

  Widget _reviewCard(EnpRecord row) {
    final busy = _busy.contains(row.id);
    final owned = row.ownedBy(widget.profile.id);
    final disabled = busy || _blocked(row);
    final menu = <({String key, String label, VoidCallback? onTap})>[
      (
        key: 'details',
        label: context.l10n.enpApptsViewDetails,
        onTap: busy ? null : () => _details(row),
      ),
      if (row.text('clientId').isNotEmpty)
        (
          key: 'qchat',
          label: context.l10n.enpApptsMessages,
          onTap: busy ? null : () => _message(row),
        ),
      if (owned && !row.isCtc && ['pending', 'quote_sent'].contains(row.status))
        (
          key: 'reject',
          label: row.status == 'quote_sent'
              ? context.l10n.enpApptsCancelQuote
              : context.l10n.enpApptsReject,
          onTap: busy ? null : () => _reject(row),
        ),
    ];
    return _card(
      Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            button: true,
            label: '${row.title}, ${row.statusLabel}, ${row.clientName}',
            excludeSemantics: true,
            child: InkWell(
              onTap: busy ? null : () => _details(row),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _tile(
                    row.isConsultation
                        ? Icons.forum_outlined
                        : Icons.description_outlined,
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _rowTitle(row.title),
                        const SizedBox(height: 2),
                        Text(
                          context.l10n.enpApptsReviewMeta(
                            row.clientName,
                            row.status == 'open'
                                ? context.l10n.enpApptsSharedPoolSuffix
                                : '',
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
                        const SizedBox(height: AppSpacing.xs),
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            if (row.isConsultation)
                              _badge(context.l10n.enpApptsConsultation),
                            if (row.isCtc) _badge(context.l10n.enpCtcBadge),
                            _badge(
                              row.reviewCompleted
                                  ? context.l10n.enpDetailCompleted
                                  : row.statusLabel,
                              status: row.reviewCompleted
                                  ? 'completed'
                                  : row.status,
                            ),
                            if (row.deckTurnActive())
                              _badge(
                                context.l10n.enpApptsYourTurn,
                                status: 'pending',
                              ),
                            if (_proofBadge(row, review: true)
                                case final Widget w)
                              w,
                          ],
                        ),
                      ],
                    ),
                  ),
                  const Padding(
                    padding: EdgeInsets.only(top: AppSpacing.xs),
                    child: Icon(
                      Icons.chevron_right,
                      size: AppSizing.iconSm,
                      color: AppPalette.royalBlue,
                    ),
                  ),
                ],
              ),
            ),
          ),
          // What the concern is about, so a lawyer can tell from the queue whether a
          // consultation is theirs to take, as the web card shows beside the schedule.
          if (row.isConsultation &&
              row.legalSpecializations.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(
              context.l10n.enpApptsLegalFields(
                row.legalSpecializations.join(', '),
              ),
              key: const Key('enp-review-legal-fields'),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
          // Decking (WN-pool): this upload is reserved for this notary alone until the
          // countdown ends; the deck then advances, so the clock is the ask.
          if (row.deckTurnActive() &&
              row.deckOfferExpiresAt != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            DeckTurnCountdown(
              key: Key('enp-deck-countdown-${row.id}'),
              expiresAt: row.deckOfferExpiresAt!,
              // At 0:00 pull the real state so the card leaves (or reverts to a plain open
              // card) without the user having to refresh by hand.
              onExpired: _load,
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: [
              Expanded(
                child: Wrap(
                  spacing: AppSpacing.xs,
                  runSpacing: AppSpacing.xs,
                  children: [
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
                                  _say(
                                    (l10n) =>
                                        l10n.enpApptsThisRequestHasChanged,
                                  );
                                }
                              }),
                        child: Text(context.l10n.enpApptsSendQuote),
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
                        // Sealed, the session shows the notarized document, so the button
                        // says so instead of offering to open it (MQA-10, 11/3).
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
              ),
              _rowMenu(row, menu),
            ],
          ),
          if (row.isCtc) ...[
            const SizedBox(height: AppSpacing.sm),
            EnpCtcNote(heading: row.ctcHeading),
          ],
          if (row.status == 'open') ...[
            const SizedBox(height: AppSpacing.sm),
            Container(
              padding: const EdgeInsets.all(AppSpacing.sm),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.surfaceContainerLowest,
                borderRadius: BorderRadius.circular(12),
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
          ],
          // Why Approve is disabled, said under the buttons (spec §4.3).
          if (row.flag('alreadyApprovedByViewer'))
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: Text(context.l10n.enpApptsAlreadyApproved),
            ),
          if (row.flag('viewerBusyWithExclusiveUpload'))
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: Text(context.l10n.enpApptsFinishActiveApproval),
            ),
          ...[...row.objects('files').map(_fileTile), _qredits(row)],
        ],
      ),
    );
  }

  Widget _sessionCard(EnpRecord row) {
    final busy = _busy.contains(row.id);
    final ctc = _isCtcSession(row);
    final gated = _blocked(row) || !widget.profile.identityStatus.isVerified;
    final signatories = row.objects('signatories');
    final signed = signatories.where((s) => s['signedAt'] != null).length;
    final canStart =
        _tab == 0 &&
        (row.text('sessionMode') == 'remote' ||
            row.text('sessionMode') == 'hybrid') &&
        ((row.status == 'confirmed' && row.flag('canStart')) ||
            (row.status == 'in_session' && row.flag('canRejoin')));
    final menu = <({String key, String label, VoidCallback? onTap})>[
      (
        key: 'details',
        label: context.l10n.enpApptsViewDetails,
        onTap: () => _details(row),
      ),
      if (_tab == 0 && row.text('clientId').isNotEmpty)
        (
          key: 'qchat',
          label: context.l10n.enpApptsMessages,
          onTap: busy ? null : () => _message(row),
        ),
      if (_tab == 0 &&
          !ctc &&
          [
            'pending',
            'quote_sent',
            'confirmed',
            'in_session',
          ].contains(row.status))
        (
          key: 'cancel',
          label: context.l10n.commonCancel,
          onTap: busy || gated ? null : () => _cancelSession(row),
        ),
    ];
    final when = row.date(_tab == 2 ? 'updatedAt' : 'scheduledAt');
    final primary = <Widget>[
      if (_tab == 0 && row.status == 'pending' && !ctc)
        FilledButton(
          onPressed: busy || gated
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
      if (canStart)
        FilledButton.icon(
          onPressed: _blocked(row)
              ? null
              : () => context.push(AppRoutes.sessionLobbyFor(row.id)),
          icon: const Icon(Icons.videocam_outlined),
          label: Text(
            row.flag('canRejoin')
                ? context.l10n.enpApptsRejoinSession
                : context.l10n.enpApptsStartSession,
          ),
        ),
      if (_tab == 2 && !ctc)
        FilledButton(
          onPressed: _blocked(row) ? null : () => _prepare(row),
          child: Text(context.l10n.enpApptsPrepareSession),
        ),
      if (_tab == 2 && !ctc && row.text('appointmentId').isNotEmpty)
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
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          button: true,
          label:
              '${row.title}, ${row.statusLabel}, ${_date(when)}, ${row.clientName}',
          excludeSemantics: true,
          child: InkWell(
            onTap: () => _details(row),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.sm,
                AppSpacing.sm,
                AppSpacing.sm,
                AppSpacing.xs,
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (_tab == 2)
                    _tile(Icons.people_outline)
                  else
                    DailyDateBlock(
                      top: when == null ? '—' : DateFormat('h:mm').format(when),
                      bottom: when == null ? '' : DateFormat('a').format(when),
                    ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _rowTitle(row.title),
                        const SizedBox(height: 2),
                        Text(
                          _tab == 2
                              ? (signatories.isEmpty
                                    ? context.l10n.enpApptsUpdated(_date(when))
                                    : DailyStrings.signed(l10n, 
                                        signed,
                                        signatories.length,
                                      ))
                              : [
                                  if (row.clientName.isNotEmpty) row.clientName,
                                  if (row.number('durationMinutes') > 0)
                                    '${row.number('durationMinutes')} min',
                                ].join(' · '),
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            _badge(row.statusLabel, status: row.status),
                            if (_tab == 0) _modePill(row),
                            if (_proofBadge(row, review: false)
                                case final Widget w)
                              w,
                          ],
                        ),
                        if (_tab == 2)
                          for (final s in signatories)
                            Padding(
                              padding: const EdgeInsets.only(top: 2),
                              child: Text(
                                context.l10n.enpApptsSignatoryLine(
                                  '${s['name']}',
                                  s['signedAt'] == null
                                      ? context.l10n.enpApptsPendingSignature
                                      : context.l10n.vidDocsStateSigned,
                                ),
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ),
                      ],
                    ),
                  ),
                  const Padding(
                    padding: EdgeInsets.only(top: AppSpacing.xs),
                    child: Icon(
                      Icons.chevron_right,
                      size: AppSizing.iconSm,
                      color: AppPalette.royalBlue,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        if (ctc)
          const Padding(
            padding: EdgeInsets.fromLTRB(
              AppSpacing.sm,
              0,
              AppSpacing.sm,
              AppSpacing.sm,
            ),
            child: EnpCtcNote(),
          ),
        if (primary.isNotEmpty || (_tab == 0 && menu.length > 1))
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.sm,
              0,
              AppSpacing.sm,
              AppSpacing.sm,
            ),
            child: Row(
              children: [
                Expanded(
                  child: Wrap(
                    spacing: AppSpacing.xs,
                    runSpacing: AppSpacing.xs,
                    children: primary,
                  ),
                ),
                if (_tab == 0) _rowMenu(row, menu),
              ],
            ),
          ),
      ],
    );
  }

  String _dayHeader(DateTime d) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final day = DateTime(d.year, d.month, d.day);
    final diff = day.difference(today).inDays;
    final date = DateFormat('d MMM').format(d);
    return diff == 0
        ? '${DailyStrings.today(l10n)} · $date'
        : diff == 1
        ? '${DailyStrings.tomorrow(l10n)} · $date'
        : DateFormat('EEE · d MMM').format(d);
  }

  /// Session rows grouped by day, one grey card per day (mockup 03).
  List<Widget> _sessionGroups(List<EnpRecord> rows) {
    final out = <Widget>[];
    var group = <EnpRecord>[];
    String? current;
    void flush() {
      if (group.isEmpty) return;
      out.add(
        Padding(
          padding: const EdgeInsets.only(
            top: AppSpacing.md,
            bottom: AppSpacing.xs,
            left: AppSpacing.xs,
          ),
          child: Semantics(
            header: true,
            child: Text(
              current!.toUpperCase(),
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: AppSemanticColors.textSecondary,
                fontWeight: FontWeight.w700,
                letterSpacing: .6,
              ),
            ),
          ),
        ),
      );
      out.add(DailyGroup(children: [for (final r in group) _sessionCard(r)]));
      group = [];
    }

    for (final r in rows) {
      final d = r.date('scheduledAt');
      final label = d == null ? '—' : _dayHeader(d);
      if (label != current) {
        flush();
        current = label;
      }
      group.add(r);
    }
    flush();
    return out;
  }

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
    final all = _tab == 0 ? [..._rows, ..._more] : _rows;
    final scoped = _tab == 1 ? filterReviews(all, period: _period) : all;
    final byStatus = _tab == 1
        ? filterReviews(scoped, status: _status)
        : scoped;
    final visible = byStatus.where(_matchesQuery).toList();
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
                    // Title row (spec §4.2): the heading, the list / calendar toggle and
                    // a ⋯ menu (Guides, Refresh). No hamburger.
                    Row(
                      children: [
                        Expanded(
                          // Word-safe (MQA-10): at 200% on a 375 dp phone the heading
                          // broke as "Appointmen" / "ts".
                          child: Semantics(
                            header: true,
                            child: QWordSafeText(
                              context.l10n.enpApptsTitle,
                              style: theme.textTheme.headlineMedium?.copyWith(
                                fontSize: AppTypeScale.headingLarge.fontSize,
                                fontWeight: FontWeight.w700,
                                color: AppPalette.navy,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: AppSpacing.xs),
                        Semantics(
                          button: true,
                          label: _calendar
                              ? context.l10n.enpApptsViewList
                              : context.l10n.enpApptsViewCalendar,
                          excludeSemantics: true,
                          child: Material(
                            color: theme.colorScheme.surfaceContainer,
                            shape: const CircleBorder(),
                            child: InkWell(
                              key: const Key('enp-appts-view-toggle'),
                              customBorder: const CircleBorder(),
                              onTap: () =>
                                  setState(() => _calendar = !_calendar),
                              child: SizedBox.square(
                                dimension: AppSizing.minTouchTarget,
                                child: Icon(
                                  _calendar
                                      ? Icons.view_list_outlined
                                      : Icons.calendar_month_outlined,
                                  color: AppPalette.navy,
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: AppSpacing.xs),
                        Material(
                          color: theme.colorScheme.surfaceContainer,
                          shape: const CircleBorder(),
                          child: PopupMenuButton<String>(
                            key: const Key('enp-appts-overflow'),
                            tooltip: DailyStrings.moreActions(l10n),
                            icon: const Icon(
                              Icons.more_horiz,
                              color: AppPalette.navy,
                            ),
                            onSelected: (v) {
                              if (v == 'guides') {
                                _guides();
                              } else {
                                unawaited(_load());
                              }
                            },
                            itemBuilder: (_) => [
                              PopupMenuItem<String>(
                                value: 'guides',
                                child: Text(context.l10n.enpApptsGuides),
                              ),
                              PopupMenuItem<String>(
                                value: 'refresh',
                                child: Text(DailyStrings.refresh(l10n)),
                              ),
                            ],
                          ),
                        ),
                      ],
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
                    const SizedBox(height: AppSpacing.md),
                    _tabs(),
                    if (_calendar)
                      const Padding(
                        padding: EdgeInsets.only(top: AppSpacing.xl),
                        child: EnpAppointmentsCalendarView(),
                      )
                    else ...[
                      const SizedBox(height: AppSpacing.md),
                      _searchBar(statuses, counts),
                      if (_tab == 0) ...[
                        const SizedBox(height: AppSpacing.md),
                        QKpiCard(
                          key: const Key('enp-appts-stats'),
                          columns: 3,
                          cells: [
                            QKpiCell(
                              label: DailyStrings.statTotal(l10n),
                              value: '${_counts['all'] ?? 0}',
                            ),
                            QKpiCell(
                              label: DailyStrings.statAwaiting(l10n),
                              value: '${_counts['pending'] ?? 0}',
                            ),
                            QKpiCell(
                              label: DailyStrings.statBooked(l10n),
                              value:
                                  '${(_counts['confirmed'] ?? 0) + (_counts['in_session'] ?? 0)}',
                            ),
                          ],
                        ),
                      ],
                      const SizedBox(height: AppSpacing.md),
                      if (_tab == 2)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.md),
                          child: Text(context.l10n.enpApptsInPersonHint),
                        ),
                      if (_loading && visible.isEmpty) const QSkeletonRows(),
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
                                if (_activeFilters > 0 || _query.isNotEmpty)
                                  TextButton(
                                    onPressed: () {
                                      _search.clear();
                                      setState(() => _query = '');
                                      _clearFilters();
                                    },
                                    child: Text(DailyStrings.clearFilters(l10n)),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      if (_tab == 0)
                        ..._sessionGroups(visible)
                      else
                        ...visible.map(
                          _tab == 1
                              ? _reviewCard
                              : (r) => _card(_sessionCard(r)),
                        ),
                      if (_tab == 0 && _page < _pages)
                        Center(
                          child: TextButton(
                            key: const Key('enp-appts-load-more'),
                            onPressed: _loading || _loadingMore
                                ? null
                                : _loadMore,
                            child: Text(
                              _loadingMore
                                  ? DailyStrings.loading(l10n)
                                  : DailyStrings.loadMore(l10n),
                            ),
                          ),
                        ),
                    ],
                  ],
                ),
              ),
      ),
    );
  }
}
