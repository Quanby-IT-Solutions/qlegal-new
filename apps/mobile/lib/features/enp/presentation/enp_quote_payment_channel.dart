import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// The wire values of the ways a client can pay a lawyer directly.
const externalPaymentMethods = <String>['gcash', 'maya', 'bank_transfer'];

/// How a quote is paid: the lawyer's choice, made when sending it.
///
/// Holds the "External" half of the web's `useQuotePaymentChannelDraft`: the same fields,
/// the same rules (`ExternalPaymentDetailsSchema`), and the same habit of seeding from the
/// details the lawyer used last time and then defaulting to External. The server refuses
/// a bad set with a 400, so the phone says which field is wrong before the round trip.
class QuotePaymentDraft extends ChangeNotifier {
  QuotePaymentDraft();

  /// A `QuotePaymentChannelEnum` value, or [clientChooses] to leave it unsent. AltPayNet
  /// is the phone's default.
  String channel = 'altpaynet';

  /// Not a wire value: the channel is omitted and the client picks.
  static const clientChooses = 'client_chooses';

  /// Whether the client pays the lawyer directly.
  bool get external => channel == 'external';

  /// The retainer company a `billing_arrangement` quote draws on.
  String? billingCompanyId;

  /// Whether the direct-payment fields are shown: External, or a client-chooses quote
  /// that may also offer it.
  bool get asksDetails => external || channel == clientChooses;

  /// No field typed at all: a client-chooses quote sends no `externalPayment` then.
  bool get detailsBlank => [
    accountName,
    accountNumber,
    bankName,
    instructions,
  ].every((c) => c.text.trim().isEmpty);
  String method = 'gcash';
  final TextEditingController accountName = TextEditingController();
  final TextEditingController accountNumber = TextEditingController();
  final TextEditingController bankName = TextEditingController();
  final TextEditingController instructions = TextEditingController();

  /// Field errors by key (`accountName`, `accountNumber`, `bankName`, `instructions`).
  /// A field's error goes as soon as it is edited, as on the web.
  Map<String, String> errors = const <String, String>{};

  /// Set once the lawyer has touched the choice or a field, so a late-arriving saved
  /// profile never overwrites what they are in the middle of typing.
  bool touched = false;

  /// Seeds from `GET /profile/me` `externalPaymentDetails` and selects External.
  void seed(Map<String, dynamic> saved) {
    if (touched) return;
    final savedMethod = saved['method'];
    method = externalPaymentMethods.contains(savedMethod)
        ? savedMethod as String
        : 'gcash';
    accountName.text = '${saved['accountName'] ?? ''}';
    accountNumber.text = '${saved['accountNumber'] ?? ''}';
    bankName.text = '${saved['bankName'] ?? ''}';
    instructions.text = '${saved['instructions'] ?? ''}';
    channel = 'external';
    notifyListeners();
  }

  void setExternal(bool value) => setChannel(value ? 'external' : 'altpaynet');

  void setChannel(String value) {
    touched = true;
    channel = value;
    notifyListeners();
  }

  void setBillingCompany(String id) {
    billingCompanyId = id;
    notifyListeners();
  }

  void setMethod(String value) {
    touched = true;
    method = value;
    errors = {...errors}..remove('accountNumber');
    errors.remove('bankName');
    notifyListeners();
  }

  void edited(String key) {
    touched = true;
    if (errors.containsKey(key)) {
      errors = {...errors}..remove(key);
      notifyListeners();
    }
  }

  static final RegExp _mobile = RegExp(r'^09\d{9}$');
  static final RegExp _bankNumber = RegExp(r'^[\d-]{4,30}$');

  /// Checks the draft against the server's rules and returns the `externalPayment` body,
  /// or null with [errors] filled in. The account number has its spaces stripped first,
  /// as the web does, so "0917 123 4567" is the number it looks like.
  Map<String, dynamic>? resolve(AppL10n l10n) {
    final found = <String, String>{};
    final name = accountName.text.trim();
    final number = accountNumber.text.replaceAll(RegExp(r'\s+'), '');
    final bank = bankName.text.trim();
    final notes = instructions.text.trim();
    final isBank = method == 'bank_transfer';
    if (name.isEmpty) {
      found['accountName'] = l10n.enpExtPayErrAccountName;
    } else if (name.length > 120) {
      found['accountName'] = l10n.enpExtPayErrAccountNameLong;
    }
    if (number.isEmpty) {
      found['accountNumber'] = l10n.enpExtPayErrAccountNumber;
    } else if (isBank
        ? !_bankNumber.hasMatch(number)
        : !_mobile.hasMatch(number)) {
      found['accountNumber'] = isBank
          ? l10n.enpExtPayErrBankNumber
          : l10n.enpExtPayErrMobileNumber;
    }
    if (isBank) {
      if (bank.isEmpty) {
        found['bankName'] = l10n.enpExtPayErrBankName;
      } else if (bank.length > 120) {
        found['bankName'] = l10n.enpExtPayErrBankNameLong;
      }
    }
    if (notes.length > 500) {
      found['instructions'] = l10n.enpExtPayErrInstructionsLong;
    }
    errors = found;
    notifyListeners();
    if (found.isNotEmpty) return null;
    return {
      'method': method,
      'accountName': name,
      'accountNumber': number,
      if (isBank) 'bankName': bank,
      if (notes.isNotEmpty) 'instructions': notes,
    };
  }

  @override
  void dispose() {
    accountName.dispose();
    accountNumber.dispose();
    bankName.dispose();
    instructions.dispose();
    super.dispose();
  }
}

/// What is left on a billing company's retainer this month.
int retainerRemaining(Map<String, dynamic> company) =>
    company['activeRetainer'] is Map
    ? ((company['activeRetainer'] as Map)['remainingPhp'] as num?)?.toInt() ?? 0
    : 0;

/// "How will the client pay?" on the lawyer's quote sheet, with the External fields.
class EnpQuotePaymentChannel extends StatelessWidget {
  const EnpQuotePaymentChannel({
    super.key,
    required this.draft,
    required this.enabled,
    this.allowCash = false,
    this.allowBilling = false,
    this.companies,
    this.companiesFailed = false,
  });
  final QuotePaymentDraft draft;
  final bool enabled;
  final bool allowCash, allowBilling;

  /// Retainer companies (`GET /client-billing/available-companies`), null while loading.
  final List<Map<String, dynamic>>? companies;
  final bool companiesFailed;

  /// A floating label sits in a gap in the field's border and cannot wrap, so fields are
  /// drawn at no more than the fixed-text ceiling, as the quote sheet's other fields are.
  Widget _capped(Widget field) => MediaQuery.withClampedTextScaling(
    maxScaleFactor: AppSizing.maxFixedTextScale,
    child: field,
  );

  List<Widget> _billing(BuildContext context) {
    final l10n = context.l10n;
    final list = companies;
    if (companiesFailed) return [Text(l10n.enpQuoteBillingLoadFailed)];
    if (list == null) return const [LinearProgressIndicator()];
    if (list.isEmpty) return [Text(l10n.enpQuoteBillingNone)];
    return [
      _capped(
        DropdownButtonFormField<String>(
          key: const Key('enp-quote-billing-company'),
          initialValue: draft.billingCompanyId,
          isExpanded: true,
          isDense: false,
          itemHeight: null,
          decoration: InputDecoration(
            labelText: l10n.enpQuoteBillingCompanyLabel,
          ),
          items: [
            for (final company in list)
              DropdownMenuItem(
                value: '${company['id']}',
                child: Text(
                  l10n.enpQuoteBillingCompanyOption(
                    '${company['companyName']}',
                    retainerRemaining(company),
                  ),
                ),
              ),
          ],
          onChanged: enabled ? (v) => draft.setBillingCompany(v!) : null,
        ),
      ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return ListenableBuilder(
      listenable: draft,
      builder: (context, _) {
        final isBank = draft.method == 'bank_transfer';
        final errors = draft.errors;
        String methodLabel(String m) => switch (m) {
          'maya' => l10n.enpExtPayMethodMaya,
          'bank_transfer' => l10n.enpExtPayMethodBank,
          _ => l10n.enpExtPayMethodGcash,
        };
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AppSpacing.md,
          children: [
            Semantics(
              header: true,
              child: QWordSafeText(
                l10n.enpExtPayChannel,
                style: Theme.of(
                  context,
                ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
              ),
            ),
            RadioGroup<String>(
              groupValue: draft.channel,
              onChanged: (v) {
                if (enabled && v != null) draft.setChannel(v);
              },
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  RadioListTile<String>(
                    key: const Key('enp-quote-channel-altpaynet'),
                    contentPadding: EdgeInsets.zero,
                    value: 'altpaynet',
                    enabled: enabled,
                    title: QWordSafeText(l10n.enpExtPayAltPayNetTitle),
                    subtitle: QWordSafeText(l10n.enpExtPayAltPayNetBody),
                  ),
                  RadioListTile<String>(
                    key: const Key('enp-quote-channel-paymongo'),
                    contentPadding: EdgeInsets.zero,
                    value: 'paymongo',
                    enabled: enabled,
                    title: QWordSafeText(l10n.enpQuoteChannelPaymongoTitle),
                    subtitle: QWordSafeText(l10n.enpQuoteChannelPaymongoBody),
                  ),
                  RadioListTile<String>(
                    key: const Key('enp-quote-channel-client'),
                    contentPadding: EdgeInsets.zero,
                    value: 'client_chooses',
                    enabled: enabled,
                    title: QWordSafeText(l10n.enpQuoteChannelClientTitle),
                    subtitle: QWordSafeText(l10n.enpQuoteChannelClientBody),
                  ),
                  RadioListTile<String>(
                    key: const Key('enp-quote-channel-external'),
                    contentPadding: EdgeInsets.zero,
                    value: 'external',
                    enabled: enabled,
                    title: QWordSafeText(l10n.enpExtPayExternalTitle),
                    subtitle: QWordSafeText(l10n.enpExtPayExternalBody),
                  ),
                  if (allowCash)
                    RadioListTile<String>(
                      key: const Key('enp-quote-channel-cash'),
                      contentPadding: EdgeInsets.zero,
                      value: 'cash',
                      enabled: enabled,
                      title: QWordSafeText(l10n.enpQuoteChannelCashTitle),
                      subtitle: QWordSafeText(l10n.enpQuoteChannelCashBody),
                    ),
                  if (allowBilling)
                    RadioListTile<String>(
                      key: const Key('enp-quote-channel-billing'),
                      contentPadding: EdgeInsets.zero,
                      value: 'billing_arrangement',
                      enabled: enabled,
                      title: QWordSafeText(l10n.enpQuoteChannelBillingTitle),
                      subtitle: QWordSafeText(l10n.enpQuoteChannelBillingBody),
                    ),
                ],
              ),
            ),
            if (draft.channel == 'billing_arrangement') ..._billing(context),
            if (draft.asksDetails) ...[
              _capped(
                DropdownButtonFormField<String>(
                  key: ValueKey('enp-quote-pay-method-${draft.method}'),
                  initialValue: draft.method,
                  isExpanded: true,
                  isDense: false,
                  itemHeight: null,
                  decoration: InputDecoration(
                    labelText: l10n.enpExtPayMethodLabel,
                  ),
                  items: [
                    for (final m in externalPaymentMethods)
                      DropdownMenuItem(value: m, child: Text(methodLabel(m))),
                  ],
                  onChanged: enabled ? (m) => draft.setMethod(m!) : null,
                ),
              ),
              if (isBank)
                _capped(
                  TextFormField(
                    key: const Key('enp-quote-pay-bank'),
                    controller: draft.bankName,
                    enabled: enabled,
                    onChanged: (_) => draft.edited('bankName'),
                    decoration: InputDecoration(
                      labelText: l10n.enpExtPayBankNameLabel,
                      hintText: l10n.enpExtPayBankNameHint,
                      errorText: errors['bankName'],
                      errorMaxLines: 3,
                    ),
                  ),
                ),
              _capped(
                TextFormField(
                  key: const Key('enp-quote-pay-account-name'),
                  controller: draft.accountName,
                  enabled: enabled,
                  onChanged: (_) => draft.edited('accountName'),
                  decoration: InputDecoration(
                    labelText: l10n.enpExtPayAccountNameLabel,
                    errorText: errors['accountName'],
                    errorMaxLines: 3,
                  ),
                ),
              ),
              _capped(
                TextFormField(
                  key: const Key('enp-quote-pay-account-number'),
                  controller: draft.accountNumber,
                  enabled: enabled,
                  keyboardType: isBank
                      ? TextInputType.text
                      : TextInputType.phone,
                  onChanged: (_) => draft.edited('accountNumber'),
                  decoration: InputDecoration(
                    labelText: isBank
                        ? l10n.enpExtPayAccountNumberLabel
                        : l10n.enpExtPayMobileNumberLabel,
                    hintText: isBank
                        ? l10n.enpExtPayAccountNumberHint
                        : l10n.enpExtPayMobileNumberHint,
                    errorText: errors['accountNumber'],
                    errorMaxLines: 3,
                  ),
                ),
              ),
              _capped(
                TextFormField(
                  key: const Key('enp-quote-pay-instructions'),
                  controller: draft.instructions,
                  enabled: enabled,
                  minLines: 2,
                  maxLines: 4,
                  onChanged: (_) => draft.edited('instructions'),
                  decoration: InputDecoration(
                    labelText: l10n.enpExtPayInstructionsLabel,
                    hintText: l10n.enpExtPayInstructionsHint,
                    errorText: errors['instructions'],
                    errorMaxLines: 3,
                  ),
                ),
              ),
              QWordSafeText(
                l10n.enpExtPaySavedNote,
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ],
        );
      },
    );
  }
}
