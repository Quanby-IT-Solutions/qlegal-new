import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/edst_receipts_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The BIR eDST receipt entry the server requires before a stamped session starts.
///
/// Resolves to true once every listed document is saved.
class SessionEdstSheet extends StatefulWidget {
  const SessionEdstSheet({
    super.key,
    required this.client,
    required this.appointmentId,
    required this.documents,
  });

  final EdstReceiptsClient client;
  final String appointmentId;
  final List<EdstDocument> documents;

  static Future<bool> show(
    BuildContext context, {
    required EdstReceiptsClient client,
    required String appointmentId,
    required List<EdstDocument> documents,
  }) async =>
      await showModalBottomSheet<bool>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => SessionEdstSheet(
          client: client,
          appointmentId: appointmentId,
          documents: documents,
        ),
      ) ??
      false;

  @override
  State<SessionEdstSheet> createState() => _SessionEdstSheetState();
}

class _Draft {
  _Draft(EdstDocument doc)
    : transaction = TextEditingController(text: doc.transactionNo ?? ''),
      atc = TextEditingController(text: doc.atcCode ?? ''),
      amount = TextEditingController(text: doc.amountPhp?.toString() ?? '') {
    final DateTime? paid = doc.paidAt?.toUtc().add(PhFormats.manilaOffset);
    if (paid != null) {
      date = DateTime(paid.year, paid.month, paid.day);
      time = TimeOfDay(hour: paid.hour, minute: paid.minute);
    }
  }

  final TextEditingController transaction;
  final TextEditingController atc;
  final TextEditingController amount;
  DateTime? date;
  TimeOfDay? time;

  void dispose() {
    transaction.dispose();
    atc.dispose();
    amount.dispose();
  }
}

class _SessionEdstSheetState extends State<SessionEdstSheet> {
  late final List<_Draft> _drafts = widget.documents.map(_Draft.new).toList();
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    for (final _Draft draft in _drafts) {
      draft.dispose();
    }
    super.dispose();
  }

  static DateTime get _manilaNow =>
      DateTime.now().toUtc().add(PhFormats.manilaOffset);

  Future<void> _pickPaidAt(_Draft draft) async {
    final DateTime now = _manilaNow;
    final DateTime today = DateTime(now.year, now.month, now.day);
    final DateTime? date = await showDatePicker(
      context: context,
      initialDate: draft.date ?? today,
      firstDate: DateTime(today.year - 2),
      lastDate: today,
    );
    if (date == null || !mounted) return;
    final TimeOfDay? time = await showTimePicker(
      context: context,
      initialTime: draft.time ?? TimeOfDay(hour: now.hour, minute: now.minute),
    );
    if (time == null || !mounted) return;
    setState(() {
      draft.date = date;
      draft.time = time;
      _error = null;
    });
  }

  /// What is wrong with [draft], or null when it can be saved.
  String? _problem(_Draft draft) {
    if (draft.transaction.text.trim().isEmpty) {
      return 'Enter the eDST transaction no.';
    }
    final DateTime? date = draft.date;
    final TimeOfDay? time = draft.time;
    if (date == null || time == null) {
      return 'Select the payment date and time.';
    }
    final DateTime paid = DateTime.utc(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    );
    if (paid.isAfter(_manilaNow)) {
      return 'The payment date and time cannot be in the future.';
    }
    if (!RegExp(r'^[A-Za-z0-9]{1,16}$').hasMatch(draft.atc.text.trim())) {
      return 'Enter the ATC code (letters and numbers only).';
    }
    if ((int.tryParse(draft.amount.text.trim()) ?? 0) <= 0) {
      return 'Enter the eDST amount paid.';
    }
    return null;
  }

  Future<void> _save() async {
    for (int i = 0; i < _drafts.length; i++) {
      final String? problem = _problem(_drafts[i]);
      if (problem != null) {
        setState(
          () => _error = _drafts.length == 1
              ? problem
              : '${widget.documents[i].name}: $problem',
        );
        return;
      }
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      for (int i = 0; i < _drafts.length; i++) {
        final _Draft draft = _drafts[i];
        await widget.client.save(
          widget.appointmentId,
          fileObjectId: widget.documents[i].fileObjectId,
          transactionNo: draft.transaction.text,
          paidDate: draft.date!,
          paidHour: draft.time!.hour,
          paidMinute: draft.time!.minute,
          atcCode: draft.atc.text,
          amountPhp: int.parse(draft.amount.text.trim()),
        );
      }
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (!mounted) return;
      final Object? body = error is DioException ? error.response?.data : null;
      final Object? message = body is Map ? body['message'] : null;
      setState(() {
        _saving = false;
        _error = message is String && message.trim().isNotEmpty
            ? message.trim()
            : FailureCopy.of(context.l10n, FailureMapper.map(error)).body;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final BorderSide hairline = BorderSide(
      color: theme.colorScheme.outlineVariant,
    );
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      // Web's bottom sheet: ruled sections that scroll, and Save held below them.
      child: Column(
        key: const Key('session-edst-sheet'),
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Flexible(
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  DecoratedBox(
                    decoration: BoxDecoration(border: Border(bottom: hairline)),
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Semantics(
                            header: true,
                            child: Text(
                              'BIR eDST receipt details',
                              style: theme.textTheme.titleMedium,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            'Enter the receipt for each stamped document before '
                            'starting the session.',
                            style: theme.textTheme.bodySmall,
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          widget.documents.every((EdstDocument d) => d.isSaved)
                              ? const QStatusBadge(
                                  label: 'Saved',
                                  tone: QStatusTone.success,
                                )
                              : const QStatusBadge(
                                  label: 'Not saved',
                                  tone: QStatusTone.warning,
                                ),
                        ],
                      ),
                    ),
                  ),
                  for (int i = 0; i < _drafts.length; i++)
                    DecoratedBox(
                      decoration: BoxDecoration(
                        border: Border(bottom: hairline),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.all(AppSpacing.md),
                        child: _document(context, i),
                      ),
                    ),
                ],
              ),
            ),
          ),
          Padding(
            padding: EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.sm,
              AppSpacing.md,
              AppSpacing.sm + MediaQuery.paddingOf(context).bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                if (_error != null) ...<Widget>[
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      _error!,
                      key: const Key('edst-error'),
                      style: TextStyle(color: theme.colorScheme.error),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                ],
                QButton.primary(
                  key: const Key('edst-save'),
                  label: 'Save eDST details',
                  onPressed: _save,
                  isLoading: _saving,
                  loadingLabel: _saving ? 'Saving eDST details' : null,
                  analyticsAction: 'session_edst_save',
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _document(BuildContext context, int i) {
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Row(
          children: <Widget>[
            DecoratedBox(
              decoration: BoxDecoration(
                color: theme.colorScheme.primaryContainer,
                borderRadius: AppRadius.controlAll,
              ),
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.xs),
                child: Icon(
                  Icons.description_outlined,
                  size: AppSizing.iconSm,
                  color: theme.colorScheme.primary,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Text(
                widget.documents[i].name,
                style: theme.textTheme.titleSmall,
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        QTextField(
          key: Key('edst-transaction-$i'),
          label: 'eDST transaction no.',
          controller: _drafts[i].transaction,
          inputFormatters: <TextInputFormatter>[
            LengthLimitingTextInputFormatter(64),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        QButton.secondary(
          key: Key('edst-paid-at-$i'),
          label: switch ((_drafts[i].date, _drafts[i].time)) {
            (final DateTime date, final TimeOfDay time) =>
              'Paid ${date.year}-${date.month.toString().padLeft(2, '0')}-'
                  '${date.day.toString().padLeft(2, '0')} '
                  '${time.format(context)}',
            _ => 'Select payment date and time',
          },
          onPressed: () => _pickPaidAt(_drafts[i]),
          analyticsAction: 'session_edst_paid_at',
        ),
        const SizedBox(height: AppSpacing.sm),
        QTextField(
          key: Key('edst-atc-$i'),
          label: 'ATC code',
          controller: _drafts[i].atc,
          textCapitalization: TextCapitalization.characters,
          autocorrect: false,
        ),
        // The quote's amount is used as it is; asked only when it has none.
        if (widget.documents[i].amountPhp == null) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QTextField(
            key: Key('edst-amount-$i'),
            label: 'eDST amount paid (PHP)',
            controller: _drafts[i].amount,
            keyboardType: TextInputType.number,
            inputFormatters: <TextInputFormatter>[
              FilteringTextInputFormatter.digitsOnly,
            ],
          ),
        ],
      ],
    );
  }
}
