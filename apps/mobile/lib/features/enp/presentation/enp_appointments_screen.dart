import 'dart:async';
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
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart'
    show currentProfileProvider;
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/features/enp/presentation/calendar/enp_appointments_calendar_view.dart';
import 'package:mobile/features/enp/presentation/deck_turn_countdown.dart';
import 'package:mobile/features/enp/presentation/enp_proof_waiting_badge.dart';
import 'package:mobile/features/documents/data/device_downloads.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/daily/daily_widgets.dart';
import 'package:mobile/features/enp/presentation/daily/enp_system_downloads.dart';
import 'package:mobile/features/home/presentation/widgets/client_filter_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';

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
      // Root navigator: cover the shell bar, same as the client's request detail
      // (document_list_route), so the sticky footer is not under the floating pill.
      await Navigator.of(context, rootNavigator: true).push<void>(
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
    await Navigator.of(context, rootNavigator: true).push<void>(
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
    final ClientFilterSelection initial = <String, Set<Object>>{
      if (_status != 'all') 'status': <Object>{_status},
      if (_tab == 1 && _period != UploadPeriod.all)
        'period': <Object>{_period},
    };
    final ClientFilterSelection? applied = await showClientFilterSheet(
      context,
      key: const Key('enp-appts-filter-sheet'),
      initial: initial,
      sections: <ClientFilterSection>[
        ClientFilterSection(
          id: 'status',
          title: DailyStrings.statusSection(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            for (final MapEntry<String, String> entry in statuses.entries)
              if (entry.key != 'all')
                ClientFilterOption(
                  key: Key('enp-appts-filter-status-${entry.key}'),
                  value: entry.key,
                  label: counts.containsKey(entry.key)
                      ? '${entry.value} (${counts[entry.key]})'
                      : entry.value,
                ),
          ],
        ),
        if (_tab == 1)
          ClientFilterSection(
            id: 'period',
            title: context.l10n.enpApptsUploaded,
            exclusive: true,
            options: <ClientFilterOption>[
              for (final UploadPeriod p in UploadPeriod.values)
                if (p != UploadPeriod.all)
                  ClientFilterOption(
                    key: Key('enp-appts-filter-period-${p.name}'),
                    value: p,
                    label: _periodLabel(p),
                  ),
            ],
          ),
      ],
    );
    if (!mounted || applied == null) return;
    final Set<Object>? statusPicked = applied['status'];
    final Set<Object>? periodPicked = applied['period'];
    setState(() {
      _status = statusPicked == null || statusPicked.isEmpty
          ? 'all'
          : statusPicked.first as String;
      _period = periodPicked == null || periodPicked.isEmpty
          ? UploadPeriod.all
          : periodPicked.first as UploadPeriod;
      _page = 1;
      _more = [];
      if (_tab == 0) _rows = [];
    });
    if (_tab == 0) unawaited(_load());
  }

  /// Client search pill + filter button + removable chips (spec §4).
  Widget _searchBar(Map<String, String> statuses, Map<String, int> counts) {
    final chips = <String>[
      if (_status != 'all')
        DailyStrings.statusChip(l10n, statuses[_status] ?? _status),
      if (_tab == 1 && _period != UploadPeriod.all) _periodLabel(_period),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ClientSearchFilterBar(
          hint: DailyStrings.searchHint(l10n),
          controller: _search,
          onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
          onFilter: _tab == 2 ? null : () => _showFilters(statuses, counts),
          activeFilters: _activeFilters,
          filterKey: const Key('enp-appts-filter-button'),
          searchKey: const Key('q-search-field'),
          filterTrailing: true,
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

  /// Segment totals for ⋯ → Counts / Sessions strip (N-04 / N-05).
  /// Reviews and In-person derive from the loaded segment rows; Sessions Booked
  /// uses the shared upcoming definition so it matches Home and Activity.
  ({int total, int awaiting, int booked}) _segmentTotals() {
    final DateTime now = DateTime.now();
    if (_tab == 1) {
      final List<EnpRecord> scoped = filterReviews(_rows, period: _period);
      return (
        total: scoped.length,
        awaiting: filterReviews(scoped, status: 'pending').length,
        booked: filterReviews(scoped, status: 'approved').length,
      );
    }
    if (_tab == 2) {
      return (
        total: _rows.length,
        awaiting: _rows.where((EnpRecord r) => r.status == 'pending').length,
        booked: _rows
            .where(
              (EnpRecord r) =>
                  (r.status == 'confirmed' || r.status == 'in_session') &&
                  !r.isEffectivelyEnded(now),
            )
            .length,
      );
    }
    final AsyncValue<DashboardData> dash = ref.watch(enpDashboardProvider);
    final int booked = dash.maybeWhen(
      data: (DashboardData d) => enpBookedUpcomingCount(d.appointments, now),
      orElse: () =>
          (_counts['confirmed'] ?? 0) + (_counts['in_session'] ?? 0),
    );
    return (
      total: _counts['all'] ?? 0,
      awaiting: _counts['pending'] ?? 0,
      booked: booked,
    );
  }

  /// Spec §2.2 / §7: Reviews and In-person keep the same Total · Awaiting · Booked
  /// counts behind header ⋯ → Counts (Sessions still shows the strip inline).
  void _showCounts() {
    final ({int total, int awaiting, int booked}) totals = _segmentTotals();
    showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      builder: (BuildContext ctx) {
        final AppL10n sheetL10n = ctx.l10n;
        return Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Text(
                sheetL10n.enpApptsCountsTitle,
                style: Theme.of(ctx).textTheme.titleLarge,
              ),
              const SizedBox(height: AppSpacing.md),
              QKpiCard(
                key: const Key('enp-appts-counts-sheet'),
                columns: 3,
                labelOnTop: true,
                cells: <QKpiCell>[
                  QKpiCell(
                    label: DailyStrings.statTotal(sheetL10n),
                    value: '${totals.total}',
                  ),
                  QKpiCell(
                    label: DailyStrings.statAwaiting(sheetL10n),
                    value: '${totals.awaiting}',
                  ),
                  QKpiCell(
                    label: DailyStrings.statBooked(sheetL10n),
                    value: '${totals.booked}',
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.md),
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: Text(sheetL10n.enpApptsClose),
              ),
            ],
          ),
        );
      },
    );
  }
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
                // ENP-004: review detail filename — Document · last6, not a raw id.
                enpFriendlyDocumentLabel(
                  f['displayName'] as String? ??
                      f['documentName'] as String?,
                  fallback: context.l10n.enpApptsDocument,
                  idHint: f['id'] as String? ?? f['fileId'] as String?,
                ),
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
            // R-23: keep 48 dp hit area on download/share icon buttons.
            QTapTarget(
              child: IconButton(
                tooltip: DailyStrings.download(l10n),
                constraints: const BoxConstraints(
                  minWidth: AppSizing.minTouchTarget,
                  minHeight: AppSizing.minTouchTarget,
                ),
                onPressed: _busy.contains('file:${f['fileObjectId']}')
                    ? null
                    : () => _file(f, download: true),
                icon: const Icon(Icons.download_outlined),
              ),
            ),
            QTapTarget(
              child: IconButton(
                tooltip: DailyStrings.share(l10n),
                constraints: const BoxConstraints(
                  minWidth: AppSizing.minTouchTarget,
                  minHeight: AppSizing.minTouchTarget,
                ),
                onPressed: _busy.contains('file:${f['fileObjectId']}')
                    ? null
                    : () => _file(f, share: true),
                icon: const Icon(Icons.ios_share_outlined),
              ),
            ),
          ],
        ),
      ],
    ),
  );

  /// A session or in-person row that a CTC review owns (see [ctcLinkedIds]).
  bool _isCtcSession(EnpRecord row) =>
      _ctcIds.contains(row.id) || _ctcIds.contains(row.text('appointmentId'));

  Widget _tile(IconData icon) => Container(
    width: 40,
    height: 40,
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLowest,
      borderRadius: BorderRadius.circular(12),
    ),
    child: Icon(icon, color: AppPalette.royalBlue),
  );

  /// The ⋯ menu of a row: secondary actions only (spec §4.2).
  Widget _rowMenu(
    EnpRecord row,
    List<({String key, String label, VoidCallback? onTap})> items,
  ) => items.isEmpty
      ? const SizedBox.shrink()
      : QTapTarget(
          child: PopupMenuButton<String>(
            key: Key('enp-row-more-${row.id}'),
            tooltip: DailyStrings.moreActions(l10n),
            icon: const Icon(Icons.more_horiz),
            constraints: const BoxConstraints(
              minWidth: AppSizing.minTouchTarget,
              minHeight: AppSizing.minTouchTarget,
            ),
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
          ),
        );

  Widget _reviewCard(EnpRecord row) {
    final bool busy = _busy.contains(row.id);
    final bool owned = row.ownedBy(widget.profile.id);
    final bool disabled = busy || _blocked(row);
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
    final List<Widget> primary = <Widget>[
      if (row.status == 'open')
        FilledButton(
          onPressed: disabled || !row.canClaim ? null : () => _claim(row),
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
                  final EnpRecord r = await _api.review(row.id);
                  if (r.status == 'pending' &&
                      !r.isCtc &&
                      r.ownedBy(widget.profile.id)) {
                    await _quote(r);
                  } else {
                    await _load();
                    _say((AppL10n l10n) => l10n.enpApptsThisRequestHasChanged);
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
                  AppRoutes.sessionLobbyFor(row.text('approvedAppointmentId')),
                ),
          child: Text(
            row.reviewCompleted
                ? context.l10n.enpApptsViewNotarizedDocument
                : context.l10n.enpApptsOpenSession,
          ),
        ),
      if (row.status == 'approved' && row.text('approvedPath') == 'quicksign')
        OutlinedButton(
          onPressed: () => _changeTab(2),
          child: Text(context.l10n.enpApptsInPersonSessions),
        ),
    ];
    final String detail = context.l10n.enpApptsReviewMeta(
      row.clientName,
      row.status == 'open' ? context.l10n.enpApptsSharedPoolSuffix : '',
      _date(row.date('createdAt')),
      row.modeLabel,
      row.data['quoteTotalPhp'] != null
          ? context.l10n.enpApptsQuotedSuffix(
              row.number('quoteTotalPhp').toString(),
            )
          : '',
    );
    final DateTime? poolUntil = row.poolOpenUntil;
    final bool showPool =
        row.status == 'open' && poolUntil != null && row.poolOpenVisible();
    return QEntityRow(
      key: Key('enp-review-row-${row.id}'),
      embedded: true,
      statusAfterTitle: true,
      title: row.displayTitle(documentFallback: context.l10n.enpApptsDocument),
      titleMaxLines: 1,
      detail: detail,
      statusLabel: row.reviewCompleted
          ? context.l10n.enpDetailCompleted
          : row.statusLabel,
      statusTone: QStatusBadge.enpTone(
        row.reviewCompleted ? 'completed' : row.status,
      ),
      semanticLabel:
          '${row.displayTitle(documentFallback: context.l10n.enpApptsDocument)}, ${row.statusLabel}, ${row.clientName}',
      onTap: () {
        if (!busy) _details(row);
      },
      leading: _tile(
        row.isConsultation
            ? Icons.forum_outlined
            : Icons.description_outlined,
      ),
      pills: <Widget>[
        if (row.isConsultation) _badge(context.l10n.enpApptsConsultation),
        if (row.isCtc) _badge(context.l10n.enpCtcBadge),
        if (_proofBadge(row, review: true) case final Widget w) w,
        if (showPool)
          DeckTurnCountdown(
            key: Key('enp-review-pool-${row.id}'),
            expiresAt: poolUntil,
            onExpired: () => unawaited(_load()),
          ),
      ],
      trailing: primary.isNotEmpty || menu.length > 1
          ? _rowMenu(row, menu)
          : null,
      below: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          if (row.isConsultation && row.legalSpecializations.isNotEmpty)
            Text(
              context.l10n.enpApptsLegalFields(
                row.legalSpecializations.join(', '),
              ),
              key: const Key('enp-review-legal-fields'),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          if (primary.isNotEmpty)
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: primary,
            ),
          if (row.isCtc) EnpCtcNote(heading: row.ctcHeading),
          if (row.flag('alreadyApprovedByViewer'))
            Text(context.l10n.enpApptsAlreadyApproved),
          if (row.flag('viewerBusyWithExclusiveUpload'))
            Text(context.l10n.enpApptsFinishActiveApproval),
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
    final DateTime now = DateTime.now();
    final bool windowEnded = row.isEffectivelyEnded(now);
    // ENP-008 / N-02: hide Start/Join once start + duration has passed.
    final canStart =
        _tab == 0 &&
        !windowEnded &&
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
    final String modeLabel = switch (row.text('sessionMode')) {
      'remote' => l10n.enpApptModeRen,
      'hybrid' => l10n.enpApptModeHybrid,
      _ => l10n.enpApptModeIen,
    };
    final String detail = _tab == 2
        ? (signatories.isEmpty
              ? context.l10n.enpApptsUpdated(_date(when))
              : DailyStrings.signed(l10n, signed, signatories.length))
        : <String>[
            if (row.clientName.isNotEmpty) row.clientName,
            modeLabel,
            if (row.number('durationMinutes') > 0)
              '${row.number('durationMinutes')} min'
            else if (row.text('sessionMode') == 'in_person')
              context.l10n.enpIncomingModeInPerson,
          ].where((String s) => s.isNotEmpty).join(' · ');
    final String statusLabel = row.displayStatusLabel(now);
    final String statusKey = windowEnded ? 'ended' : row.status;
    return QEntityRow(
      key: Key('enp-session-row-${row.id}'),
      embedded: true,
      statusAfterTitle: true,
      title: row.displayTitle(documentFallback: context.l10n.enpApptsDocument),
      titleMaxLines: 1,
      detail: detail,
      statusLabel: statusLabel,
      statusTone: QStatusBadge.enpTone(statusKey),
      semanticLabel:
          '${row.displayTitle(documentFallback: context.l10n.enpApptsDocument)}, $statusLabel, ${_date(when)}, ${row.clientName}',
      onTap: () => _details(row),
      leading: _tab == 2
          ? _tile(Icons.people_outline)
          : DailyDateBlock(
              top: when == null ? '—' : DateFormat('h:mm').format(when),
              bottom: when == null ? '' : DateFormat('a').format(when),
            ),
      pills: <Widget>[
        if (_proofBadge(row, review: false) case final Widget w) w,
      ],
      trailing: (_tab == 0 && (menu.length > 1 || primary.isNotEmpty))
          ? _rowMenu(row, menu)
          : null,
      below: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          if (_tab == 2)
            for (final Map<String, dynamic> s in signatories)
              Text(
                context.l10n.enpApptsSignatoryLine(
                  '${s['name']}',
                  s['signedAt'] == null
                      ? context.l10n.enpApptsPendingSignature
                      : context.l10n.vidDocsStateSigned,
                ),
                style: Theme.of(context).textTheme.bodySmall,
              ),
          if (ctc) const EnpCtcNote(),
          if (primary.isNotEmpty)
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: primary,
            ),
        ],
      ),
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

  /// Session / in-person rows grouped by day in [QSoftGroup] (mockup 02, §2.2).
  List<Widget> _sessionGroups(
    List<EnpRecord> rows, {
    String dateKey = 'scheduledAt',
  }) {
    final List<Widget> out = <Widget>[];
    var group = <EnpRecord>[];
    String? current;
    void flush() {
      if (group.isEmpty) return;
      out.add(QDayKicker(current!));
      out.add(
        QSoftGroup(
          children: <Widget>[for (final EnpRecord r in group) _sessionCard(r)],
        ),
      );
      group = [];
    }

    for (final EnpRecord r in rows) {
      final DateTime? d = r.date(dateKey);
      final String label = d == null ? '—' : _dayHeader(d);
      if (label != current) {
        flush();
        current = label;
      }
      group.add(r);
    }
    flush();
    return out;
  }

  /// Reviews as compact [QEntityRow]s in one soft group; open-pool time via
  /// [DeckTurnCountdown] when ≤24 h remain (§2.9 / §7). Record requests sit as
  /// a trailing group (§2.2) that opens the existing list (also in More).
  List<Widget> _reviewGroups(List<EnpRecord> rows) {
    return <Widget>[
      if (rows.isNotEmpty) ...<Widget>[
        const SizedBox(height: AppSpacing.sm),
        QSoftGroup(
          children: <Widget>[for (final EnpRecord r in rows) _reviewCard(r)],
        ),
      ],
      QDayKicker(context.l10n.enpMoreRecordRequests),
      QSoftGroup(
        dividerInset: AppSpacing.md,
        children: <Widget>[
          QEntityRow(
            key: const Key('enp-appts-record-requests'),
            embedded: true,
            title: context.l10n.enpMoreRecordRequests,
            detail: context.l10n.enpMoreRecordRequestsSub,
            leadingIcon: Icons.menu_book_outlined,
            semanticLabel: context.l10n.enpMoreRecordRequests,
            onTap: () => context.push(AppRoutes.enpRecordRequests),
          ),
        ],
      ),
    ];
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
                  padding: AppLayout.behindBottomBar(
                    context,
                    EdgeInsets.fromLTRB(
                      AppLayout.compactPageGutter,
                      AppLayout.pagePadding.top,
                      AppLayout.compactPageGutter,
                      AppSpacing.xxl,
                    ),
                  ),
                  physics: const AlwaysScrollableScrollPhysics(),
                  children: [
                    // H2 tab header (clean layout §1.6 / §2.2): title + calendar + ⋯.
                    QPageHeader.tab(
                      title: context.l10n.enpApptsTitle,
                      actions: <Widget>[
                        QHeaderIconButton(
                          key: const Key('enp-appts-view-toggle'),
                          icon: _calendar
                              ? Icons.view_list_outlined
                              : Icons.calendar_month_outlined,
                          tooltip: _calendar
                              ? context.l10n.enpApptsViewList
                              : context.l10n.enpApptsViewCalendar,
                          selected: _calendar,
                          onPressed: () =>
                              setState(() => _calendar = !_calendar),
                        ),
                        QHeaderOverflowButton(
                          key: const Key('enp-appts-overflow'),
                          tooltip: DailyStrings.moreActions(l10n),
                          onSelected: (String v) {
                            if (v == 'guides') {
                              _guides();
                            } else if (v == 'counts') {
                              _showCounts();
                            } else {
                              unawaited(_load());
                            }
                          },
                          itemBuilder: (_) => <PopupMenuEntry<String>>[
                            PopupMenuItem<String>(
                              value: 'guides',
                              height: AppSizing.minTouchTarget,
                              child: Text(context.l10n.enpApptsGuides),
                            ),
                            if (_tab != 0)
                              PopupMenuItem<String>(
                                value: 'counts',
                                height: AppSizing.minTouchTarget,
                                child: Text(context.l10n.enpApptsCounts),
                              ),
                            PopupMenuItem<String>(
                              value: 'refresh',
                              height: AppSizing.minTouchTarget,
                              child: Text(DailyStrings.refresh(l10n)),
                            ),
                          ],
                        ),
                      ],
                    ),
                    if (widget.profile.commissionBlocked)
                      Padding(
                        padding: const EdgeInsets.only(top: AppSpacing.sm),
                        child: Text(
                          widget.profile.commissionBlockReason ??
                              context.l10n.enpApptsYourCommissionIsNot,
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.error,
                          ),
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
                        Builder(
                          builder: (BuildContext context) {
                            final ({int total, int awaiting, int booked})
                            totals = _segmentTotals();
                            return QKpiCard(
                              key: const Key('enp-appts-stats'),
                              columns: 3,
                              labelOnTop: true,
                              cells: [
                                QKpiCell(
                                  label: DailyStrings.statTotal(l10n),
                                  value: '${totals.total}',
                                ),
                                QKpiCell(
                                  label: DailyStrings.statAwaiting(l10n),
                                  value: '${totals.awaiting}',
                                ),
                                QKpiCell(
                                  label: DailyStrings.statBooked(l10n),
                                  value: '${totals.booked}',
                                ),
                              ],
                            );
                          },
                        ),
                      ],
                      const SizedBox(height: AppSpacing.md),
                      if (_tab == 2)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.md),
                          child: Text(context.l10n.enpApptsInPersonHint),
                        ),
                      if (_loading && visible.isEmpty)
                        QPageListSkeleton(
                          showStatStrip: _tab == 0,
                          groups: 2,
                          rowsPerGroup: _tab == 0 ? 3 : 2,
                        ),
                      if (_error != null)
                        QPageErrorState(
                          message: context.l10n.enpApptsLoadFailed,
                          onRetry: () => unawaited(_load()),
                        ),
                      if (!_loading && _error == null && visible.isEmpty)
                        QPageEmptyState(
                          icon: Icons.event_note_outlined,
                          title: _tab == 1
                              ? context.l10n.enpApptsNoDocumentReviewsFound
                              : context.l10n.enpApptsNoSessionsFound,
                          hint: context.l10n.enpApptsTryAnotherFilter,
                          actionLabel: (_activeFilters > 0 || _query.isNotEmpty)
                              ? DailyStrings.clearFilters(l10n)
                              : DailyStrings.refresh(l10n),
                          actionIcon: (_activeFilters > 0 || _query.isNotEmpty)
                              ? Icons.filter_alt_off_outlined
                              : Icons.refresh,
                          onAction: () {
                            if (_activeFilters > 0 || _query.isNotEmpty) {
                              _search.clear();
                              setState(() => _query = '');
                              _clearFilters();
                            } else {
                              unawaited(_load());
                            }
                          },
                        ),
                      if (!(_loading && visible.isEmpty))
                        if (_tab == 0)
                          ..._sessionGroups(visible)
                        else if (_tab == 1)
                          ..._reviewGroups(visible)
                        else
                          ..._sessionGroups(visible, dateKey: 'updatedAt'),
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
