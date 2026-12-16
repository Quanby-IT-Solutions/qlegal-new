import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/api/provider_call_options.dart';

final enpAppointmentsClientProvider = Provider<EnpAppointmentsClient>(
  (ref) => EnpAppointmentsClient(ref.watch(dioProvider)),
);

enum UploadPeriod { all, today, yesterday, week }

const reviewStatuses = <String, String>{
  'all': 'All',
  'for_approval': 'For approval',
  'open': 'Available',
  'pending': 'Pending',
  'quote_sent': 'Quoted',
  'awaiting_enp_approval': 'CTC for decision',
  'approved': 'Approved',
  'rejected': 'Rejected',
  'declined': 'Declined',
  'cancelled': 'Cancelled',
};
const sessionStatuses = <String, String>{
  'all': 'All',
  'pending': 'Pending',
  'quote_sent': 'Quote sent',
  'confirmed': 'Confirmed',
  'in_session': 'In session',
  'ended': 'Ended',
  'declined': 'Declined',
  'cancelled': 'Cancelled',
};

/// Keeps optional contract fields intact for details and per-document quoting.
class EnpRecord {
  EnpRecord(Map<String, dynamic> data) : data = Map.unmodifiable(data) {
    if (text('id').isEmpty) throw const FormatException('Missing record ID');
  }
  final Map<String, dynamic> data;
  String text(String key, [String fallback = '']) =>
      data[key] is String ? data[key] as String : fallback;
  bool flag(String key) => data[key] == true;
  int number(String key, [int fallback = 0]) =>
      (data[key] as num?)?.toInt() ?? fallback;
  List<Map<String, dynamic>> objects(String key) => mapList(data[key] ?? []);
  String get id => text('id');
  String get title => text('title', 'Untitled request');

  /// Human-readable title for list/detail cards (ENP-004 / R-07). Prefer a file
  /// display name; never show a raw file-object id as the primary title.
  String displayTitle({String documentFallback = 'Document'}) {
    final Object? files = data['files'];
    if (files is List) {
      for (final Object? rawFile in files) {
        if (rawFile is! Map) continue;
        final Map<String, dynamic> f = Map<String, dynamic>.from(rawFile);
        final String name = _stripDocExt(
          '${f['displayName'] ?? f['documentName'] ?? f['documentType'] ?? ''}'
              .trim(),
        );
        if (name.isNotEmpty && !_looksLikeRawFileId(name)) return name;
      }
    }
    final String raw = title.trim();
    if (raw.isNotEmpty && !_looksLikeRawFileId(raw)) return raw;
    final String short = id.length <= 6 ? id : id.substring(id.length - 6);
    return '$documentFallback · $short';
  }

  static String _stripDocExt(String name) => enpStripDocExt(name);

  static bool _looksLikeRawFileId(String value) => enpLooksLikeRawFileId(value);

  String get status => text('status');
  String get clientName => text('clientName');
  bool get isConsultation => text('appointmentPurpose') == 'consultation';

  /// The fields of law the client picked for a consultation (Sean `1d7d150fb`); empty
  /// for anything else or when they picked none.
  List<String> get legalSpecializations => <String>[
    if (data['legalSpecializations'] case final List<dynamic> list)
      for (final Object? v in list)
        if (v is String && v.trim().isNotEmpty) v.trim(),
  ];

  /// A Certified True Copy request. The phone has no CTC flow, so it shows these rows
  /// and sends nothing for them: the web decides, quotes and certifies them.
  bool get isCtc => data['ctc'] is Map || status == 'awaiting_enp_approval';

  /// Waiting for the notary to approve or deny (web `awaitsCtcDecision`).
  bool get awaitsCtcDecision =>
      status == 'awaiting_enp_approval' ||
      const {'received', 'under_review'}.contains(_ctc['stage']);
  Map<Object?, Object?> get _ctc => switch (data['ctc']) {
    final Map<Object?, Object?> ctc => ctc,
    _ => const {},
  };

  /// The web panel's heading: `Certified True Copy · <reference> · <stage>`.
  String get ctcHeading => [
    'Certified True Copy',
    if (_ctc['referenceNo'] case final String no when no.isNotEmpty) no,
    if (_ctcStageLabels[_ctc['stage']] case final String stage) stage,
  ].join(' · ');

  bool get canClaim =>
      !isCtc &&
      status == 'open' &&
      !flag('alreadyApprovedByViewer') &&
      !flag('viewerBusyWithExclusiveUpload');

  /// When the open-pool upload stops accepting claims (server `offersOpenUntil`,
  /// else createdAt + 24 h). Used for the "Open for {time left}" line.
  DateTime? get poolOpenUntil {
    final DateTime? until = date('offersOpenUntil');
    if (until != null) return until;
    final DateTime? created = date('createdAt');
    return created?.add(const Duration(hours: 24));
  }

  /// True while the upload still has time left in the shared pool and that
  /// remaining window is at most 24 h (spec §2.8 / §12).
  bool poolOpenVisible([DateTime? now]) {
    final DateTime? until = poolOpenUntil;
    if (until == null) return false;
    final Duration left = until.difference(now ?? DateTime.now());
    return left > Duration.zero && left <= const Duration(hours: 24);
  }

  /// First name + last initial for the incoming-request card (spec §9.3).
  String get clientShortName {
    final String raw = clientName.trim();
    if (raw.isEmpty) return '';
    final List<String> parts = raw.split(RegExp(r'\s+'));
    if (parts.length == 1) return parts.first;
    final String last = parts.last;
    final String initial = last.isEmpty ? '' : '${last[0].toUpperCase()}.';
    return '${parts.first} $initial'.trim();
  }

  bool ownedBy(String id) => text('enpId') == id;
  DateTime? date(String key) => DateTime.tryParse(text(key))?.toLocal();
  String get modeLabel => switch (text('sessionMode')) {
    'remote' => 'Remote (Online)',
    'in_person' => 'In-Person',
    'hybrid' => 'Hybrid',
    _ => 'In-Person',
  };

  /// An approved review whose notarisation has been sealed. The server keeps the review
  /// at `approved`; the card and the detail both read it as completed (MQA-10, 11/3).
  bool get reviewCompleted =>
      status == 'approved' && flag('notarizationComplete');
  String get statusLabel => awaitsCtcDecision
      ? 'For decision'
      : status == 'open'
      ? (isConsultation ? 'Awaiting lawyer' : 'Awaiting notary')
      : reviewStatuses[status] ?? sessionStatuses[status] ?? _humanised(status);

  /// Scheduled end = [scheduledAt] + [durationMinutes] (web meeting window).
  /// Null when there is no start or no positive duration.
  DateTime? scheduledEndAt() {
    final DateTime? start = date('scheduledAt');
    final int mins = number('durationMinutes');
    if (start == null || mins <= 0) return null;
    return start.add(Duration(minutes: mins));
  }

  /// True once start + duration has passed (ENP-008 / N-02 / N-06).
  bool scheduleWindowEnded([DateTime? now]) {
    final DateTime? end = scheduledEndAt();
    if (end == null) return false;
    return (now ?? DateTime.now()).isAfter(end);
  }

  /// Server `ended`, or the schedule window is past — Join / live UI must hide.
  bool isEffectivelyEnded([DateTime? now]) =>
      status == 'ended' || scheduleWindowEnded(now);

  /// List/detail badge when the window ended but status is still live (R-04 hold:
  /// reuses the existing Ended label; does not remap other statuses).
  String displayStatusLabel([DateTime? now]) {
    if (status != 'ended' && scheduleWindowEnded(now)) {
      return sessionStatuses['ended'] ?? 'Ended';
    }
    return statusLabel;
  }

  /// A status neither map knows (the in-person `draft`, MQA-10 F5) still reads as a
  /// label, not as the raw server value.
  static String _humanised(String status) {
    final words = status.replaceAll('_', ' ').trim();
    return words.isEmpty ? words : words[0].toUpperCase() + words.substring(1);
  }
}

/// Web `enp-dashboard-bento` upcomingSessions filter (uncapped).
///
/// Excludes cancelled / declined / ended, schedule-window-past, and anything
/// scheduled before now − 1h. Shared by Home KPI, Activity & stats, and Sessions
/// "Booked" so those counts agree (N-04).
List<EnpRecord> enpUpcomingAppointments(
  Iterable<EnpRecord> appointments,
  DateTime now,
) {
  final DateTime cutoff = now.subtract(const Duration(hours: 1));
  final List<EnpRecord> rows =
      appointments.where((EnpRecord a) {
          if (const <String>{
            'cancelled',
            'declined',
            'ended',
          }.contains(a.status)) {
            return false;
          }
          if (a.scheduleWindowEnded(now)) return false;
          final DateTime? at = a.date('scheduledAt');
          if (at == null) return false;
          return !at.isBefore(cutoff);
        }).toList()
        ..sort(
          (EnpRecord a, EnpRecord b) =>
              a.date('scheduledAt')!.compareTo(b.date('scheduledAt')!),
        );
  return rows;
}

/// Confirmed + in-session among [enpUpcomingAppointments] (Sessions "Booked").
int enpBookedUpcomingCount(Iterable<EnpRecord> appointments, DateTime now) =>
    enpUpcomingAppointments(appointments, now)
        .where(
          (EnpRecord a) =>
              a.status == 'confirmed' || a.status == 'in_session',
        )
        .length;

String enpStripDocExt(String name) => name
    .replaceAll(RegExp(r'\.(pdf|docx?)$', caseSensitive: false), '')
    .trim();

/// True for long hex / UUID-like file-object ids (ENP-004).
bool enpLooksLikeRawFileId(String value) {
  final String v = enpStripDocExt(
    value,
  ).replaceAll(RegExp(r'[\s\-_]'), '');
  if (v.length < 20) return false;
  return RegExp(r'^[0-9a-fA-F]+$').hasMatch(v);
}

/// Real name when usable; otherwise `Document ·` + last 6 of an id (ENP-004).
String enpFriendlyDocumentLabel(
  String? raw, {
  String fallback = 'Document',
  String? idHint,
}) {
  final String name = enpStripDocExt((raw ?? '').trim());
  if (name.isNotEmpty && !enpLooksLikeRawFileId(name)) return name;
  final String idSource = (idHint ?? name).trim();
  final String id = idSource.replaceAll(RegExp(r'[\s\-_]'), '');
  if (id.isEmpty) return fallback;
  final String short = id.length <= 6 ? id : id.substring(id.length - 6);
  return '$fallback · $short';
}

/// Last 6 of a UUID/hex id with hyphens stripped (ENP-004 short label).
String enpDocumentIdShort(String token) {
  final String id = token
      .replaceAll(RegExp(r'\.(pdf|docx?)$', caseSensitive: false), '')
      .replaceAll(RegExp(r'[\s\-_]'), '');
  if (id.isEmpty) return '';
  return id.length <= 6 ? id : id.substring(id.length - 6);
}

/// Full UUID (8-4-4-4-12) plus any glued suffix (-file, _x, .pdf, more hex).
/// `\b` after the 12th hex fails when more hex is attached, so the suffix is
/// consumed explicitly and [uuid] alone drives the short label.
final RegExp _enpUuidToken = RegExp(
  r'\b([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-'
  r'[0-9a-fA-F]{4}-[0-9a-fA-F]{12})[A-Za-z0-9._-]*',
  caseSensitive: false,
);

/// Long bare hex id (not part of a path segment after `/`).
final RegExp _enpBareHexToken = RegExp(
  r'(?<![0-9a-fA-F/])([0-9a-fA-F]{20,})(?:\.(?:pdf|docx?))?',
  caseSensitive: false,
);

/// Redact raw file/object ids inside free text (QChat list previews).
///
/// Surrounding copy stays; UUID/hex tokens become `Document · last6`. Does not
/// rewrite URL path tokens (negative lookbehind on `/` for bare hex).
String enpRedactRawIdsInText(
  String text, {
  String attachmentLabel = 'Document',
}) {
  String labelFor(String idCore) {
    final String short = enpDocumentIdShort(idCore);
    if (short.isEmpty) return attachmentLabel;
    return '$attachmentLabel · $short';
  }

  String cleaned = text.replaceAllMapped(_enpUuidToken, (Match m) {
    // Group 1 = UUID only — ignore glued suffix when computing last6.
    return labelFor(m.group(1)!);
  });
  cleaned = cleaned.replaceAllMapped(_enpBareHexToken, (Match m) {
    return labelFor(m.group(1)!);
  });
  return cleaned;
}

/// The web's `CTC_STAGE_LABELS`.
const _ctcStageLabels = <String, String>{
  'received': 'Received',
  'under_review': 'Under Review',
  'approved_awaiting_payment': 'Approved (Awaiting Payment)',
  'denied': 'Denied',
  'paid_ready': 'Paid / Ready for Certification',
  'certified_released': 'Certified / Released',
  'cancelled': 'Cancelled',
};

/// The appointments and signing projects that belong to a CTC review. Neither record says
/// so itself, and a payment decision or a signature sent from either one acts on the CTC.
Set<String> ctcLinkedIds(Iterable<EnpRecord> reviews) => {
  for (final r in reviews.where((r) => r.isCtc)) ...[
    for (final key in [
      'quoteAppointmentId',
      'approvedAppointmentId',
      'activeQuicksignProjectId',
    ])
      r.text(key),
    ...(r.data['childAppointmentIds'] as List? ?? []).whereType<String>(),
    for (final file in mapList(r.data['files'] ?? []))
      file['quicksignProjectId'] as String? ?? '',
  ],
}..remove('');

/// Whether an appointment can be the shell a CTC quote created: the server makes it an
/// in-person notarisation. Only then is the reviews list worth reading for it.
bool mayBeCtc(EnpRecord appointment) =>
    !appointment.isConsultation &&
    appointment.text('sessionMode') == 'in_person';

/// Whether [profile]'s commission stops it acting on [record] (CON-13).
///
/// **Only a notarisation needs a commission.** The server asks for none on any consultation
/// action (claim, quote, confirm, decline, start, cancel, no-show), and a "lawyer" badge is
/// by definition a profile without an active commission (`buildDirectoryLawyerOnlyFilter`),
/// so the one professional the consultation product exists for must not be gated by it.
/// Identity verification is a separate gate that applies to everything.
bool enpCommissionBlocks(UserProfile profile, EnpRecord record) =>
    !record.isConsultation &&
    (profile.commissionBlocked || profile.accountRoleBadge == 'lawyer');

List<Map<String, dynamic>> mapList(Object? value) {
  if (value is! List) throw const FormatException('Expected a list');
  return value.map((e) => Map<String, dynamic>.from(e as Map)).toList();
}

List<EnpRecord> filterReviews(
  List<EnpRecord> rows, {
  String status = 'all',
  UploadPeriod period = UploadPeriod.all,
  DateTime? now,
}) {
  final clock = now ?? DateTime.now();
  final today = DateTime(clock.year, clock.month, clock.day);
  return rows.where((r) {
    // As on the web: a CTC awaiting its decision is listed under that filter only.
    final matches =
        status == 'all' ||
        (status == 'awaiting_enp_approval'
            ? r.awaitsCtcDecision
            : !r.awaitsCtcDecision &&
                  (r.status == status ||
                      (status == 'for_approval' &&
                          (r.status == 'open' || r.status == 'pending'))));
    if (!matches) return false;
    if (period == UploadPeriod.all) return true;
    final date = r.date('createdAt');
    if (date == null) return false;
    final start = switch (period) {
      UploadPeriod.today => today,
      UploadPeriod.yesterday => DateTime(
        today.year,
        today.month,
        today.day - 1,
      ),
      UploadPeriod.week => DateTime(today.year, today.month, today.day - 6),
      UploadPeriod.all => today,
    };
    final end = period == UploadPeriod.yesterday
        ? today
        : DateTime(today.year, today.month, today.day + 1);
    return !date.isBefore(start) && date.isBefore(end);
  }).toList();
}

/// The Sessions tab reads newest first: latest schedule on top, the later booking first
/// on a tie (MQA-10, 11/3). The server is asked for that order too, so the pages follow
/// it; this keeps a page in order on a server that does not know the parameter yet.
List<EnpRecord> sessionsNewestFirst(List<EnpRecord> rows) {
  DateTime when(EnpRecord r, String key) =>
      DateTime.tryParse(r.text(key)) ?? DateTime.fromMillisecondsSinceEpoch(0);
  final sorted = [...rows]
    ..sort((a, b) {
      final scheduled = when(
        b,
        'scheduledAt',
      ).compareTo(when(a, 'scheduledAt'));
      if (scheduled != 0) return scheduled;
      final created = when(b, 'createdAt').compareTo(when(a, 'createdAt'));
      return created != 0 ? created : a.id.compareTo(b.id);
    });
  return sorted;
}

/// Mirrors the web session list: shared REN schedules get one parent row;
/// split schedules show individual child meetings.
List<EnpRecord> sessionsForDisplay(List<EnpRecord> rows) {
  final byId = {for (final r in rows) r.id: r};
  final children = <String, List<EnpRecord>>{};
  final hidden = <String>{};
  final replacements = <String, EnpRecord>{};
  String minute(String value) {
    final date = DateTime.tryParse(value);
    return date == null
        ? value
        : (date.toUtc().millisecondsSinceEpoch ~/ 60000).toString();
  }

  bool sameSchedules(List<EnpRecord> records) =>
      records.map((r) => minute(r.text('scheduledAt'))).toSet().length <= 1;
  for (final row in rows) {
    final parent = row.text('parentAppointmentId');
    if (parent.isNotEmpty) (children[parent] ??= []).add(row);
  }
  for (final row in rows) {
    final ids =
        (row.data['childAppointmentIds'] as List?)?.cast<String>() ?? [];
    if (ids.isEmpty || row.text('parentAppointmentId').isNotEmpty) continue;
    final slots = row.objects('sessionSignerSlots');
    final listed = ids.map((id) => byId[id]).whereType<EnpRecord>().toList();
    final shared = slots.isNotEmpty
        ? slots
                  .where((s) => s['role'] != 'enp')
                  .map((s) => minute(s['scheduledAt'] as String? ?? ''))
                  .toSet()
                  .length <=
              1
        : listed.isNotEmpty && sameSchedules(listed);
    if (shared) {
      hidden.addAll(ids);
    } else {
      hidden.add(row.id);
    }
  }
  for (final entry in children.entries) {
    final parent = byId[entry.key];
    if (parent != null) {
      if (!hidden.contains(parent.id) && sameSchedules(entry.value)) {
        hidden.addAll(entry.value.map((r) => r.id));
      }
    } else if (entry.value.length >= 2 && sameSchedules(entry.value)) {
      final siblings = [...entry.value]..sort((a, b) => a.id.compareTo(b.id));
      final first = siblings.first;
      hidden.addAll(siblings.skip(1).map((r) => r.id));
      replacements[first.id] = EnpRecord({
        ...first.data,
        'id': entry.key,
        'title': first.title.replaceFirst(
          RegExp(r'\s·\s(Client|Witness)(\s\d+)?$', caseSensitive: false),
          '',
        ),
        'parentAppointmentId': null,
        'childAppointmentIds': siblings.map((r) => r.id).toList(),
      });
    }
  }
  return rows
      .where((r) => !hidden.contains(r.id))
      .map((r) => replacements[r.id] ?? r)
      .toList();
}

class EnpSessionPage {
  EnpSessionPage(Map<String, dynamic> json)
    : items = mapList(json['items']).map(EnpRecord.new).toList(),
      totalPages =
          ((json['meta'] as Map?)?['totalPages'] as num?)?.toInt() ?? 1,
      counts = Map<String, int>.from((json['statusCounts'] as Map?) ?? {});
  final List<EnpRecord> items;
  final int totalPages;
  final Map<String, int> counts;
}

class EnpAppointmentsClient {
  EnpAppointmentsClient(this.dio);
  final Dio dio;
  String get base => ApiConstants.versionedUrl;
  String reviewPath(String id) =>
      '$base/document-review-requests/${Uri.encodeComponent(id)}';
  Future<List<EnpRecord>> reviews() async => mapList(
    (await dio.get<Object?>('$base/document-review-requests')).data,
  ).map(EnpRecord.new).toList();
  Future<EnpRecord> review(String id) async => EnpRecord(
    Map<String, dynamic>.from(
      (await dio.get<Object?>(reviewPath(id))).data as Map,
    ),
  );
  Future<EnpRecord> appointment(String id) async => EnpRecord(
    Map<String, dynamic>.from(
      (await dio.get<Object?>(
            '$base/appointments/${Uri.encodeComponent(id)}',
          )).data
          as Map,
    ),
  );
  Future<void> reschedule(String id, List<Map<String, dynamic>> slots) async {
    await dio.put<Object?>(
      '$base/appointments/${Uri.encodeComponent(id)}/ren-signer-slots',
      data: {'sessionSignerSlots': slots},
    );
  }

  Future<Map<String, dynamic>> payment(String id) async =>
      Map<String, dynamic>.from(
        (await dio.get<Object?>(
              '$base/appointments/${Uri.encodeComponent(id)}/meeting-payment',
            )).data
            as Map,
      );
  Future<Map<String, dynamic>> invite(Map<String, dynamic> body) async =>
      Map<String, dynamic>.from(
        (await dio.post<Object?>(
              '$base/sessions/invite-guest',
              data: body,
            )).data
            as Map,
      );
  Future<Map<String, dynamic>> hybridSetup(String id) async =>
      Map<String, dynamic>.from(
        (await dio.get<Object?>(
              '$base/sessions/hybrid-signer-setup/${Uri.encodeComponent(id)}',
            )).data
            as Map,
      );
  Future<void> saveHybridSetup(Map<String, dynamic> body) async {
    await dio.post<Object?>('$base/sessions/hybrid-signer-setup', data: body);
  }

  Future<EnpRecord> quicksign(String id) async => EnpRecord(
    Map<String, dynamic>.from(
      (await dio.get<Object?>(
            '$base/quicksign/${Uri.encodeComponent(id)}',
          )).data
          as Map,
    ),
  );
  Future<EnpRecord> claim(String id) => reviewAction(id, 'claim', {});

  Future<EnpRecord> reviewAction(
    String id,
    String action,
    Map<String, dynamic> body,
  ) async => EnpRecord(
    Map<String, dynamic>.from(
      (await dio.post<Object?>('${reviewPath(id)}/$action', data: body)).data
          as Map,
    ),
  );
  Future<EnpSessionPage> sessions({
    int page = 1,
    String status = 'all',
  }) async => EnpSessionPage(
    Map<String, dynamic>.from(
      (await dio.get<Object?>(
            '$base/appointments',
            queryParameters: {
              'page': page,
              'limit': 20,
              'excludeInPersonQuicksign': true,
              'order': 'newest',
              if (status != 'all') 'status': status,
            },
          )).data
          as Map,
    ),
  );
  Future<List<Map<String, dynamic>>> attachments(String id) async => mapList(
    (await dio.get<Object?>(
      '$base/appointments/${Uri.encodeComponent(id)}/attachments',
    )).data,
  );
  Future<void> confirmSession(String id) async {
    await dio.put<Object?>(
      '$base/appointments/${Uri.encodeComponent(id)}/status',
      data: {'status': 'confirmed'},
    );
  }

  Future<void> cancelSession(
    String id,
    String reason, {
    String reasonCode = 'other',
  }) async {
    await dio.post<Object?>(
      '$base/appointments/${Uri.encodeComponent(id)}/cancel',
      data: {'reason': reason, 'reasonCode': reasonCode},
    );
  }

  Future<List<Map<String, dynamic>>> quoteDocumentTypes(
    EnpRecord record, {
    bool bookingQuote = false,
  }) async {
    final enpId = record.text('enpId');
    final response = await dio.get<Object?>(
      bookingQuote
          ? '$base/appointments/${Uri.encodeComponent(record.id)}/booked-document-types'
          : enpId.isEmpty
          ? '$base/enp-document-types/me'
          : '$base/enp-document-types',
      queryParameters: !bookingQuote && enpId.isNotEmpty
          ? {'enpId': enpId}
          : null,
    );
    final data = response.data;
    final rows = mapList(data is Map ? data['data'] : data);
    return [
      for (final row in rows)
        if (row['isActive'] != false)
          {...row, 'pricePhp': row['pricePhpSnapshot'] ?? row['pricePhp']},
    ];
  }

  /// Companies with a monthly retainer, for a billing-arrangement quote.
  Future<List<Map<String, dynamic>>> billingCompanies() async {
    final data = (await dio.get<Object?>(
      '$base/client-billing/available-companies',
    )).data;
    return mapList(data is Map ? data['items'] : data);
  }

  Future<void> quoteSession(String id, Map<String, dynamic> body) async {
    await dio.post<Object?>(
      '$base/appointments/${Uri.encodeComponent(id)}/booking-quote',
      data: body,
    );
  }

  String _quotePaymentPath(String id) =>
      '$base/appointments/${Uri.encodeComponent(id)}/booking-quote';

  /// The details the lawyer last quoted a direct payment with, from `GET /profile/me`
  /// (`externalPaymentDetails`, ENP only). Null when none are saved, so the quote sheet
  /// starts on AltPayNet exactly as the web's does.
  Future<Map<String, dynamic>?> savedExternalPayment() async {
    final body = (await dio.get<Object?>('$base/profile/me')).data;
    final saved = body is Map ? body['externalPaymentDetails'] : null;
    return saved is Map ? Map<String, dynamic>.from(saved) : null;
  }

  /// The payment status of a sent quote. Its `externalPayment` summary is non-null only
  /// when the quote was sent for direct payment.
  Future<Map<String, dynamic>> quotePaymentStatus(String id) async =>
      Map<String, dynamic>.from(
        (await dio.get<Object?>('${_quotePaymentPath(id)}/payment')).data
            as Map,
      );

  /// A short-lived signed link to the client's receipt, with its `mimeType` when known.
  Future<Map<String, dynamic>> externalPaymentProof(String id) async =>
      Map<String, dynamic>.from(
        (await dio.get<Object?>(
              '${_quotePaymentPath(id)}/external-payment/proof',
            )).data
            as Map,
      );

  Future<void> confirmExternalPayment(String id) async {
    await dio.post<Object?>(
      '${_quotePaymentPath(id)}/external-payment/confirm',
      data: <String, dynamic>{},
      options: providerCallOptions(),
    );
  }

  Future<void> rejectExternalPayment(String id, String reason) async {
    await dio.post<Object?>(
      '${_quotePaymentPath(id)}/external-payment/reject',
      data: {'reason': reason},
    );
  }

  Future<List<EnpRecord>> inPerson() async => mapList(
    (await dio.get<Object?>('$base/quicksign/in-person-sessions')).data,
  ).map(EnpRecord.new).toList();
  Future<Map<String, dynamic>> estimate(String id) async =>
      Map<String, dynamic>.from(
        (await dio.get<Object?>(
              '$base/tokens/review-request-estimate/${Uri.encodeComponent(id)}',
            )).data
            as Map,
      );
  Future<Uint8List> file(String id) async {
    final result = await dio.get<List<int>>(
      '$base/files/${Uri.encodeComponent(id)}',
      options: Options(responseType: ResponseType.bytes),
    );
    return Uint8List.fromList(result.data!);
  }
}

String enpError(Object error) {
  if (error is DioException) {
    final body = error.response?.data;
    final message = body is Map
        ? (body['message'] ??
              (body['error'] is Map ? body['error']['message'] : null))
        : null;
    if (message is String && message.isNotEmpty) return message;
    if (error.response?.statusCode == 401) {
      return 'Your session expired. Sign in again.';
    }
    if (error.response?.statusCode == 403) {
      return 'Your account cannot perform this action.';
    }
    if (error.response?.statusCode == 409) {
      return 'This request has changed. Refresh and try again.';
    }
  }
  return 'Could not complete the request. Check your connection and try again.';
}

/// The machine-readable `data.reason` the server attaches to some refusals, or null.
String? enpErrorReason(Object error) {
  if (error is! DioException) return null;
  final body = error.response?.data;
  final data = body is Map ? body['data'] : null;
  final reason = data is Map ? data['reason'] : null;
  return reason is String ? reason : null;
}
