import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_client.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_strings.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_widgets.dart';
import 'package:mobile/features/home/presentation/widgets/client_filter_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';
import 'package:mobile/shared/widgets/widgets.dart';

enum _Sort { name, unbilled }

enum _RetainerFilter { any, with_, without }

/// Billing accounts list (spec §4.11): search, filter (status, retainer, sort), rows with
/// the company, unbilled fees and a retainer-remaining pill, and the Grant company action.
/// Reads `GET /client-billing/accounts`; Grant is `POST /client-billing/accounts`.
class EnpBillingAccountsScreen extends ConsumerStatefulWidget {
  const EnpBillingAccountsScreen({super.key});

  @override
  ConsumerState<EnpBillingAccountsScreen> createState() =>
      _EnpBillingAccountsScreenState();
}

class _EnpBillingAccountsScreenState
    extends ConsumerState<EnpBillingAccountsScreen> {
  AppL10n get l10n => context.l10n;

  String _query = '';
  String? _status;
  _RetainerFilter _retainer = _RetainerFilter.any;
  _Sort _sort = _Sort.name;

  int get _active =>
      (_status != null ? 1 : 0) +
      (_retainer != _RetainerFilter.any ? 1 : 0) +
      (_sort != _Sort.name ? 1 : 0);

  List<EnpBillingAccount> _apply(List<EnpBillingAccount> all) {
    final String q = _query.trim().toLowerCase();
    final List<EnpBillingAccount> out = all.where((EnpBillingAccount a) {
      if (_status != null && a.status != _status) return false;
      final bool has = a.activeRetainer != null;
      if (_retainer == _RetainerFilter.with_ && !has) return false;
      if (_retainer == _RetainerFilter.without && has) return false;
      return q.isEmpty || a.companyName.toLowerCase().contains(q);
    }).toList();
    out.sort(
      (EnpBillingAccount a, EnpBillingAccount b) => _sort == _Sort.name
          ? a.companyName.toLowerCase().compareTo(b.companyName.toLowerCase())
          : b.unbilledPhp.compareTo(a.unbilledPhp),
    );
    return out;
  }

  Future<void> _refresh() async {
    ref.invalidate(enpBillingModeProvider);
    ref.invalidate(enpBillingAccountsProvider);
    try {
      await ref.read(enpBillingAccountsProvider.future);
    } catch (_) {}
  }

  bool get _readOnly =>
      ref.watch(enpBillingModeProvider).asData?.value.readOnly ?? false;

  bool get _useFirmApi =>
      ref.watch(enpBillingModeProvider).asData?.value.useFirmApi ?? false;

  Future<void> _openFilter() async {
    final ClientFilterSelection? applied = await showClientFilterSheet(
      context,
      key: const Key('enp-bill-filter-sheet'),
      initial: <String, Set<Object>>{
        if (_status != null) 'status': <Object>{_status!},
        if (_retainer != _RetainerFilter.any) 'retainer': <Object>{_retainer},
        if (_sort != _Sort.name) 'sort': <Object>{_sort},
      },
      sections: <ClientFilterSection>[
        ClientFilterSection(
          id: 'status',
          title: EnpToolsStrings.billStatus(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            for (final String s in <String>['active', 'suspended', 'closed'])
              ClientFilterOption(
                key: Key('enp-bill-status-$s'),
                value: s,
                label: EnpToolsStrings.billStatusLabel(l10n, s),
              ),
          ],
        ),
        ClientFilterSection(
          id: 'retainer',
          title: EnpToolsStrings.billRetainer(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            ClientFilterOption(
              key: const Key('enp-bill-ret-with'),
              value: _RetainerFilter.with_,
              label: EnpToolsStrings.billRetWith(l10n),
            ),
            ClientFilterOption(
              key: const Key('enp-bill-ret-without'),
              value: _RetainerFilter.without,
              label: EnpToolsStrings.billRetWithout(l10n),
            ),
          ],
        ),
        ClientFilterSection(
          id: 'sort',
          title: EnpToolsStrings.billSort(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            ClientFilterOption(
              value: _Sort.name,
              label: EnpToolsStrings.billSortName(l10n),
            ),
            ClientFilterOption(
              key: const Key('enp-bill-sort-unbilled'),
              value: _Sort.unbilled,
              label: EnpToolsStrings.billSortUnbilled(l10n),
            ),
          ],
        ),
      ],
    );
    if (applied == null || !mounted) return;
    final Set<Object>? statusPicked = applied['status'];
    final Set<Object>? retainerPicked = applied['retainer'];
    final Set<Object>? sortPicked = applied['sort'];
    setState(() {
      _status = statusPicked == null || statusPicked.isEmpty
          ? null
          : statusPicked.first as String;
      _retainer = retainerPicked == null || retainerPicked.isEmpty
          ? _RetainerFilter.any
          : retainerPicked.first as _RetainerFilter;
      _sort = sortPicked == null || sortPicked.isEmpty
          ? _Sort.name
          : sortPicked.first as _Sort;
    });
  }

  Future<void> _grant() async {
    if (_readOnly) return;
    final bool? added = await showModalBottomSheet<bool>(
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
      builder: (BuildContext sheet) => _GrantSheet(
        client: ref.read(enpToolsClientProvider),
        firm: _useFirmApi,
      ),
    );
    if (added == true) {
      ref.invalidate(enpBillingAccountsProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(EnpToolsStrings.billGranted(l10n))),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final AsyncValue<List<EnpBillingAccount>> accounts = ref.watch(
      enpBillingAccountsProvider,
    );
    final bool readOnly = _readOnly;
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
                title: l10n.enpMoreBilling,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.others),
                trailing: readOnly
                    ? null
                    : QHeaderIconButton(
                        key: const Key('enp-bill-grant'),
                        icon: Icons.add,
                        tooltip: EnpToolsStrings.billGrant(l10n),
                        onPressed: _grant,
                      ),
              ),
            ),
            Expanded(
              child: QRefreshable(
                onRefresh: _refresh,
                child: accounts.when(
                  loading: () => ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: enpToolsPagePadding,
                    children: const <Widget>[
                      QPageListSkeleton(groups: 1, rowsPerGroup: 4),
                    ],
                  ),
                  error: (Object e, _) => ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: <Widget>[
                      QPageErrorState(
                        message: enpError(e),
                        onRetry: () async {
                          ref.invalidate(enpBillingModeProvider);
                          ref.invalidate(enpBillingAccountsProvider);
                        },
                      ),
                    ],
                  ),
                  data: (List<EnpBillingAccount> all) =>
                      _list(context, all, readOnly),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _list(
    BuildContext context,
    List<EnpBillingAccount> all,
    bool readOnly,
  ) {
    final l10n = context.l10n;
    final List<EnpBillingAccount> rows = _apply(all);
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: enpToolsPagePadding,
      children: <Widget>[
        if (readOnly) ...<Widget>[
          Text(
            EnpToolsStrings.billFirmReadonly(l10n),
            key: const Key('enp-bill-firm-note'),
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        ClientSearchFilterBar(
          hint: EnpToolsStrings.billSearchHint(l10n),
          onChanged: (String v) => setState(() => _query = v),
          onFilter: _openFilter,
          activeFilters: _active,
          filterKey: const Key('q-filter-button'),
          searchKey: const Key('q-search-field'),
          filterTrailing: true,
        ),
        const SizedBox(height: AppSpacing.sm),
        if (all.isEmpty)
          QPageEmptyState(
            key: const Key('enp-bill-empty'),
            icon: Icons.business_outlined,
            title: EnpToolsStrings.billEmpty(l10n),
            hint: readOnly
                ? EnpToolsStrings.billFirmEmptyHint(l10n)
                : l10n.enpBillEmptyHint,
            actionLabel: readOnly ? null : EnpToolsStrings.billGrant(l10n),
            onAction: readOnly ? null : _grant,
          )
        else if (rows.isEmpty)
          QPageEmptyState(
            key: const Key('enp-bill-no-match'),
            icon: Icons.search_off,
            title: EnpToolsStrings.noMatch(l10n),
            hint: EnpToolsStrings.billEmptyHint(l10n),
            actionLabel: EnpToolsStrings.clearFilters(l10n),
            onAction: () => setState(() {
              _query = '';
              _status = null;
              _retainer = _RetainerFilter.any;
              _sort = _Sort.name;
            }),
          )
        else
          QSoftGroup(
            dividerInset: AppSpacing.md,
            children: <Widget>[
              for (final EnpBillingAccount a in rows)
                _AccountRow(account: a),
            ],
          ),
      ],
    );
  }
}

class _AccountRow extends StatelessWidget {
  const _AccountRow({required this.account});

  final EnpBillingAccount account;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final EnpBillingRetainer? ret = account.activeRetainer;
    final String detail =
        '${EnpToolsStrings.billUnbilled(l10n)}: ${enpPeso(account.unbilledPhp)}';
    final String retLabel = ret == null
        ? EnpToolsStrings.billNoRetainer(l10n)
        : '${enpPeso(ret.remainingPhp)} ${EnpToolsStrings.billRemaining(l10n)}';
    return QEntityRow(
      key: Key('enp-bill-row-${account.id}'),
      embedded: true,
      title: account.companyName,
      detail: detail,
      leadingIcon: Icons.business_outlined,
      statusLabel: retLabel,
      statusTone: ret == null ? QStatusTone.neutral : QStatusTone.success,
      pills: <Widget>[
        if (account.status != 'active')
          QStatusBadge(
            label: EnpToolsStrings.billStatusLabel(l10n, account.status),
            tone: QStatusTone.warning,
          ),
      ],
      semanticLabel: '${account.companyName}, $detail, $retLabel',
      onTap: () =>
          context.push(AppRoutes.enpBillingAccountDetailFor(account.id)),
    );
  }
}

/// Grant a billing company: company name and optional notes, on the white form sheet.
class _GrantSheet extends StatefulWidget {
  const _GrantSheet({required this.client, this.firm = false});

  final EnpToolsClient client;
  final bool firm;

  @override
  State<_GrantSheet> createState() => _GrantSheetState();
}

class _GrantSheetState extends State<_GrantSheet> {
  AppL10n get l10n => context.l10n;

  final TextEditingController _name = TextEditingController();
  final TextEditingController _notes = TextEditingController();
  String? _nameError;
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_name.text.trim().isEmpty) {
      setState(() => _nameError = EnpToolsStrings.billCompanyMissing(l10n));
      return;
    }
    setState(() {
      _nameError = null;
      _error = null;
      _busy = true;
    });
    try {
      await widget.client.grantBillingAccount(
        companyName: _name.text,
        notes: _notes.text,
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
        key: const Key('enp-bill-grant-sheet'),
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            EnpToolsStrings.billGrantTitle(l10n),
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: AppSpacing.md),
          QFormField(
            label: EnpToolsStrings.billCompanyName(l10n),
            required: true,
            error: _nameError,
            child: TextField(
              key: const Key('enp-bill-company'),
              controller: _name,
              textCapitalization: TextCapitalization.words,
              decoration: QFormField.decoration(
                context,
                hasError: _nameError != null,
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          QFormField(
            label: EnpToolsStrings.billNotes(l10n),
            child: TextField(
              key: const Key('enp-bill-notes'),
              controller: _notes,
              minLines: 3,
              maxLines: 4,
              maxLength: 500,
              decoration: QFormField.decoration(
                context,
                hint: EnpToolsStrings.billNotesHint(l10n),
              ),
            ),
          ),
          if (_error != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(_error!, style: const TextStyle(color: Color(0xFFB00020))),
          ],
          const SizedBox(height: AppSpacing.md),
          QButton.primary(
            key: const Key('enp-bill-grant-submit'),
            label: EnpToolsStrings.billGrant(l10n),
            isLoading: _busy,
            loadingLabel: EnpToolsStrings.billGrant(l10n),
            onPressed: _submit,
          ),
        ],
      ),
    ),
  );
}
