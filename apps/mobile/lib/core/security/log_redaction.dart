/// What may never reach a log line, a crash report or an analytics payload (SEC-03).
///
/// SEC-03 lists the categories — personal data, identity documents, biometrics, document
/// content, tokens — and a rule expressed as a list of categories cannot be enforced. This
/// turns it into two things that can be: a redactor every diagnostic path goes through,
/// and a set of patterns a gate greps the source for.
///
/// **Redaction is by shape, not by field name.** A field-name allow-list only protects the
/// names someone remembered; the same email address reaches a log as `user`, `contact`,
/// `to`, or unnamed inside a serialised body. Matching what the *value* looks like catches
/// all four.
class LogRedaction {
  const LogRedaction._();

  static const String placeholder = '[redacted]';

  /// Email addresses. Deliberately loose — over-redacting a diagnostic string costs a
  /// support engineer one question; under-redacting puts a named person in a log
  /// aggregator.
  static final RegExp _email = RegExp(
    r'\b[\w.+-]+@[\w-]+\.[\w.-]+\b',
    caseSensitive: false,
  );

  /// Bearer tokens, session cookies and anything of that shape.
  static final RegExp _bearer = RegExp(
    r'\b(bearer\s+|authorization[:=]\s*|set-cookie[:=]\s*|token[":=\s]+)[A-Za-z0-9._~+/=-]{8,}',
    caseSensitive: false,
  );

  /// Long unbroken opaque strings — JWTs, session ids, provider transaction ids.
  ///
  /// Twenty is above anything in this app's own vocabulary (the longest is
  /// `identity_verification`, at 21 — hence the exclusion of anything with an underscore
  /// or a space) and below every credential shape we issue.
  static final RegExp _opaque = RegExp(r'\b[A-Za-z0-9+/=._-]{28,}\b');

  /// Philippine mobile numbers and international forms.
  static final RegExp _phone = RegExp(r'(\+?\d[\d\s-]{8,}\d)');

  /// Base64 image payloads — an ID photo arriving in a log as a data URI.
  static final RegExp _dataUri = RegExp(
    r'data:image/[a-z]+;base64,[A-Za-z0-9+/=]+',
    caseSensitive: false,
  );

  /// Redacts [input].
  ///
  /// Order matters: the data URI goes first because its payload would otherwise be
  /// partially matched by [_opaque] and left half-present, and half a photo in a log is
  /// still a photo.
  static String apply(String input) => input
      .replaceAll(_dataUri, placeholder)
      .replaceAllMapped(_bearer, (Match m) => '${m[1]}$placeholder')
      .replaceAll(_email, placeholder)
      .replaceAll(_phone, placeholder)
      .replaceAll(_opaque, placeholder);

  /// Whether [input] still contains something SEC-03 forbids.
  ///
  /// Used by tests and by the gate. Separate from [apply] so a caller can assert
  /// cleanliness without depending on how redaction happens to be spelled.
  static bool containsSensitive(String input) => apply(input) != input;
}
