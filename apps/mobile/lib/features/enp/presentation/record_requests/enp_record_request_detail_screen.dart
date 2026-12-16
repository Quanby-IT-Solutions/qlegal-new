import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/create/enp_system_downloads.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_inspection_meeting_screen.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_requests_api.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_action_sheet.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_actions.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_models.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One record request (spec §4.7, web `NotarialRequestDetail`): the status and what happens
/// next, the request's details, the fee, attached documents and the history, with the
/// stage's actions in a sticky footer. Every action posts to
/// `/notarial-record-requests/{id}/<action>` and the screen shows the server's answer.
class EnpRecordRequestDetailScreen extends ConsumerStatefulWidget {
  const EnpRecordRequestDetailScreen({super.key, required this.requestId});

  /// The record request id from the route.
  final String requestId;

  @override
  ConsumerState<EnpRecordRequestDetailScreen> createState() =>
      _EnpRecordRequestDetailScreenState();
}

class _EnpRecordRequestDetailScreenState
    extends ConsumerState<EnpRecordRequestDetailScreen> {
  /// The answer of the last action, so the screen shows it without a second fetch.
  RecordRequestDetail? _latest;
  String? _notice;

  Future<void> _run(RecordRequestDetail detail, RecordAction action) async {
    final EnpRecordRequestsApi api = ref.read(enpRecordRequestsApiProvider);
    final bool? done = await showRecordActionSheet(
      context,
      title: action.sheetTitle,
      description: action.description,
      submitLabel: action.label,
      fields: action.fields,
      submit: (Map<String, dynamic> body) async {
        final RecordRequestDetail next = await runRecordAction(
          api,
          widget.requestId,
          action,
          body,
        );
        if (mounted && next.json.isNotEmpty) {
          setState(() => _latest = next);
        }
      },
    );
    if (done != true || !mounted) return;
    ref
      ..invalidate(enpRecordRequestsProvider)
      ..invalidate(enpRecordRequestDetailProvider(widget.requestId));
    setState(() => _notice = '${action.label}: done.');
  }

  Future<RecordRequestDocument?> _loadDocumentBytes(
    Map<String, dynamic> doc,
  ) async {
    final String? key = (doc['id'] ?? doc['key'] ?? doc['document']) as String?;
    if (key == null) return null;
    return ref
        .read(enpRecordRequestsApiProvider)
        .document(widget.requestId, key);
  }

  Future<void> _openDocument(Map<String, dynamic> doc) async {
    try {
      final RecordRequestDocument? file = await _loadDocumentBytes(doc);
      if (file == null) return;
      final List<int> bytes = base64Decode(file.base64);
      final File local = await enpWriteTempPdf(
        bytes: bytes,
        prefix: 'record-request-',
      );
      if (!mounted) return;
      try {
        await Navigator.of(context).push<void>(
          QPage.imperative<void>(
            builder: (BuildContext ctx) => Scaffold(
              body: NotarizedPdfViewerScreen(
                path: local.path,
                title: file.filename,
                onBack: () => Navigator.pop(ctx),
              ),
            ),
          ),
        );
      } finally {
        await local.parent.delete(recursive: true);
      }
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _notice = enpError(error));
    }
  }

  Future<void> _downloadDocument(Map<String, dynamic> doc) async {
    final AppL10n l10n = context.l10n;
    try {
      final RecordRequestDocument? file = await _loadDocumentBytes(doc);
      if (file == null) return;
      final List<int> bytes = base64Decode(file.base64);
      final EnpSavedDownload saved = await enpSaveToSystemDownloads(
        bytes: bytes,
        fileName: file.filename,
        l10n: l10n,
      );
      if (!mounted) return;
      setState(() => _notice = saved.message);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() => _notice = enpError(error));
    }
  }

  Future<void> _joinInspection() async {
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (BuildContext _) => EnpInspectionMeetingScreen(
          requestId: widget.requestId,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final AsyncValue<RecordRequestDetail> async = ref.watch(
      enpRecordRequestDetailProvider(widget.requestId),
    );
    final RecordRequestDetail? detail =
        _latest ?? (async.hasValue ? async.value : null);
    final List<RecordAction> actions = detail == null
        ? const <RecordAction>[]
        : recordActionsFor(detail, l10n);
    final List<RecordAction> footer = actions
        .where((RecordAction a) => a.primary)
        .take(2)
        .toList();
    final List<RecordAction> others = actions
        .where((RecordAction a) => !footer.contains(a))
        .toList();
    return Scaffold(
      key: const Key('enp-record-request-detail'),
      backgroundColor: theme.colorScheme.surface,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.md,
                0,
              ),
              child: QPageHeader.pushed(
                title: l10n.enpRecordRequestTitle,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.others),
              ),
            ),
            if (detail != null && detail.referenceNo.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  0,
                  AppSpacing.md,
                  AppSpacing.xs,
                ),
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    detail.referenceNo,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                ),
              ),
            Expanded(
              child: QRefreshable(
                onRefresh: () async {
                  setState(() => _latest = null);
                  ref.invalidate(
                    enpRecordRequestDetailProvider(widget.requestId),
                  );
                  try {
                    await ref.read(
                      enpRecordRequestDetailProvider(widget.requestId).future,
                    );
                  } on Object {
                    // Shown by the error state.
                  }
                },
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  scrollCacheExtent: QRefreshable.unboundedCacheExtent,
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.xs,
                    AppSpacing.md,
                    AppSpacing.xl,
                  ),
                  children: detail == null
                      ? _placeholder(async, l10n)
                      : _content(context, detail, others, l10n),
                ),
              ),
            ),
            if (footer.isNotEmpty)
              QStickyFooter(
                axis: footer.length > 1 ? Axis.vertical : Axis.horizontal,
                children: <Widget>[
                  for (final RecordAction a in footer)
                    FilledButton(
                      key: Key('record-action-${a.action}'),
                      onPressed: () => _run(detail!, a),
                      child: Text(a.label),
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }

  List<Widget> _placeholder(
    AsyncValue<RecordRequestDetail> async,
    AppL10n l10n,
  ) {
    if (async.hasError) {
      return <Widget>[
        QPageErrorState(
          message: enpError(async.error!),
          onRetry: () => ref.invalidate(
            enpRecordRequestDetailProvider(widget.requestId),
          ),
        ),
      ];
    }
    return <Widget>[
      QPageLoadingState(label: l10n.enpRecordRequestTitle),
    ];
  }

  List<Widget> _content(
    BuildContext context,
    RecordRequestDetail d,
    List<RecordAction> others,
    AppL10n l10n,
  ) {
    final ThemeData theme = Theme.of(context);
    final DateFormat stamp = DateFormat.yMMMd().add_jm();
    final String? next = d.nextStep(l10n);
    final Map<String, dynamic> fee = d.fee;
    final List<Widget> detailRows = <Widget>[
      for (final MapEntry<String, dynamic> e in d.letterFields.entries)
        if (_scalar(e.value) case final String v when v.isNotEmpty)
          _InfoRow(label: _humanize(e.key), value: v),
    ];
    return <Widget>[
      if (_notice != null) ...<Widget>[
        Semantics(
          liveRegion: true,
          child: QSoftCard(
            child: Text(
              _notice!,
              key: const Key('record-notice'),
              style: theme.textTheme.bodyMedium,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
      ],
      Text(
        d.documentTitle.isEmpty ? d.kindLabel(l10n) : d.documentTitle,
        style: theme.textTheme.headlineSmall?.copyWith(
          color: AppPalette.navy,
          fontWeight: FontWeight.w700,
        ),
      ),
      const SizedBox(height: AppSpacing.xs),
      Wrap(
        spacing: AppSpacing.xs,
        runSpacing: AppSpacing.xs,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: <Widget>[
          QStatusBadge.enp(label: d.statusLabel(l10n), status: d.status),
          Text(
            <String>[
              d.kindLabel(l10n),
              if (d.requesterName.isNotEmpty) d.requesterName,
            ].join(' · '),
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
        ],
      ),
      if (next != null) ...<Widget>[
        const SizedBox(height: AppSpacing.md),
        QSoftCard(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              const Icon(Icons.flag_outlined, color: AppPalette.royalBlue),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  next,
                  key: const Key('record-next-step'),
                  style: theme.textTheme.bodyMedium,
                ),
              ),
            ],
          ),
        ),
      ],
      if (d.canJoinVirtualInspection) ...<Widget>[
        const SizedBox(height: AppSpacing.md),
        FilledButton.icon(
          key: const Key('record-join-virtual-inspection'),
          onPressed: _joinInspection,
          icon: const Icon(Icons.videocam_outlined),
          label: Text(l10n.enpRrJoinVideo),
        ),
      ],
      if (detailRows.isNotEmpty) ...<Widget>[
        const SizedBox(height: AppSpacing.lg),
        _Heading(l10n.enpRrHeadingDetails),
        const SizedBox(height: AppSpacing.xs),
        QSoftGroup(dividerInset: AppSpacing.md, children: detailRows),
      ],
      if (fee['feePhp'] != null) ...<Widget>[
        const SizedBox(height: AppSpacing.lg),
        _Heading(l10n.enpRrHeadingFee),
        const SizedBox(height: AppSpacing.xs),
        QSoftGroup(
          dividerInset: AppSpacing.md,
          children: <Widget>[
            _InfoRow(label: l10n.enpRrFeeAmount, value: '₱${fee['feePhp']}'),
            if (_scalar(fee['paymentInstructions']) case final String v
                when v.isNotEmpty)
              _InfoRow(label: l10n.enpRrHowToPay, value: v),
            if (_scalar(fee['paymentReference']) case final String v
                when v.isNotEmpty)
              _InfoRow(label: l10n.enpRrPaymentRef, value: v),
            if (_scalar(fee['paymentConfirmedAt']) case final String v
                when v.isNotEmpty)
              _InfoRow(
                label: l10n.enpRrPaymentConfirmed,
                value: _date(stamp, v),
              ),
          ],
        ),
      ],
      if (d.supportingFiles.isNotEmpty ||
          d.availableDocuments.isNotEmpty) ...<Widget>[
        const SizedBox(height: AppSpacing.lg),
        _Heading(l10n.enpRrHeadingDocs),
        const SizedBox(height: AppSpacing.xs),
        for (final Map<String, dynamic> doc in <Map<String, dynamic>>[
          ...d.availableDocuments,
          ...d.supportingFiles,
        ]) ...<Widget>[
          QEntityRow(
            title:
                _scalar(
                  doc['label'] ??
                      doc['name'] ??
                      doc['filename'] ??
                      doc['title'],
                ).isEmpty
                ? l10n.enpRrDocumentFallback
                : _scalar(
                    doc['label'] ??
                        doc['name'] ??
                        doc['filename'] ??
                        doc['title'],
                  ),
            semanticLabel: l10n.enpRrOpenDocument,
            onTap: () => _openDocument(doc),
            trailing: IconButton(
              key: Key(
                'record-download-${_scalar(doc['id'] ?? doc['key'] ?? doc['document'])}',
              ),
              tooltip: l10n.enpRrDownload,
              onPressed: () => _downloadDocument(doc),
              icon: const Icon(Icons.download_outlined),
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
      ],
      if (others.isNotEmpty) ...<Widget>[
        const SizedBox(height: AppSpacing.lg),
        _Heading(l10n.enpRrOtherActions),
        const SizedBox(height: AppSpacing.xs),
        for (final RecordAction a in others) ...<Widget>[
          OutlinedButton(
            key: Key('record-action-${a.action}'),
            style: a.destructive
                ? OutlinedButton.styleFrom(
                    foregroundColor: AppSurfaces.formError,
                  )
                : null,
            onPressed: () => _run(d, a),
            child: Text(a.label),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
      ],
      if (d.history.isNotEmpty) ...<Widget>[
        const SizedBox(height: AppSpacing.lg),
        _Heading(l10n.enpRrHistory),
        const SizedBox(height: AppSpacing.xs),
        QSoftGroup(
          dividerInset: AppSpacing.md,
          children: <Widget>[
            for (final Map<String, dynamic> h in d.history.reversed)
              _InfoRow(
                label: _date(stamp, _scalar(h['at'] ?? h['createdAt'])),
                value: _historyText(h, l10n),
              ),
          ],
        ),
      ],
    ];
  }
}

String _historyText(Map<String, dynamic> h, AppL10n l10n) {
  final String status = _scalar(h['status'] ?? h['toStatus']);
  final String note = _scalar(h['note'] ?? h['message'] ?? h['event']);
  return <String>[
    if (status.isNotEmpty) recordStatusLabel(status, l10n),
    if (note.isNotEmpty) note,
  ].join(' · ');
}

String _scalar(Object? v) => v is String || v is num || v is bool ? '$v' : '';

String _date(DateFormat fmt, String iso) {
  final DateTime? t = DateTime.tryParse(iso)?.toLocal();
  return t == null ? iso : fmt.format(t);
}

String _humanize(String key) {
  final String spaced = key.replaceAllMapped(
    RegExp(r'([a-z])([A-Z])'),
    (Match m) => '${m[1]} ${m[2]}',
  );
  return spaced.isEmpty
      ? key
      : '${spaced[0].toUpperCase()}${spaced.substring(1).toLowerCase()}';
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(
      text,
      style: Theme.of(context).textTheme.titleMedium?.copyWith(
        color: AppPalette.navy,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.sm,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            label,
            style: theme.textTheme.bodySmall?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
          const SizedBox(height: 2),
          Text(value, style: theme.textTheme.bodyMedium),
        ],
      ),
    );
  }
}
