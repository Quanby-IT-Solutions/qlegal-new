/// The server's rule for a Philippine mobile number, so the phone refuses what it would.
///
/// A port of `normalizePhilippineMobile` (`packages/contracts`, `shared/schemas.ts`), which
/// `resolveClientUploadPhone` applies before a client's request is created (FLOW-1). Digits
/// with optional `+`, spaces, dashes and brackets; then `09XXXXXXXXX`, `639XXXXXXXXX` or
/// `9XXXXXXXXX`. Returns the E.164 form the server stores (`+639XXXXXXXXX`), or null.
String? normalizePhilippineMobile(String value) {
  final String trimmed = value.trim();
  if (trimmed.isEmpty) return null;
  if (!_allowed.hasMatch(trimmed)) return null;
  final String digits = trimmed.replaceAll(RegExp(r'\D'), '');
  if (!_mobileDigits.hasMatch(digits)) return null;
  if (digits.startsWith('0')) return '+63${digits.substring(1)}';
  if (digits.startsWith('63')) return '+$digits';
  return '+63$digits';
}

final RegExp _allowed = RegExp(r'^\+?[\d\s\-()]+$');
final RegExp _mobileDigits = RegExp(r'^(?:0|63)?9\d{9}$');
