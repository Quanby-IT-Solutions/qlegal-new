import 'dart:async';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_client.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_strings.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_widgets.dart';
import 'package:mobile/features/home/presentation/widgets/client_filter_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Session recordings (spec §4.5): search and access filter, recordings grouped by
/// appointment, a player sheet with Play all, row actions (Download, Extend access,
/// Delete) and the extension requests list. Data and writes are web's own endpoints
/// (`/appointments/meeting-recordings…`, `/files/…`), see [EnpToolsClient].
class EnpRecordingsScreen extends ConsumerStatefulWidget {
  const EnpRecordingsScreen({super.key, this.now});

  /// Injected clock for tests.
  final DateTime Function()? now;

  @override
  ConsumerState<EnpRecordingsScreen> createState() =>
      _EnpRecordingsScreenState();
}

class _EnpRecordingsScreenState extends ConsumerState<EnpRecordingsScreen> {
  AppL10n get l10n => context.l10n;

  String _query = '';
  EnpRecordingAccess? _access;
  bool _extensionsTab = false;

  DateTime get _now => (widget.now ?? DateTime.now)();

  Future<void> _refresh() async {
    ref.invalidate(enpRecordingsProvider);
    ref.invalidate(enpRecordingExtensionsProvider);
    try {
      await ref.read(enpRecordingsProvider.future);
    } catch (_) {}
  }

  List<EnpRecordingGroup> _filtered(List<EnpRecording> all) {
    final String q = _query.trim().toLowerCase();
    final List<EnpRecording> rows = all.where((EnpRecording r) {
      if (_access != null && r.access(_now) != _access) return false;
      if (q.isEmpty) return true;
      return r.title.toLowerCase().contains(q) ||
          r.fileName.toLowerCase().contains(q) ||
          enpShortDate(r.linkedAt).toLowerCase().contains(q);
    }).toList();
    return groupEnpRecordings(rows);
  }

  String _accessLabel(EnpRecordingAccess a) => switch (a) {
    EnpRecordingAccess.available => EnpToolsStrings.recFilterAvailable(l10n),
    EnpRecordingAccess.expiring => EnpToolsStrings.recFilterExpiring(l10n),
    EnpRecordingAccess.expired => EnpToolsStrings.recFilterExpired(l10n),
  };

  Future<void> _openFilter() async {
    final ClientFilterSelection? applied = await showClientFilterSheet(
      context,
      key: const Key('enp-rec-filter-sheet'),
      initial: <String, Set<Object>>{
        if (_access != null) 'access': <Object>{_access!},
      },
      sections: <ClientFilterSection>[
        ClientFilterSection(
          id: 'access',
          title: context.l10n.qFilterTitle,
          exclusive: true,
          options: <ClientFilterOption>[
            for (final EnpRecordingAccess a in EnpRecordingAccess.values)
              ClientFilterOption(
                key: Key('enp-rec-filter-${a.name}'),
                value: a,
                label: _accessLabel(a),
              ),
          ],
        ),
      ],
    );
    if (applied == null || !mounted) return;
    final Set<Object>? picked = applied['access'];
    setState(() {
      _access = picked == null || picked.isEmpty
          ? null
          : picked.first as EnpRecordingAccess;
    });
  }

  Future<void> _openPlayer(EnpRecordingGroup group) =>
      showModalBottomSheet<void>(
        context: context,
        useRootNavigator: true,
        useSafeArea: true,
        isScrollControlled: true,
        showDragHandle: true,
        backgroundColor: Theme.of(context).colorScheme.surface,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppRadius.sheet),
          ),
        ),
        builder: (BuildContext sheet) => SizedBox(
          height: MediaQuery.sizeOf(context).height * 0.9,
          child: _PlayerSheet(
            title: group.title,
            queue: group.latestRunParts,
            client: ref.read(enpToolsClientProvider),
          ),
        ),
      );

  Future<void> _download(EnpRecording r) async {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    try {
      final String url = await ref
          .read(enpToolsClientProvider)
          .recordingUrl(r.fileObjectId);
      final bool ok = await launchUrl(
        Uri.parse(url),
        mode: LaunchMode.externalApplication,
      );
      if (!ok) throw StateError(EnpToolsStrings.recOpenFailed(l10n));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }

  Future<void> _extend(EnpRecording r) async {
    final bool? sent = await showModalBottomSheet<bool>(
      context: context,
      useRootNavigator: true,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppRadius.sheet),
        ),
      ),
      builder: (BuildContext sheet) =>
          _ExtendSheet(recording: r, client: ref.read(enpToolsClientProvider)),
    );
    ref.invalidate(enpRecordingsProvider);
    ref.invalidate(enpRecordingExtensionsProvider);
    if (sent == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(EnpToolsStrings.recProofSent(l10n))),
      );
    }
  }

  Future<void> _delete(EnpRecording r) async {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    final bool? yes = await showDialog<bool>(
      context: context,
      builder: (BuildContext d) => AlertDialog(
        title: Text(EnpToolsStrings.recDeleteTitle(l10n)),
        content: Text(EnpToolsStrings.recDeleteBody(l10n)),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(d).pop(false),
            child: Text(EnpToolsStrings.cancel(l10n)),
          ),
          TextButton(
            key: const Key('enp-rec-delete-confirm'),
            onPressed: () => Navigator.of(d).pop(true),
            child: Text(EnpToolsStrings.recDelete(l10n)),
          ),
        ],
      ),
    );
    if (yes != true) return;
    try {
      await ref
          .read(enpToolsClientProvider)
          .deleteRecording(r.appointmentId, r.fileObjectId);
      ref.invalidate(enpRecordingsProvider);
      messenger.showSnackBar(
        SnackBar(content: Text(EnpToolsStrings.recDeleted(l10n))),
      );
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final AsyncValue<List<EnpRecording>> recordings = ref.watch(
      enpRecordingsProvider,
    );
    final ThemeData theme = Theme.of(context);
    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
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
                title: l10n.enpMoreRecordings,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.others),
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppLayout.compactPageGutter,
              ),
              child: SegmentedButton<bool>(
                key: const Key('enp-rec-tabs'),
                showSelectedIcon: false,
                segments: <ButtonSegment<bool>>[
                  ButtonSegment<bool>(
                    value: false,
                    label: Text(l10n.enpMoreRecordings),
                  ),
                  ButtonSegment<bool>(
                    value: true,
                    label: Text(EnpToolsStrings.recExtensionsTitle(l10n)),
                  ),
                ],
                selected: <bool>{_extensionsTab},
                onSelectionChanged: (Set<bool> s) =>
                    setState(() => _extensionsTab = s.first),
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Expanded(
              child: QRefreshable(
                onRefresh: _refresh,
                child: _extensionsTab
                    ? _ExtensionsList(onChanged: _refresh)
                    : recordings.when(
                        loading: () => const _Skeleton(),
                        error: (Object e, _) => ListView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          children: <Widget>[
                            QPageErrorState(
                              message: enpError(e),
                              onRetry: () async =>
                                  ref.invalidate(enpRecordingsProvider),
                            ),
                          ],
                        ),
                        data: (List<EnpRecording> all) =>
                            _list(context, all),
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _list(BuildContext context, List<EnpRecording> all) {
    final l10n = context.l10n;
    final List<EnpRecordingGroup> groups = _filtered(all);
    final bool filtering = _access != null || _query.trim().isNotEmpty;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: enpToolsPagePadding,
      children: <Widget>[
        ClientSearchFilterBar(
          hint: EnpToolsStrings.recSearchHint(l10n),
          onChanged: (String v) => setState(() => _query = v),
          onFilter: _openFilter,
          activeFilters: _access == null ? 0 : 1,
          filterKey: const Key('q-filter-button'),
          searchKey: const Key('q-search-field'),
          filterTrailing: true,
        ),
        if (_access != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          QFilterChips(
            labels: <String>[_accessLabel(_access!)],
            onRemove: (_) => setState(() => _access = null),
            onClearAll: () => setState(() => _access = null),
          ),
        ],
        const SizedBox(height: AppSpacing.sm),
        const _InfoCard(),
        const SizedBox(height: AppSpacing.sm),
        if (all.isEmpty)
          QPageEmptyState(
            key: const Key('enp-rec-empty'),
            icon: Icons.videocam_outlined,
            title: EnpToolsStrings.recEmpty(l10n),
            hint: l10n.enpRecEmptyHint,
          )
        else if (groups.isEmpty)
          QPageEmptyState(
            key: const Key('enp-rec-no-match'),
            icon: Icons.search_off,
            title: EnpToolsStrings.noMatch(l10n),
            hint: EnpToolsStrings.recEmptyHint(l10n),
            actionLabel: filtering ? EnpToolsStrings.clearFilters(l10n) : null,
            onAction: filtering
                ? () => setState(() {
                    _access = null;
                    _query = '';
                  })
                : null,
          )
        else
          for (final EnpRecordingGroup g in groups) ...<Widget>[
            QSoftGroup(
              dividerInset: AppSpacing.md,
              children: <Widget>[
                _GroupRow(
                  group: g,
                  now: _now,
                  onPlay: () => _openPlayer(g),
                  onDownload: () => _download(g.latest),
                  onExtend: () => _extend(g.latest),
                  onDelete: () => _delete(g.latest),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.xs),
          ],
        EnpToolsHeading(EnpToolsStrings.recChargesTitle(l10n)),
        QSoftCard(
          key: Key('enp-rec-charges'),
          child: Text(EnpToolsStrings.recChargesBody(l10n)),
        ),
      ],
    );
  }
}

class _Skeleton extends StatelessWidget {
  const _Skeleton();

  @override
  Widget build(BuildContext context) => ListView(
    physics: const AlwaysScrollableScrollPhysics(),
    padding: enpToolsPagePadding,
    children: const <Widget>[
      QPageListSkeleton(groups: 1, rowsPerGroup: 4),
    ],
  );
}

class _InfoCard extends StatelessWidget {
  const _InfoCard();

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Container(
      key: const Key('enp-rec-info'),
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.primaryContainer,
        borderRadius: AppRadius.cardAll,
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(Icons.info_outline, color: Theme.of(context).colorScheme.primary),
          const SizedBox(width: AppSpacing.xs),
          Expanded(child: Text(EnpToolsStrings.recAccessInfo(l10n))),
        ],
      ),
    );
  }
}

class _GroupRow extends StatelessWidget {
  const _GroupRow({
    required this.group,
    required this.now,
    required this.onPlay,
    required this.onDownload,
    required this.onExtend,
    required this.onDelete,
  });

  final EnpRecordingGroup group;
  final DateTime now;
  final QAction onPlay;
  final VoidCallback onDownload;
  final VoidCallback onExtend;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final EnpRecording latest = group.latest;
    final EnpRecordingAccess access = latest.access(now);
    final (String, QStatusTone) status = switch (access) {
      EnpRecordingAccess.available => (
        EnpToolsStrings.recDaysLeft(l10n, latest.daysLeft(now)),
        QStatusTone.success,
      ),
      EnpRecordingAccess.expiring => (
        EnpToolsStrings.recDaysLeft(l10n, latest.daysLeft(now).clamp(0, 9999)),
        QStatusTone.warning,
      ),
      EnpRecordingAccess.expired => (
        EnpToolsStrings.recExpired(l10n),
        QStatusTone.error,
      ),
    };
    final String detail =
        '${EnpToolsStrings.recParts(l10n, group.parts.length)} · ${enpShortDate(latest.linkedAt)}';
    return QEntityRow(
      key: Key('enp-rec-row-${group.appointmentId}'),
      embedded: true,
      title: group.title,
      detail: detail,
      statusLabel: status.$1,
      statusTone: status.$2,
      leadingIcon: Icons.videocam_outlined,
      semanticLabel: '${group.title}, $detail, ${status.$1}',
      onTap: access == EnpRecordingAccess.expired
          ? () async => onExtend()
          : onPlay,
      pills: <Widget>[
        QStatusBadge(
          label: EnpToolsStrings.recLatest(l10n),
          tone: QStatusTone.inProgress,
        ),
      ],
      trailing: PopupMenuButton<String>(
        key: Key('enp-rec-menu-${group.appointmentId}'),
        tooltip: MaterialLocalizations.of(context).showMenuTooltip,
        onSelected: (String v) {
          switch (v) {
            case 'download':
              onDownload();
            case 'extend':
              onExtend();
            case 'delete':
              onDelete();
          }
        },
        itemBuilder: (BuildContext c) => <PopupMenuEntry<String>>[
          if (access != EnpRecordingAccess.expired)
            PopupMenuItem<String>(
              value: 'download',
              child: Text(EnpToolsStrings.recDownload(l10n)),
            ),
          PopupMenuItem<String>(
            value: 'extend',
            child: Text(EnpToolsStrings.recExtend(l10n)),
          ),
          PopupMenuItem<String>(
            value: 'delete',
            child: Text(EnpToolsStrings.recDelete(l10n)),
          ),
        ],
      ),
    );
  }
}

class _ExtensionsList extends ConsumerWidget {
  const _ExtensionsList({required this.onChanged});

  final Future<void> Function() onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final AsyncValue<List<EnpRecordingExtension>> ext = ref.watch(
      enpRecordingExtensionsProvider,
    );
    return ext.when(
      loading: () => const _Skeleton(),
      error: (Object e, _) => ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: <Widget>[
          QPageErrorState(
            message: enpError(e),
            onRetry: () async =>
                ref.invalidate(enpRecordingExtensionsProvider),
          ),
        ],
      ),
      data: (List<EnpRecordingExtension> items) => items.isEmpty
          ? ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: enpToolsPagePadding,
              children: <Widget>[
                QPageEmptyState(
                  key: const Key('enp-rec-ext-empty'),
                  icon: Icons.event_repeat,
                  title: EnpToolsStrings.recExtensionsEmpty(l10n),
                  hint: l10n.enpRecEmptyHint,
                ),
              ],
            )
          : ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: enpToolsPagePadding,
              children: <Widget>[
                QSoftGroup(
                  dividerInset: AppSpacing.md,
                  children: <Widget>[
                    for (final EnpRecordingExtension e in items)
                      QEntityRow(
                        key: Key('enp-rec-ext-${e.paymentIntentId}'),
                        embedded: true,
                        title: e.appointmentTitle,
                    detail: <String>[
                      enpPeso(e.amountPhp),
                      if (e.referenceNo != null)
                        l10n.enpToolsRecRef(e.referenceNo!),
                      if (e.createdAt != null) enpShortDate(e.createdAt!),
                    ].join(' · '),
                    statusLabel: EnpToolsStrings.extStatus(l10n, e.proofStatus),
                    statusTone: switch (e.proofStatus) {
                      'confirmed' => QStatusTone.success,
                      'rejected' => QStatusTone.error,
                      'submitted' => QStatusTone.inProgress,
                      _ => QStatusTone.warning,
                    },
                    leadingIcon: Icons.event_repeat,
                    semanticLabel:
                        '${e.appointmentTitle}, ${EnpToolsStrings.extStatus(l10n, e.proofStatus)}',
                    onTap: () async {},
                    trailing: e.proofStatus == 'awaiting_proof'
                        ? TextButton(
                            key: Key('enp-rec-ext-cancel-${e.paymentIntentId}'),
                            onPressed: () async {
                              try {
                                await ref
                                    .read(enpToolsClientProvider)
                                    .cancelExtension(e.paymentIntentId);
                              } catch (_) {}
                              await onChanged();
                            },
                            child: Text(EnpToolsStrings.recCancelRequest(l10n)),
                          )
                        : const SizedBox.shrink(),
                      ),
                  ],
                ),
              ],
            ),
    );
  }
}

/// In-app recording player (spec §4.5). Uses `webview_flutter` (already in pubspec) with
/// an HTML5 `<video>` for the signed URL — there is no `video_player` package. Previous /
/// Next move through the queue (web `RecordingPreviewDialog`).
class _PlayerSheet extends StatefulWidget {
  const _PlayerSheet({
    required this.title,
    required this.queue,
    required this.client,
  });

  final String title;
  final List<EnpRecording> queue;
  final EnpToolsClient client;

  @override
  State<_PlayerSheet> createState() => _PlayerSheetState();
}

class _PlayerSheetState extends State<_PlayerSheet> {
  AppL10n get l10n => context.l10n;

  int _index = 0;
  String? _error;
  bool _busy = false;
  bool _autoPlayAll = false;
  WebViewController? _web;

  @override
  void initState() {
    super.initState();
    unawaited(_loadPart(autoplay: true));
  }

  Future<void> _loadPart({required bool autoplay}) async {
    setState(() {
      _busy = true;
      _error = null;
      _web = null;
    });
    try {
      final String url = await widget.client.recordingUrl(
        widget.queue[_index].fileObjectId,
      );
      final String html =
          '''
<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body{margin:0;background:#000;height:100%;}video{width:100%;height:100%;object-fit:contain;}</style>
</head><body>
<video id="v" controls playsinline ${autoplay ? 'autoplay' : ''} src="${url.replaceAll('"', '&quot;')}"></video>
<script>
var v=document.getElementById('v');
v.addEventListener('ended',function(){RecordingPlayer.postMessage('ended');});
v.addEventListener('error',function(){RecordingPlayer.postMessage('error');});
</script>
</body></html>''';
      final WebViewController web = WebViewController()
        ..setJavaScriptMode(JavaScriptMode.unrestricted)
        ..setBackgroundColor(const Color(0xFF000000))
        ..addJavaScriptChannel(
          'RecordingPlayer',
          onMessageReceived: (JavaScriptMessage msg) {
            if (msg.message == 'ended' && _autoPlayAll) {
              if (_index < widget.queue.length - 1) {
                setState(() => _index++);
                unawaited(_loadPart(autoplay: true));
              }
            } else if (msg.message == 'error' && mounted) {
              setState(() => _error = EnpToolsStrings.recOpenFailed(l10n));
            }
          },
        )
        ..loadHtmlString(html, baseUrl: Uri.parse(url).origin);
      if (!mounted) return;
      setState(() {
        _web = web;
        _busy = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = enpError(e);
          _busy = false;
        });
      }
    }
  }

  Future<void> _go(int next, {required bool autoplay}) async {
    setState(() {
      _index = next;
      _autoPlayAll = autoplay && next == 0 && widget.queue.length > 1;
    });
    await _loadPart(autoplay: autoplay);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final int n = widget.queue.length;
    final EnpRecording current = widget.queue[_index];
    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppLayout.compactPageGutter,
        0,
        AppLayout.compactPageGutter,
        AppSpacing.md + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: Column(
        key: const Key('enp-rec-player'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            widget.title,
            style: theme.textTheme.titleMedium?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            n > 1
                ? '${EnpToolsStrings.recPartOf(l10n, _index + 1, n)} · ${enpShortDate(current.linkedAt)}'
                : enpShortDate(current.linkedAt),
            key: const Key('enp-rec-player-part'),
          ),
          const SizedBox(height: AppSpacing.sm),
          Expanded(
            child: ClipRRect(
              borderRadius: AppRadius.mdAll,
              child: ColoredBox(
                color: Colors.black,
                child: _busy
                    ? const Center(child: CircularProgressIndicator())
                    : _web == null
                    ? Center(
                        child: Text(
                          _error ?? EnpToolsStrings.recOpenFailed(l10n),
                          style: const TextStyle(color: Colors.white),
                          textAlign: TextAlign.center,
                        ),
                      )
                    : WebViewWidget(
                        key: ValueKey<String>('rec-web-$_index'),
                        controller: _web!,
                      ),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          if (n > 1)
            QButton.primary(
              key: const Key('enp-rec-play'),
              label: EnpToolsStrings.recPlayAll(l10n),
              icon: Icons.playlist_play,
              onPressed: () => _go(0, autoplay: true),
            )
          else
            QButton.primary(
              key: const Key('enp-rec-play'),
              label: EnpToolsStrings.recPlay(l10n),
              icon: Icons.play_arrow,
              isLoading: _busy,
              loadingLabel: EnpToolsStrings.recPlay(l10n),
              onPressed: () => _loadPart(autoplay: true),
            ),
          if (n > 1) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Row(
              children: <Widget>[
                Expanded(
                  child: QButton.secondary(
                    key: const Key('enp-rec-prev'),
                    label: EnpToolsStrings.recPrevious(l10n),
                    onPressed: _index == 0
                        ? null
                        : () => _go(_index - 1, autoplay: true),
                    disabledReason: l10n.enpToolsRecFirstPart,
                  ),
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: QButton.secondary(
                    key: const Key('enp-rec-next'),
                    label: EnpToolsStrings.recNext(l10n),
                    onPressed: _index >= n - 1
                        ? null
                        : () => _go(_index + 1, autoplay: true),
                    disabledReason: l10n.enpToolsRecLastPart,
                  ),
                ),
              ],
            ),
          ],
          if (_error != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Row(
              children: <Widget>[
                const Icon(
                  Icons.error_outline,
                  size: 18,
                  color: AppSurfaces.formError,
                ),
                const SizedBox(width: AppSpacing.xxs),
                Expanded(
                  child: Text(
                    _error!,
                    style: const TextStyle(color: AppSurfaces.formError),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

/// Extend access: pay by bank transfer, upload the proof, wait for confirmation. The
/// request is created when the sheet opens, as web's dialog does.
class _ExtendSheet extends StatefulWidget {
  const _ExtendSheet({required this.recording, required this.client});

  final EnpRecording recording;
  final EnpToolsClient client;

  @override
  State<_ExtendSheet> createState() => _ExtendSheetState();
}

class _ExtendSheetState extends State<_ExtendSheet> {
  AppL10n get l10n => context.l10n;

  EnpRecordingExtension? _ext;
  bool _loading = true;
  bool _busy = false;
  String? _error;
  String? _refError;
  String? _fileError;
  PlatformFile? _file;
  final TextEditingController _ref = TextEditingController();

  @override
  void initState() {
    super.initState();
    _start();
  }

  @override
  void dispose() {
    _ref.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    try {
      final EnpRecordingExtension e = await widget.client.createExtension(
        widget.recording.appointmentId,
        widget.recording.fileObjectId,
      );
      if (mounted) setState(() => _ext = e);
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = '${EnpToolsStrings.recStartFailed(l10n)} ${enpError(e)}',
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pick() async {
    final PlatformFile? f = await FilePicker.pickFile(
      type: FileType.custom,
      allowedExtensions: const <String>['pdf', 'png', 'jpg', 'jpeg', 'webp'],
    );
    if (f == null || !mounted) return;
    setState(() {
      _file = f;
      _fileError = validateEnpProofFile(l10n, f.name, enpPickedSize(f));
    });
  }

  Future<void> _submit() async {
    final EnpRecordingExtension? ext = _ext;
    if (ext == null) return;
    final String ref = _ref.text.trim();
    setState(() {
      _refError = ref.isEmpty ? EnpToolsStrings.recRefMissing(l10n) : null;
      _fileError = _file == null
          ? EnpToolsStrings.recProofMissing(l10n)
          : validateEnpProofFile(l10n, _file!.name, enpPickedSize(_file!));
    });
    if (_refError != null || _fileError != null || _file!.path == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.client.submitExtensionProof(
        paymentIntentId: ext.paymentIntentId,
        filePath: _file!.path!,
        fileName: _file!.name,
        referenceNo: ref,
      );
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = enpError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final EnpRecordingExtension? ext = _ext;
    if (ext != null && ext.proofStatus == 'awaiting_proof') {
      try {
        await widget.client.cancelExtension(ext.paymentIntentId);
      } catch (_) {}
    }
    if (mounted) Navigator.of(context).pop(false);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final String status = _ext?.proofStatus ?? 'awaiting_proof';
    final bool canSubmit = status == 'awaiting_proof' || status == 'rejected';
    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppLayout.compactPageGutter,
        0,
        AppLayout.compactPageGutter,
        AppSpacing.md + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: SingleChildScrollView(
        child: Column(
          key: const Key('enp-rec-extend'),
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              EnpToolsStrings.recExtendTitle(l10n),
              style: theme.textTheme.titleMedium?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(widget.recording.title),
            const SizedBox(height: AppSpacing.sm),
            if (_loading)
              const QSkeletonRows(count: 2)
            else ...<Widget>[
              QVerticalStepper(
                steps: <QStepperStep>[
                  QStepperStep(
                    title: EnpToolsStrings.recStep1(l10n),
                    state: QStepState.done,
                    summary: enpPeso(
                      _ext?.amountPhp ?? enpRecordingExtensionPricePhp,
                    ),
                  ),
                  QStepperStep(
                    title: EnpToolsStrings.recStep2(l10n),
                    state: canSubmit ? QStepState.current : QStepState.done,
                  ),
                  QStepperStep(
                    title: EnpToolsStrings.recStep3(l10n),
                    state: canSubmit ? QStepState.locked : QStepState.current,
                    summary: canSubmit
                        ? null
                        : EnpToolsStrings.extStatus(l10n, status),
                  ),
                ],
              ),
              if (_ext?.rejectionReason != null) ...<Widget>[
                const SizedBox(height: AppSpacing.xs),
                Text(
                  _ext!.rejectionReason!,
                  style: const TextStyle(color: AppSurfaces.formError),
                ),
              ],
              if (canSubmit) ...<Widget>[
                const SizedBox(height: AppSpacing.md),
                QFormField(
                  label: EnpToolsStrings.recRefLabel(l10n),
                  required: true,
                  error: _refError,
                  child: TextField(
                    key: const Key('enp-rec-ref'),
                    controller: _ref,
                    decoration: QFormField.decoration(
                      context,
                      hint: EnpToolsStrings.recRefHint(l10n),
                      hasError: _refError != null,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                QFormField(
                  label: EnpToolsStrings.recProofLabel(l10n),
                  required: true,
                  error: _fileError,
                  helper: l10n.enpToolsRecProofHelper,
                  child: QButton.secondary(
                    key: const Key('enp-rec-pick'),
                    label: _file?.name ?? EnpToolsStrings.recProofPick(l10n),
                    icon: Icons.attach_file,
                    onPressed: _pick,
                  ),
                ),
              ],
            ],
            if (_error != null) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              Text(
                _error!,
                style: const TextStyle(color: AppSurfaces.formError),
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            if (canSubmit && !_loading)
              QButton.primary(
                key: const Key('enp-rec-submit'),
                label: EnpToolsStrings.recProofSend(l10n),
                isLoading: _busy,
                loadingLabel: EnpToolsStrings.recProofSend(l10n),
                onPressed: _ext == null ? null : _submit,
                disabledReason: l10n.enpToolsRecNotReady,
              ),
            const SizedBox(height: AppSpacing.xs),
            QButton.tertiary(
              key: const Key('enp-rec-extend-close'),
              label: canSubmit ? EnpToolsStrings.cancel(l10n) : EnpToolsStrings.close(l10n),
              onPressed: _cancel,
            ),
          ],
        ),
      ),
    );
  }
}
