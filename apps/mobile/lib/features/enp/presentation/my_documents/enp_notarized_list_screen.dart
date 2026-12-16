import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/documents/domain/document_file_name.dart';
import 'package:mobile/features/enp/presentation/create/enp_system_downloads.dart';
import 'package:mobile/features/enp/presentation/my_documents/enp_notarized_void_route.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_page_header.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notary's own notarized documents (spec §4.9): a grey list of the finished
/// documents with a row sheet of Download / Share, Verify and Request void.
///
/// Reads `GET /signed/documents` through the existing signed-documents provider. Certified
/// true copy controls stay hidden here, as they do for every ENP surface.
class EnpNotarizedListScreen extends ConsumerStatefulWidget {
  const EnpNotarizedListScreen({super.key});

  @override
  ConsumerState<EnpNotarizedListScreen> createState() =>
      _EnpNotarizedListScreenState();
}

class _EnpNotarizedListScreenState
    extends ConsumerState<EnpNotarizedListScreen> {
  String _query = '';
  late final QSearchDebouncer _debounce = QSearchDebouncer(
    (String v) => setState(() => _query = v.trim().toLowerCase()),
  );
  String? _notice;

  @override
  void dispose() {
    _debounce.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      await ref.read(signedDocumentsProvider.notifier).refresh();
    } on Object {
      // The provider's error state carries it.
    }
  }

  /// Fetches the sealed PDF for [record] and saves via [enpSaveToSystemDownloads].
  Future<({EnpSavedDownload saved, String? password})> _fetch(
    SignedDocumentRecord record,
  ) async {
    final AppL10n l10n = context.l10n;
    final IenSigningClient client = ref.read(ienSigningClientProvider);
    final MeetingDocumentSigners roster = await client.signers(
      meetingId: record.appointmentId,
      documentId: record.documentFileId,
    );
    final List<int> bytes = await client.notarizedPdf(
      meetingId: record.appointmentId,
      documentId: record.documentFileId,
    );
    final String name = documentFileName(
      record.documentTitle,
      sealed: true,
      disambiguator: record.documentFileId,
    );
    final EnpSavedDownload saved = await enpSaveToSystemDownloads(
      bytes: bytes,
      fileName: '$name.pdf',
      l10n: l10n,
    );
    return (
      saved: saved,
      password: roster.isPasswordProtected
          ? roster.documentPassword?.trim()
          : null,
    );
  }

  Future<void> _guard(Future<void> Function() body) async {
    try {
      await body();
    } on Object catch (error) {
      if (!mounted) return;
      setState(
        () => _notice = FailureCopy.of(
          context.l10n,
          FailureMapper.map(error),
        ).body,
      );
    }
  }

  Future<void> _download(SignedDocumentRecord record) => _guard(() async {
    final ({EnpSavedDownload saved, String? password}) result =
        await _fetch(record);
    if (!mounted) return;
    setState(() => _notice = result.saved.message);
  });

  Future<void> _share(SignedDocumentRecord record) => _guard(() async {
    final ({EnpSavedDownload saved, String? password}) result =
        await _fetch(record);
    if (!mounted) return;
    await ref
        .read(shareSheetProvider)
        .shareFile(result.saved.localFile.path, title: record.documentTitle);
  });

  Future<void> _view(SignedDocumentRecord record) => _guard(() async {
    final ({EnpSavedDownload saved, String? password}) result =
        await _fetch(record);
    if (!mounted) return;
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (BuildContext ctx) => Scaffold(
          body: NotarizedPdfViewerScreen(
            path: result.saved.localFile.path,
            title: record.documentTitle,
            password: result.password,
            onBack: () => Navigator.pop(ctx),
          ),
        ),
      ),
    );
  });

  Future<void> _verify(SignedDocumentRecord record) {
    final String? code = record.documentCode?.trim();
    return Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (BuildContext _) => VerifyDocumentRoute(
          initialCode: (code == null || code.isEmpty) ? null : code,
        ),
      ),
    );
  }

  Future<void> _requestVoid(SignedDocumentRecord record) async {
    final bool? sent = await Navigator.of(context).push<bool>(
      QPage.imperative<bool>(
        builder: (BuildContext _) => EnpNotarizedVoidRoute(record: record),
      ),
    );
    if (sent != true || !mounted) return;
    setState(() => _notice = context.l10n.voidRequestSent);
    await _refresh();
  }

  Future<void> _openActions(SignedDocumentRecord record) async {
    final String? choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (BuildContext ctx) {
        final AppL10n sheetL10n = ctx.l10n;
        return SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  0,
                  AppSpacing.md,
                  AppSpacing.xs,
                ),
                child: Text(
                  record.documentTitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(ctx).textTheme.titleMedium?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (!record.isVoided) ...<Widget>[
                _SheetAction(
                  actionKey: 'view',
                  icon: Icons.visibility_outlined,
                  label: sheetL10n.enpNotarizedView,
                ),
                _SheetAction(
                  actionKey: 'download',
                  icon: Icons.download_outlined,
                  label: sheetL10n.enpNotarizedDownload,
                ),
                _SheetAction(
                  actionKey: 'share',
                  icon: Icons.ios_share_outlined,
                  label: sheetL10n.enpNotarizedShare,
                ),
              ],
              _SheetAction(
                actionKey: 'verify',
                icon: Icons.verified_outlined,
                label: sheetL10n.enpNotarizedVerify,
              ),
              if (record.allowsVoidRequest)
                _SheetAction(
                  actionKey: 'void',
                  icon: Icons.report_gmailerrorred_outlined,
                  label: sheetL10n.enpNotarizedRequestVoid,
                ),
            ],
          ),
        );
      },
    );
    if (choice == null || !mounted) return;
    switch (choice) {
      case 'view':
        await _view(record);
      case 'download':
        await _download(record);
      case 'share':
        await _share(record);
      case 'verify':
        await _verify(record);
      case 'void':
        await _requestVoid(record);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AsyncValue<List<SignedDocumentRecord>> async = ref.watch(
      signedDocumentsProvider,
    );
    return Scaffold(
      key: const Key('enp-notarized-list'),
      backgroundColor: theme.colorScheme.surface,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            EnpPageHeader(title: context.l10n.enpMoreNotarized),
            Expanded(
              child: QRefreshable(
                onRefresh: _refresh,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  scrollCacheExtent: QRefreshable.unboundedCacheExtent,
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.xs,
                    AppSpacing.md,
                    AppSpacing.xl,
                  ),
                  children: _body(context, async),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _body(
    BuildContext context,
    AsyncValue<List<SignedDocumentRecord>> async,
  ) {
    final ThemeData theme = Theme.of(context);
    if (async.isLoading && !async.hasValue) {
      return const <Widget>[QSkeletonRows(count: 5)];
    }
    if (async.hasError && !async.hasValue) {
      return <Widget>[
        const SizedBox(height: AppSpacing.xl),
        Center(
          child: Text(
            FailureCopy.of(context.l10n, FailureMapper.map(async.error!)).body,
            key: const Key('notarized-error'),
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppSurfaces.formError,
            ),
          ),
        ),
        Center(
          child: TextButton(
            onPressed: () => unawaited(_refresh()),
            child: Text(context.l10n.commonRefresh),
          ),
        ),
      ];
    }
    final List<SignedDocumentRecord> all =
        async.value ?? const <SignedDocumentRecord>[];
    final List<SignedDocumentRecord> rows = <SignedDocumentRecord>[
      for (final SignedDocumentRecord r in all)
        if (_query.isEmpty ||
            '${r.documentTitle} ${r.registryEntryHint ?? ''} ${r.documentType ?? ''}'
                .toLowerCase()
                .contains(_query))
          r,
    ];
    final AppL10n l10n = context.l10n;
    final DateFormat fmt = DateFormat.yMMMd();
    return <Widget>[
      if (_notice != null) ...<Widget>[
        Semantics(
          liveRegion: true,
          child: QSoftCard(
            child: Text(
              _notice!,
              key: const Key('notarized-notice'),
              style: theme.textTheme.bodyMedium,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
      ],
      ClientSearchFilterBar(
        hint: l10n.enpNotarizedSearchHint,
        onChanged: _debounce.call,
        searchKey: const Key('q-search-field'),
      ),
      const SizedBox(height: AppSpacing.md),
      if (rows.isEmpty)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.xl),
          child: Center(
            child: Text(
              all.isEmpty
                  ? l10n.enpNotarizedEmpty
                  : l10n.enpNotarizedNoMatch,
              key: const Key('notarized-empty'),
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
          ),
        )
      else
        for (final SignedDocumentRecord r in rows) ...<Widget>[
          QEntityRow(
            key: Key('notarized-${r.id}'),
            title: r.documentTitle,
            detail: <String>[
              if (r.documentType != null && r.documentType!.isNotEmpty)
                r.documentType!,
              if (r.registryEntryHint != null &&
                  r.registryEntryHint!.isNotEmpty)
                r.registryEntryHint!,
            ].join(' · '),
            statusLabel: r.isVoided
                ? l10n.enpNotarizedStatusVoided
                : r.voidRequest.stage == VoidStage.pending
                ? l10n.enpNotarizedStatusVoidRequested
                : l10n.enpNotarizedStatusNotarized,
            statusTone: r.isVoided
                ? QStatusTone.error
                : r.voidRequest.stage == VoidStage.pending
                ? QStatusTone.warning
                : QStatusTone.success,
            stamp: r.completedAt == null ? null : fmt.format(r.completedAt!),
            leadingIcon: Icons.verified_outlined,
            semanticLabel: l10n.enpNotarizedActionsSemantic(r.documentTitle),
            onTap: () => _openActions(r),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
    ];
  }
}

class _SheetAction extends StatelessWidget {
  const _SheetAction({
    required this.actionKey,
    required this.icon,
    required this.label,
  });

  final String actionKey;
  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) => ListTile(
    key: Key('notarized-action-$actionKey'),
    minTileHeight: AppSizing.minTouchTarget,
    leading: Icon(icon, color: AppPalette.royalBlue),
    title: Text(label),
    onTap: () => Navigator.of(context).pop(actionKey),
  );
}
