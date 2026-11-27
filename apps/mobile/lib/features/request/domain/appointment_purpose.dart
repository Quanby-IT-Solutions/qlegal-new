import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';

/// What the client is booking (REQ-1, NPR-2).
///
/// **Transcribed from `AppointmentPurposeEnum`** in
/// `packages/contracts/src/modules/v1/appointments/appointments.schema.ts`, which the
/// create-request contract defaults to `notarization`. The two share one request, one
/// quote and one payment; what differs is what happens in the session — a notarisation
/// signs an instrument, a consultation is a lawyer reading a document with you, and its
/// REN room is view-only.
enum AppointmentPurpose {
  notarization('notarization'),
  consultation('consultation');

  const AppointmentPurpose(this.wireName);

  final String wireName;

  static AppointmentPurpose fromWire(String? value) {
    for (final AppointmentPurpose purpose in values) {
      if (purpose.wireName == value) return purpose;
    }
    return AppointmentPurpose.notarization;
  }

  /// Whether a document must be attached before the request can be sent.
  ///
  /// `CreateDocumentReviewRequestSchema` refuses a notarisation with no documents and
  /// allows a consultation with none: there may be nothing to read yet, and the client is
  /// buying the lawyer's time rather than an act on a file.
  bool get requiresDocument => this == AppointmentPurpose.notarization;

  /// The session modes this purpose can be booked in.
  ///
  /// `reviewSessionModesForPurpose` on the web client: a consultation is remote only —
  /// there is no in-person consultation product, and offering one would create a booking
  /// the ENP cannot accept.
  List<SessionMode> get selectableModes =>
      this == AppointmentPurpose.consultation
      ? const <SessionMode>[SessionMode.remote]
      : SessionMode.principalSelectable;

  /// Whether the client is asked to opt in to recording for [mode] (CON-3).
  ///
  /// A video meeting is the only thing that can be recorded — web shows its checkbox
  /// under the same condition. **A consultation is never asked**: the server refuses to
  /// record one (`sessions.service.ts`, "Server recording is not used for consultation
  /// sessions") while `estimateConsultationSessionTokenCharge` still adds a Qredit for the
  /// opt-in, so the question could only ever buy nothing.
  bool asksRecordingFor(SessionMode? mode) =>
      this != AppointmentPurpose.consultation &&
      (mode?.usesVideoMeeting ?? false);

  String labelOf(AppL10n l10n) => switch (this) {
    AppointmentPurpose.notarization => l10n.reqPurposeNotarization,
    AppointmentPurpose.consultation => l10n.reqPurposeConsultation,
  };

  String descriptionOf(AppL10n l10n) => switch (this) {
    AppointmentPurpose.notarization => l10n.reqPurposeNotarizationBody,
    AppointmentPurpose.consultation => l10n.reqPurposeConsultationBody,
  };
}

/// The title a documentless consultation is filed under.
///
/// **English on both clients, by design.** `resolveUploadRequestTitle` sends this exact
/// word from web, and the title is what the lawyer reads in their queue — so it is wire
/// data, not display copy, and translating it would file one client's requests under a
/// name the other cannot search for. What the *user* reads is localised everywhere else.
const String consultationRequestTitle = 'Consultation';

/// The title a request is filed under when its document has no name (CON-DEV-20).
///
/// Web's `resolveUploadRequestTitle` word for word, and English for the same reason as
/// [consultationRequestTitle]. The phone used to send the document's file id instead,
/// which the lawyer's queue and the client's Requests list then showed as the name.
const String unnamedDocumentRequestTitle = 'Document upload';

/// What a request or appointment is called when the server holds no usable title: the
/// purpose's filing name, never a raw id (CON-DEV-20).
String untitledRequestTitle(AppointmentPurpose purpose) =>
    purpose == AppointmentPurpose.consultation
    ? consultationRequestTitle
    : unnamedDocumentRequestTitle;

/// Whether [text] is an identifier or a file hash rather than a name a person would read.
///
/// An optional file extension is ignored. True for one unbroken run of hex digits, dashes
/// and underscores that is long enough to be an id and holds a digit, which covers a uuid,
/// a uuid with digits appended (as a stored file name can be) and a content hash.
bool looksLikeRawId(String text) {
  final String trimmed = text.trim();
  final int dot = trimmed.lastIndexOf('.');
  final String stem = dot > 0 && trimmed.length - dot <= 6
      ? trimmed.substring(0, dot)
      : trimmed;
  return stem.length >= 16 &&
      RegExp(r'^[0-9a-fA-F_-]+$').hasMatch(stem) &&
      RegExp(r'[0-9]').hasMatch(stem);
}

/// The title to show for a row: the server's [raw] title unless it is blank or a raw id
/// (PAL-109, CON-DEV-20), in which case [fallback]. The one place that decision is made.
String displayRequestTitle(String? raw, String fallback) {
  final String? trimmed = raw?.trim();
  if (trimmed == null || trimmed.isEmpty || looksLikeRawId(trimmed)) {
    return fallback;
  }
  return trimmed;
}

/// How long a consultation runs, and what it costs (NPR-2).
///
/// **Transcribed from `consultation-duration.ts`**, the shared contract both clients price
/// against. The arithmetic is the Client's product rule, not a mobile invention: the same
/// `durationMinutes` the app sends is what the server stores as `quoteDurationMinutes` and
/// prices into `quoteFeePhp`, so a figure computed differently here would be a quote the
/// user agreed to and the server never issued.
abstract final class ConsultationDuration {
  const ConsultationDuration._();

  /// `CONSULTATION_DURATION_STEP_MINUTES`.
  static const int stepMinutes = 30;

  /// `CONSULTATION_RATE_PHP_PER_STEP` — ₱50 per 30 minutes.
  static const int ratePhpPerStep = 50;

  /// `CONSULTATION_DURATION_OPTIONS_MINUTES` — 30 minutes to 3 hours.
  static const List<int> options = <int>[30, 60, 90, 120, 150, 180];

  /// `DEFAULT_CONSULTATION_DURATION_MINUTES`.
  static const int defaultMinutes = 30;

  static bool isAllowed(int minutes) => options.contains(minutes);

  /// `consultationFeePhpForDuration` — whole pesos, never a double (see [FeeBreakdown]).
  static int feePhpFor(int minutes) {
    final int steps = (minutes / stepMinutes).ceil();
    return (steps < 1 ? 1 : steps) * ratePhpPerStep;
  }

  /// The length in words, from the catalogue.
  ///
  /// `formatConsultationDurationLabel` builds the same four shapes by concatenating
  /// English fragments. Here each shape is its own catalogue entry instead: a sentence
  /// assembled from parts is a sentence no translator can reorder (NFR-LOC-01).
  static String labelOf(AppL10n l10n, int minutes) {
    if (minutes < 60) return l10n.reqConsultationLengthMinutes(minutes);
    final int hours = minutes ~/ 60;
    final int rest = minutes % 60;
    if (rest == 0) {
      return hours == 1
          ? l10n.reqConsultationLengthHour
          : l10n.reqConsultationLengthHours(hours);
    }
    // **One hour and a remainder has its own entry** (`WN-244`). The plural key read
    // "1 hours 30 minutes" — its own description says the output should be "1 hour 30
    // minutes", and `formatConsultationDurationLabel` on web branches on `hours === 1`
    // for the same reason. A translator cannot be asked to decline a word the client
    // concatenated.
    if (hours == 1) return l10n.reqConsultationLengthHourMinutes(rest);
    return l10n.reqConsultationLengthHoursMinutes(hours, rest);
  }
}
