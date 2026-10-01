import 'package:flutter/material.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:intl/intl.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';

const notarialActs = <String, String>{
  'acknowledgment': 'Acknowledgment',
  'jurat': 'Jurat',
  'oath_affirmation': 'Oath / Affirmation',
  'copy_certification': 'Copy Certification',
  'signature_witnessing': 'Signature Witnessing',
};

class EnpQuoteSheet extends StatelessWidget {
  const EnpQuoteSheet({
    super.key,
    required this.record,
    required this.onSend,
    this.bookingQuote = false,
  });
  final EnpRecord record;
  final Future<void> Function(Map<String, dynamic>) onSend;
  final bool bookingQuote;
  @override
  Widget build(BuildContext context) => Theme(
    data: EnpTheme.from(Theme.of(context)),
    child: _QuoteForm(
      record: record,
      onSend: onSend,
      bookingQuote: bookingQuote,
    ),
  );
}

class _QuoteForm extends StatefulWidget {
  const _QuoteForm({
    required this.record,
    required this.onSend,
    this.bookingQuote = false,
  });
  final EnpRecord record;
  final bool bookingQuote;
  final Future<void> Function(Map<String, dynamic>) onSend;
  @override
  State<_QuoteForm> createState() => _EnpQuoteSheetState();
}

class _QuoteLine {
  _QuoteLine(this.file)
    : fee = TextEditingController(text: '${file['feePhp'] ?? ''}'),
      instrument = TextEditingController(text: '${file['documentType'] ?? ''}'),
      stamps = TextEditingController(text: '${file['edstCount'] ?? 0}'),
      act = file['notarizationType'] as String? ?? 'acknowledgment',
      signing = file['signingMode'] as String? ?? 'live',
      roles =
          (file['sessionSignerRoles'] as List?)?.cast<String>().toList() ??
          ['enp', 'principal'];
  final Map<String, dynamic> file;
  final TextEditingController fee, instrument, stamps;
  String act, signing;
  List<String> roles;
  void dispose() {
    fee.dispose();
    instrument.dispose();
    stamps.dispose();
  }
}

class _EnpQuoteSheetState extends State<_QuoteForm> {
  final _form = GlobalKey<FormState>();
  final _notes = TextEditingController();
  late final TextEditingController _fee;
  late final List<_QuoteLine> _lines;
  late int _duration;
  final List<DateTime> _slots = [];
  DateTime? _scheduled;
  bool _recording = false, _sending = false;
  String? _error;
  @override
  void initState() {
    super.initState();
    _lines = widget.record.objects('files').map(_QuoteLine.new).toList();
    for (final line in _lines) {
      if (line.signing == 'pre_signed') {
        line.roles.removeWhere((r) => r == 'principal');
      }
    }
    _fee = TextEditingController(
      text: widget.record.data['quoteFeePhp']?.toString() ?? '',
    );
    _duration = widget.record.number('quoteDurationMinutes', 30);
    if (![30, 60, 90, 120, 150, 180].contains(_duration)) _duration = 30;
    _recording = widget.record.flag('enpRecordingRequested');
  }

  @override
  void dispose() {
    _notes.dispose();
    _fee.dispose();
    for (final l in _lines) {
      l.dispose();
    }
    super.dispose();
  }

  String? _money(String? v) =>
      int.tryParse(v?.trim() ?? '') == null || int.parse(v!.trim()) < 0
      ? 'Enter a whole peso amount, 0 or more'
      : null;
  Future<DateTime?> _pickDate() async {
    final now = DateTime.now();
    final day = await showDatePicker(
      context: context,
      initialDate: now,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(now.year + 2),
    );
    if (day == null || !mounted) return null;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(now.add(const Duration(hours: 1))),
    );
    if (time == null) return null;
    return DateTime(day.year, day.month, day.day, time.hour, time.minute);
  }

  Future<void> _send() async {
    if (!_form.currentState!.validate()) return;
    if ((!widget.record.isConsultation && _lines.isEmpty) ||
        _lines.length > (widget.bookingQuote ? 20 : 10)) {
      setState(
        () => _error =
            'This request cannot be quoted with its current number of documents.',
      );
      return;
    }
    for (final line in _lines) {
      final fee = int.parse(line.fee.text.trim());
      final stamps = int.parse(line.stamps.text.trim());
      if (fee < stamps * 30) {
        setState(
          () =>
              _error = 'The document fee must include ₱30 for each eDST stamp.',
        );
        return;
      }
    }
    if (!widget.bookingQuote &&
        !widget.record.isConsultation &&
        (_scheduled == null || !_scheduled!.isAfter(DateTime.now()))) {
      setState(() => _error = 'Choose a future signer schedule.');
      return;
    }
    if (widget.record.flag('requiresQuoteAvailabilitySlots') &&
        _slots.length != 5) {
      setState(
        () => _error = 'Your organization requires five availability times.',
      );
      return;
    }
    if (_slots.any((s) => !s.isAfter(DateTime.now()))) {
      setState(() => _error = 'Availability times must be in the future.');
      return;
    }
    final items = _lines
        .map(
          (l) => <String, dynamic>{
            'fileObjectId': l.file['fileObjectId'],
            if (widget.bookingQuote && l.file['enpDocumentTypeId'] != null)
              'enpDocumentTypeId': l.file['enpDocumentTypeId'],
            'notarizationType': l.act,
            'feePhp': int.parse(l.fee.text.trim()),
            'edstCount': int.parse(l.stamps.text.trim()),
            if (l.instrument.text.trim().isNotEmpty)
              'documentType': l.instrument.text.trim(),
            if (!widget.bookingQuote && !widget.record.isConsultation) ...{
              'signingMode': l.signing,
              'expectedSessionSignerCount': l.roles.length,
              'sessionSignerRoles': l.roles,
              'sessionSignerSlots': l.roles
                  .map(
                    (r) => {
                      'role': r,
                      'scheduledAt': _scheduled!.toUtc().toIso8601String(),
                    },
                  )
                  .toList(),
            },
          },
        )
        .toList();
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await widget.onSend({
        'lineItems': items,
        'notes': _notes.text.trim(),
        if (!widget.bookingQuote)
          'quoteProposedSlots': _slots
              .map((s) => s.toUtc().toIso8601String())
              .toList(),
        'enpRecordingRequested':
            widget.record.text('sessionMode') != 'in_person' && _recording,
        if (!widget.bookingQuote)
          'signerAdmissionMode': widget.record.text(
            'signerAdmissionMode',
            'shared_room',
          ),
        if (widget.record.isConsultation && !widget.bookingQuote) ...{
          'durationMinutes': _duration,
          if (_lines.isEmpty) 'consultationFeePhp': int.parse(_fee.text.trim()),
        },
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = enpError(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_sending,
    child: Scaffold(
      appBar: AppBar(
        title: const Text('Send quote'),
        automaticallyImplyLeading: !_sending,
      ),
      body: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.md),
            children: [
              Text(
                widget.record.title,
                style: Theme.of(context).textTheme.titleLarge,
              ),
              Text(
                'For ${widget.record.clientName} · ${widget.record.modeLabel}',
              ),
              const SizedBox(height: AppSpacing.xl),
              if (widget.record.isConsultation) ...[
                DropdownButtonFormField<int>(
                  initialValue: _duration,
                  decoration: const InputDecoration(
                    labelText: 'Consultation duration',
                  ),
                  items: [30, 60, 90, 120, 150, 180]
                      .map(
                        (n) => DropdownMenuItem(
                          value: n,
                          child: Text('$n minutes'),
                        ),
                      )
                      .toList(),
                  onChanged: _sending
                      ? null
                      : (n) => setState(() => _duration = n!),
                ),
                if (_lines.isEmpty)
                  TextFormField(
                    controller: _fee,
                    onChanged: (_) => setState(() {}),
                    enabled: !_sending,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Consultation fee (PHP)',
                    ),
                    validator: (v) {
                      final error = _money(v);
                      if (error != null) return error;
                      return int.parse(v!.trim()) > 0
                          ? null
                          : 'Enter a consultation fee greater than 0';
                    },
                  ),
              ],
              if (!widget.bookingQuote && !widget.record.isConsultation) ...[
                const Text(
                  'Session schedule',
                  style: TextStyle(fontWeight: FontWeight.bold),
                ),
                const Text('All signers will attend at this time.'),
                OutlinedButton.icon(
                  icon: const Icon(Icons.schedule),
                  label: Text(
                    _scheduled == null
                        ? 'Choose date and time'
                        : DateFormat(
                            'MMM d, yyyy · h:mm a',
                          ).format(_scheduled!),
                  ),
                  onPressed: _sending
                      ? null
                      : () async {
                          final d = await _pickDate();
                          if (d != null && mounted) {
                            setState(() => _scheduled = d);
                          }
                        },
                ),
              ],
              for (final l in _lines)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          l.file['displayName'] as String? ?? 'Document',
                          style: const TextStyle(fontWeight: FontWeight.bold),
                        ),
                        TextFormField(
                          controller: l.instrument,
                          enabled: !_sending,
                          decoration: const InputDecoration(
                            labelText: 'Document type',
                          ),
                          maxLength: 255,
                          validator: (v) => v == null || v.trim().isEmpty
                              ? 'Enter the document type'
                              : null,
                        ),
                        DropdownButtonFormField<String>(
                          initialValue: notarialActs.containsKey(l.act)
                              ? l.act
                              : 'acknowledgment',
                          isExpanded: true,
                          decoration: const InputDecoration(
                            labelText: 'Notarial act',
                          ),
                          items: notarialActs.entries
                              .map(
                                (e) => DropdownMenuItem(
                                  value: e.key,
                                  child: Text(e.value),
                                ),
                              )
                              .toList(),
                          onChanged: _sending
                              ? null
                              : (v) => setState(() => l.act = v!),
                        ),
                        TextFormField(
                          controller: l.fee,
                          onChanged: (_) => setState(() {}),
                          enabled: !_sending,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Document fee (PHP)',
                          ),
                          validator: _money,
                        ),
                        TextFormField(
                          controller: l.stamps,
                          enabled: !_sending,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'eDST stamps',
                          ),
                          validator: (v) {
                            final n = int.tryParse(v ?? '');
                            return n == null || n < 0 || n > 10
                                ? 'Enter 0–10 stamps'
                                : null;
                          },
                        ),
                        if (!widget.bookingQuote &&
                            !widget.record.isConsultation) ...[
                          DropdownButtonFormField<String>(
                            initialValue: l.signing,
                            decoration: const InputDecoration(
                              labelText: 'Signing mode',
                            ),
                            items: const [
                              DropdownMenuItem(
                                value: 'live',
                                child: Text('Live signing'),
                              ),
                              DropdownMenuItem(
                                value: 'pre_signed',
                                child: Text('Pre-signed'),
                              ),
                            ],
                            onChanged: _sending
                                ? null
                                : (v) => setState(() {
                                    l.signing = v!;
                                    l.roles = v == 'pre_signed'
                                        ? ['enp']
                                        : ['enp', 'principal'];
                                  }),
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          const Text('Session participants'),
                          for (var i = 0; i < l.roles.length; i++)
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    '${i + 1}. ${l.roles[i] == 'enp'
                                        ? 'ENP'
                                        : l.roles[i] == 'principal'
                                        ? 'Principal'
                                        : 'Witness'}',
                                  ),
                                ),
                                if (i > 0 && (l.roles[i] == 'witness' || i > 1))
                                  IconButton(
                                    tooltip: 'Remove participant',
                                    icon: const Icon(
                                      Icons.remove_circle_outline,
                                    ),
                                    onPressed: _sending
                                        ? null
                                        : () => setState(
                                            () => l.roles.removeAt(i),
                                          ),
                                  ),
                              ],
                            ),
                          Wrap(
                            spacing: AppSpacing.xs,
                            children: [
                              TextButton(
                                onPressed:
                                    _sending ||
                                        l.roles.length >= 10 ||
                                        l.signing == 'pre_signed'
                                    ? null
                                    : () => setState(
                                        () => l.roles.add('principal'),
                                      ),
                                child: const Text('Add principal'),
                              ),
                              TextButton(
                                onPressed: _sending || l.roles.length >= 10
                                    ? null
                                    : () => setState(
                                        () => l.roles.add('witness'),
                                      ),
                                child: const Text('Add witness'),
                              ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              if (widget.record.flag('requiresQuoteAvailabilitySlots')) ...[
                const SizedBox(height: AppSpacing.md),
                const Text('Five ENP availability times are required.'),
                for (final s in _slots)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(DateFormat('MMM d · h:mm a').format(s)),
                    trailing: IconButton(
                      tooltip: 'Remove time',
                      icon: const Icon(Icons.close),
                      onPressed: _sending
                          ? null
                          : () => setState(() => _slots.remove(s)),
                    ),
                  ),
                OutlinedButton(
                  onPressed: _sending || _slots.length >= 5
                      ? null
                      : () async {
                          final d = await _pickDate();
                          if (d != null && mounted && !_slots.contains(d)) {
                            setState(() => _slots.add(d));
                          }
                        },
                  child: const Text('Add availability time'),
                ),
              ],
              if (widget.record.text('sessionMode') != 'in_person')
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Record session'),
                  subtitle: const Text(
                    'Recording may add Qredits to the session cost.',
                  ),
                  value: _recording,
                  onChanged: _sending
                      ? null
                      : (v) => setState(() => _recording = v),
                ),
              TextFormField(
                controller: _notes,
                enabled: !_sending,
                maxLength: 2000,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Notes to client (optional)',
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(vertical: AppSpacing.md),
                child: Text(
                  'Total quote: ₱${_lines.isEmpty ? (int.tryParse(_fee.text) ?? 0) : _lines.fold<int>(0, (sum, line) => sum + (int.tryParse(line.fee.text) ?? 0))}',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: AppSpacing.md),
                  child: Text(
                    _error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ),
              FilledButton(
                onPressed: _sending ? null : _send,
                child: Text(_sending ? 'Sending…' : 'Send quote to client'),
              ),
              const SizedBox(height: AppSpacing.xl),
            ],
          ),
        ),
      ),
    ),
  );
}
