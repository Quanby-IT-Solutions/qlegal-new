import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/documents/domain/document_file_name.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/enp/presentation/create/enp_system_downloads.dart';
import 'package:mobile/features/enp/presentation/my_documents/enp_notarized_void_route.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notary's notarized documents (spec §4.9).
///
/// ENP-009 / R-10: rows come from [documentListControllerProvider] notarized
/// filter (same count as Transactions). Actions (View / Download / Share /
/// Verify / Request void) use a matching [SignedDocumentRecord] when
/// `/signed/documents` has one; otherwise View opens via [DocumentListRoute].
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

  DocumentListRoute get _docsRoute => DocumentListRoute(onGetHelp: () {});

  @override
  void dispose() {
    _debounce.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      await Future.wait<void>(<Future<void>>[
        ref.read(documentListControllerProvider.notifier).refresh(),
        ref.read(signedDocumentsProvider.notifier).refresh(),
      ]);
    } on Object {
      // Provider error states carry failures.
    }
  }

  SignedDocumentRecord? _signedFor(DocumentSummary doc) {
    final List<SignedDocumentRecord>? signed =
        ref.read(signedDocumentsProvider).value;
    if (signed == null) return null;
    for (final SignedDocumentRecord r in signed) {
      if (r.appointmentId == doc.id) return r;
    }
    return null;
  }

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

  Future<void> _open(DocumentSummary doc) async {
    final SignedDocumentRecord? signed = _signedFor(doc);
    if (signed != null) {
      await _openActions(doc, signed);
      return;
    }
    // No sealed-document row yet: still open the Transactions path (View).
    await _docsRoute.openRow(context, ref, doc);
  }

  Future<void> _openActions(
    DocumentSummary doc,
    SignedDocumentRecord signed,
  ) async {
    final String sheetTitle =
        doc.title.isEmpty ? signed.documentTitle : doc.title;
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
                  sheetTitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(ctx).textTheme.titleMedium?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (!signed.isVoided) ...<Widget>[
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
              if (signed.allowsVoidRequest)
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
        await _view(signed);
      case 'download':
        await _download(signed);
      case 'share':
        await _share(signed);
      case 'verify':
        await _verify(signed);
      case 'void':
        await _requestVoid(signed);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AsyncValue<DocumentList> async = ref.watch(
      documentListControllerProvider,
    );
    // Keep signed docs warm for actions / void status.
    ref.watch(signedDocumentsProvider);
    return Scaffold(
      key: const Key('enp-notarized-list'),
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
                AppSpacing.xs,
              ),
              child: QPageHeader.pushed(
                title: context.l10n.enpMoreNotarized,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.others),
              ),
            ),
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

  List<Widget> _body(BuildContext context, AsyncValue<DocumentList> async) {
    final ThemeData theme = Theme.of(context);
    if (async.isLoading && !async.hasValue) {
      return const <Widget>[
        QPageListSkeleton(groups: 1, rowsPerGroup: 5),
      ];
    }
    if (async.hasError && !async.hasValue) {
      return <Widget>[
        QErrorView(
          failure: FailureMapper.map(async.error!),
          onRetry: () => unawaited(_refresh()),
        ),
      ];
    }
    final DocumentList list = async.value ?? const DocumentList.empty();
    final List<DocumentSummary> notarized = <DocumentSummary>[
      for (final DocumentSummary d in list.visible)
        if (d.status == PlainStatus.notarized) d,
    ];
    final List<DocumentSummary> rows = <DocumentSummary>[
      for (final DocumentSummary r in notarized)
        if (_query.isEmpty ||
            '${r.title} ${r.reference ?? ''} ${r.enpName ?? ''}'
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
        QPageEmptyState(
          key: const Key('notarized-empty'),
          icon: Icons.verified_outlined,
          title: notarized.isEmpty
              ? l10n.enpNotarizedEmpty
              : l10n.enpNotarizedNoMatch,
          hint: notarized.isEmpty ? l10n.enpNotarizedSearchHint : '',
        )
      else
        QSoftGroup(
          dividerInset: AppSpacing.md,
          children: <Widget>[
            for (final DocumentSummary r in rows)
              Builder(
                builder: (BuildContext _) {
                  final SignedDocumentRecord? signed = _signedFor(r);
                  final String title = r.title.isEmpty
                      ? (signed?.documentTitle.isNotEmpty == true
                            ? signed!.documentTitle
                            : l10n.enpApptsDocument)
                      : r.title;
                  final bool voided = signed?.isVoided == true;
                  final bool voidPending =
                      signed?.voidRequest.stage == VoidStage.pending;
                  return QEntityRow(
                    key: Key('notarized-${r.id}'),
                    embedded: true,
                    title: title,
                    detail: <String>[
                      if (r.reference != null && r.reference!.isNotEmpty)
                        r.reference!,
                      if (signed?.documentType != null &&
                          signed!.documentType!.isNotEmpty)
                        signed.documentType!,
                      if (signed?.registryEntryHint != null &&
                          signed!.registryEntryHint!.isNotEmpty)
                        signed.registryEntryHint!,
                      if (r.enpName != null && r.enpName!.isNotEmpty)
                        r.enpName!,
                    ].join(' · '),
                    statusLabel: voided
                        ? l10n.enpNotarizedStatusVoided
                        : voidPending
                        ? l10n.enpNotarizedStatusVoidRequested
                        : l10n.enpNotarizedStatusNotarized,
                    statusTone: voided
                        ? QStatusTone.error
                        : voidPending
                        ? QStatusTone.warning
                        : QStatusTone.success,
                    stamp: signed?.completedAt != null
                        ? fmt.format(signed!.completedAt!)
                        : r.updatedAt == null
                        ? null
                        : fmt.format(r.updatedAt!),
                    leadingIcon: Icons.verified_outlined,
                    semanticLabel: l10n.enpNotarizedActionsSemantic(title),
                    onTap: () => unawaited(_open(r)),
                  );
                },
              ),
          ],
        ),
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
