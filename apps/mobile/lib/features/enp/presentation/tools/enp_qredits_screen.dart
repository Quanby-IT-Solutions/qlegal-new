import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_client.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_strings.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_widgets.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Qredits and vouchers (spec §4.12): balance card (available, pending approval, debt),
/// Buy / Request Qredits (kept as "Available soon" until a mobile purchase flow exists)
/// and the Redeem voucher sheet. Balance is `GET /tokens`; redeeming is
/// `POST /vouchers/redeem`, as web's `RedeemVoucherDialog`.
class EnpQreditsScreen extends ConsumerWidget {
  const EnpQreditsScreen({super.key});

  Future<void> _redeem(BuildContext context, WidgetRef ref) async {
    final l10n = context.l10n;
    final EnpVoucherResult? result =
        await showModalBottomSheet<EnpVoucherResult>(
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
              _RedeemSheet(client: ref.read(enpToolsClientProvider)),
        );
    if (result == null) return;
    ref.invalidate(enpQreditBalanceProvider);
    // The More and Home balances read the dashboard tokens section.
    ref.invalidate(enpDashboardProvider);
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            <String>[
              EnpToolsStrings.qrRedeemed(l10n, result.qredits),
              if (result.debtRepaid > 0)
                EnpToolsStrings.qrDebtRepaid(l10n, result.debtRepaid),
            ].join('. '),
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final AsyncValue<EnpQreditBalance> balance = ref.watch(
      enpQreditBalanceProvider,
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
                title: l10n.enpMoreQredits,
                onBack: () => context.canPop()
                    ? context.pop()
                    : context.go(AppRoutes.others),
              ),
            ),
            Expanded(
              child: QRefreshable(
                onRefresh: () async {
                  ref.invalidate(enpQreditBalanceProvider);
                  try {
                    await ref.read(enpQreditBalanceProvider.future);
                  } catch (_) {}
                },
                child: balance.when(
                  loading: () => ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: enpToolsPagePadding,
                    children: <Widget>[
                      QPageLoadingState(label: l10n.enpMoreQredits),
                    ],
                  ),
                  error: (Object e, _) => ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: <Widget>[
                      QPageErrorState(
                        message: enpError(e),
                        onRetry: () async =>
                            ref.invalidate(enpQreditBalanceProvider),
                      ),
                    ],
                  ),
                  data: (EnpQreditBalance b) => ListView(
                    key: const Key('enp-qredits-body'),
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: enpToolsPagePadding,
                    children: <Widget>[
                      QSoftCard(
                        key: const Key('enp-qredits-balance'),
                        child: Semantics(
                          container: true,
                          label:
                              '${EnpToolsStrings.qrAvailable(l10n)}: ${b.available}',
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                EnpToolsStrings.qrAvailable(l10n),
                                style: theme.textTheme.bodySmall,
                              ),
                              Text(
                                '${b.available}',
                                key: const Key('enp-qredits-available'),
                                style: theme.textTheme.displaySmall?.copyWith(
                                  color: AppPalette.navy,
                                  fontWeight: FontWeight.w700,
                                  fontFeatures: const <FontFeature>[
                                    FontFeature.tabularFigures(),
                                  ],
                                ),
                              ),
                              if (b.pendingApproval > 0) ...<Widget>[
                                const SizedBox(height: AppSpacing.sm),
                                _Note(
                                  key: const Key('enp-qredits-pending'),
                                  icon: Icons.hourglass_empty,
                                  title:
                                      '${EnpToolsStrings.qrPending(l10n)}: ${b.pendingApproval}',
                                  body: EnpToolsStrings.qrPendingNote(l10n),
                                ),
                              ],
                              if (b.debt > 0) ...<Widget>[
                                const SizedBox(height: AppSpacing.xs),
                                _Note(
                                  key: const Key('enp-qredits-debt'),
                                  icon: Icons.warning_amber_rounded,
                                  title:
                                      '${EnpToolsStrings.qrDebt(l10n)}: ${b.debt}',
                                  body: EnpToolsStrings.qrDebtNote(l10n),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      QSoftGroup(
                        dividerInset: AppSpacing.md,
                        children: <Widget>[
                          ListTile(
                            key: const Key('enp-qredits-buy'),
                            leading: const Icon(Icons.add_card_outlined),
                            title: Text(EnpToolsStrings.qrBuy(l10n)),
                            trailing: QStatusBadge(
                              label: EnpToolsStrings.qrAvailableSoon(l10n),
                              tone: QStatusTone.neutral,
                            ),
                            enabled: false,
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.md),
                      QButton.primary(
                        key: const Key('enp-qredits-redeem'),
                        label: EnpToolsStrings.qrRedeemAction(l10n),
                        icon: Icons.confirmation_number_outlined,
                        onPressed: () => _redeem(context, ref),
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        EnpToolsStrings.qrRedeemSub(l10n),
                        textAlign: TextAlign.center,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Note extends StatelessWidget {
  const _Note({
    super.key,
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLowest,
      borderRadius: BorderRadius.circular(AppRadius.field),
    ),
    child: Padding(
      padding: const EdgeInsets.all(AppSpacing.sm),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(icon, size: 20, color: AppPalette.navy),
          const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  title,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                Text(body),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

/// Voucher codes are 6 letters and numbers; spaces and dashes are ignored and the code is
/// upper-cased before sending, as the web contract does.
String normaliseVoucherCode(String raw) =>
    raw.replaceAll(RegExp(r'[\s-]'), '').toUpperCase();

bool isValidVoucherCode(String normalised) =>
    RegExp(r'^[A-Z0-9]{6}$').hasMatch(normalised);

class _RedeemSheet extends StatefulWidget {
  const _RedeemSheet({required this.client});

  final EnpToolsClient client;

  @override
  State<_RedeemSheet> createState() => _RedeemSheetState();
}

class _RedeemSheetState extends State<_RedeemSheet> {
  AppL10n get l10n => context.l10n;

  final TextEditingController _code = TextEditingController();
  String? _codeError;
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final String code = normaliseVoucherCode(_code.text);
    if (!isValidVoucherCode(code)) {
      setState(() => _codeError = EnpToolsStrings.qrCodeInvalid(l10n));
      return;
    }
    setState(() {
      _codeError = null;
      _error = null;
      _busy = true;
    });
    try {
      final EnpVoucherResult r = await widget.client.redeemVoucher(code);
      if (mounted) Navigator.of(context).pop(r);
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
        key: const Key('enp-qredits-redeem-sheet'),
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            EnpToolsStrings.qrRedeem(l10n),
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: AppSpacing.md),
          QFormField(
            label: EnpToolsStrings.qrCodeLabel(l10n),
            required: true,
            error: _codeError,
            helper: EnpToolsStrings.qrRedeemSub(l10n),
            child: TextField(
              key: const Key('enp-qredits-code'),
              controller: _code,
              textCapitalization: TextCapitalization.characters,
              autocorrect: false,
              inputFormatters: <TextInputFormatter>[
                LengthLimitingTextInputFormatter(8),
              ],
              decoration: QFormField.decoration(
                context,
                hint: EnpToolsStrings.qrCodeHint(l10n),
                hasError: _codeError != null,
              ),
            ),
          ),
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
          const SizedBox(height: AppSpacing.md),
          QButton.primary(
            key: const Key('enp-qredits-redeem-submit'),
            label: EnpToolsStrings.qrRedeemAction(l10n),
            isLoading: _busy,
            loadingLabel: EnpToolsStrings.qrRedeemAction(l10n),
            onPressed: _submit,
          ),
        ],
      ),
    ),
  );
}
