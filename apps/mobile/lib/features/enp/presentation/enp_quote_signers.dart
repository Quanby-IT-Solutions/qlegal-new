import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// `QUOTE_SIGNING_PARTIES_MAX` in the contracts.
const quoteSignersMax = 20;

/// One signer row on the send-quote sheet (web's `QuoteSignerDraft`). Seeded from what the
/// client entered at upload; the first row is the uploader and is not editable.
class QuoteSignerDraft {
  QuoteSignerDraft({
    this.sourcePartyIndex,
    this.isUploader = false,
    this.requesterOnly = false,
    String name = '',
    String email = '',
    this.role = 'client',
    this.signingStatus = 'to_sign',
    this.signedAt,
    this.signedLocation,
    this.fromClientCount = false,
  }) : name = TextEditingController(text: name),
       email = TextEditingController(text: email),
       _seedName = name,
       _seedEmail = email,
       _seedRole = role;

  final int? sourcePartyIndex;
  final bool isUploader, requesterOnly, fromClientCount;
  final TextEditingController name, email;
  String role;

  /// `pre_signed` or `to_sign`; only sent for a pre-signed document with several parties.
  String signingStatus;
  final String? signedAt, signedLocation;
  final String _seedName, _seedEmail, _seedRole;

  bool get changed =>
      name.text.trim() != _seedName.trim() ||
      email.text.trim().toLowerCase() != _seedEmail.trim().toLowerCase() ||
      (!isUploader && role != _seedRole);

  void dispose() {
    name.dispose();
    email.dispose();
  }
}

/// The editable signer list for one quoted document.
class QuoteSigners {
  QuoteSigners._(this.rows, this.pendingNotary, this._seededCount);

  /// Seeds from `files[].clientSigningDetails`; a document without a signer list starts
  /// with the booking client alone, as the web does (`seedQuoteSignerDrafts`).
  factory QuoteSigners.seed(
    Map<String, dynamic>? details, {
    required String clientName,
    required String clientEmail,
  }) {
    final parties = details?['parties'] is List
        ? (details!['parties'] as List).whereType<Map<dynamic, dynamic>>()
        : const <Map<dynamic, dynamic>>[];
    final rows = <QuoteSignerDraft>[
      for (final (index, party) in parties.indexed)
        QuoteSignerDraft(
          sourcePartyIndex: index,
          isUploader: index == 0,
          requesterOnly: index == 0 && party['requesterOnly'] == true,
          name: _displayName(party, index == 0 ? clientName : ''),
          email: '${party['email'] ?? (index == 0 ? clientEmail : '')}',
          role: party['role'] == 'client' ? 'client' : 'witness',
          signingStatus: party['signingStatus'] == 'to_sign'
              ? 'to_sign'
              : 'pre_signed',
          signedAt: party['signedAt'] as String?,
          signedLocation: party['signedLocation'] as String?,
        ),
    ];
    if (rows.isEmpty) {
      rows.add(
        QuoteSignerDraft(
          isUploader: true,
          name: clientName,
          email: clientEmail,
          signingStatus: 'pre_signed',
        ),
      );
    }
    // The client gave only a number of signers: the notary fills in the rest.
    final declared = (details?['clientPartyCount'] as num?)?.toInt() ?? 0;
    final counted = rows.where((r) => !r.requesterOnly).length;
    for (var i = counted; i < declared && rows.length < quoteSignersMax; i++) {
      rows.add(QuoteSignerDraft(fromClientCount: true));
    }
    return QuoteSigners._(
      rows,
      details?['signersPendingNotary'] == true,
      rows.length,
    );
  }

  static String _displayName(Map<dynamic, dynamic> party, String fallback) {
    if (party['firstName'] != null && party['lastName'] != null) {
      return [
            party['firstName'],
            party['middleName'],
            party['lastName'],
            party['suffix'],
          ]
          .whereType<String>()
          .map((s) => s.trim())
          .where((s) => s.isNotEmpty)
          .join(' ');
    }
    final name = '${party['name'] ?? ''}'.trim();
    return name.isEmpty ? fallback : name;
  }

  final List<QuoteSignerDraft> rows;
  final bool pendingNotary;
  final int _seededCount;
  final List<QuoteSignerDraft> _removed = [];

  /// The list goes with the quote when the notary changed it or still has to fill it in.
  bool get mustSend =>
      pendingNotary ||
      rows.any((r) => r.fromClientCount || r.changed) ||
      rows.length != _seededCount ||
      _removed.isNotEmpty;

  bool get awaitingDetails => rows.any((r) => r.fromClientCount);

  void add() => rows.add(QuoteSignerDraft());

  void removeAt(int index) => _removed.add(rows.removeAt(index));

  /// Per-party statuses exist only for a pre-signed document with several parties.
  bool statusesApply(String signingMode) =>
      signingMode == 'pre_signed' && rows.length >= 2;

  /// `quotedSessionSignerRolesFromDocumentSigning`: the session seats these signers need.
  List<String> sessionRoles(String signingMode) {
    final added = rows.skip(1);
    if (signingMode == 'pre_signed') {
      return [
        'enp',
        for (final r in added)
          if (r.role == 'witness') 'witness',
      ];
    }
    return [
      'enp',
      if (!rows.first.requesterOnly) 'principal',
      for (final r in added) r.role == 'client' ? 'principal' : 'witness',
    ];
  }

  List<Map<String, dynamic>> partiesPayload() => [
    for (final (index, r) in rows.indexed)
      {
        'sourcePartyIndex': r.sourcePartyIndex,
        'name': r.name.text.trim().replaceAll(RegExp(r'\s+'), ' '),
        if (index > 0) ...{
          'email': r.email.text.trim().isEmpty
              ? null
              : r.email.text.trim().toLowerCase(),
          'role': r.role,
        },
      },
  ];

  List<Map<String, dynamic>> statusPayload() => [
    for (final r in rows)
      {
        'signingStatus': r.requesterOnly ? null : r.signingStatus,
        'signedAt': r.requesterOnly ? null : r.signedAt,
        'signedLocation': r.requesterOnly ? null : r.signedLocation,
      },
  ];

  static final _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
  static final _namePart = RegExp(r"^[A-Za-zÑñ][A-Za-zÑñ'\-. ]+$");
  static final _suffix = RegExp(
    r'^(jr|sr|ii|iii|iv|v|vi|vii|viii|ix|x)\.?$',
    caseSensitive: false,
  );

  /// `signingPartyFullNameError`: a given name and a surname, with an optional suffix.
  static bool isFullName(String name) {
    final tokens = name.trim().split(RegExp(r'\s+'))
      ..removeWhere((t) => t.isEmpty);
    if (tokens.length > 1 && _suffix.hasMatch(tokens.last)) tokens.removeLast();
    return tokens.length >= 2 &&
        _namePart.hasMatch(tokens.first) &&
        _namePart.hasMatch(tokens.last);
  }

  /// The first problem with an edited list, or null (`quoteSignersError`).
  String? error(AppL10n l10n, {required String clientEmail}) {
    if (!mustSend) return null;
    if (rows.every((r) => r.requesterOnly)) {
      return l10n.enpQuoteSignerErrorNone;
    }
    final reserved = clientEmail.trim().toLowerCase();
    final seen = <String>{};
    var number = rows.first.requesterOnly ? 0 : 1;
    if (rows.first.name.text.trim().isEmpty) {
      return l10n.enpQuoteSignerErrorName(1);
    }
    for (final r in rows.skip(1)) {
      number++;
      if (!isFullName(r.name.text)) return l10n.enpQuoteSignerErrorName(number);
      final email = r.email.text.trim().toLowerCase();
      if (!_email.hasMatch(email)) {
        return l10n.enpQuoteSignerErrorEmail(number);
      }
      if (reserved.isNotEmpty && email == reserved) {
        return l10n.enpQuoteSignerErrorOwnEmail(number);
      }
      if (!seen.add(email)) return l10n.enpQuoteSignerErrorDuplicate(number);
    }
    return null;
  }

  void dispose() {
    for (final r in [...rows, ..._removed]) {
      r.dispose();
    }
  }
}

/// "Signers (n)" on one document of the quote sheet.
class EnpQuoteSignersEditor extends StatelessWidget {
  const EnpQuoteSignersEditor({
    super.key,
    required this.idPrefix,
    required this.signers,
    required this.signingMode,
    required this.enabled,
    required this.onChanged,
  });

  final String idPrefix;
  final QuoteSigners signers;
  final String signingMode;
  final bool enabled;

  /// Called after any edit; `seatsChanged` when rows or roles changed.
  final void Function({bool seatsChanged}) onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final rows = signers.rows;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpacing.md,
      children: [
        Text(
          l10n.enpQuoteSignersTitle(rows.where((r) => !r.requesterOnly).length),
          style: theme.textTheme.titleSmall,
        ),
        Text(
          signers.awaitingDetails
              ? l10n.enpQuoteSignersAwaiting
              : l10n.enpQuoteSignersHelp,
          style: theme.textTheme.bodySmall,
        ),
        for (final (index, row) in rows.indexed)
          Column(
            key: ObjectKey(row),
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: AppSpacing.sm,
            children: [
              if (row.isUploader) ...[
                Text(
                  row.requesterOnly
                      ? l10n.enpQuoteSignerUploaderNotSigning
                      : l10n.enpQuoteSignerUploader,
                  style: theme.textTheme.labelLarge,
                ),
                Text(row.name.text),
              ] else ...[
                TextFormField(
                  key: ValueKey('$idPrefix-signer-name-$index'),
                  controller: row.name,
                  enabled: enabled,
                  textCapitalization: TextCapitalization.words,
                  decoration: InputDecoration(
                    labelText: l10n.enpQuoteSignerNameLabel,
                  ),
                  onChanged: (_) => onChanged(),
                ),
                TextFormField(
                  key: ValueKey('$idPrefix-signer-email-$index'),
                  controller: row.email,
                  enabled: enabled,
                  keyboardType: TextInputType.emailAddress,
                  autocorrect: false,
                  decoration: InputDecoration(
                    labelText: l10n.enpQuoteSignerEmailLabel,
                  ),
                  onChanged: (_) => onChanged(),
                ),
                DropdownButtonFormField<String>(
                  key: ValueKey('$idPrefix-signer-role-$index'),
                  initialValue: row.role,
                  isExpanded: true,
                  isDense: false,
                  itemHeight: null,
                  decoration: InputDecoration(
                    labelText: l10n.enpQuoteSignerRoleLabel,
                  ),
                  items: [
                    DropdownMenuItem(
                      value: 'client',
                      child: Text(l10n.enpQuoteSignerRoleClient),
                    ),
                    DropdownMenuItem(
                      value: 'witness',
                      child: Text(l10n.enpQuoteSignerRoleWitness),
                    ),
                  ],
                  onChanged: enabled
                      ? (v) {
                          row.role = v!;
                          onChanged(seatsChanged: true);
                        }
                      : null,
                ),
              ],
              if (signers.statusesApply(signingMode) && !row.requesterOnly)
                DropdownButtonFormField<String>(
                  key: ValueKey('$idPrefix-signer-status-$index'),
                  initialValue: row.signingStatus,
                  isExpanded: true,
                  isDense: false,
                  itemHeight: null,
                  decoration: InputDecoration(
                    labelText: l10n.enpQuoteSignerStatusLabel,
                  ),
                  items: [
                    DropdownMenuItem(
                      value: 'pre_signed',
                      child: Text(l10n.enpQuoteSignerStatusSigned),
                    ),
                    DropdownMenuItem(
                      value: 'to_sign',
                      child: Text(l10n.enpQuoteSignerStatusToSign),
                    ),
                  ],
                  onChanged: enabled
                      ? (v) {
                          row.signingStatus = v!;
                          onChanged();
                        }
                      : null,
                ),
              if (!row.isUploader)
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: TextButton(
                    key: ValueKey('$idPrefix-signer-remove-$index'),
                    onPressed: enabled
                        ? () {
                            signers.removeAt(index);
                            onChanged(seatsChanged: true);
                          }
                        : null,
                    child: Text(l10n.enpQuoteRemoveSigner),
                  ),
                ),
            ],
          ),
        OutlinedButton(
          key: ValueKey('$idPrefix-signer-add'),
          onPressed: enabled && rows.length < quoteSignersMax
              ? () {
                  signers.add();
                  onChanged(seatsChanged: true);
                }
              : null,
          child: Text(l10n.enpQuoteAddSigner),
        ),
      ],
    );
  }
}
