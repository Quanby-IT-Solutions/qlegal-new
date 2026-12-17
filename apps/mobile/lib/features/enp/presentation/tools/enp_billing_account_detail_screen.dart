import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_client.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_strings.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_widgets.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One billing account (spec §4.11): retainer card (monthly amount, remaining, period,
/// coverage with Save coverage / End retainer), retainer usage and statements. The sticky
/// footer shows only while the coverage is being edited.
///
/// Reads `GET /client-billing/accounts/{id}`; writes `POST …/retainer`,
/// `PATCH …/retainer/coverage`, `POST …/retainer/end`.
class EnpBillingAccountDetailScreen extends ConsumerStatefulWidget {
  const EnpBillingAccountDetailScreen({super.key, required this.accountId});

  /// The billing account id from the route.
  final String accountId;

  @override
  ConsumerState<EnpBillingAccountDetailScreen> createState() =>
      _EnpBillingAccountDetailScreenState();
}

class _EnpBillingAccountDetailScreenState
    extends ConsumerState<EnpBillingAccountDetailScreen> {
  AppL10n get l10n => context.l10n;

  final TextEditingController _coverage = TextEditingController();
  String? _loadedCoverage;
  String? _coverageError;
  bool _busy = false;

  @override
  void dispose() {
    _coverage.dispose();
    super.dispose();
  }

  bool get _editing =>
      _loadedCoverage != null && _coverage.text.trim() != _loadedCoverage;

  void _syncCoverage(EnpBillingRetainer? ret) {
    final String value = ret?.coverage ?? '';
    if (_loadedCoverage != value) {
      _loadedCoverage = value;
      _coverage.text = value;
    }
  }

  bool get _readOnly =>
      ref.watch(enpBillingModeProvider).asData?.value.readOnly ?? false;

  bool get _useFirmApi =>
      ref.watch(enpBillingModeProvider).asData?.value.useFirmApi ?? false;

  Future<void> _refresh() async {
    ref.invalidate(enpBillingAccountProvider(widget.accountId));
    try {
      await ref.read(enpBillingAccountProvider(widget.accountId).future);
    } catch (_) {}
  }

  void _toast(String text) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _saveCoverage() async {
    if (_readOnly) return;
    final String text = _coverage.text.trim();
    if (text.isEmpty) {
      setState(() => _coverageError = EnpToolsStrings.billCoverageMissing(l10n));
      return;
    }
    setState(() {
      _coverageError = null;
      _busy = true;
    });
    try {
      await ref
          .read(enpToolsClientProvider)
          .updateRetainerCoverage(
            widget.accountId,
            text,
            firm: _useFirmApi,
          );
      _loadedCoverage = null;
      await _refresh();
      _toast(EnpToolsStrings.billCoverageSaved(l10n));
    } catch (e) {
      _toast(enpError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _end() async {
    if (_readOnly) return;
    final bool? yes = await showDialog<bool>(
      context: context,
      builder: (BuildContext d) => AlertDialog(
        title: Text(EnpToolsStrings.billEndTitle(l10n)),
        content: Text(EnpToolsStrings.billEndBody(l10n)),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(d).pop(false),
            child: Text(EnpToolsStrings.cancel(l10n)),
          ),
          TextButton(
            key: const Key('enp-bill-end-confirm'),
            onPressed: () => Navigator.of(d).pop(true),
            child: Text(EnpToolsStrings.billEndRetainer(l10n)),
          ),
        ],
      ),
    );
    if (yes != true) return;
    try {
      await ref
          .read(enpToolsClientProvider)
          .endRetainer(widget.accountId, firm: _useFirmApi);
      _loadedCoverage = null;
      ref.invalidate(enpBillingAccountsProvider);
      await _refresh();
      _toast(EnpToolsStrings.billEnded(l10n));
    } catch (e) {
      _toast(enpError(e));
    }
  }

  Future<void> _setRetainer(EnpBillingAccount account) async {
    if (_readOnly) return;
    final bool? saved = await showModalBottomSheet<bool>(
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
      builder: (BuildContext sheet) => _RetainerSheet(
        client: ref.read(enpToolsClientProvider),
        accountId: account.id,
        firm: _useFirmApi,
      ),
    );
    if (saved == true) {
      _loadedCoverage = null;
      ref.invalidate(enpBillingAccountsProvider);
      await _refresh();
      _toast(EnpToolsStrings.billRetainerSaved(l10n));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final AsyncValue<EnpBillingAccountDetail> detail = ref.watch(
      enpBillingAccountProvider(widget.accountId),
    );
    final bool readOnly = _readOnly;
    final String title =
        detail.asData?.value.account.companyName ??
            l10n.enpToolsBillAccountFallback;
    final ThemeData theme = Theme.of(context);
    final Widget? footer = !readOnly && _editing
        ? QStickyFooter(
            children: <Widget>[
              QButton.secondary(
                key: const Key('enp-bill-coverage-discard'),
                label: EnpToolsStrings.cancel(l10n),
                onPressed: () => setState(() {
                  _coverage.text = _loadedCoverage ?? '';
                  _coverageError = null;
                }),
              ),
              QButton.primary(
                key: const Key('enp-bill-coverage-save'),
                label: EnpToolsStrings.billSaveCoverage(l10n),
                isLoading: _busy,
                loadingLabel: EnpToolsStrings.billSaveCoverage(l10n),
                onPressed: _saveCoverage,
              ),
            ],
          )
        : null;
    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
      bottomNavigationBar: footer,
      body: SafeArea(
        bottom: footer == null,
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
                title: title,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.others),
              ),
            ),
            Expanded(
              child: QRefreshable(
                onRefresh: _refresh,
                child: detail.when(
                  loading: () => ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: enpToolsPagePadding,
                    children: <Widget>[
                      QPageLoadingState(label: title),
                    ],
                  ),
                  error: (Object e, _) => ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: <Widget>[
                      QPageErrorState(
                        message: enpError(e),
                        onRetry: () async => ref.invalidate(
                          enpBillingAccountProvider(widget.accountId),
                        ),
                      ),
                    ],
                  ),
                  data: (EnpBillingAccountDetail d) {
                    _syncCoverage(d.account.activeRetainer);
                    return _body(context, d, readOnly: _readOnly);
                  },
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _body(
    BuildContext context,
    EnpBillingAccountDetail d, {
    required bool readOnly,
  }) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final EnpBillingRetainer? ret = d.account.activeRetainer;
    return ListView(
      key: const Key('enp-bill-detail'),
      physics: const AlwaysScrollableScrollPhysics(),
      padding: enpToolsPagePadding,
      children: <Widget>[
        if (readOnly) ...<Widget>[
          Text(
            EnpToolsStrings.billFirmReadonly(l10n),
            key: const Key('enp-bill-detail-firm-note'),
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        QSoftCard(
          key: const Key('enp-bill-summary'),
          child: Row(
            children: <Widget>[
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      EnpToolsStrings.billUnbilled(l10n),
                      style: theme.textTheme.bodySmall,
                    ),
                    Text(
                      enpPeso(d.account.unbilledPhp),
                      style: theme.textTheme.titleLarge?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
              QStatusBadge(
                label: EnpToolsStrings.billStatusLabel(l10n, d.account.status),
                tone: d.account.status == 'active'
                    ? QStatusTone.success
                    : QStatusTone.warning,
              ),
            ],
          ),
        ),
        EnpToolsHeading(EnpToolsStrings.billRetainerCard(l10n)),
        if (ret == null)
          QSoftCard(
            key: const Key('enp-bill-no-retainer'),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(EnpToolsStrings.billNoRetainer(l10n)),
                if (!readOnly) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  QButton.primary(
                    key: const Key('enp-bill-set-retainer'),
                    label: EnpToolsStrings.billSetRetainer(l10n),
                    onPressed: () => _setRetainer(d.account),
                  ),
                ],
              ],
            ),
          )
        else ...<Widget>[
          QSoftCard(
            key: const Key('enp-bill-retainer'),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                _Fact(
                  EnpToolsStrings.billMonthly(l10n),
                  enpPeso(ret.monthlyAmountPhp),
                ),
                _Fact(
                  EnpToolsStrings.billRemaining(l10n)[0].toUpperCase() +
                      EnpToolsStrings.billRemaining(l10n).substring(1),
                  enpPeso(ret.remainingPhp),
                ),
                if (ret.startsAt != null)
                  _Fact(
                    EnpToolsStrings.billPeriod(l10n),
                    ret.endsAt == null
                        ? enpShortDate(ret.startsAt!)
                        : '${enpShortDate(ret.startsAt!)} – ${enpShortDate(ret.endsAt!)}',
                  ),
                if (readOnly && ret.coverage.isNotEmpty) ...<Widget>[
                  const SizedBox(height: AppSpacing.xs),
                  _Fact(EnpToolsStrings.billCoverage(l10n), ret.coverage),
                ],
              ],
            ),
          ),
          if (!readOnly) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            QFormField(
              label: EnpToolsStrings.billCoverage(l10n),
              error: _coverageError,
              child: TextField(
                key: const Key('enp-bill-coverage'),
                controller: _coverage,
                minLines: 3,
                maxLines: 5,
                maxLength: 500,
                onChanged: (_) => setState(() {}),
                decoration: QFormField.decoration(
                  context,
                  hasError: _coverageError != null,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            QButton.secondary(
              key: const Key('enp-bill-end'),
              label: EnpToolsStrings.billEndRetainer(l10n),
              onPressed: _end,
            ),
          ],
        ],
        EnpToolsHeading(EnpToolsStrings.billUsage(l10n)),
        if (d.retainerUsage.isEmpty)
          QSoftCard(child: Text(EnpToolsStrings.billUsageEmpty(l10n)))
        else
          QSoftGroup(
            dividerInset: AppSpacing.md,
            children: <Widget>[
              for (final EnpBillingLine l in d.retainerUsage)
                ListTile(
                  title: Text(l.description),
                  subtitle: Text(
                    <String>[
                      if (l.chargedAt != null) enpShortDate(l.chargedAt!),
                      if (l.usedBy != null) l.usedBy!,
                    ].join(' · '),
                  ),
                  trailing: Text(enpPeso(l.amountPhp)),
                ),
            ],
          ),
        EnpToolsHeading(EnpToolsStrings.billStatements(l10n)),
        if (d.statements.isEmpty)
          QSoftCard(child: Text(EnpToolsStrings.billStatementsEmpty(l10n)))
        else
          QSoftGroup(
            dividerInset: AppSpacing.md,
            children: <Widget>[
              for (final EnpBillingStatement s in d.statements)
                ListTile(
                  key: Key('enp-bill-statement-${s.id}'),
                  title: Text(s.periodLabel),
                  subtitle: s.issuedAt == null
                      ? null
                      : Text(enpShortDate(s.issuedAt!)),
                  trailing: Text(enpPeso(s.arrangementPhp)),
                ),
            ],
          ),
      ],
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact(this.label, this.value);

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 2),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: <Widget>[
        Flexible(child: Text(label)),
        const SizedBox(width: AppSpacing.sm),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w700)),
      ],
    ),
  );
}

/// Set the monthly retainer: amount, coverage and start date (`POST …/retainer`).
class _RetainerSheet extends StatefulWidget {
  const _RetainerSheet({
    required this.client,
    required this.accountId,
    this.firm = false,
  });

  final EnpToolsClient client;
  final String accountId;
  final bool firm;

  @override
  State<_RetainerSheet> createState() => _RetainerSheetState();
}

class _RetainerSheetState extends State<_RetainerSheet> {
  AppL10n get l10n => context.l10n;

  final TextEditingController _amount = TextEditingController();
  final TextEditingController _coverage = TextEditingController();
  DateTime _start = DateTime.now();
  String? _amountError;
  String? _coverageError;
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _amount.dispose();
    _coverage.dispose();
    super.dispose();
  }

  String get _startsOn =>
      '${_start.year.toString().padLeft(4, '0')}-${_start.month.toString().padLeft(2, '0')}-${_start.day.toString().padLeft(2, '0')}';

  Future<void> _pickDate() async {
    final DateTime? d = await showDatePicker(
      context: context,
      initialDate: _start,
      firstDate: DateTime(2020),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (d != null && mounted) setState(() => _start = d);
  }

  Future<void> _submit() async {
    final int? amount = int.tryParse(_amount.text.trim());
    setState(() {
      _amountError = amount == null || amount < 1
          ? EnpToolsStrings.billAmountInvalid(l10n)
          : null;
      _coverageError = _coverage.text.trim().isEmpty
          ? EnpToolsStrings.billCoverageMissing(l10n)
          : null;
    });
    if (_amountError != null || _coverageError != null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.client.setBillingRetainer(
        accountId: widget.accountId,
        monthlyAmountPhp: amount!,
        coverage: _coverage.text,
        startsOn: _startsOn,
        firm: widget.firm,
      );
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = enpError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      AppLayout.compactPageGutter,
      0,
      AppLayout.compactPageGutter,
      AppSpacing.md + MediaQuery.viewInsetsOf(context).bottom,
    ),
    child: SingleChildScrollView(
      child: Column(
        key: const Key('enp-bill-retainer-sheet'),
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            EnpToolsStrings.billSetTitle(l10n),
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: AppSpacing.md),
          QFormField(
            label: EnpToolsStrings.billAmount(l10n),
            required: true,
            error: _amountError,
            child: TextField(
              key: const Key('enp-bill-amount'),
              controller: _amount,
              keyboardType: TextInputType.number,
              decoration: QFormField.decoration(
                context,
                hasError: _amountError != null,
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          QFormField(
            label: EnpToolsStrings.billCoverage(l10n),
            required: true,
            error: _coverageError,
            child: TextField(
              key: const Key('enp-bill-new-coverage'),
              controller: _coverage,
              minLines: 3,
              maxLines: 4,
              maxLength: 500,
              decoration: QFormField.decoration(
                context,
                hasError: _coverageError != null,
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          QFormField(
            label: EnpToolsStrings.billPeriod(l10n),
            child: QButton.secondary(
              key: const Key('enp-bill-start'),
              label: _startsOn,
              icon: Icons.calendar_today_outlined,
              onPressed: _pickDate,
            ),
          ),
          if (_error != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(_error!, style: const TextStyle(color: AppSurfaces.formError)),
          ],
          const SizedBox(height: AppSpacing.md),
          QButton.primary(
            key: const Key('enp-bill-retainer-submit'),
            label: EnpToolsStrings.billSetRetainer(l10n),
            isLoading: _busy,
            loadingLabel: EnpToolsStrings.billSetRetainer(l10n),
            onPressed: _submit,
          ),
        ],
      ),
    ),
  );
}
