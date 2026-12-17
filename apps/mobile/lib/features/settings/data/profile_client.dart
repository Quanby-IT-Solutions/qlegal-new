import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/settings/domain/philippine_mobile.dart';

/// Who the signed-in user is, for display (WIR-11, FR-SET-06, FR-NAV-04).
///
/// **Deliberately not part of `Session`.** AUTH-1 made the session carry an opaque
/// `accountReference` and no email (`WN-048`), and widening it would put a name in the token
/// store. This is a separate read with its own failure mode: a profile that cannot be
/// fetched degrades to a neutral heading, where a session that cannot be read means signed
/// out.
/// Where the **server** says this account stands on identity verification (`WN-130`).
///
/// `IdentityStatusEnum` in the contract, verbatim. The app had no notion of it at all: it
/// inferred "verified" from having finished onboarding, which is a different fact about a
/// different thing, and which is true of every user who registered by email and never
/// photographed anything.
enum IdentityStatus {
  unverified,
  pending,
  verified,
  rejected,
  expired;

  /// **Anything unrecognised is unverified.** The default leans the safe way on purpose: a
  /// new status the server starts sending, a typo, a null, a missing field — none of them
  /// may add up to "this person's identity is confirmed" on a notarisation product.
  static IdentityStatus fromWire(Object? value) => switch (value) {
    'verified' => IdentityStatus.verified,
    'pending' => IdentityStatus.pending,
    'rejected' => IdentityStatus.rejected,
    'expired' => IdentityStatus.expired,
    _ => IdentityStatus.unverified,
  };

  /// Only `verified` is verified.
  ///
  /// `pending` is a check in progress, and `expired` is one that *was* passed and has since
  /// lapsed — `identityVerificationValidityDays` is why that state exists. Both read as
  /// "not now", and treating either as a pass is the same error as treating onboarding
  /// completion as one.
  bool get isVerified => this == IdentityStatus.verified;

  /// A person is reviewing the check (PAL-92).
  ///
  /// `pending` only ever means this: the provider could not decide automatically and a
  /// reviewer approves or declines it by hand (Vencent, 2026-10-07). The server refuses a
  /// new attempt meanwhile with a `409`, so the app offers "Check again", never "Verify my
  /// identity".
  bool get isUnderReview => this == IdentityStatus.pending;
}

/// The roles `PlatformEntryGuard` holds to terms acceptance (`GATED_ROLES`).
const Set<Object?> _termsGatedRoles = <Object?>{'enp', 'client', 'none'};

class UserProfile {
  const UserProfile({
    required this.id,
    required this.name,
    required this.email,
    this.firstName,
    this.middleName,
    this.lastName,
    this.kycNameReviewRequired = false,
    this.kycNameCaptureSettled = true,
    this.phone,
    this.residentialAddress,
    this.residentialBarangay,
    this.residentialCityProvince,
    this.isEmailVerified = true,
    this.role,
    this.appointmentsModuleEnabled = false,
    this.commissionBlocked = false,
    this.commissionBlockReason,
    this.accountRoleBadge,
    this.activeContext,
    this.identityStatus = IdentityStatus.unverified,
    this.dailyLivenessRequired = false,
    this.dailyLivenessComplete = true,
    this.dailyLivenessValidForDate,
    this.owesTermsAcceptance = false,
  });

  final String id;
  final String name;
  final String email;

  /// The name in parts, as registration collected it and as the notarial record needs it.
  ///
  /// Kept beside [name] rather than derived from it: the server stores both, and guessing
  /// the parts back out of a display name is how "Dela Cruz" becomes a middle name — the
  /// reasoning `updateNameParts` already records.
  final String? firstName;
  final String? middleName;
  final String? lastName;

  /// The name read from the ID waits for the user to confirm it (FLOW-9, `dev`).
  ///
  /// Set on the account's first passed identity check; cleared when the parts are saved
  /// with `PUT /profile/me`, the one write the platform guard lets through before terms.
  /// Absent on today's staging, which reads as false.
  final bool kycNameReviewRequired;

  /// Whether the ID's name has been read yet; false while OCR is still working, and the
  /// confirmation then has nothing to show. Absent reads as true.
  final bool kycNameCaptureSettled;

  /// The contact number, E.164 as the server normalises it (`+639XXXXXXXXX`). Null when
  /// the account has none — which is most new accounts, since nothing asks for it.
  final String? phone;

  /// The client principal's home address (SC ENF(P) `principalAddress`). Null when unset.
  final String? residentialAddress;
  final String? residentialBarangay;
  final String? residentialCityProvince;

  /// Whether the email address is confirmed.
  ///
  /// **Defaults to true, and only an explicit `false` from the server is "not confirmed"**
  /// (PAL-111). An unconfirmed address now limits what the account may open (Documents,
  /// Messages, identity checks), so a body that merely omits the field must not lock a
  /// confirmed account out: the cost of wrongly admitting is a 403 the server still sends,
  /// the cost of wrongly locking is a customer who cannot reach their documents.
  final bool isEmailVerified;
  final String? role;
  final bool appointmentsModuleEnabled;
  final bool commissionBlocked;
  final String? commissionBlockReason;
  final String? accountRoleBadge;
  final String? activeContext;
  bool get isEnp => role == 'enp';
  bool get isFirmWorkspace => activeContext == 'firm';

  /// The server's verdict on identity. Never inferred locally (`WN-130`).
  final IdentityStatus identityStatus;

  /// Whether this account owes a selfie check once per Asia/Manila calendar day.
  ///
  /// **The server decides, because the rule is not expressible here.** `UserProfileSchema`
  /// carries all three of these fields and mobile read none of them. The backend sets this
  /// true for an `enp` or `client` whose identity is `verified`
  /// (`resolve-daily-liveness-profile-fields.ts`), and `lobbyCheck` then refuses an
  /// authenticated party with no pass for *today* — so the gate was unreachable from a
  /// phone, and the lobby's own check could not satisfy it because it wrote the
  /// appointment-scoped table instead.
  final bool dailyLivenessRequired;

  /// Whether today's check is already done — **or was never required**.
  ///
  /// Defaults to true, matching the server: a user the rule does not apply to is not
  /// waiting on anything, and defaulting to false would show every unverified visitor a
  /// check they cannot take. [isDailyLivenessOutstanding] is the question screens ask,
  /// because the pair has to be read together.
  final bool dailyLivenessComplete;

  /// Today's `YYYY-MM-DD` in Asia/Manila when complete; null otherwise.
  ///
  /// Shown rather than computed: the calendar day is the server's, and a phone set to
  /// another timezone would draw a different date beside the same pass.
  final String? dailyLivenessValidForDate;

  /// Whether this account still has to accept the Terms of Use and the Privacy Policy
  /// (SHIP-13).
  ///
  /// **True only when the server sent `termsAcceptedAt: null`, for a role it gates.** The
  /// profile schema always carries the field, so a body that omits it is an older server or
  /// a malformed one, and defaulting to "owes" there would put a step in front of an
  /// account the server's `PlatformEntryGuard` may not be gating at all. The guard governs
  /// `enp`, `client` and `none` only (platform operators have no acceptance UI), and this
  /// mirrors that. The server stays the authority: a call it refuses still lands in the
  /// terms interceptor.
  final bool owesTermsAcceptance;

  /// Whether the user owes today's check right now.
  ///
  /// The only safe way to read the pair — `required` alone is true all day for a verified
  /// client who finished at breakfast, and `complete` alone is true for everyone the rule
  /// never touched.
  bool get isDailyLivenessOutstanding =>
      dailyLivenessRequired && !dailyLivenessComplete;

  /// The name NAV-1's greeting uses — first only, per its existing rule.
  ///
  /// Falls back to the first word of [name] when the server sends no `firstName`, which is
  /// optional in the contract. Never to the email: greeting someone as "maria@example.ph"
  /// is worse than greeting them without a name.
  String? get greetingName {
    final String? explicit = firstName?.trim();
    if (explicit != null && explicit.isNotEmpty) return explicit;
    final String trimmed = name.trim();
    if (trimmed.isEmpty) return null;
    return trimmed.split(RegExp(r'\s+')).first;
  }

  /// The name client Home's greeting shows (Vencent, 2026-12-16): first name plus last
  /// name. When either part is missing, the account's display [name]; when that is
  /// empty too, [greetingName].
  String? get greetingFullName {
    final String first = firstName?.trim() ?? '';
    final String last = lastName?.trim() ?? '';
    if (first.isNotEmpty && last.isNotEmpty) return '$first $last';
    final String display = name.trim();
    if (display.isNotEmpty) return display;
    return greetingName;
  }

  /// Reads `UserProfileSchema`. Returns null for a response missing what a profile *is*.
  ///
  /// An id and a name are the minimum: a card headed by a blank is worse than one headed by
  /// the neutral fallback, because the blank looks like a bug and the fallback looks like a
  /// decision.
  /// A non-empty string, or null. The server sends `null` for an unset field and an
  /// empty string for one that was cleared; both mean the same thing to a reader.
  static String? _text(Object? value) {
    if (value is! String) return null;
    final String trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }

  static UserProfile? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? name = json['name'];
    final Object? email = json['email'];
    if (id is! String || id.isEmpty) return null;
    if (name is! String || name.trim().isEmpty) return null;
    return UserProfile(
      id: id,
      name: name.trim(),
      email: email is String ? email : '',
      firstName: json['firstName'] as String?,
      middleName: json['middleName'] as String?,
      lastName: json['lastName'] as String?,
      kycNameReviewRequired: json['kycNameReviewRequired'] == true,
      kycNameCaptureSettled: json['kycNameCaptureSettled'] != false,
      // Nulls stay null and are drawn as "Not set": an empty string would render as a
      // blank row that reads like the app lost something (SET-2).
      phone: _text(json['phone']),
      residentialAddress: _text(json['residentialAddress']),
      residentialBarangay: _text(json['residentialBarangay']),
      residentialCityProvince: _text(json['residentialCityProvince']),
      isEmailVerified: json['emailVerified'] != false,
      role: json['role'] as String?,
      appointmentsModuleEnabled: json['appointmentsModuleEnabled'] == true,
      commissionBlocked:
          (json['commissionValidation'] as Map?)?['blocked'] == true,
      commissionBlockReason:
          (json['commissionValidation'] as Map?)?['blockReason'] as String?,
      accountRoleBadge: json['accountRoleBadge'] as String?,
      activeContext: json['activeContext'] as String?,
      identityStatus: IdentityStatus.fromWire(json['identityStatus']),
      // **Absent means "not required", not "required and unmet".** An older server, or a
      // body that failed to carry the fields, must not put a user in front of a check the
      // platform is not asking for — the `lobbyCheck` refusal is what proves the rule
      // applies, and it arrives with its own words.
      dailyLivenessRequired: json['dailyLivenessRequired'] == true,
      dailyLivenessComplete: json['dailyLivenessComplete'] != false,
      dailyLivenessValidForDate: json['dailyLivenessValidForDate'] as String?,
      owesTermsAcceptance:
          json.containsKey('termsAcceptedAt') &&
          json['termsAcceptedAt'] == null &&
          _termsGatedRoles.contains(json['role'] ?? 'none'),
    );
  }
}

/// Reads and updates the signed-in user's profile (WIR-11).
abstract interface class ProfileClient {
  Future<UserProfile> me();

  /// Asks the server to check HyperVerge for a decision on a check under review (PAL-92).
  ///
  /// **A reviewer's decision does not reach `/profile/me` by itself.** It arrives by
  /// HyperVerge's webhook, and when that is late or missing the server's own poll backs off
  /// to 15 minutes, an hour, then six hours. `apps/web` calls this route every 15 s while
  /// identity is pending; mobile only re-read the profile, so an approved user kept seeing
  /// "being checked" for hours. Throttled by the server, so calling it is always safe.
  ///
  /// True when the server found and applied a new decision (`result: updated`).
  Future<bool> refreshIdentityStatus();

  /// Changes the legal name (FR-SET-06).
  ///
  /// Returns the profile the server now holds, not the name we sent — a screen that echoes
  /// its own request shows the new name after a refusal.
  Future<UserProfile> updateName(String name);

  /// Saves the contact number (FLOW-1), as the E.164 [normalizePhilippineMobile] returns.
  ///
  /// The server refuses a client's request without one (`resolveClientUploadPhone`), and
  /// this was the only way to give it from the phone.
  Future<UserProfile> updatePhone(String phoneE164);

  /// Creates the client profile row a new account needs (`WN-100`).
  ///
  /// `apps/web` calls this immediately after sign-up, and mobile did not — so an account
  /// made on a phone arrived without the row later flows expect. Best-effort at the call
  /// site, exactly as the web app treats it: the account exists either way.
  Future<void> ensureClientProfile();

  /// Stores the name in parts, the way registration collected it.
  ///
  /// Distinct from [updateName], which sends the composed display name. The server keeps
  /// both, and guessing the parts back out of a display name is how "Dela Cruz" becomes a
  /// middle name.
  Future<void> updateNameParts({
    required String firstName,
    required String middleName,
    required String lastName,
  });
}

/// The shipped implementation, reachable because of BEN-1.
class HttpProfileClient implements ProfileClient {
  const HttpProfileClient(this._dio);

  final Dio _dio;

  static String get endpoint => '${ApiConstants.versionedUrl}/profile/me';

  /// The route `apps/web` calls straight after sign-up.
  static String get ensureClientEndpoint =>
      '${ApiConstants.versionedUrl}/profile/me/ensure-client';

  /// `v1.onboarding.refreshHypervergeStatus`, the route the web's pending loop calls.
  static String get refreshIdentityEndpoint =>
      '${ApiConstants.versionedUrl}/onboarding/hyperverge/refresh-status';

  @override
  Future<bool> refreshIdentityStatus() async {
    final Response<Object?> response = await _dio.post<Object?>(
      refreshIdentityEndpoint,
    );
    final Object? body = response.data;
    return body is Map<String, Object?> && body['result'] == 'updated';
  }

  @override
  Future<UserProfile> me() async => _profile(await _dio.get<Object?>(endpoint));

  @override
  Future<UserProfile> updateName(String name) async => _profile(
    await _dio.put<Object?>(
      endpoint,
      // `UpdateProfileSchema` takes `name`. Only the field being changed is sent: a PUT
      // carrying every field would overwrite anything the user changed elsewhere in
      // between with whatever this screen last read.
      data: <String, String>{'name': name.trim()},
    ),
  );

  @override
  Future<UserProfile> updatePhone(String phoneE164) async => _profile(
    // Only the field being changed, for the reason [updateName] gives.
    await _dio.put<Object?>(
      endpoint,
      data: <String, String>{'phone': phoneE164},
    ),
  );

  static UserProfile _profile(Response<Object?> response) {
    final Object? body = response.data;
    final UserProfile? parsed = body is Map<String, Object?>
        ? UserProfile.fromJson(body)
        : null;
    if (parsed == null) throw FailureMapper.of(FailureKind.server);
    return parsed;
  }

  @override
  Future<void> ensureClientProfile() async {
    await _dio.post<Object?>(ensureClientEndpoint);
  }

  @override
  Future<void> updateNameParts({
    required String firstName,
    required String middleName,
    required String lastName,
  }) async {
    await _dio.put<Object?>(
      endpoint,
      // Only the parts. A PUT carrying every field would overwrite whatever the user has
      // changed elsewhere — the same reasoning `updateName` above records.
      data: <String, String>{
        'firstName': firstName,
        'middleName': middleName,
        'lastName': lastName,
      },
    );
  }
}

/// Used where a profile must not be fetched.
///
/// **Throws rather than returning a placeholder.** SET-1's card already has a designed
/// fallback for "we do not know who you are", and a fabricated profile would replace that
/// honest state with a confident wrong one.
class UnavailableProfileClient implements ProfileClient {
  const UnavailableProfileClient();

  @override
  Future<UserProfile> me() async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<UserProfile> updateName(String name) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<UserProfile> updatePhone(String phoneE164) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> ensureClientProfile() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<bool> refreshIdentityStatus() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> updateNameParts({
    required String firstName,
    required String middleName,
    required String lastName,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}
