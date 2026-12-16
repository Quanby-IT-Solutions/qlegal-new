import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart' show enpError;
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_client.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_model.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_sheets.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One entry of the notarial book (spec §4.4 "Entry detail page"): grouped cards for the
/// act, parties, location, purpose, fee, remarks, the notarized PDF with its password,
/// the verification trail, the ENB signatures and the access requests. The sticky footer
/// carries Sync, Copy verification code and Mark as void.
class NotarialBookEntryScreen extends ConsumerStatefulWidget {
  const NotarialBookEntryScreen({
    super.key,
    required this.actId,
    this.readOnly = false,
  });

  final String actId;

  /// Secretary / view-only mode: hide void, sync, upgrade and access decisions.
  final bool readOnly;

  @override
  ConsumerState<NotarialBookEntryScreen> createState() =>
      _NotarialBookEntryScreenState();
}

enum _EntryMenu { markVoid, copyCode }

class _NotarialBookEntryScreenState
    extends ConsumerState<NotarialBookEntryScreen> {
  AppL10n get l10n => context.l10n;

  bool _syncing = false;
  bool _opening = false;
  bool _loadingCode = false;
  bool _trailOpen = false;
  String? _loadedCode;
  Future<List<VerificationTrailEntry>>? _trail;

  NotarialBookClient get _client => ref.read(notarialBookClientProvider);

  void _snack(String message) => ScaffoldMessenger.maybeOf(
    context,
  )?.showSnackBar(SnackBar(content: Text(message)));

  Future<void> _copy(String value, String what) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (mounted) _snack('$what ${NbStrings.detailCopied(l10n).toLowerCase()}');
  }

  Future<void> _refresh() async {
    final Future<List<EnbAct>> fresh = ref.refresh(enbActsProvider.future);
    await fresh;
  }

  Future<void> _sync(EnbAct act) async {
    if (widget.readOnly) return;
    setState(() => _syncing = true);
    try {
      await _client.bulkSync(<String>[act.id]);
      if (mounted) _snack(NbStrings.syncSubmitted(l10n));
      await _refresh();
    } catch (e) {
      if (mounted) {
        _snack(
          e is BulkSyncException
              ? e.message
              : _serverMessage(e, NbStrings.syncFailedSnack(l10n)),
        );
      }
    } finally {
      if (mounted) setState(() => _syncing = false);
    }
  }

  String _serverMessage(Object e, String fallback) =>
      e is DioException ? enpError(e) : fallback;

  /// The verification code: the QSign code, a code already on the act, or the one the
  /// server resolves on request.
  String? _codeOf(EnbAct act) =>
      act.qsignVerificationCode ?? act.documentCode ?? _loadedCode;

  Future<void> _copyCode(EnbAct act) async {
    final String? known = _codeOf(act);
    if (known != null) {
      await _copy(known, NbStrings.detailVerification(l10n));
      return;
    }
    setState(() => _loadingCode = true);
    try {
      final String? code = await _client.refreshDocumentCode(act.id);
      if (!mounted) return;
      if (code == null) {
        _snack(NbStrings.detailNoCode(l10n));
      } else {
        setState(() => _loadedCode = code);
        _snack(NbStrings.detailCodeLoaded(l10n));
      }
    } catch (e) {
      if (mounted) _snack(_serverMessage(e, NbStrings.detailNoCode(l10n)));
    } finally {
      if (mounted) setState(() => _loadingCode = false);
    }
  }

  Future<void> _void(EnbAct act) async {
    if (widget.readOnly) return;
    final bool? done = await showVoidSheet(context, client: _client, act: act);
    if (done == true) {
      if (mounted) _snack(NbStrings.voidDone(l10n));
      ref.invalidate(enbActsProvider);
    }
  }

  Future<void> _upgrade(EnbAct act) async {
    if (widget.readOnly) return;
    final bool ok = await QConfirmationDialog.show(
      context,
      title: NbStrings.detailUpgradeTitle(l10n),
      consequence: NbStrings.detailUpgradeBody(l10n),
      confirmLabel: NbStrings.detailUpgradeConfirm(l10n),
      cancelLabel: NbStrings.cancel(l10n),
      isDestructive: false,
    );
    if (!ok || !mounted) return;
    try {
      await _client.upgradeStorage(act.id);
      if (mounted) _snack(NbStrings.detailUpgraded(l10n));
      await _refresh();
    } catch (e) {
      if (mounted) _snack(_serverMessage(e, NbStrings.detailPdfFailed(l10n)));
    }
  }

  /// Fetches the sealed PDF, or opens the stored link when the act has no proxied file.
  Future<Uint8List?> _fetchPdf(EnbAct act) async {
    final bool proxied = act.documentFileObjectId?.trim().isNotEmpty ?? false;
    if (!proxied) {
      final Uri? uri = Uri.tryParse(act.realDocumentUrl);
      if (uri != null) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
      }
      return null;
    }
    try {
      return await _client.notarizedPdf(act.id);
    } on NotarizedPdfNotReady {
      if (mounted) _snack(NbStrings.detailPdfNotReady(l10n));
    } catch (e) {
      if (mounted) _snack(_serverMessage(e, NbStrings.detailPdfFailed(l10n)));
    }
    return null;
  }

  Future<void> _viewPdf(EnbAct act) async {
    setState(() => _opening = true);
    try {
      final Uint8List? bytes = await _fetchPdf(act);
      if (bytes == null || !mounted) return;
      final Directory dir = await Directory(
        '${(await getTemporaryDirectory()).path}/enb-notarized',
      ).create();
      final File file = await File(
        '${dir.path}/${act.id}.pdf',
      ).writeAsBytes(bytes);
      try {
        if (!mounted) return;
        await Navigator.of(context).push<void>(
          QPage.imperative<void>(
            builder: (BuildContext ctx) => Scaffold(
              body: NotarizedPdfViewerScreen(
                path: file.path,
                title: act.title,
                password: act.documentPassword,
                onBack: () => Navigator.pop(ctx),
              ),
            ),
          ),
        );
      } finally {
        if (await file.exists()) await file.delete();
      }
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  Future<void> _downloadPdf(EnbAct act) async {
    setState(() => _opening = true);
    try {
      final Uint8List? bytes = await _fetchPdf(act);
      if (bytes == null || !mounted) return;
      final RenderBox? box = context.findRenderObject() as RenderBox?;
      await SharePlus.instance.share(
        ShareParams(
          files: <XFile>[XFile.fromData(bytes, mimeType: 'application/pdf')],
          fileNameOverrides: <String>['notarized-${act.entryNo}.pdf'],
          sharePositionOrigin: box == null
              ? null
              : box.localToGlobal(Offset.zero) & box.size,
        ),
      );
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  Future<void> _verify(EnbAct act) async {
    final String? code = _codeOf(act);
    if (code == null) return;
    final String base = AppConfig.webPortalUrl.replaceAll(RegExp(r'/+$'), '');
    final String url = act.qsignVerificationCode != null
        ? '$base/verify/document/${Uri.encodeComponent(code)}?via=enb'
        : '$base/verify/document?code=${Uri.encodeQueryComponent(code)}';
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  Future<void> _decide(EnbAccessRequest r) async {
    if (widget.readOnly) return;
    String? signature;
    try {
      signature = (await ref.read(enbLedgerSignatureProvider.future)).resolved;
    } catch (_) {
      signature = null;
    }
    if (!mounted) return;
    final bool? done = await showDecideAccessSheet(
      context,
      client: _client,
      request: r,
      signature: signature,
    );
    if (done == true) ref.invalidate(enbActsProvider);
  }

  void _toggleTrail(EnbAct act) {
    setState(() {
      _trailOpen = !_trailOpen;
      final String? code = act.qsignVerificationCode;
      if (_trailOpen && _trail == null && code != null) {
        _trail = _client.verificationTrail(code);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final AsyncValue<List<EnbAct>> acts = ref.watch(enbActsProvider);
    final EnbAct? act = acts.value
        ?.where((EnbAct a) => a.id == widget.actId)
        .firstOrNull;

    if (act == null) {
      return Scaffold(
        backgroundColor: theme.colorScheme.surface,
        body: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              _DetailHeader(title: NbStrings.detailTitle(l10n)),
              Expanded(
                child: Center(
                  child: acts.isLoading
                      ? const CircularProgressIndicator()
                      : Padding(
                          padding: const EdgeInsets.all(AppSpacing.lg),
                          child: Text(
                            NbStrings.detailLoadFailed(l10n),
                            textAlign: TextAlign.center,
                            style: theme.textTheme.bodyMedium,
                          ),
                        ),
                ),
              ),
            ],
          ),
        ),
      );
    }

    final bool readOnly = widget.readOnly;
    final bool showSync =
        !readOnly && (act.needsSync || act.sync == EnbSync.failed);
    final bool showVoid = !readOnly && act.canMarkVoid;
    final bool showMenu = showVoid || _codeOf(act) != null;
    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            _DetailHeader(
              title: '${NbStrings.detailTitle(l10n)} ${act.docNo.padLeft(4, '0')}',
              menu: showMenu
                  ? PopupMenuButton<_EntryMenu>(
                      key: const Key('nb-entry-menu'),
                      tooltip: NbStrings.detailMore(l10n),
                      color: theme.colorScheme.surface,
                      onSelected: (_EntryMenu m) => unawaited(
                        m == _EntryMenu.markVoid ? _void(act) : _copyCode(act),
                      ),
                      icon: Container(
                        width: AppSizing.minTouchTarget,
                        height: AppSizing.minTouchTarget,
                        decoration: BoxDecoration(
                          color: theme.colorScheme.surfaceContainer,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.more_horiz,
                          color: AppPalette.navy,
                        ),
                      ),
                      itemBuilder: (BuildContext _) =>
                          <PopupMenuEntry<_EntryMenu>>[
                            if (showVoid)
                              PopupMenuItem<_EntryMenu>(
                                value: _EntryMenu.markVoid,
                                child: Text(
                                  act.hasPendingVoidRequest
                                      ? NbStrings.detailReviewVoid(l10n)
                                      : NbStrings.detailMarkVoid(l10n),
                                ),
                              ),
                            PopupMenuItem<_EntryMenu>(
                              value: _EntryMenu.copyCode,
                              child: Text(NbStrings.detailCopyCode(l10n)),
                            ),
                          ],
                    )
                  : null,
            ),
            Expanded(
              child: QRefreshable(
                onRefresh: _refresh,
                child: ListView(
                  key: const Key('nb-entry-scroll'),
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.xs,
                    AppSpacing.md,
                    AppSpacing.xl,
                  ),
                  children: _sections(theme, act),
                ),
              ),
            ),
            QStickyFooter(
              children: <Widget>[
                if (showSync)
                  QButton.primary(
                    key: const Key('nb-entry-sync'),
                    label: act.sync == EnbSync.failed
                        ? NbStrings.syncRetry(l10n)
                        : NbStrings.syncAction(l10n),
                    icon: Icons.sync,
                    onPressed: act.canSync ? () => _sync(act) : null,
                    disabledReason: act.syncBlockedKey == 'storageExpired'
                        ? NbStrings.syncStorageExpired(l10n)
                        : NbStrings.syncNeedsPdf(l10n),
                    isLoading: _syncing,
                    loadingLabel: NbStrings.bulkRunning(l10n),
                    analyticsAction: 'enb_entry_sync',
                  ),
                QButton.secondary(
                  key: const Key('nb-entry-copy-code'),
                  label: _codeOf(act) != null
                      ? NbStrings.detailCopyCode(l10n)
                      : NbStrings.detailLoadCode(l10n),
                  onPressed: () => _copyCode(act),
                  isLoading: _loadingCode,
                  loadingLabel: NbStrings.detailOpening(l10n),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _sections(ThemeData theme, EnbAct act) {
    const SizedBox gap = SizedBox(height: AppSpacing.md);
    final String mode = notarizationMode(act.sessionMode, l10n);
    final List<String> principalIds = partyIdLines(act, 'principal', l10n);
    final List<String> witnessIds = partyIdLines(act, 'witness', l10n);
    final String? purpose = act.purposeOfNotarization;
    final String remarks =
        act.feeRemarks ?? (act.isCompleted ? l10n.enpNbFeeCompleted : '—');
    final String? code = _codeOf(act);
    final bool revised = act.qsignRevisionNumber > 0;
    final ({String label, QStatusTone tone, IconData? icon}) pill = syncPill(
      l10n,
      act,
    );

    return <Widget>[
      // Header: pills + title.
      Wrap(
        spacing: AppSpacing.xs,
        runSpacing: AppSpacing.xs,
        children: <Widget>[
          QStatusBadge(label: act.entryNo, tone: QStatusTone.neutral),
          QStatusBadge(label: pill.label, tone: pill.tone, icon: pill.icon),
          QStatusBadge(
            label: '${scActLabel(act.actType, l10n)} · $mode',
            tone: QStatusTone.inProgress,
          ),
          if (act.isPreSigned)
            QStatusBadge(
              label: NbStrings.pillPreSigned(l10n),
              tone: QStatusTone.inProgress,
            ),
          if (act.isCancelled)
            QStatusBadge(
              label: NbStrings.pillCancelled(l10n),
              tone: QStatusTone.error,
            )
          else if (act.isIncomplete)
            QStatusBadge(
              label: NbStrings.pillIncomplete(l10n),
              tone: QStatusTone.neutral,
            ),
          if (act.hasPendingVoidRequest)
            QStatusBadge(
              label: NbStrings.pillVoidRequest(l10n),
              tone: QStatusTone.error,
            ),
          if (act.storageExpired)
            QStatusBadge(
              label: NbStrings.detailStorageExpired(l10n),
              tone: QStatusTone.error,
            )
          else if (act.storageStatus == 'expiring')
            QStatusBadge(
              label: NbStrings.detailStorageExpiring(l10n),
              tone: QStatusTone.warning,
            ),
        ],
      ),
      const SizedBox(height: AppSpacing.sm),
      Semantics(
        header: true,
        child: Text(
          act.title,
          style: theme.textTheme.titleLarge?.copyWith(
            color: AppPalette.navy,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      gap,
      if (act.isCancelled)
        _Callout(
          tone: _CalloutTone.error,
          title: NbStrings.detailCancelled(l10n),
          lines: <String>[
            if (act.appointmentCancelReason != null)
              '${NbStrings.detailReason(l10n)}: ${act.appointmentCancelReason}',
            if (act.incompleteCircumstances != null &&
                act.incompleteCircumstances != act.appointmentCancelReason)
              '${NbStrings.detailCircumstances(l10n)}: ${act.incompleteCircumstances}',
          ],
        )
      else if (act.isIncomplete)
        _Callout(
          tone: _CalloutTone.warning,
          lines: <String>[
            if (act.incompleteReason != null)
              '${NbStrings.detailReason(l10n)}: ${act.incompleteReason}',
            if (act.incompleteCircumstances != null)
              '${NbStrings.detailCircumstances(l10n)}: ${act.incompleteCircumstances}',
          ],
        ),
      if (act.isVoid)
        _Callout(
          tone: _CalloutTone.error,
          title: NbStrings.detailIsVoid(l10n),
          lines: <String>[
            if (act.voidReason != null)
              '${NbStrings.detailReason(l10n)}: ${act.voidReason}',
            if (act.voidRequestReason != null &&
                act.voidRequestReason != act.voidReason)
              '${NbStrings.detailClientRequest(l10n)}: ${act.voidRequestReason}',
          ],
        )
      else if (act.hasPendingVoidRequest)
        _Callout(
          tone: _CalloutTone.warning,
          title: NbStrings.pillVoidRequest(l10n),
          lines: <String>[
            '${NbStrings.detailClientRequest(l10n)}: ${act.voidRequestReason}',
            if (act.voidRequestedAt != null)
              '${NbStrings.detailAccessRequested(l10n)} ${formatManilaDateTime(act.voidRequestedAt!, l10n)}',
          ],
        ),
      if (act.isCancelled ||
          act.isIncomplete ||
          act.isVoid ||
          act.hasPendingVoidRequest)
        gap,

      _Group(
        title: NbStrings.detailNotarialAct(l10n),
        rows: <_Row>[
          _Row(NbStrings.detailNotarialAct(l10n), scActLabel(act.actType, l10n)),
          _Row(NbStrings.detailMode(l10n), mode),
          _Row(NbStrings.detailDateTime(l10n), formatManilaDateTime(act.executedAt, l10n)),
          _Row(
            NbStrings.detailDocPageBook(l10n),
            act.bookLine(
              doc: NbStrings.doc(l10n),
              page: NbStrings.page(l10n),
              book: NbStrings.book(l10n),
            ),
          ),
          if (act.isPreSigned)
            _Row(NbStrings.detailSigningMode(l10n), NbStrings.detailPreSigned(l10n)),
        ],
      ),
      gap,
      _Group(
        title: NbStrings.detailPrincipals(l10n),
        rows: <_Row>[
          _Row(
            NbStrings.detailPrincipalsLabel(l10n),
            act.principals.isEmpty
                ? '—'
                : act.principals.map((EnbParty p) => p.name).join(', '),
          ),
          _Row(
            NbStrings.detailWitnessesLabel(l10n),
            act.witnesses.isEmpty
                ? NbStrings.detailNone(l10n)
                : act.witnesses.map((EnbParty p) => p.name).join(', '),
          ),
          if (principalIds.isNotEmpty)
            _Row(NbStrings.detailPrincipalId(l10n), principalIds.join('\n')),
          if (witnessIds.isNotEmpty)
            _Row(NbStrings.detailWitnessId(l10n), witnessIds.join('\n')),
        ],
      ),
      gap,
      _Group(
        title: NbStrings.detailLocation(l10n),
        rows: <_Row>[
          _Row(
            NbStrings.detailLocation(l10n),
            act.location == enbPartiesInPhilippines
                ? enbPartiesInPh(l10n)
                : act.location,
          ),
        ],
      ),
      if (purpose != null || act.appointmentPurpose != null) ...<Widget>[
        gap,
        _Group(
          title: NbStrings.detailPurpose(l10n),
          rows: <_Row>[
            if (purpose != null)
              _Row(NbStrings.detailPurposeNotarization(l10n), purpose),
            if (act.appointmentPurpose != null)
              _Row(NbStrings.detailPurposeRequest(l10n), act.appointmentPurpose!),
          ],
        ),
      ],
      gap,
      _Group(
        title: NbStrings.detailFee(l10n),
        rows: <_Row>[
          _Row(NbStrings.detailFee(l10n), act.feeLabel),
          _Row(NbStrings.detailRemarks(l10n), remarks),
        ],
      ),
      if (act.attestations.isNotEmpty) ...<Widget>[
        gap,
        _Section(
          title: '$mode ${NbStrings.detailAttestations(l10n).toLowerCase()}',
          children: <Widget>[
            for (final EnbAttestation a in act.attestations)
              _Item(
                title: a.signerName,
                meta: '${a.role} · ${formatManilaDate(a.confirmedAt, l10n)}',
                body: a.text,
              ),
          ],
        ),
      ],
      gap,
      _Section(
        title: NbStrings.detailSignatures(l10n),
        subtitle: NbStrings.detailSignaturesRule(l10n),
        children: act.signatures.isEmpty
            ? <Widget>[
                Text(
                  NbStrings.detailNoSignatures(l10n),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
              ]
            : <Widget>[
                for (final EnbSignature s in act.signatures)
                  _Item(
                    title: s.signerName,
                    meta: '${s.signerRole} · ${formatManilaDate(s.signedAt, l10n)}',
                    image: s.image,
                  ),
              ],
      ),
      if (act.accessRequests.isNotEmpty) ...<Widget>[
        gap,
        _Section(
          title: NbStrings.detailAccess(l10n),
          children: <Widget>[
            for (final EnbAccessRequest r in act.accessRequests)
              _accessItem(theme, r),
          ],
        ),
      ],
      gap,
      _Section(
        title: NbStrings.detailDocument(l10n),
        children: <Widget>[
          if (code != null)
            _CopyLine(
              label: NbStrings.detailVerification(l10n),
              value: code,
              onCopy: () => _copy(code, NbStrings.detailVerification(l10n)),
            ),
          if (revised)
            Text(
              NbStrings.detailRevised(l10n),
              style: theme.textTheme.bodySmall?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
          if (act.documentPassword != null && !act.isCancelled)
            _CopyLine(
              label: NbStrings.detailPassword(l10n),
              value: act.documentPassword!,
              onCopy: () =>
                  _copy(act.documentPassword!, NbStrings.detailPassword(l10n)),
            ),
          const SizedBox(height: AppSpacing.xs),
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: <Widget>[
              if (act.canOpenPdf && act.storageExpired && !widget.readOnly)
                QButton.secondary(
                  key: const Key('nb-entry-upgrade'),
                  label: NbStrings.detailUpgrade(l10n),
                  fullWidth: false,
                  onPressed: () => _upgrade(act),
                )
              else if (act.canOpenPdf) ...<Widget>[
                QButton.secondary(
                  key: const Key('nb-entry-view'),
                  label: NbStrings.detailView(l10n),
                  icon: Icons.visibility_outlined,
                  fullWidth: false,
                  onPressed: _opening ? null : () => _viewPdf(act),
                  disabledReason: NbStrings.detailOpening(l10n),
                ),
                QButton.secondary(
                  key: const Key('nb-entry-download'),
                  label: NbStrings.detailDownload(l10n),
                  icon: Icons.download_outlined,
                  fullWidth: false,
                  onPressed: _opening ? null : () => _downloadPdf(act),
                  disabledReason: NbStrings.detailOpening(l10n),
                ),
              ],
              if (code != null)
                QButton.secondary(
                  key: const Key('nb-entry-verify'),
                  label: NbStrings.detailVerify(l10n),
                  icon: Icons.verified_outlined,
                  fullWidth: false,
                  onPressed: () => _verify(act),
                ),
            ],
          ),
        ],
      ),
      gap,
      _Group(
        title: NbStrings.detailNrid(l10n),
        rows: <_Row>[
          _Row(NbStrings.detailNridLabel(l10n), act.nrid),
          _Row(NbStrings.detailNrnLabel(l10n), act.scRefs.nrn),
          if (act.scEnvironment != null)
            _Row(
              NbStrings.detailEnvironment(l10n),
              _environmentLabel(act.scEnvironment!),
            ),
          if (act.projectUuid != null)
            _Row(NbStrings.detailProjectUuid(l10n), act.projectUuid!),
        ],
      ),
      if (act.qsignVerificationCode != null) ...<Widget>[
        gap,
        _trailSection(theme, act),
      ],
      if (act.sync == EnbSync.failed &&
          act.scRejectionReason != null) ...<Widget>[
        gap,
        _Callout(
          tone: _CalloutTone.error,
          title: NbStrings.detailSyncFailedTitle(l10n),
          lines: <String>[act.scRejectionReason!],
        ),
      ],
    ];
  }

  String _environmentLabel(String env) => switch (env) {
    'production' => l10n.enpNbEnvProduction,
    'staging' => l10n.enpNbEnvStaging,
    'legacy' => l10n.enpNbEnvLegacy,
    'stub' => l10n.enpNbEnvStub,
    _ => env,
  };

  Widget _accessItem(ThemeData theme, EnbAccessRequest r) {
    final (String, QStatusTone) outcome = switch (r.outcome) {
      'granted' => (NbStrings.outcomeGranted(l10n), QStatusTone.success),
      'refused' => (NbStrings.outcomeRefused(l10n), QStatusTone.error),
      _ => (NbStrings.outcomePending(l10n), QStatusTone.warning),
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xxs,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              Text(
                r.requesterName,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
              if (r.certifiedTrueCopy)
                const QStatusBadge(label: 'CTC', tone: QStatusTone.neutral),
              QStatusBadge(label: outcome.$1, tone: outcome.$2),
            ],
          ),
          Text(
            '${accessTypeLabel(l10n, r.requestType)} · ${NbStrings.detailAccessRequested(l10n)} '
            '${formatManilaDate(r.requestedAt, l10n)}',
            style: theme.textTheme.bodySmall?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
          Text(r.lawfulPurpose, style: theme.textTheme.bodyMedium),
          if (r.outcome == 'pending')
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: r.certifiedTrueCopy
                  ? Text(
                      NbStrings.decideCtc(l10n),
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: AppSemanticColors.textSecondary,
                      ),
                    )
                  : widget.readOnly
                  ? Text(
                      NbStrings.viewOnlyTitle(l10n),
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: AppSemanticColors.textSecondary,
                      ),
                    )
                  : QButton.secondary(
                      key: Key('nb-access-review-${r.id}'),
                      label: NbStrings.detailReview(l10n),
                      fullWidth: false,
                      onPressed: () => _decide(r),
                    ),
            ),
        ],
      ),
    );
  }

  Widget _trailSection(ThemeData theme, EnbAct act) => _Section(
    title: NbStrings.detailTrail(l10n),
    trailing: TextButton(
      key: const Key('nb-trail-toggle'),
      onPressed: () => _toggleTrail(act),
      child: Text(
        _trailOpen ? NbStrings.detailTrailHide(l10n) : NbStrings.detailTrailShow(l10n),
      ),
    ),
    children: <Widget>[
      if (_trailOpen && _trail != null)
        FutureBuilder<List<VerificationTrailEntry>>(
          future: _trail,
          builder:
              (
                BuildContext context,
                AsyncSnapshot<List<VerificationTrailEntry>> snap,
              ) {
                if (snap.connectionState != ConnectionState.done) {
                  return const LinearProgressIndicator();
                }
                if (snap.hasError) {
                  return Text(
                    NbStrings.detailTrailFailed(l10n),
                    style: theme.textTheme.bodyMedium,
                  );
                }
                final List<VerificationTrailEntry> rows =
                    snap.data ?? const <VerificationTrailEntry>[];
                if (rows.isEmpty) {
                  return Text(
                    NbStrings.detailTrailEmpty(l10n),
                    style: theme.textTheme.bodyMedium,
                  );
                }
                return Column(
                  children: <Widget>[
                    for (final VerificationTrailEntry e in rows)
                      _Item(
                        title: e.label,
                        meta: <String>[
                          formatManilaDateTime(e.at, l10n),
                          if (e.verifier != null) e.verifier!,
                        ].join(' · '),
                        body: e.result.isEmpty ? null : e.result,
                      ),
                  ],
                );
              },
        ),
    ],
  );
}

class _DetailHeader extends StatelessWidget {
  const _DetailHeader({required this.title, this.menu});

  final String title;
  final Widget? menu;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Padding(
    padding: const EdgeInsets.fromLTRB(
      AppSpacing.xs,
      AppSpacing.xs,
      AppSpacing.md,
      AppSpacing.xs,
    ),
    child: Row(
      children: <Widget>[
        IconButton(
          key: const Key('nb-entry-back'),
          tooltip: NbStrings.back(l10n),
          icon: const Icon(Icons.arrow_back),
          onPressed: () => Navigator.of(context).maybePop(),
        ),
        Expanded(
          child: Semantics(
            header: true,
            child: Text(
              title,
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ),
        ?menu,
      ],
    ),
  );
  }
}

class _Row {
  const _Row(this.label, this.value);
  final String label;
  final String value;
}

/// A grey grouped card of label / value rows (a read-only summary, so grey is allowed).
class _Group extends StatelessWidget {
  const _Group({required this.title, required this.rows});

  final String title;
  final List<_Row> rows;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        _Heading(title),
        QSoftCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              for (final (int i, _Row r) in rows.indexed) ...<Widget>[
                if (i > 0) const SizedBox(height: AppSpacing.sm),
                Semantics(
                  container: true,
                  label: '${r.label}, ${r.value}',
                  excludeSemantics: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        r.label,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      SelectableText(
                        r.value,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: AppPalette.navy,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading(this.text, {this.trailing});

  final String text;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(left: AppSpacing.xs, bottom: AppSpacing.xs),
    child: Row(
      children: <Widget>[
        Expanded(
          child: Semantics(
            header: true,
            child: Text(
              text,
              style: Theme.of(context).textTheme.titleSmall?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ),
        ?trailing,
      ],
    ),
  );
}

/// A grey card holding free-form children under a heading.
class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.children,
    this.subtitle,
    this.trailing,
  });

  final String title;
  final String? subtitle;
  final Widget? trailing;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: <Widget>[
      _Heading(title, trailing: trailing),
      QSoftCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            if (subtitle != null)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: Text(
                  subtitle!,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
              ),
            ...children,
          ],
        ),
      ),
    ],
  );
}

/// One entry of a list inside a card: title, meta, optional text and signature image on a
/// white inner callout.
class _Item extends StatelessWidget {
  const _Item({required this.title, required this.meta, this.body, this.image});

  final String title;
  final String meta;
  final String? body;
  final String? image;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(AppSpacing.sm),
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerLowest,
          borderRadius: BorderRadius.circular(AppRadius.control),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              title,
              style: theme.textTheme.titleSmall?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
            Text(
              meta,
              style: theme.textTheme.bodySmall?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
            if (image != null) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              NbSignatureImage(dataUrl: image!, height: 64),
            ],
            if (body != null) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              Text(body!, style: theme.textTheme.bodySmall),
            ],
          ],
        ),
      ),
    );
  }
}

/// A selectable value with a Copy control (verification code, document password).
class _CopyLine extends StatelessWidget {
  const _CopyLine({
    required this.label,
    required this.value,
    required this.onCopy,
  });

  final String label;
  final String value;
  final QAction onCopy;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  label,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
                SelectableText(
                  value,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: AppPalette.navy,
                    fontFamily: 'monospace',
                  ),
                ),
              ],
            ),
          ),
          QButton.tertiary(
            label: NbStrings.detailCopy(l10n),
            icon: Icons.copy_outlined,
            fullWidth: false,
            onPressed: onCopy,
          ),
        ],
      ),
    );
  }
}

enum _CalloutTone { warning, error }

class _Callout extends StatelessWidget {
  const _Callout({required this.tone, required this.lines, this.title});

  final _CalloutTone tone;
  final String? title;
  final List<String> lines;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool warn = tone == _CalloutTone.warning;
    final Color fg = warn ? const Color(0xFF7A3A06) : AppSemanticColors.error;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: AppSpacing.xs),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: warn
            ? AppSemanticColors.warningContainer
            : AppSemanticColors.errorContainer,
        borderRadius: BorderRadius.circular(AppRadius.card),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(
            warn ? Icons.info_outline : Icons.error_outline,
            color: warn ? AppSemanticColors.warning : AppSemanticColors.error,
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                if (title != null)
                  Text(
                    title!,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: fg,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                for (final String l in lines)
                  Text(
                    l,
                    style: theme.textTheme.bodyMedium?.copyWith(color: fg),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The pill that sums up an act's state, with its tone.
({String label, QStatusTone tone, IconData? icon}) syncPill(
  AppL10n l10n,
  EnbAct a,
) {
  if (a.isVoid) {
    return (
      label: NbStrings.pillVoid(l10n),
      tone: QStatusTone.error,
      icon: Icons.block,
    );
  }
  return switch (a.sync) {
    EnbSync.synced => (
      label: NbStrings.syncSynced(l10n),
      tone: QStatusTone.success,
      icon: null,
    ),
    EnbSync.pending => (
      label: NbStrings.syncPending(l10n),
      tone: QStatusTone.warning,
      icon: null,
    ),
    EnbSync.failed => (
      label: NbStrings.syncFailed(l10n),
      tone: QStatusTone.error,
      icon: null,
    ),
    EnbSync.notStarted => (
      label: NbStrings.syncNotStarted(l10n),
      tone: QStatusTone.neutral,
      icon: null,
    ),
  };
}
