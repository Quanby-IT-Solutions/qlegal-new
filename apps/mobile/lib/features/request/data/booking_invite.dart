import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';

/// What resolving a notary's booking link produced (WIR-5, FR-REQ-03).
///
/// **Three outcomes, not four.** The server collapses "no such token" and "the token has
/// expired" into one `NOT_FOUND` carrying *"Invalid or expired invite"*, so the client
/// cannot tell them apart and does not pretend to — the copy states both possibilities.
/// Recorded in `WN-070`; a machine-readable distinction would let the app say which.
enum BookingInviteOutcome {
  /// Resolved to a notary.
  ready,

  /// The server has a view and it is negative: unknown token, or expired.
  notFoundOrExpired,

  /// Nothing was learned — our connection, our error. **Not a verdict on the link.**
  couldNotCheck,
}

/// The notary a booking link points at.
///
/// Deliberately **not** INV-1's `ResolvedInvitation`. That models a link inviting someone to
/// *sign a document*; this models a link inviting someone to *book a notary*. The names are
/// similar and the directions are opposite (`WN-048`), and sharing a type would be the first
/// step to sharing a screen.
class ResolvedBookingInvite {
  const ResolvedBookingInvite({
    required this.outcome,
    this.enpId,
    this.firstName,
    this.lastName,
    this.city,
    this.province,
  });

  final BookingInviteOutcome outcome;
  final String? enpId;
  final String? firstName;
  final String? lastName;
  final String? city;
  final String? province;

  bool get isReady => outcome == BookingInviteOutcome.ready && enpId != null;

  String get fullName => '${firstName ?? ''} ${lastName ?? ''}'.trim();

  String get place =>
      <String>[?city, ?province].where((String s) => s.isNotEmpty).join(', ');

  /// Reads `ResolvedBookingInviteSchema`.
  ///
  /// A response with no `enpId` is **not ready**, whatever else it contains: the whole point
  /// of the link is which notary it names, and a screen offering to book with nobody is
  /// worse than one saying the link is dead.
  static ResolvedBookingInvite fromJson(Map<String, Object?> json) {
    final Object? id = json['enpId'];
    if (id is! String || id.trim().isEmpty) {
      return const ResolvedBookingInvite(
        outcome: BookingInviteOutcome.notFoundOrExpired,
      );
    }
    return ResolvedBookingInvite(
      outcome: BookingInviteOutcome.ready,
      enpId: id,
      firstName: json['firstName'] as String?,
      lastName: json['lastName'] as String?,
      city: json['city'] as String?,
      province: json['province'] as String?,
    );
  }
}

/// Resolves a notary's booking-invite token (WIR-5).
abstract interface class BookingInviteClient {
  Future<ResolvedBookingInvite> resolve(String token);
}

/// The shipped implementation — **a real one**.
///
/// `GET /appointments/booking-invite/resolve` carries `@AllowAnonymous()` and its handler
/// takes an **optional** session, so an anonymous caller gets a real answer. Verified by
/// reading the handler rather than the decorator (`WN-069`).
class HttpBookingInviteClient implements BookingInviteClient {
  const HttpBookingInviteClient(this._dio);

  final Dio _dio;

  static String get endpoint =>
      '${ApiConstants.versionedUrl}/appointments/booking-invite/resolve';

  /// The schema requires at least 16 characters. Checked here so an obviously malformed
  /// deep link never becomes a request — and never becomes a rate-limit strike.
  static const int minimumTokenLength = 16;

  @override
  Future<ResolvedBookingInvite> resolve(String token) async {
    final String trimmed = token.trim();
    if (trimmed.length < minimumTokenLength) {
      return const ResolvedBookingInvite(
        outcome: BookingInviteOutcome.notFoundOrExpired,
      );
    }
    try {
      final Response<Object?> response = await _dio.get<Object?>(
        endpoint,
        queryParameters: <String, Object?>{'token': trimmed},
      );
      final Object? body = response.data;
      if (body is! Map<String, Object?>) {
        return const ResolvedBookingInvite(
          outcome: BookingInviteOutcome.couldNotCheck,
        );
      }
      return ResolvedBookingInvite.fromJson(body);
    } on Object catch (error) {
      // **`notFound` is the only kind that is a verdict on the link.** Everything else —
      // offline, a server error, a timeout — is our problem, and reporting it as a dead
      // link would tell a user their perfectly good link is broken.
      //
      // Read through `failureOf`, never `on QFailure catch`: the shell puts the typed
      // failure *inside* a `DioException`, so a typed catch clause never matches (`WN-071`).
      // The mapping itself stays the shell's, which is what FR-GEN-05 requires.
      return ResolvedBookingInvite(
        outcome: failureOf(error)?.kind == FailureKind.notFound
            ? BookingInviteOutcome.notFoundOrExpired
            : BookingInviteOutcome.couldNotCheck,
      );
    }
  }
}

/// Used in tests and wherever a real resolution must not happen.
///
/// Reports `couldNotCheck` rather than throwing: with no client wired, "we could not check"
/// is the honest answer, and `notFoundOrExpired` would be a verdict nobody reached.
class UnavailableBookingInviteClient implements BookingInviteClient {
  const UnavailableBookingInviteClient();

  @override
  Future<ResolvedBookingInvite> resolve(String token) async =>
      const ResolvedBookingInvite(outcome: BookingInviteOutcome.couldNotCheck);
}

/// Parses a booking link into its token (WIR-5, FR-NAV-05).
///
/// Accepts the two shapes a notary can share, and **nothing else**: a token taken from an
/// arbitrary URL is a token an attacker chose the surrounding page for.
class BookingInviteLink {
  const BookingInviteLink._();

  static const String httpsPrefix = 'https://qlegal.ph/book/';
  static const String schemePrefix = 'qlegal://book/';

  static String? tokenOf(String? raw) {
    if (raw == null) return null;
    final String value = raw.trim();
    for (final String prefix in <String>[httpsPrefix, schemePrefix]) {
      if (value.startsWith(prefix)) {
        final String token = value.substring(prefix.length).split('?').first;
        return token.isEmpty ? null : token;
      }
    }
    return null;
  }
}
