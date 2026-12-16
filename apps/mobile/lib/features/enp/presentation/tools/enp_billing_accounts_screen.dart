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
    String? status = _status;
    _RetainerFilter retainer = _retainer;
    _Sort sort = _sort;
    final bool? applied = await showQFilterSheet(
      context: context,
      title: EnpToolsStrings.billFilterTitle(l10n),
      onReset: () {
        status = null;
        retainer = _RetainerFilter.any;
        sort = _Sort.name;
      },
      onApply: () {},
      builder: (BuildContext sheet) => StatefulBuilder(
        builder: (BuildContext context, StateSetter set) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            EnpToolsHeading(EnpToolsStrings.billStatus(l10n)),
            Wrap(
              spacing: AppSpacing.xs,
              children: <Widget>[
                ChoiceChip(
                  label: Text(EnpToolsStrings.all(l10n)),
                  selected: status == null,
                  onSelected: (_) => set(() => status = null),
                ),
                for (final String s in <String>[
                  'active',
                  'suspended',
                  'closed',
                ])
                  ChoiceChip(
                    key: Key('enp-bill-status-$s'),
                    label: Text(EnpToolsStrings.billStatusLabel(l10n, s)),
                    selected: status == s,
                    onSelected: (_) => set(() => status = s),
                  ),
              ],
            ),
            EnpToolsHeading(EnpToolsStrings.billRetainer(l10n)),
            Wrap(
              spacing: AppSpacing.xs,
              children: <Widget>[
                ChoiceChip(
                  label: Text(EnpToolsStrings.all(l10n)),
                  selected: retainer == _RetainerFilter.any,
                  onSelected: (_) => set(() => retainer = _RetainerFilter.any),
                ),
                ChoiceChip(
                  key: const Key('enp-bill-ret-with'),
                  label: Text(EnpToolsStrings.billRetWith(l10n)),
                  selected: retainer == _RetainerFilter.with_,
                  onSelected: (_) =>
                      set(() => retainer = _RetainerFilter.with_),
                ),
                ChoiceChip(
                  key: const Key('enp-bill-ret-without'),
                  label: Text(EnpToolsStrings.billRetWithout(l10n)),
                  selected: retainer == _RetainerFilter.without,
                  onSelected: (_) =>
                      set(() => retainer = _RetainerFilter.without),
                ),
              ],
            ),
            EnpToolsHeading(EnpToolsStrings.billSort(l10n)),
            Wrap(
              spacing: AppSpacing.xs,
              children: <Widget>[
                ChoiceChip(
                  label: Text(EnpToolsStrings.billSortName(l10n)),
                  selected: sort == _Sort.name,
                  onSelected: (_) => set(() => sort = _Sort.name),
                ),
                ChoiceChip(
                  key: const Key('enp-bill-sort-unbilled'),
                  label: Text(EnpToolsStrings.billSortUnbilled(l10n)),
                  selected: sort == _Sort.unbilled,
                  onSelected: (_) => set(() => sort = _Sort.unbilled),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
        ),
      ),
    );
    if (applied == true && mounted) {
      setState(() {
        _status = status;
        _retainer = retainer;
        _sort = sort;
      });
    }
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
    return EnpToolsScaffold(
      title: context.l10n.enpMoreBilling,
      actions: <Widget>[
        if (!readOnly)
          EnpRoundAction(
            key: const Key('enp-bill-grant'),
            icon: Icons.add,
            label: EnpToolsStrings.billGrant(l10n),
            onTap: _grant,
          ),
      ],
      body: QRefreshable(
        onRefresh: _refresh,
        child: accounts.when(
          loading: () => ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: enpToolsPagePadding,
            children: const <Widget>[QSkeletonRows(count: 4)],
          ),
          error: (Object e, _) => EnpToolsError(
            error: e,
            onRetry: () async {
              ref.invalidate(enpBillingModeProvider);
              ref.invalidate(enpBillingAccountsProvider);
            },
          ),
          data: (List<EnpBillingAccount> all) => _list(context, all, readOnly),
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
        QSearchFilterBar(
          hint: EnpToolsStrings.billSearchHint(l10n),
          onChanged: (String v) => setState(() => _query = v),
          onFilter: _openFilter,
          activeFilters: _active,
        ),
        const SizedBox(height: AppSpacing.sm),
        if (all.isEmpty)
          SizedBox(
            height: 380,
            child: EnpToolsEmpty(
              key: const Key('enp-bill-empty'),
              icon: Icons.business_outlined,
              title: EnpToolsStrings.billEmpty(l10n),
              hint: readOnly
                  ? EnpToolsStrings.billFirmEmptyHint(l10n)
                  : EnpToolsStrings.billEmptyHint(l10n),
              actionLabel: readOnly ? null : EnpToolsStrings.billGrant(l10n),
              onAction: readOnly ? null : _grant,
            ),
          )
        else if (rows.isEmpty)
          SizedBox(
            height: 240,
            child: EnpToolsEmpty(
              key: const Key('enp-bill-no-match'),
              icon: Icons.search_off,
              title: EnpToolsStrings.noMatch(l10n),
              actionLabel: EnpToolsStrings.clearFilters(l10n),
              onAction: () async => setState(() {
                _query = '';
                _status = null;
                _retainer = _RetainerFilter.any;
                _sort = _Sort.name;
              }),
            ),
          )
        else
          for (final EnpBillingAccount a in rows) ...<Widget>[
            _AccountRow(account: a),
            const SizedBox(height: AppSpacing.xs),
          ],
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
