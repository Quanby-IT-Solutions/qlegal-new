import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'enp_quote_document_type.dart';
import 'enp_quote_fee_remarks.dart';
import 'enp_quote_payment_channel.dart';
import 'enp_quote_signers.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:intl/intl.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/shared/widgets/q_soft_card.dart';
import 'package:mobile/shared/widgets/q_sticky_footer.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/features/request/presentation/widgets/consultation_acknowledgment.dart';

/// The notarial acts a quote can name, as the wire values the server stores.
const notarialActKeys = <String>[
  'acknowledgment',
  'jurat',
  'oath_affirmation',
  'signature_witnessing',
];

/// The fewest eDST stamps a quote line for [act] may carry (FLOW-8): an acknowledgment
/// and a jurat need at least one (`minEdstCountForNotarialAct` on `dev`, which refuses
/// such a line without one: "Acknowledgment and Jurat quotes require at least 1 eDST
/// stamp."). Every other act may carry none.
int minEdstStampsFor(String act) =>
    act == 'acknowledgment' || act == 'jurat' ? 1 : 0;

/// What the user reads for a notarial act (PAL-131); the wire value is the key.
String notarialActLabel(AppL10n l10n, String key) => switch (key) {
  'acknowledgment' => l10n.enpQuoteAcknowledgment,
  'jurat' => l10n.enpQuoteJurat,
  'oath_affirmation' => l10n.enpQuoteOathAffirmation,
  'copy_certification' => l10n.enpQuoteCopyCertification,
  'signature_witnessing' => l10n.enpQuoteSignatureWitnessing,
  _ => key,
};

class EnpQuoteSheet extends StatelessWidget {
  const EnpQuoteSheet({
    super.key,
    required this.record,
    required this.onSend,
    this.bookingQuote = false,
    this.loadDocumentTypes,
    this.loadSavedExternalPayment,
    this.loadBillingCompanies,
  });
  final EnpRecord record;
  final Future<void> Function(Map<String, dynamic>) onSend;
  final bool bookingQuote;
  final Future<List<Map<String, dynamic>>> Function()? loadDocumentTypes;

  /// The lawyer's last-used direct payment details (`GET /profile/me`
  /// `externalPaymentDetails`), or null when none are saved. Seeds the payment fields and
  /// selects External, as the web does.
  final Future<Map<String, dynamic>?> Function()? loadSavedExternalPayment;

  /// The retainer companies a billing-arrangement quote can name. Null hides the option.
  final Future<List<Map<String, dynamic>>> Function()? loadBillingCompanies;
  @override
  Widget build(BuildContext context) {
    // Spec §1.1 / FORM RULE §1.2: retire EnpTheme.compact — same type scale and 48 dp
    // targets as the rest of the app; white form page, no grey field cards.
    final ThemeData theme = EnpTheme.from(Theme.of(context));
    final ButtonStyle touchStyle = ButtonStyle(
      minimumSize: const WidgetStatePropertyAll(
        Size(AppSizing.minTouchTarget, AppSizing.minTouchTarget),
      ),
      padding: const WidgetStatePropertyAll(
        EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.sm,
        ),
      ),
      tapTargetSize: MaterialTapTargetSize.padded,
    );
    return Theme(
      data: theme.copyWith(
        scaffoldBackgroundColor: AppPalette.white,
        inputDecorationTheme: theme.inputDecorationTheme.copyWith(
          // FORM RULE: label above via floatingLabel always (theme already outlined).
          floatingLabelBehavior: FloatingLabelBehavior.always,
          filled: true,
          fillColor: AppPalette.white,
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: touchStyle.merge(theme.filledButtonTheme.style),
        ),
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: touchStyle.merge(theme.outlinedButtonTheme.style),
        ),
        textButtonTheme: TextButtonThemeData(
          style: touchStyle.merge(theme.textButtonTheme.style),
        ),
      ),
      child: _QuoteForm(
        record: record,
        onSend: onSend,
        bookingQuote: bookingQuote,
        loadDocumentTypes: loadDocumentTypes,
        loadSavedExternalPayment: loadSavedExternalPayment,
        loadBillingCompanies: loadBillingCompanies,
      ),
    );
  }
}

class _QuoteForm extends StatefulWidget {
  const _QuoteForm({
    required this.record,
    required this.onSend,
    this.bookingQuote = false,
    this.loadDocumentTypes,
    this.loadSavedExternalPayment,
    this.loadBillingCompanies,
  });
  final EnpRecord record;
  final bool bookingQuote;
  final Future<List<Map<String, dynamic>>> Function()? loadBillingCompanies;
  final Future<List<Map<String, dynamic>>> Function()? loadDocumentTypes;
  final Future<Map<String, dynamic>?> Function()? loadSavedExternalPayment;
  final Future<void> Function(Map<String, dynamic>) onSend;
  @override
  State<_QuoteForm> createState() => _EnpQuoteSheetState();
}

class _QuoteLine {
  _QuoteLine(this.file)
    : fee = TextEditingController(text: '${file['feePhp'] ?? 0}'),
      remarks = TextEditingController(
        text: (file['feeRemarks'] as String?) ?? '',
      ),
      instrument = TextEditingController(text: '${file['documentType'] ?? ''}'),
      stamps = TextEditingController(text: '${_seedStamps(file)}'),
      edstAmount = TextEditingController(
        text: file['edstAmountPhp'] == null ? '' : '${file['edstAmountPhp']}',
      ),
      edstAtc = TextEditingController(
        text: (file['edstAtcCode'] as String?) ?? '',
      ),
      act = file['notarizationType'] as String? ?? 'acknowledgment',
      // A jurat is never pre-signed (FLOW-2); one that arrives so starts live.
      signing = file['notarizationType'] == 'jurat'
          ? 'live'
          : file['signingMode'] as String? ?? 'live',
      roles =
          file['notarizationType'] == 'jurat' &&
              file['signingMode'] == 'pre_signed'
          ? ['enp', 'principal']
          : (file['sessionSignerRoles'] as List?)?.cast<String>().toList() ??
                ['enp', 'principal'];
  final Map<String, dynamic> file;
  final TextEditingController fee, instrument, stamps;

  /// The stamps a line opens with: what the request carries, raised to the act's
  /// least, so an acknowledgment or a jurat starts at one stamp as web seeds it (FLOW-8).
  static int _seedStamps(Map<String, dynamic> file) => math.max(
    (file['edstCount'] as num?)?.toInt() ?? 0,
    minEdstStampsFor(file['notarizationType'] as String? ?? 'acknowledgment'),
  );

  /// What was paid for the stamps, and the BIR ATC code (FLOW-8). Asked only when stamps
  /// are attached; the server on `dev` requires both then, and no longer assumes ₱30 each.
  final TextEditingController edstAmount, edstAtc;

  /// The DST already counted in [fee], so a change moves the fee by the difference.
  int edstApplied = 0;

  /// The rate or reason for this document's fee, for the notarial book (SHIP-16).
  final TextEditingController remarks;

  /// The editable signer list, or null where the web does not offer one.
  QuoteSigners? signers;
  String act, signing;
  String? selectedType;
  String? catalogId;
  final List<DateTime> schedules = [];
  List<String> roles;

  /// The ENP's two explicit confirmations for this document (SHIP-14, PAL-168): that the
  /// document type shown is right, and that the signing status shown is right. The
  /// server refuses a review quote line without both, so they start unticked every time.
  bool typeConfirmed = false, signingConfirmed = false;
  void dispose() {
    edstAmount.dispose();
    edstAtc.dispose();
    fee.dispose();
    remarks.dispose();
    signers?.dispose();
    instrument.dispose();
    stamps.dispose();
  }
}

class _EnpQuoteSheetState extends State<_QuoteForm> {
  final _form = GlobalKey<FormState>();

  /// Off until a Send is refused, then each field re-checks as it is edited (MQA-13 AA):
  /// errors shown by a refused Send stayed under fields the notary had already filled.
  AutovalidateMode _autovalidate = AutovalidateMode.disabled;
  final _notes = TextEditingController();

  /// Who the client contacts after paying (FLOW-6), optional, sent only with a fee.
  final _secretaryName = TextEditingController();
  final _secretaryPhone = TextEditingController();
  late final TextEditingController _fee;
  late final List<_QuoteLine> _lines;
  late int _duration;

  /// When the consultation is, as the lawyer quotes it (PAL-72 step 2, decided
  /// 2026-10-07: one time, sent as the single `quoteProposedSlots` entry, which the
  /// server also stores as `quoteScheduledAt`). Seeded from the client's own proposal.
  late DateTime _consultationAt;
  List<Map<String, dynamic>> _catalog = [];
  bool _loadingTypes = false;
  String? _typesError;
  List<Map<String, dynamic>>? _companies;
  bool _companiesFailed = false;
  bool _recording = false, _sending = false;

  /// The lawyer's Professional Acknowledgment for this quote (Sean, 10/13). Asked per
  /// quote, as the web does: it starts unticked each time the sheet opens.
  bool _acknowledged = false;

  /// Whether this quote can ask for a recording at all (Sean, 6891c31f5). Not in person,
  /// and **never on a consultation**: the server refuses to record one ("Server recording
  /// is not used for consultation sessions"), so the switch was a promise nothing kept,
  /// beside an acknowledgment in which the lawyer undertakes not to record.
  bool get _offersRecording =>
      widget.record.text('sessionMode') != 'in_person' &&
      !widget.record.isConsultation;

  /// The time the client suggested for a consultation, when they suggested one.
  DateTime? get _clientProposedAt {
    final proposed = widget.record.data['proposedSlots'];
    return proposed is List && proposed.isNotEmpty
        ? DateTime.tryParse('${proposed.first}')?.toLocal()
        : null;
  }

  /// How the lawyer handled the client's suggested consultation time (SHIP-14): the
  /// picker opens on that time, so leaving it is accepting it, and moving it is
  /// proposing another. The server only records this, but it refuses
  /// `propose_another_time` without the new time (`refineSendDocumentReviewQuote`).
  String get _clientTimeDecision {
    final proposedAt = _clientProposedAt;
    if (proposedAt == null) return 'no_client_time';
    return _consultationAt.isAtSameMomentAs(proposedAt)
        ? 'accept_client_time'
        : 'propose_another_time';
  }

  /// Whether the quote asks the ENP to confirm what each document is (SHIP-14). Only a
  /// review quote does: the booking quote's lines carry the same two optional fields, but
  /// nothing on the booking path reads them.
  bool get _asksConfirmations => !widget.bookingQuote;

  /// A consultation has no signing status to confirm (its documents are reference, not
  /// signed), so only the document type is asked there.
  bool get _asksSigningConfirmation =>
      _asksConfirmations && !widget.record.isConsultation;

  bool get _documentTypesConfirmed =>
      !_asksConfirmations || _lines.every((l) => l.typeConfirmed);

  bool get _signingStatusesConfirmed =>
      !_asksSigningConfirmation || _lines.every((l) => l.signingConfirmed);

  /// Where an in-person quote says the lawyer and client meet (SHIP-15, PAL-169). The
  /// server refuses a notarisation review quote on an in-person session without it
  /// ("Add the meeting address for this in-person session"); a consultation never asks,
  /// and neither does a booking quote, which is a different endpoint that does not read
  /// the field (`document-review-requests.service.ts` on staging).
  final _meetingAddress = TextEditingController();

  /// Why a ₱0 consultation is free (SHIP-16). A consultation has one fee, so one reason.
  final _consultationRemarks = TextEditingController();

  bool get _asksMeetingAddress =>
      !widget.bookingQuote &&
      !widget.record.isConsultation &&
      widget.record.text('sessionMode') == 'in_person';

  /// `MEETING_ADDRESS_MIN_LENGTH` and `MEETING_ADDRESS_MAX_LENGTH` in the contracts'
  /// `enp-saved-addresses.schema.ts`; the server trims before it counts.
  static const _meetingAddressMin = 5, _meetingAddressMax = 500;

  bool get _meetingAddressReady =>
      !_asksMeetingAddress ||
      _meetingAddress.text.trim().length >= _meetingAddressMin;

  /// A consultation is quoted at ₱0 (SHIP-16). The server accepts that now, on condition
  /// the lawyer says why: a consultation-only quote needs `quoteFeeRemarks`, and a
  /// consultation with documents needs `feeRemarks` on its ₱0 lines. A blank field is not
  /// ₱0, it is not yet a fee.
  bool get _consultationFeeIsZero =>
      widget.record.isConsultation && int.tryParse(_fee.text.trim()) == 0;

  /// Whether [line] owes a rate or reason of the lawyer's own: every notarisation line,
  /// charged or ₱0. A consultation's lines are handled by [_lineRemarks].
  bool _lineOwesRemarks(_QuoteLine line) => !widget.record.isConsultation;

  /// The remarks to send for [line], or null when none is owed (SHIP-16).
  String? _lineRemarks(_QuoteLine line) {
    if (widget.record.isConsultation) {
      if (_consultationFeeIsZero) return _consultationRemarks.text.trim();
      return identical(line, _lines.first) ? null : consultationIncludedRemark;
    }
    return _lineOwesRemarks(line) ? line.remarks.text.trim() : null;
  }

  bool get _remarksReady => widget.record.isConsultation
      ? !_consultationFeeIsZero || _consultationRemarks.text.trim().isNotEmpty
      : _lines.every((l) => isFeeRemarkComplete(l.remarks.text));

  bool get _actsReady =>
      widget.record.isConsultation ||
      _lines.every((l) => notarialActKeys.contains(l.act));

  String get _clientEmail => widget.record.text('clientEmail');

  String? get _signerError {
    for (final line in _lines) {
      final error = line.signers?.error(
        context.l10n,
        clientEmail: _clientEmail,
      );
      if (error != null) return error;
    }
    return null;
  }

  bool get _allowsCash =>
      !widget.record.isConsultation &&
      const ['remote', 'in_person'].contains(widget.record.text('sessionMode'));

  bool get _allowsBilling =>
      !widget.record.isConsultation && widget.loadBillingCompanies != null;

  /// Why a billing-arrangement quote cannot go yet, or null.
  String? get _billingBlocker {
    if (!_offersPaymentChannel || _payment.channel != 'billing_arrangement') {
      return null;
    }
    final company = _companies
        ?.where((c) => '${c['id']}' == _payment.billingCompanyId)
        .firstOrNull;
    if (company == null) return context.l10n.enpQuoteBillingNone;
    return _total > retainerRemaining(company)
        ? context.l10n.enpQuoteBillingExceeds
        : null;
  }

  Future<void> _loadCompanies() async {
    try {
      final companies = await widget.loadBillingCompanies!();
      if (!mounted) return;
      setState(() {
        _companies = companies;
        if (companies.isNotEmpty) {
          _payment.billingCompanyId ??= '${companies.first['id']}';
        }
      });
    } catch (_) {
      if (mounted) setState(() => _companiesFailed = true);
    }
  }

  /// Signers are edited on a notarisation review quote only; a hybrid session's come
  /// from its own signing setup (web's `quoteSignersEditableFor`).
  bool get _offersSigners =>
      !widget.bookingQuote &&
      !widget.record.isConsultation &&
      widget.record.text('sessionMode') != 'hybrid';

  /// Re-derives a document's session seats after its signers changed.
  void _reseat(_QuoteLine line) {
    final roles = line.signers!.sessionRoles(line.signing);
    final at = line.schedules.first;
    line.roles = roles;
    line.schedules
      ..clear()
      ..addAll(List.filled(roles.length, at));
  }

  /// The fewest signers a hybrid notarisation quote may seat (SHIP-17, PAL-171):
  /// `HYBRID_MIN_SESSION_SIGNERS` in the contracts, enforced by `hybridQuoteSignerError`
  /// for any non-consultation quote on a hybrid session.
  static const _hybridMinSigners = 3;

  bool get _isHybrid =>
      !widget.bookingQuote &&
      !widget.record.isConsultation &&
      widget.record.text('sessionMode') == 'hybrid';

  /// How many seats the server will count for this quote.
  ///
  /// When the client's saved hybrid participants exist and any line is signed live, the
  /// server replaces the line's seats with the notary, the client and one per participant
  /// (`alignToHybridParticipants` in `sendQuote`); otherwise it takes the longest line.
  int get _hybridSeats {
    final participants = widget.record.objects('hybridParticipants').length;
    if (participants > 0 && _lines.any((l) => l.signing != 'pre_signed')) {
      return participants + 2;
    }
    return _lines.fold<int>(0, (most, l) => math.max(most, l.roles.length));
  }

  bool get _hybridSeatsReady => !_isHybrid || _hybridSeats >= _hybridMinSigners;

  /// Why Send is off, in the server's own words, or null when nothing is missing. The
  /// first thing still open wins, in the order the form is read.
  String? get _sendBlocker {
    if (!_documentTypesConfirmed) return context.l10n.enpQuoteConfirmTypeFirst;
    if (!_signingStatusesConfirmed) {
      return context.l10n.enpQuoteConfirmSigningFirst;
    }
    if (!_meetingAddressReady) return context.l10n.enpQuoteMeetingAddressShort;
    if (!_actsReady) return context.l10n.enpQuoteActRequired;
    if (!_remarksReady) return context.l10n.enpQuoteFeeRemarksRequired;
    final signerError = _signerError;
    if (signerError != null) return signerError;
    final billing = _billingBlocker;
    if (billing != null) return billing;
    if (!_hybridSeatsReady) return context.l10n.enpQuoteHybridNeedsThree;
    return null;
  }

  /// A consultation quote is refused by the server without the acknowledgment.
  bool get _needsAcknowledgment =>
      widget.record.isConsultation && !widget.bookingQuote;

  /// How the client pays (direct payment): AltPayNet unless the lawyer picks External.
  final QuotePaymentDraft _payment = QuotePaymentDraft();

  /// Whether this quote asks how the client pays at all. Only a quote with something to
  /// pay does, and a booking the client chose to pay in cash is settled in the room, so
  /// it has no channel to choose (the web's `needsPaymentChannel`).
  bool get _offersPaymentChannel =>
      _total > 0 &&
      !(widget.bookingQuote &&
          widget.record.text('bookingPaymentMethod') == 'cash');

  int get _total => _lines.isEmpty
      ? (int.tryParse(_fee.text) ?? 0)
      : _lines.fold<int>(0, (sum, line) => sum + _lineFee(line));
  String? _error;

  /// Whether [_error] is the send gate's "no e-Snapped account" refusal. That refusal
  /// concerns AltPayNet only, so choosing External answers it (MQA-10 F6).
  bool _errorIsEsnapped = false;

  void _onPaymentChanged() {
    // The billing blocker reads the draft, so the Send button follows it.
    setState(() {
      if (_errorIsEsnapped && _payment.channel != 'altpaynet') {
        _error = null;
        _errorIsEsnapped = false;
      }
    });
  }

  @override
  void initState() {
    super.initState();
    _payment.addListener(_onPaymentChanged);
    _lines = widget.record.objects('files').map(_QuoteLine.new).toList();
    final now = DateTime.now();
    final proposedAt = _clientProposedAt;
    final defaultAt =
        proposedAt ?? DateTime(now.year, now.month, now.day, now.hour + 1);
    for (final line in _lines) {
      final title = line.instrument.text.trim();
      if (title.isNotEmpty) {
        line.selectedType = quoteInstrumentTypes.contains(title)
            ? title
            : quoteOtherInstrument;
      }
      line.catalogId = line.file['enpDocumentTypeId'] as String?;
      if (line.signing == 'pre_signed') {
        line.roles.removeWhere((r) => r == 'principal');
      }
      if (line.roles.isEmpty) {
        line.roles = line.signing == 'pre_signed'
            ? ['enp']
            : ['enp', 'principal'];
      }
      final saved = line.file['sessionSignerSlots'];
      for (var i = 0; i < line.roles.length; i++) {
        final savedAt = saved is List && i < saved.length && saved[i] is Map
            ? DateTime.tryParse('${saved[i]['scheduledAt']}')?.toLocal()
            : null;
        // A saved slot that has already passed would only be refused at Send
        // ("Signer schedules cannot be in the past"), so start on the default instead
        // (MQA-10 F4).
        line.schedules.add(
          savedAt != null && savedAt.isAfter(now) ? savedAt : defaultAt,
        );
      }
    }
    _fee = TextEditingController(
      text: widget.record.data['quoteFeePhp']?.toString() ?? '',
    );
    _consultationAt = defaultAt;
    _duration = widget.record.number('quoteDurationMinutes', 30);
    if (![30, 60, 90, 120, 150, 180].contains(_duration)) _duration = 30;
    _recording = widget.record.flag('enpRecordingRequested');
    if (_offersSigners) {
      for (final line in _lines) {
        final details = line.file['clientSigningDetails'];
        final map = details is Map ? Map<String, dynamic>.from(details) : null;
        if (map?['notarizationMode'] == 'hybrid') continue;
        line.signers = QuoteSigners.seed(
          map,
          clientName: widget.record.clientName,
          clientEmail: _clientEmail,
        );
      }
    }
    if (_allowsBilling) _loadCompanies();
    if (widget.loadDocumentTypes != null && _lines.isNotEmpty) _loadTypes();
    if (widget.loadSavedExternalPayment != null) _loadSavedPayment();
  }

  /// Prefills the direct payment fields from the profile. A failure only leaves them
  /// empty: the lawyer can still type them, and AltPayNet needs nothing from here.
  Future<void> _loadSavedPayment() async {
    try {
      final saved = await widget.loadSavedExternalPayment!();
      if (mounted && saved != null) _payment.seed(saved);
    } catch (_) {
      // Nothing saved is the same as nothing to prefill.
    }
  }

  Future<void> _loadTypes() async {
    setState(() {
      _loadingTypes = true;
      _typesError = null;
    });
    try {
      final types = await widget.loadDocumentTypes!();
      if (!mounted) return;
      setState(() {
        _catalog = types;
        for (final line in _lines) {
          if (!types.any((t) => t['id'] == line.catalogId)) {
            line.catalogId = null;
          }
          if (widget.bookingQuote &&
              types.isNotEmpty &&
              line.catalogId == null) {
            _selectType(line, '${types.first['id']}');
          }
        }
      });
    } catch (error) {
      if (mounted) setState(() => _typesError = enpError(error));
    } finally {
      if (mounted) setState(() => _loadingTypes = false);
    }
  }

  void _selectType(_QuoteLine line, String value) {
    // A confirmation is of the type that was on screen when it was ticked.
    line.typeConfirmed = false;
    if (_catalog.isNotEmpty) {
      line.catalogId = value;
      // A consultation's documents are unpriced reference (CON-6): the type names the
      // document, and the price is the lawyer's fee alone.
      if (widget.record.isConsultation) return;
      final type = _catalog.firstWhere((t) => t['id'] == value);
      // `seedQuotedFeePhp`: the service fee plus the DST the notary typed (FLOW-8).
      line.fee.text =
          '${(type['pricePhp'] as num).toInt() + _edstAmount(line)}';
      line.edstApplied = _edstAmount(line);
    } else {
      line.selectedType = value;
      line.instrument.text = value == quoteOtherInstrument ? '' : value;
    }
  }

  int _lineFee(_QuoteLine line) {
    // **A consultation costs the lawyer's fee, with or without documents** (CON-6,
    // decided 2026-10-07). The server still wants one line per document and charges
    // their sum, so the whole fee rides on the first line and the rest carry ₱0: the
    // client is charged exactly the fee, and `consultationFeePhp` says what it is.
    if (widget.record.isConsultation) {
      return identical(line, _lines.first) ? _consultationFee : 0;
    }
    final fee = int.tryParse(line.fee.text) ?? 0;
    if (fee == 0) return fee;
    // `quotedFeePhpWithEdstFloor`: the fee covers the DST typed, not ₱30 a stamp (FLOW-8).
    return math.max(fee, _edstAmount(line));
  }

  /// The DST the notary typed for this line, or 0 with no stamps or nothing typed.
  int _edstAmount(_QuoteLine line) => (int.tryParse(line.stamps.text) ?? 0) == 0
      ? 0
      : int.tryParse(line.edstAmount.text.trim()) ?? 0;

  /// `adjustQuotedFeePhpForEdstAmount`: a changed amount moves the fee by the difference,
  /// never below the new amount; a ₱0 fee stays ₱0.
  void _edstAmountChanged(_QuoteLine line) {
    final previous = line.edstApplied;
    final next = _edstAmount(line);
    line.edstApplied = next;
    final fee = int.tryParse(line.fee.text) ?? 0;
    if (fee == 0 || next == previous) return;
    line.fee.text = '${math.max(next, fee + (next - previous))}';
  }

  int get _consultationFee => int.tryParse(_fee.text.trim()) ?? 0;

  List<Map<String, String>> _signerSlots(_QuoteLine line) {
    // Like the web, the ENP signs last; other signers can have distinct times.
    final enpTime = line.schedules.length > 1
        ? line.schedules.skip(1).reduce((a, b) => a.isAfter(b) ? a : b)
        : line.schedules.first;
    return [
      for (var i = 0; i < line.roles.length; i++)
        {
          'role': line.roles[i],
          'scheduledAt': (i == 0 ? enpTime : line.schedules[i])
              .toUtc()
              .toIso8601String(),
        },
    ];
  }

  @override
  void dispose() {
    _notes.dispose();
    _secretaryName.dispose();
    _secretaryPhone.dispose();
    _meetingAddress.dispose();
    _consultationRemarks.dispose();
    _fee.dispose();
    _payment.dispose();
    for (final l in _lines) {
      l.dispose();
    }
    super.dispose();
  }

  String? _money(String? v) =>
      int.tryParse(v?.trim() ?? '') == null || int.parse(v!.trim()) < 0
      ? context.l10n.enpQuoteEnterAWholePeso
      : null;
  Future<DateTime?> _pickDate() async {
    final now = DateTime.now();
    // The suggestion is an hour from now, date and time together: after 23:00 the time
    // alone rolled to just past midnight on *today*, a moment already gone, and accepting
    // the defaults was refused as a past time.
    final DateTime soonest = now.add(const Duration(hours: 1));
    final day = await showDatePicker(
      context: context,
      initialDate: DateTime(soonest.year, soonest.month, soonest.day),
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(now.year + 2),
    );
    if (day == null || !mounted) return null;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(soonest),
    );
    if (time == null) return null;
    return DateTime(day.year, day.month, day.day, time.hour, time.minute);
  }

  /// A form field drawn at no more than [AppSizing.maxFixedTextScale].
  ///
  /// The floating label sits in a gap in the field's border, so it cannot wrap: at the
  /// iPhone's largest text it was cut to "Consultation fee (…", and let to wrap it ran
  /// over the value. The sheet around the fields scrolls and keeps growing.
  Widget _capped(Widget field) => MediaQuery.withClampedTextScaling(
    maxScaleFactor: AppSizing.maxFixedTextScale,
    child: field,
  );

  /// Scrolls the topmost of [fields] into view.
  void _revealFirst(Set<FormFieldState<Object?>> fields) {
    double top(FormFieldState<Object?> f) {
      final RenderObject? box = f.context.findRenderObject();
      return box is RenderBox && box.attached
          ? box.localToGlobal(Offset.zero).dy
          : double.infinity;
    }

    final FormFieldState<Object?> first = fields.reduce(
      (a, b) => top(a) <= top(b) ? a : b,
    );
    unawaited(
      Scrollable.ensureVisible(
        first.context,
        alignment: 0.2,
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOut,
      ),
    );
  }

  Future<void> _send() async {
    // The disabled button covers the tap; this covers every other way in.
    if (_needsAcknowledgment && !_acknowledged) return;
    if (widget.record.isConsultation &&
        !widget.bookingQuote &&
        !_consultationAt.isAfter(DateTime.now())) {
      // The server refuses a past time ("Offered times must be in the future"); say it
      // here, in the lawyer's terms, before the round trip.
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(context.l10n.enpQuoteTimeInFuture)),
      );
      return;
    }
    // Resolved before the form's own check, so a quote with both kinds of mistake shows
    // them all at once.
    final asksDetails =
        _offersPaymentChannel &&
        (_payment.external || (_payment.asksDetails && !_payment.detailsBlank));
    final externalPayment = asksDetails ? _payment.resolve(context.l10n) : null;
    final paymentInvalid = asksDetails && externalPayment == null;
    final invalid = _form.currentState!.validateGranularly();
    if (invalid.isNotEmpty) {
      setState(() => _autovalidate = AutovalidateMode.onUserInteraction);
      // The fields in error can be screens above Send (the eDST amount and ATC code sit
      // under each document), so take the notary to the first one (FLOW-8, 11/3).
      _revealFirst(invalid);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(context.l10n.enpQuoteCheckFields)));
      return;
    }
    if (paymentInvalid) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(context.l10n.enpExtPayCheckDetails)),
      );
      return;
    }
    if ((!widget.record.isConsultation && _lines.isEmpty) ||
        _lines.length > (widget.bookingQuote ? 20 : 10)) {
      setState(() => _error = context.l10n.enpQuoteThisRequestCannotBe);
      return;
    }
    if (_loadingTypes || _typesError != null) return;
    // The disabled button covers the tap; this covers every other way in.
    if (_sendBlocker != null) return;
    if (!widget.bookingQuote && !widget.record.isConsultation) {
      for (final line in _lines) {
        final slots = _signerSlots(line);
        if (slots.any(
          (s) => DateTime.parse(
            s['scheduledAt']!,
          ).isBefore(DateTime.now().subtract(const Duration(minutes: 1))),
        )) {
          setState(() => _error = context.l10n.enpQuoteSignerSchedulesCannotBe);
          return;
        }
      }
    }
    final items = _lines
        .map(
          (l) => <String, dynamic>{
            'fileObjectId': l.file['fileObjectId'],
            if (l.catalogId != null) 'enpDocumentTypeId': l.catalogId,
            'notarizationType': l.act,
            'feePhp': _lineFee(l),
            if (_lineRemarks(l) case final String remarks
                when remarks.isNotEmpty)
              'feeRemarks': remarks,
            'edstCount': widget.record.isConsultation
                ? 0
                : int.parse(l.stamps.text.trim()),
            // FLOW-8: required by `dev` with stamps; today's staging drops both.
            if (!widget.record.isConsultation &&
                (int.tryParse(l.stamps.text.trim()) ?? 0) > 0) ...{
              'edstAmountPhp': int.parse(l.edstAmount.text.trim()),
              'edstAtcCode': l.edstAtc.text.trim().toUpperCase(),
            },
            if (!widget.bookingQuote &&
                _catalog.isEmpty &&
                l.instrument.text.trim().isNotEmpty)
              'documentType': l.instrument.text.trim(),
            if (_asksConfirmations) ...{
              'documentTypeConfirmed': l.typeConfirmed,
              // A consultation has no signing status, and the server still wants the
              // flag on every line, so it is sent true without a tick nobody could make.
              'signingStatusConfirmed':
                  widget.record.isConsultation || l.signingConfirmed,
            },
            if (!widget.bookingQuote && !widget.record.isConsultation) ...{
              'signingMode': l.signing,
              'expectedSessionSignerCount': l.roles.length,
              'sessionSignerRoles': l.roles,
              'sessionSignerSlots': _signerSlots(l),
              if (l.signers case final QuoteSigners signers) ...{
                if (signers.mustSend)
                  'signingParties': signers.partiesPayload(),
                if (signers.statusesApply(l.signing))
                  'partySigningStatuses': signers.statusPayload(),
              },
            },
          },
        )
        .toList();
    setState(() {
      _sending = true;
      _error = null;
      _errorIsEsnapped = false;
    });
    try {
      await widget.onSend({
        'lineItems': items,
        'notes': _notes.text.trim(),
        // As web does: the contact means nothing on a ₱0 quote, so it is cleared there.
        'secretaryName': _total > 0 ? _secretaryName.text.trim() : '',
        'secretaryPhone': _total > 0 ? _secretaryPhone.text.trim() : '',
        if (!widget.bookingQuote)
          'quoteProposedSlots': widget.record.isConsultation
              ? <String>[_consultationAt.toUtc().toIso8601String()]
              : <String>[],
        // **The field the server reads first** (`WN-288`). `dev` gave the consultation
        // quote a meeting time of its own — `consultationScheduledAt`, validated as a
        // real future instant — and `resolveConsultationQuoteSchedule` now takes it
        // ahead of `quoteProposedSlots`, which its own comment calls the legacy offered
        // slot. Web's quote dialog sends the new field; this sent only the old one, and
        // two ENP surfaces disagreeing about where the meeting time lives is how one of
        // them quietly stops being read.
        //
        // Both are sent with the same instant: the client's own "times your notary
        // offered" list is read from `quoteProposedSlots`, so dropping it here would take
        // the time off the screen the client accepts the quote on.
        if (!widget.bookingQuote && widget.record.isConsultation) ...{
          'consultationScheduledAt': _consultationAt.toUtc().toIso8601String(),
          'clientTimeDecision': _clientTimeDecision,
          if (_clientTimeDecision == 'propose_another_time')
            'reviewerProposedSlot': _consultationAt.toUtc().toIso8601String(),
        },
        if (_asksMeetingAddress) 'meetingAddress': _meetingAddress.text.trim(),
        'enpRecordingRequested': _offersRecording && _recording,
        // Always sent, on both quote kinds: AltPayNet is the server's default, but saying
        // so keeps a ₱0 or cash quote from inheriting anything. The details ride along
        // only for External, and the server saves them for the next quote.
        // A ₱0 notarisation is waived; a client-chooses quote omits the channel.
        if (_total == 0 && !widget.record.isConsultation)
          'paymentChannel': 'waived'
        else if (!_offersPaymentChannel)
          'paymentChannel': 'altpaynet'
        else if (_payment.channel != QuotePaymentDraft.clientChooses)
          'paymentChannel': _payment.channel,
        if (_offersPaymentChannel && _payment.channel == 'billing_arrangement')
          'billingCompanyId': _payment.billingCompanyId,
        'externalPayment': ?externalPayment,
        // Not on a consultation (PAL-80): one client and one lawyer. One-at-a-time
        // admission is not offered until the phone has the queue screens, as on the web.
        if (!widget.bookingQuote && !widget.record.isConsultation)
          'signerAdmissionMode': 'shared_room',
        if (widget.record.isConsultation && !widget.bookingQuote) ...{
          'durationMinutes': _duration,
          'consultationFeePhp': _consultationFee,
          // Required since 10/13: "Accept the Online Consultation Disclaimer and
          // Professional Acknowledgment before sending this quote."
          'professionalAcknowledgmentAccepted': _acknowledged,
          if (_consultationFeeIsZero)
            'quoteFeeRemarks': _consultationRemarks.text.trim(),
        },
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = enpError(e);
          _errorIsEsnapped = enpErrorReason(e) == 'esnapped_not_connected';
        });
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(_error!)));
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  /// One "I confirm" tick (SHIP-14). The label wraps, so it stays readable at the
  /// largest text size, and the whole row is the tap target.
  /// Sets a line's signing mode and everything that follows from it.
  ///
  /// One place for the notary's own choice and for a jurat forcing Live (FLOW-2): the mode
  /// decides who signs in the session, and a mode the notary did not tick is not confirmed.
  void _setSigning(_QuoteLine l, String mode) {
    l.signing = mode;
    l.signingConfirmed = false;
    l.roles = l.signers != null && l.signers!.mustSend
        ? l.signers!.sessionRoles(mode)
        : mode == 'pre_signed'
        ? ['enp']
        : ['enp', 'principal'];
    final at = l.schedules.first;
    l.schedules
      ..clear()
      ..addAll(List.filled(l.roles.length, at));
  }

  Widget _confirmation({
    required Key key,
    required String label,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) => CheckboxListTile(
    key: key,
    contentPadding: EdgeInsets.zero,
    controlAffinity: ListTileControlAffinity.leading,
    // The form's own body size (MQA-10 F2): the list-tile title style set these two
    // ticks as headings, larger than every field around them.
    title: Text(label, style: Theme.of(context).textTheme.bodyMedium),
    value: value,
    onChanged: _sending ? null : (v) => onChanged(v ?? false),
  );

  Widget _signers(_QuoteLine line) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: AppSpacing.md,
    children: [
      Text(
        line.signing == 'pre_signed'
            ? context.l10n.enpQuoteHowManyPeopleWill
            : context.l10n.enpQuoteHowManyPeopleWill2,
      ),
      DropdownButtonFormField<int>(
        key: ValueKey(
          '${line.file['fileObjectId']}-${line.signing}-${line.roles.length}',
        ),
        initialValue: line.roles.length,
        isExpanded: true,
        isDense: false,
        itemHeight: null,
        decoration: InputDecoration(
          labelText: context.l10n.enpQuoteSignerCountLabel,
        ),
        items: [
          for (
            var count = line.signing == 'pre_signed' ? 1 : 2;
            count <= 10;
            count++
          )
            DropdownMenuItem(
              value: count,
              child: Text(context.l10n.enpQuoteSignerCount(count)),
            ),
        ],
        onChanged: _sending
            ? null
            : (value) => setState(() {
                final count = value!;
                while (line.roles.length < count) {
                  line.roles.add('witness');
                  line.schedules.add(line.schedules.last);
                }
                if (line.roles.length > count) {
                  line.roles.removeRange(count, line.roles.length);
                  line.schedules.removeRange(count, line.schedules.length);
                }
              }),
      ),
      Text(
        context.l10n.enpQuoteSignerRolesTitle,
        style: const TextStyle(fontWeight: FontWeight.bold),
      ),
      Text(context.l10n.enpQuoteSignerRolesHelp),
      for (var i = 0; i < line.roles.length; i++) ...[
        if (i == 0)
          Text(context.l10n.enpQuoteSignerOneEnp)
        else
          DropdownButtonFormField<String>(
            key: ValueKey(
              '${line.file['fileObjectId']}-${line.signing}-role-$i',
            ),
            initialValue: line.roles[i],
            isExpanded: true,
            isDense: false,
            itemHeight: null,
            decoration: InputDecoration(
              labelText: context.l10n.enpQuoteSignerN(i + 1),
            ),
            items: [
              if (line.signing != 'pre_signed')
                DropdownMenuItem(
                  value: 'principal',
                  child: Text(context.l10n.enpQuoteRolePrincipal),
                ),
              DropdownMenuItem(
                value: 'witness',
                child: Text(context.l10n.enpQuoteRoleWitness),
              ),
            ],
            validator: (_) =>
                i == 1 &&
                    line.signing == 'live' &&
                    !line.roles.contains('principal')
                ? context.l10n.enpQuoteAtLeastOneClient
                : null,
            onChanged: _sending
                ? null
                : (role) => setState(() => line.roles[i] = role!),
          ),
        if (i > 0 || line.roles.length == 1)
          OutlinedButton.icon(
            key: ValueKey('${line.file['fileObjectId']}-schedule-$i'),
            icon: const Icon(Icons.schedule),
            label: Text(
              context.l10n.enpQuoteScheduleAt(
                DateFormat('MMM d, yyyy · h:mm a').format(line.schedules[i]),
              ),
            ),
            onPressed: _sending
                ? null
                : () async {
                    final date = await _pickDate();
                    if (mounted && date != null) {
                      setState(() {
                        line.schedules[i] = date;
                        // A new time answers the past-time refusal (MQA-10 F4).
                        if (_error ==
                            context.l10n.enpQuoteSignerSchedulesCannotBe) {
                          _error = null;
                        }
                      });
                    }
                  },
          ),
      ],
    ],
  );

  Widget _stampPicker(_QuoteLine line) {
    final count = int.tryParse(line.stamps.text) ?? 0;
    void change(int next) => setState(() {
      line.stamps.text = '$next';
      // No stamps, no DST; stamps again, the typed amount counts again (FLOW-8).
      _edstAmountChanged(line);
    });
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(context.l10n.enpQuoteEdstStamps),
        Text(
          _lineFee(line) == 0
              ? context.l10n.enpQuoteAttachedStampsStayOn
              : context.l10n.enpQuoteIncludesDst(_edstAmount(line)),
        ),
        Row(
          children: [
            IconButton(
              tooltip: context.l10n.enpQuoteRemoveStamp,
              onPressed: _sending || count <= minEdstStampsFor(line.act)
                  ? null
                  : () => change(count - 1),
              icon: const Icon(Icons.remove),
            ),
            Text('$count'),
            IconButton(
              tooltip: context.l10n.enpQuoteAddStamp,
              onPressed: _sending || count >= 10
                  ? null
                  : () => change(count + 1),
              icon: const Icon(Icons.add),
            ),
          ],
        ),
        // FLOW-8: with stamps attached, what was paid and the ATC code, both required.
        if (count > 0) ...[
          TextFormField(
            key: ValueKey('enp-quote-edst-amount-${line.file['fileObjectId']}'),
            controller: line.edstAmount,
            enabled: !_sending,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            decoration: InputDecoration(
              labelText: context.l10n.enpQuoteEdstAmountLabel,
            ),
            onChanged: (_) => setState(() => _edstAmountChanged(line)),
            validator: (v) => (int.tryParse(v?.trim() ?? '') ?? 0) > 0
                ? null
                : context.l10n.enpQuoteEdstAmountNeeded,
          ),
          // Apart, so two boxes do not read as one (MQA-13, 11/3: flush at 375x667).
          const SizedBox(height: AppSpacing.sm),
          TextFormField(
            key: ValueKey('enp-quote-edst-atc-${line.file['fileObjectId']}'),
            controller: line.edstAtc,
            enabled: !_sending,
            textCapitalization: TextCapitalization.characters,
            inputFormatters: [
              FilteringTextInputFormatter.allow(RegExp('[A-Za-z0-9]')),
              LengthLimitingTextInputFormatter(16),
            ],
            decoration: InputDecoration(
              labelText: context.l10n.enpQuoteEdstAtcLabel,
            ),
            validator: (v) => (v?.trim() ?? '').isEmpty
                ? context.l10n.enpQuoteEdstAtcNeeded
                : null,
          ),
        ],
      ],
    );
  }

  /// FORM RULE §1.2: plain white section — no grey card around fields. Sections are
  /// separated by 24 dp + a `#DCDCDC` hairline.
  Widget _section(List<Widget> children, {bool showHairline = true}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          ...children,
          if (showHairline) ...<Widget>[
            const SizedBox(height: AppSpacing.lg),
            const Divider(height: 1, thickness: 1, color: AppSurfaces.hairline),
          ],
        ],
      ),
    );
  }

  /// One document's fields as a plain section (no Card), FORM RULE.
  Widget _documentSection(Widget child) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          child,
          const SizedBox(height: AppSpacing.lg),
          const Divider(height: 1, thickness: 1, color: AppSurfaces.hairline),
        ],
      ),
    );
  }

  bool get _largeText => MediaQuery.textScalerOf(context).scale(1) >= 1.3;

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_sending,
    child: Scaffold(
      backgroundColor: AppPalette.white,
      appBar: AppBar(
        backgroundColor: AppPalette.white,
        title: Text(context.l10n.enpQuoteTitle),
        automaticallyImplyLeading: !_sending,
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 640),
            child: Form(
              key: _form,
              autovalidateMode: _autovalidate,
              child: Column(
                children: <Widget>[
                  Expanded(
                    child: SingleChildScrollView(
                      keyboardDismissBehavior:
                          ScrollViewKeyboardDismissBehavior.onDrag,
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: <Widget>[
                    if (widget.record.date('offersOpenUntil')
                        case final DateTime until
                        when until.isAfter(DateTime.now()))
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.md),
                        child: Material(
                          key: const Key('enp-quote-window-banner'),
                          color: Theme.of(context).colorScheme.primaryContainer,
                          borderRadius: AppRadius.fieldAll,
                          child: Padding(
                            padding: const EdgeInsets.all(AppSpacing.sm),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Icon(
                                  Icons.schedule,
                                  size: AppSizing.iconSm,
                                  color: Theme.of(context).colorScheme.primary,
                                ),
                                const SizedBox(width: AppSpacing.xs),
                                Expanded(
                                  child: Text(
                                    context.l10n.enpQuoteWindowBanner(
                                      DateFormat.jm().format(until),
                                    ),
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodySmall
                                        ?.copyWith(color: AppPalette.navy),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    _section([
                      // Word-safe: at the largest text a long word in the client's title
                      // split mid-word ("cons / ultation"); it now shrinks to fit instead.
                      QWordSafeText(
                        widget.record.title,
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      Text(
                        context.l10n.enpQuoteForClient(
                          widget.record.clientName,
                          widget.record.modeLabel,
                        ),
                      ),
                    ]),
                    if (widget.record.isConsultation) ...[
                      _capped(
                        DropdownButtonFormField<int>(
                          initialValue: _duration,
                          isExpanded: true,
                          isDense: false,
                          itemHeight: null,
                          decoration: InputDecoration(
                            labelText: context.l10n.enpQuoteDurationLabel,
                          ),
                          items: [30, 60, 90, 120, 150, 180]
                              .map(
                                (n) => DropdownMenuItem(
                                  value: n,
                                  child: QWordSafeText(
                                    context.l10n.enpQuoteDurationMinutes(n),
                                  ),
                                ),
                              )
                              .toList(),
                          onChanged: _sending
                              ? null
                              : (n) => setState(() => _duration = n!),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      if (!widget.bookingQuote) ...[
                        OutlinedButton.icon(
                          key: const Key('enp-quote-consultation-time'),
                          icon: const Icon(Icons.schedule),
                          label: Text(
                            context.l10n.enpQuoteTimeAt(
                              DateFormat(
                                'MMM d, yyyy · h:mm a',
                              ).format(_consultationAt),
                            ),
                          ),
                          onPressed: _sending
                              ? null
                              : () async {
                                  final date = await _pickDate();
                                  if (mounted && date != null) {
                                    setState(() => _consultationAt = date);
                                  }
                                },
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],
                      // Consultation fee moved into the single Fees section below.
                    ],
                    if (_loadingTypes) const LinearProgressIndicator(),
                    if (_typesError != null) ...[
                      Text(context.l10n.enpQuoteTypesLoadFailed(_typesError!)),
                      OutlinedButton(
                        onPressed: _loadTypes,
                        child: Text(context.l10n.enpQuoteRetryTypes),
                      ),
                    ],
                    for (final l in _lines)
                      _documentSection(
                        Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            spacing: AppSpacing.md,
                            children: [
                              Text(
                                l.file['displayName'] as String? ??
                                    context.l10n.enpQuoteDocument,
                                style: Theme.of(context).textTheme.titleMedium
                                    ?.copyWith(fontWeight: FontWeight.w700),
                              ),
                              // FLOW-5: the client's purpose, as web's quote dialog shows it.
                              if ((l.file['purposeOfNotarization'] as String?)
                                      ?.trim()
                                  case final String purpose
                                  when purpose.isNotEmpty)
                                Text(
                                  context.l10n.enpQuotePurpose(purpose),
                                  key: ValueKey(
                                    'enp-quote-purpose-${l.file['fileObjectId']}',
                                  ),
                                ),
                              if (!widget.bookingQuote || _catalog.isNotEmpty)
                                EnpQuoteDocumentType(
                                  value: _catalog.isNotEmpty
                                      ? l.catalogId
                                      : l.selectedType,
                                  enabled:
                                      !_sending &&
                                      !_loadingTypes &&
                                      _typesError == null,
                                  options: _catalog.isNotEmpty
                                      ? {
                                          for (final type in _catalog)
                                            '${type['id']}':
                                                widget.record.isConsultation
                                                ? '${type['name']}'
                                                : '${type['name']} · ₱${type['pricePhp']}',
                                        }
                                      : {
                                          for (final title
                                              in quoteInstrumentTypes)
                                            title: title,
                                          quoteOtherInstrument:
                                              context.l10n.enpQuoteOther,
                                        },
                                  onChanged: (value) =>
                                      setState(() => _selectType(l, value)),
                                ),
                              if (!widget.bookingQuote &&
                                  _catalog.isEmpty &&
                                  l.selectedType == quoteOtherInstrument)
                                TextFormField(
                                  controller: l.instrument,
                                  enabled: !_sending,
                                  decoration: InputDecoration(
                                    labelText:
                                        context.l10n.enpQuoteDescribeLabel,
                                  ),
                                  maxLength: 255,
                                  validator: (v) =>
                                      v == null || v.trim().isEmpty
                                      ? context
                                            .l10n
                                            .enpQuoteDescribeYourDocument
                                      : null,
                                ),
                              if (_asksConfirmations)
                                _confirmation(
                                  key: ValueKey(
                                    'enp-quote-confirm-type-${l.file['fileObjectId']}',
                                  ),
                                  label: context.l10n.enpQuoteConfirmTypeLabel,
                                  value: l.typeConfirmed,
                                  onChanged: (v) =>
                                      setState(() => l.typeConfirmed = v),
                                ),
                              if (!widget.record.isConsultation)
                                DropdownButtonFormField<String>(
                                  // A certified true copy is not quoted here, so the
                                  // notary chooses rather than the phone guessing.
                                  initialValue: notarialActKeys.contains(l.act)
                                      ? l.act
                                      : null,
                                  validator: (_) =>
                                      notarialActKeys.contains(l.act)
                                      ? null
                                      : context.l10n.enpQuoteActRequired,
                                  isExpanded: true,
                                  isDense: false,
                                  itemHeight: null,
                                  decoration: InputDecoration(
                                    labelText:
                                        context.l10n.enpQuoteNotarialActLabel,
                                  ),
                                  items: notarialActKeys
                                      .map(
                                        (key) => DropdownMenuItem(
                                          value: key,
                                          child: Padding(
                                            padding: const EdgeInsets.symmetric(
                                              vertical: AppSpacing.xs,
                                            ),
                                            child: Text(
                                              notarialActLabel(
                                                context.l10n,
                                                key,
                                              ),
                                            ),
                                          ),
                                        ),
                                      )
                                      .toList(),
                                  onChanged: _sending
                                      ? null
                                      : (v) => setState(() {
                                          l.act = v!;
                                          // As web does: an act that needs a stamp
                                          // raises the count to it (FLOW-8).
                                          final least = minEdstStampsFor(v);
                                          if ((int.tryParse(l.stamps.text) ??
                                                  0) <
                                              least) {
                                            l.stamps.text = '$least';
                                            _edstAmountChanged(l);
                                          }
                                          // As web does: a jurat is live, and a mode the
                                          // notary did not choose is not confirmed.
                                          if (v == 'jurat' &&
                                              l.signing != 'live') {
                                            _setSigning(l, 'live');
                                          }
                                        }),
                                ),
                              // Fee fields moved into the single Fees section below (§2.13).
                              if (!widget.bookingQuote &&
                                  !widget.record.isConsultation) ...[
                                DropdownButtonFormField<String>(
                                  // Keyed on the mode, so a change made by the act (a jurat
                                  // forces Live) is drawn: `initialValue` is read once.
                                  key: ValueKey(
                                    'enp-quote-signing-${l.file['fileObjectId']}-${l.signing}',
                                  ),
                                  initialValue: l.signing,
                                  isExpanded: true,
                                  isDense: false,
                                  itemHeight: null,
                                  decoration: InputDecoration(
                                    labelText:
                                        context.l10n.enpQuoteSigningModeLabel,
                                  ),
                                  items: [
                                    DropdownMenuItem(
                                      value: 'live',
                                      child: Text(
                                        context.l10n.enpQuoteModeLive,
                                      ),
                                    ),
                                    // FLOW-2: a jurat is signed in the session; the server refuses
                                    // it pre-signed (`appointments.schema.ts`, 10/24).
                                    DropdownMenuItem(
                                      value: 'pre_signed',
                                      enabled: l.act != 'jurat',
                                      child: Text(
                                        context.l10n.enpQuoteModePreSigned,
                                        // Drawn as disabled too: the menu's item does
                                        // not grey its own label.
                                        style: l.act == 'jurat'
                                            ? TextStyle(
                                                color: Theme.of(
                                                  context,
                                                ).disabledColor,
                                              )
                                            : null,
                                      ),
                                    ),
                                  ],
                                  onChanged: _sending
                                      ? null
                                      : (v) =>
                                            setState(() => _setSigning(l, v!)),
                                ),
                                if (l.act == 'jurat')
                                  Padding(
                                    padding: const EdgeInsets.only(
                                      top: AppSpacing.xs,
                                    ),
                                    child: Text(
                                      context.l10n.enpQuoteJuratLiveOnly,
                                      key: ValueKey(
                                        'enp-quote-jurat-live-only-${l.file['fileObjectId']}',
                                      ),
                                      style: Theme.of(
                                        context,
                                      ).textTheme.bodySmall,
                                    ),
                                  ),
                                _confirmation(
                                  key: ValueKey(
                                    'enp-quote-confirm-signing-${l.file['fileObjectId']}',
                                  ),
                                  label:
                                      context.l10n.enpQuoteConfirmSigningLabel,
                                  value: l.signingConfirmed,
                                  onChanged: (v) =>
                                      setState(() => l.signingConfirmed = v),
                                ),
                                if (l.signers case final QuoteSigners signers)
                                  EnpQuoteSignersEditor(
                                    idPrefix:
                                        'enp-quote-${l.file['fileObjectId']}',
                                    signers: signers,
                                    signingMode: l.signing,
                                    enabled: !_sending,
                                    onChanged: ({bool seatsChanged = false}) =>
                                        setState(() {
                                          if (seatsChanged) _reseat(l);
                                          l.signingConfirmed = false;
                                        }),
                                  ),
                                _signers(l),
                              ],
                            ],
                          ),
                      ),
                    if (_asksMeetingAddress) ...[
                      _capped(
                        TextFormField(
                          key: const Key('enp-quote-meeting-address'),
                          controller: _meetingAddress,
                          onChanged: (_) => setState(() {}),
                          enabled: !_sending,
                          maxLength: _meetingAddressMax,
                          minLines: 2,
                          maxLines: 4,
                          keyboardType: TextInputType.streetAddress,
                          textCapitalization: TextCapitalization.words,
                          decoration: InputDecoration(
                            labelText: context.l10n.enpQuoteMeetingAddressLabel,
                            helperText: context.l10n.enpQuoteMeetingAddressHelp,
                            helperMaxLines: 3,
                          ),
                          validator: (v) =>
                              (v?.trim().length ?? 0) < _meetingAddressMin
                              ? context.l10n.enpQuoteMeetingAddressShort
                              : null,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],
                    // ONE Fees section (§2.13 / mockup 05): all fee + remarks fields.
                    _section([
                      Text(
                        context.l10n.enpQuoteFeesSection,
                        style: Theme.of(context).textTheme.titleMedium
                            ?.copyWith(
                              color: AppPalette.navy,
                              fontWeight: FontWeight.w700,
                            ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      if (widget.record.isConsultation) ...[
                        _capped(
                          TextFormField(
                            controller: _fee,
                            onChanged: (_) => setState(() {}),
                            enabled: !_sending,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              labelText: context.l10n.enpQuoteConsultFeeLabel,
                            ),
                            validator: _money,
                          ),
                        ),
                        if (_consultationFeeIsZero) ...[
                          const SizedBox(height: AppSpacing.md),
                          EnpQuoteFeeRemarks(
                            key: const Key('enp-quote-consultation-remarks'),
                            controller: _consultationRemarks,
                            enabled: !_sending,
                            onChanged: () => setState(() {}),
                          ),
                        ],
                      ] else
                        for (final _QuoteLine l in _lines) ...[
                          if (_lines.length > 1)
                            Padding(
                              padding: const EdgeInsets.only(
                                top: AppSpacing.sm,
                                bottom: AppSpacing.xs,
                              ),
                              child: Text(
                                l.file['displayName'] as String? ??
                                    context.l10n.enpQuoteDocument,
                                style: Theme.of(context).textTheme.titleSmall
                                    ?.copyWith(fontWeight: FontWeight.w600),
                              ),
                            ),
                          _capped(
                            TextFormField(
                              controller: l.fee,
                              onChanged: (_) => setState(() {}),
                              enabled: !_sending,
                              keyboardType: TextInputType.number,
                              decoration: InputDecoration(
                                labelText:
                                    context.l10n.enpQuoteNotarialFeeLabel,
                                prefixText: '₱ ',
                              ),
                              validator: _money,
                            ),
                          ),
                          if (_lineOwesRemarks(l)) ...[
                            const SizedBox(height: AppSpacing.sm),
                            EnpQuoteFeeRemarks(
                              key: ValueKey(
                                'enp-quote-fee-remarks-${l.file['fileObjectId']}',
                              ),
                              controller: l.remarks,
                              enabled: !_sending,
                              onChanged: () => setState(() {}),
                            ),
                          ],
                          // Stamp / eDST fee fields live in Fees with the notarial fee.
                          const SizedBox(height: AppSpacing.sm),
                          _stampPicker(l),
                        ],
                    ]),
                    _section([
                      if (_offersRecording)
                        SwitchListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(context.l10n.enpQuoteRecordTitle),
                          subtitle: Text(context.l10n.enpQuoteRecordSubtitle),
                          value: _recording,
                          onChanged: _sending
                              ? null
                              : (v) => setState(() => _recording = v),
                        ),
                      const SizedBox(height: AppSpacing.md),
                      _capped(
                        TextFormField(
                          controller: _notes,
                          enabled: !_sending,
                          maxLength: 2000,
                          maxLines: 3,
                          decoration: InputDecoration(
                            labelText: context.l10n.enpQuoteNotesLabel,
                          ),
                        ),
                      ),
                      // FLOW-6: shown to the client as who to contact after paying.
                      if (_total > 0) ...[
                        _capped(
                          TextFormField(
                            key: const Key('enp-quote-secretary-name'),
                            controller: _secretaryName,
                            enabled: !_sending,
                            maxLength: 120,
                            textCapitalization: TextCapitalization.words,
                            decoration: InputDecoration(
                              labelText: context.l10n.enpQuoteSecretaryName,
                            ),
                          ),
                        ),
                        _capped(
                          TextFormField(
                            key: const Key('enp-quote-secretary-phone'),
                            controller: _secretaryPhone,
                            enabled: !_sending,
                            maxLength: 40,
                            keyboardType: TextInputType.phone,
                            decoration: InputDecoration(
                              labelText: context.l10n.enpQuoteSecretaryPhone,
                            ),
                          ),
                        ),
                      ],
                    ]),
                    _section([
                      Text(
                        context.l10n.enpQuoteSignersPaymentSection,
                        style: Theme.of(context).textTheme.titleMedium
                            ?.copyWith(
                              color: AppPalette.navy,
                              fontWeight: FontWeight.w700,
                            ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      if (!widget.record.isConsultation &&
                          _lines.isNotEmpty) ...[
                        Builder(
                          builder: (BuildContext ctx) {
                            final QuoteSigners? signers = _lines.first.signers;
                            final int count = signers?.rows.length ?? 0;
                            final String name = count > 0
                                ? signers!.rows.first.name.text.trim()
                                : widget.record.clientName;
                            return Padding(
                              padding: const EdgeInsets.only(
                                bottom: AppSpacing.md,
                              ),
                              child: Row(
                                children: <Widget>[
                                  Expanded(
                                    child: Text(
                                      name.isEmpty
                                          ? widget.record.clientName
                                          : name,
                                      style: Theme.of(ctx).textTheme.titleSmall
                                          ?.copyWith(
                                            fontWeight: FontWeight.w600,
                                          ),
                                    ),
                                  ),
                                  Text(
                                    ctx.l10n.enpQuoteSignerCount(
                                      count > 0 ? count : 1,
                                    ),
                                    style: Theme.of(ctx).textTheme.bodySmall
                                        ?.copyWith(
                                          color:
                                              AppSemanticColors.textSecondary,
                                        ),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                      ],
                      if (_offersPaymentChannel) ...[
                        EnpQuotePaymentChannel(
                          draft: _payment,
                          enabled: !_sending,
                          allowCash: _allowsCash,
                          allowBilling: _allowsBilling,
                          companies: _companies,
                          companiesFailed: _companiesFailed,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],
                      if (_total == 0 &&
                          !widget.record.isConsultation &&
                          _lines.isNotEmpty)
                        Text(context.l10n.enpQuoteWaivedNote),
                      // Grey summary is the only grey surface on the quote form (§2.13).
                      QSoftCard(
                        key: const Key('enp-quote-summary'),
                        child: Column(
                          children: <Widget>[
                            Row(
                              children: <Widget>[
                                Expanded(
                                  child: Text(
                                    context.l10n.enpQuoteTotalToClient,
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodyMedium
                                        ?.copyWith(
                                          color:
                                              AppSemanticColors.textSecondary,
                                        ),
                                  ),
                                ),
                                Text(
                                  NumberFormat.currency(
                                    symbol: '₱',
                                    decimalDigits: 2,
                                  ).format(_total),
                                  style: Theme.of(context)
                                      .textTheme
                                      .titleMedium
                                      ?.copyWith(
                                        color: AppPalette.navy,
                                        fontWeight: FontWeight.w700,
                                        fontFeatures: const <FontFeature>[
                                          FontFeature.tabularFigures(),
                                        ],
                                      ),
                                ),
                              ],
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Row(
                              children: <Widget>[
                                Expanded(
                                  child: Text(
                                    context.l10n.enpQuoteQreditsUsed,
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodyMedium
                                        ?.copyWith(
                                          color:
                                              AppSemanticColors.textSecondary,
                                        ),
                                  ),
                                ),
                                Text(
                                  // Kept reachable; value comes from the send payload /
                                  // estimate when the server returns one.
                                  '${widget.record.number('estimatedQredits')}',
                                  style: Theme.of(context)
                                      .textTheme
                                      .titleMedium
                                      ?.copyWith(
                                        color: AppPalette.navy,
                                        fontWeight: FontWeight.w700,
                                        fontFeatures: const <FontFeature>[
                                          FontFeature.tabularFigures(),
                                        ],
                                      ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ]),
                    if (_error != null)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          vertical: AppSpacing.md,
                        ),
                        child: Text(
                          _error!,
                          style: const TextStyle(color: AppSurfaces.formError),
                        ),
                      ),
                    // Under the total and above Send, as on the web: the last thing read
                    // before the lawyer commits to conducting this consultation.
                    if (_needsAcknowledgment) ...<Widget>[
                      ConsultationAcknowledgment.lawyer(
                        context.l10n,
                        key: const Key('enp-quote-acknowledgment'),
                        accepted: _acknowledged,
                        onChanged: _sending
                            ? null
                            : (bool v) => setState(() => _acknowledged = v),
                      ),
                      if (!_acknowledged)
                        Padding(
                          padding: const EdgeInsets.only(top: AppSpacing.xs),
                          child: Text(
                            context.l10n.consultLawyerAckRequired,
                            style: Theme.of(context).textTheme.bodySmall
                                ?.copyWith(color: AppSurfaces.formError),
                          ),
                        ),
                      const SizedBox(height: AppSpacing.md),
                    ],
                    if (_sendBlocker != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                        child: Text(
                          _sendBlocker!,
                          key: const Key('enp-quote-confirm-hint'),
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ),
                    const SizedBox(height: AppSpacing.md),
                        ],
                      ),
                    ),
                  ),
                  QStickyFooter(
                    axis: _largeText ? Axis.vertical : Axis.horizontal,
                    children: <Widget>[
                      OutlinedButton(
                        key: const Key('enp-quote-cancel'),
                        onPressed: _sending
                            ? null
                            : () => Navigator.of(context).maybePop(),
                        child: Text(context.l10n.commonCancel),
                      ),
                      FilledButton(
                        key: const Key('enp-quote-send'),
                        onPressed:
                            _sending ||
                                _loadingTypes ||
                                _typesError != null ||
                                _sendBlocker != null ||
                                (_needsAcknowledgment && !_acknowledged)
                            ? null
                            : _send,
                        child: Text(
                          _sending
                              ? context.l10n.enpQuoteSending
                              : context.l10n.enpQuoteSendQuoteToClient,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
