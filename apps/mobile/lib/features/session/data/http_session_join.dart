import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';

/// Why the server will or will not let this user into the lobby.
///
/// Transcribed from `LobbyCheckResultSchema`, a discriminated union. The kinds are
/// kept **separate rather than collapsed to a boolean**: "you are not signed in", "the
/// session has ended" and "we need to verify who you are" lead somewhere different, and a
/// single "cannot join" would send all three users to the same dead end.
enum LobbyGate {
  admitted,
  notSignedIn,
  notFound,
  notYours,
  wrongStatus,
  ended,
  identityRequired,
  inviteInvalid,
  inviteExpired,

  /// The meeting is live, but this signer's own slot has not opened yet.
  signerSlotNotOpen,

  /// A guest link opened by an account that was not invited.
  inviteWrongAccount,

  /// The invited seat was already accepted by another account.
  inviteBoundToOtherAccount,

  /// The assigned notary's commission no longer allows notarial acts.
  notarizationUnavailable,

  /// A kind this build does not know. **Not admitted** — an unrecognised gate is not an
  /// open one.
  unrecognised;

  bool get isAdmitted => this == LobbyGate.admitted;

  static LobbyGate fromWire(String? kind) => switch (kind) {
    'ok' => LobbyGate.admitted,
    'unauthenticated' => LobbyGate.notSignedIn,
    'not_found' => LobbyGate.notFound,
    'forbidden' => LobbyGate.notYours,
    'wrong_status' => LobbyGate.wrongStatus,
    'session_ended' => LobbyGate.ended,
    'identity_required' => LobbyGate.identityRequired,
    'guest_invite_invalid' => LobbyGate.inviteInvalid,
    'guest_invite_expired' => LobbyGate.inviteExpired,
    'signer_slot_not_open' => LobbyGate.signerSlotNotOpen,
    'guest_invite_wrong_account' => LobbyGate.inviteWrongAccount,
    'guest_invite_bound_to_other_account' =>
      LobbyGate.inviteBoundToOtherAccount,
    'notarization_unavailable' => LobbyGate.notarizationUnavailable,
    _ => LobbyGate.unrecognised,
  };
}

/// The server's answer to "may I go in, and to what?".
class LobbyDecision {
  const LobbyDecision({
    required this.gate,
    this.roomName,
    this.displayName,
    this.appointmentTitle,
    this.enpName,
    this.participantRole,
    this.detail,
    this.status,
    this.opensAt,
    this.invitedEmailMasked,
    this.inviteeHasAccount,
  });

  final LobbyGate gate;

  /// When this signer may join, with [LobbyGate.signerSlotNotOpen].
  final DateTime? opensAt;

  /// The invited address, masked by the server, for the two guest account gates.
  final String? invitedEmailMasked;

  /// With [LobbyGate.inviteWrongAccount]: sign in rather than sign up.
  final bool? inviteeHasAccount;

  /// The server's own sentence about why it refused (`WN-191`).
  ///
  /// **Read, because it was being thrown away.** `identity_required` arrives with a
  /// `detail` naming exactly what is missing, and the lobby showed "Something about this
  /// session means we can't let you in right now" instead — a wall built out of a door.
  /// Shown only for the gates that carry one; the general copy still covers the rest.
  final String? detail;
  final String? roomName;
  final String? displayName;

  /// What the session is about, and who is running it — so the lobby names the meeting
  /// rather than showing an id the user has never seen.
  final String? appointmentTitle;
  final String? enpName;

  final String? participantRole;

  /// The appointment's own status, sent only with [LobbyGate.wrongStatus] (`session end`
  /// fix).
  ///
  /// `LobbyCheckResultSchema`'s `wrong_status` member is `z.object({ kind:
  /// z.literal("wrong_status"), status: z.string() })` — the server always sends it for
  /// that gate, and no other gate carries it. **This is where "ended" was going missing.**
  /// `lobbyCheck` (`sessions.service.ts`) checks `apt.status !== "in_session"` before it
  /// ever reaches the room's own `session_ended` branch, so a session the notary already
  /// ended reaches the app as `wrong_status` with `status: "ended"`, not as
  /// [LobbyGate.ended] — and until this field existed, that value was read only as
  /// `detail`, which `wrong_status` never carries, and thrown away.
  final String? status;

  /// Whether the appointment is over, on either wording the server uses for it
  /// (`session end` fix): [LobbyGate.ended] outright, or [LobbyGate.wrongStatus] with
  /// [status] `"ended"` — the path a session that ended from a live call actually takes,
  /// per this class's own doc on [status].
  bool get isEnded =>
      gate == LobbyGate.ended ||
      (gate == LobbyGate.wrongStatus && status == 'ended');

  static LobbyDecision fromJson(Map<String, Object?> json) {
    final LobbyGate gate = LobbyGate.fromWire(json['kind'] as String?);
    if (!gate.isAdmitted) {
      final Object? detail = json['detail'];
      return LobbyDecision(
        gate: gate,
        detail: detail is String && detail.trim().isNotEmpty
            ? detail.trim()
            : null,
        status: json['status'] as String?,
        opensAt: DateTime.tryParse(json['opensAt'] as String? ?? ''),
        invitedEmailMasked: json['invitedEmailMasked'] as String?,
        inviteeHasAccount: json['inviteeHasAccount'] as bool?,
      );
    }
    return LobbyDecision(
      gate: gate,
      roomName: json['livekitRoomName'] as String?,
      displayName: json['displayName'] as String?,
      appointmentTitle: json['appointmentTitle'] as String?,
      enpName: json['enpName'] as String?,
      participantRole: json['participantRole'] as String?,
    );
  }
}

/// Where the user is, as it bears on a notarial act.
///
/// A notarial act has a jurisdiction, so this is not a technical check the user can ignore
/// — which is why [LocationVerdict] distinguishes *outside the country* from *we could not
/// tell*. The first is a reason the session cannot proceed; the second is not.
enum LocationVerdict {
  /// In the Philippines, or at an embassy that counts as being in it.
  allowed,

  /// Outside, and not at an embassy.
  outside,

  /// A VPN or proxy was detected, so the location we can see is not where the user is.
  behindVpn,

  /// The check could not run, or ran and could not tell. **Never a pass and never a
  /// block** — a user whose location is fine must not be stranded by a check that failed
  /// to answer, and a user outside the country must not be admitted because it did.
  unknown;

  bool get isAllowed => this == LocationVerdict.allowed;
  bool get isKnown => this != LocationVerdict.unknown;
}

/// One location check's result.
class LocationOutcome {
  const LocationOutcome({required this.verdict, this.reason});

  final LocationVerdict verdict;

  /// The server's own reason word, for branching and support — never for display
  /// (FR-GEN-05).
  final String? reason;

  /// Maps `LocationReasonEnum` to something the lobby can act on.
  ///
  /// **Every "we could not tell" reason maps to [LocationVerdict.unknown]**, including
  /// `permission_denied` and `timeout`: the app does not know where the user is, which is
  /// different from knowing they are somewhere disallowed.
  static LocationOutcome fromJson(Map<String, Object?> json) {
    final Object? reason = json['reason'];
    final String? word = reason is String ? reason : null;
    final LocationVerdict verdict = switch (word) {
      'in_philippines' ||
      'near_embassy' ||
      'enp_at_embassy_abroad' => LocationVerdict.allowed,
      'outside_philippines' => LocationVerdict.outside,
      'vpn_detected' => LocationVerdict.behindVpn,
      'location_unknown' ||
      'vpn_check_unavailable' ||
      'geolocation_error' ||
      'permission_denied' ||
      'unavailable' ||
      'timeout' ||
      'gps_accuracy_low' ||
      'google_maps_api_error' ||
      'server_error' => LocationVerdict.unknown,
      // A reason this build has never seen. `allowed` is still honoured when the server
      // says so, because that field is the decision; anything else is unknown rather than
      // a refusal invented here.
      _ =>
        json['allowed'] == true
            ? LocationVerdict.allowed
            : LocationVerdict.unknown,
    };
    return LocationOutcome(verdict: verdict, reason: word);
  }

  /// The check as the lobby's readiness list shows it.
  ///
  /// Unknown renders as unknown, which VID-1 already draws and already refuses to treat as
  /// a pass.
  CheckResult asCheckResult() => switch (verdict) {
    LocationVerdict.allowed => const CheckResult.passed(
      ReadinessCheck.location,
    ),
    LocationVerdict.outside => const CheckResult(
      check: ReadinessCheck.location,
      state: CheckState.failed,
      failure: CheckFailure.outsideJurisdiction,
    ),
    LocationVerdict.behindVpn => const CheckResult(
      check: ReadinessCheck.location,
      state: CheckState.failed,
      failure: CheckFailure.behindVpn,
    ),
    LocationVerdict.unknown => const CheckResult.unknown(
      ReadinessCheck.location,
    ),
  };
}

/// What the quick VPN pre-check answered (`WN-282`).
///
/// **Asked before the GPS prompt, exactly as web asks it.** A user behind a VPN is going
/// to be refused whatever their phone reports, and prompting for a position first spends
/// the one permission request on a question whose answer cannot help them.
class VpnCheck {
  const VpnCheck({required this.checked, required this.isVpn});

  /// False when the server could not determine an IP at all — which is not a pass and
  /// not a refusal, and is why this is not a single boolean.
  final bool checked;

  final bool isVpn;

  bool get isBlocking => checked && isVpn;

  static VpnCheck fromJson(Map<String, Object?> json) =>
      VpnCheck(checked: json['checked'] == true, isVpn: json['isVpn'] == true);
}

/// The server-side half of the lobby (WIR-16, FR-VID-01..03).
abstract interface class SessionLobbyClient {
  /// Asks whether this user may join this appointment.
  Future<LobbyDecision> lobbyCheck(String appointmentId);

  /// The location verification already on file, without re-prompting for GPS.
  Future<LocationOutcome> locationStatus(String appointmentId);

  /// The VPN pre-check, before any position is asked for (`WN-282`).
  ///
  /// [publicIpv4] is this device's own egress address, when it could be established
  /// (`WN-295`). The server compares it against the address it saw on the request and
  /// calls a disagreement `vpn_detected`. Null sends nothing, which is the server's "no
  /// second opinion" rather than a claim that there is no VPN.
  Future<VpnCheck> vpnCheck({String? publicIpv4});

  /// Submits this device's position for the jurisdiction decision (`WN-282`).
  ///
  /// **This is the call that was missing, and it is not cosmetic.** The server refuses to
  /// mint a LiveKit token without a recent allowed verification for this user and
  /// appointment (`assertRecentAllowedLocation`), so a build that only ever *read*
  /// `locationStatus` could draw a lobby it could never get past — every mobile join
  /// outside a relaxed development server came back `FORBIDDEN`.
  ///
  /// **`browserPublicIp` is sent after all** (`WN-295`). It was left out on the grounds
  /// that web needs it only because its API traffic may be proxied through localhost,
  /// while this client talks to the API directly — so the request's own address is the
  /// honest one. That holds for a phone-wide VPN and fails for a **split-tunnel** one: a
  /// VPN configured to exclude our API host (a normal setting in Android clients) leaves
  /// the request arriving from the user's real ISP address with the tunnel invisible to
  /// every IP-reputation lookup. The disagreement between the two paths is the only thing
  /// that shows it, and the server already looks for it.
  Future<LocationOutcome> verifyLocation({
    required String appointmentId,
    required double latitude,
    required double longitude,
    String? publicIpv4,
    double? accuracyMeters,
  });
}

/// Appointment ownership and start window read from the existing web endpoints.
/// Whether this viewer may start the session, from `GET /appointments/{id}`.
///
/// **The schedule is not here** (`WN-244`). It was, briefly: this class carried
/// `scheduledAt` and `durationMinutes` so the lobby could stop printing `DateTime.now()`
/// as the booking. CON-8's [SessionAppointment] reads the same endpoint for every viewer
/// and carries the purpose, the time, the length and the status together — so that is the
/// one source, and this stays what it was named for: the host's start capability.
class EnpSessionEntry {
  const EnpSessionEntry({
    required this.isAssignedEnp,
    required this.status,
    required this.canStart,
  });
  final bool isAssignedEnp;
  final String status;
  final bool canStart;
  bool get needsStart => isAssignedEnp && status == 'confirmed';
}

/// One file attached to a session (`AppointmentAttachmentSchema`), for CON-9's view-only
/// list. The name falls back from the instrument title to the stored file name.
class SessionDocument {
  const SessionDocument({
    required this.fileObjectId,
    required this.name,
    required this.mimeType,
  });

  final String fileObjectId;
  final String name;
  final String mimeType;

  /// The in-app reader opens PDFs only.
  bool get isPdf => mimeType.toLowerCase() == 'application/pdf';
}

class SessionStartException implements Exception {
  const SessionStartException(this.message);
  final String message;
}

/// The shipped implementation (WIR-16). Reachable because of BEN-1.
///
/// **The ordering is enforced here, not remembered by a caller.** `POST /sessions/join-token`
/// summarises itself as minting a token *"after lobby checks"*, and a client that could
/// request one without having run them would make that sequence a convention rather than a
/// rule. [issueJoinToken] refuses for an appointment this client has not admitted.
class HttpSessionJoinClient implements SessionJoinClient, SessionLobbyClient {
  HttpSessionJoinClient(this._dio);

  final Dio _dio;

  /// Appointments whose lobby check came back `ok` this run, with the role the server
  /// gave: a guest signer's token comes from a different route.
  final Map<String, String?> _admitted = <String, String?>{};

  static String get lobbyCheckEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/lobby-check';
  static String get locationStatusEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/location/lobby-status';
  static String get joinTokenEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/join-token';
  static String get guestJoinTokenEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/guest/join-token';
  static String get locationVerifyEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/location/verify';
  static String get vpnCheckEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/location/vpn-check';

  bool hasAdmitted(String appointmentId) =>
      _admitted.containsKey(appointmentId);

  @override
  Future<LobbyDecision> lobbyCheck(String appointmentId) async {
    final Response<Object?> response = await _dio.post<Object?>(
      lobbyCheckEndpoint,
      data: <String, Object?>{'appointmentId': appointmentId},
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    final LobbyDecision decision = LobbyDecision.fromJson(body);
    // Admission is granted and withdrawn by the same call, so a check that later comes
    // back `session_ended` closes the door it once opened.
    if (decision.gate.isAdmitted) {
      _admitted[appointmentId] = decision.participantRole;
    } else {
      _admitted.remove(appointmentId);
    }
    return decision;
  }

  /// The appointment facts the session reads besides the lobby check (CON-8): purpose,
  /// scheduled time, length and status. See [SessionAppointment] for why this read, and
  /// not a field on the lobby check. Throws on a failed read; the provider turns that into
  /// [SessionAppointment.unknown].
  Future<SessionAppointment> sessionAppointment(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(appointmentId)}',
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    return SessionAppointment.fromJson(body);
  }

  /// The files attached to this appointment (CON-9): `GET /appointments/{id}/attachments`,
  /// which any participant may read. A consultation shows them view-only.
  Future<List<SessionDocument>> sessionDocuments(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(appointmentId)}/attachments',
    );
    final Object? body = response.data;
    if (body is! List<Object?>) throw FailureMapper.of(FailureKind.server);
    return <SessionDocument>[
      for (final Object? row in body)
        if (row is Map<String, Object?>)
          if (row['fileObjectId'] case final String id when id.isNotEmpty)
            SessionDocument(
              fileObjectId: id,
              name:
                  ((row['documentType'] as String?)?.trim().isNotEmpty ?? false)
                  ? (row['documentType']! as String).trim()
                  : ((row['documentName'] as String?) ?? '').trim(),
              mimeType: (row['mimeType'] as String?) ?? '',
            ),
    ];
  }

  Future<EnpSessionEntry> enpSessionEntry(String appointmentId) async {
    final responses = await Future.wait([
      _dio.get<Object?>(
        '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(appointmentId)}',
      ),
      _dio.get<Object?>('${ApiConstants.versionedUrl}/profile/me'),
    ]);
    final appointment = responses[0].data;
    final profile = responses[1].data;
    if (appointment is! Map || profile is! Map) {
      throw FailureMapper.of(FailureKind.server);
    }
    final viewerId = profile['id'];
    return EnpSessionEntry(
      isAssignedEnp:
          viewerId is String &&
          viewerId.isNotEmpty &&
          appointment['enpId'] == viewerId,
      status: appointment['status'] as String? ?? '',
      canStart: appointment['canStart'] != false,
    );
  }

  /// Revalidate ownership/status on tap, start through the same endpoint as web,
  /// then run the normal identity/admission gate before issuing any video token.
  Future<LobbyDecision> startEnpSession(String appointmentId) async {
    _admitted.remove(appointmentId);
    final entry = await enpSessionEntry(appointmentId);
    if (!entry.isAssignedEnp) {
      throw const SessionStartException(
        'Only the assigned ENP can use this start action.',
      );
    }
    if (entry.status == 'confirmed') {
      if (!entry.canStart) {
        throw const SessionStartException(
          'This session is outside its scheduled start window. Check the appointment schedule.',
        );
      }
      try {
        await _dio.put<Object?>(
          '${ApiConstants.versionedUrl}/appointments/${Uri.encodeComponent(appointmentId)}/status',
          data: <String, Object?>{'status': 'in_session'},
        );
      } on DioException catch (error) {
        // A refused start states what to fix (unsaved eDST receipts, unset signer
        // modes). That sentence is the only way the notary learns it.
        final int? code = error.response?.statusCode;
        final Object? body = error.response?.data;
        final Object? message = body is Map ? body['message'] : null;
        if ((code == 400 || code == 422) &&
            message is String &&
            message.trim().isNotEmpty) {
          throw SessionStartException(message.trim());
        }
        rethrow;
      }
    } else if (entry.status != 'in_session') {
      throw const SessionStartException(
        'This appointment is no longer ready to start. Refresh its details.',
      );
    }
    return lobbyCheck(appointmentId);
  }

  @override
  Future<LocationOutcome> locationStatus(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      locationStatusEndpoint,
      queryParameters: <String, Object?>{'appointmentId': appointmentId},
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      // Unknown, not an exception: a status endpoint that answered oddly has not told us
      // the user is somewhere disallowed.
      return const LocationOutcome(verdict: LocationVerdict.unknown);
    }
    // `verified: false` means nothing is on file yet — which is unknown, not a refusal.
    final Object? result = body['result'];
    if (body['verified'] != true || result is! Map<String, Object?>) {
      return const LocationOutcome(verdict: LocationVerdict.unknown);
    }
    return LocationOutcome.fromJson(result);
  }

  @override
  Future<VpnCheck> vpnCheck({String? publicIpv4}) async {
    final Response<Object?> response = await _dio.post<Object?>(
      vpnCheckEndpoint,
      data: <String, Object?>{
        // Omitted rather than sent null: the field is optional on the schema, and an
        // absent second opinion is not the same as an empty one.
        if (publicIpv4 case final String ip) 'browserPublicIp': ip,
      },
    );
    final Object? body = response.data;
    // A pre-check that answered oddly has not said the user is behind a VPN.
    if (body is! Map<String, Object?>) {
      return const VpnCheck(checked: false, isVpn: false);
    }
    return VpnCheck.fromJson(body);
  }

  @override
  Future<LocationOutcome> verifyLocation({
    required String appointmentId,
    required double latitude,
    required double longitude,
    String? publicIpv4,
    double? accuracyMeters,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      locationVerifyEndpoint,
      data: <String, Object?>{
        'appointmentId': appointmentId,
        'latitude': latitude,
        'longitude': longitude,
        if (publicIpv4 case final String ip) 'browserPublicIp': ip,
        'accuracyMeters': ?accuracyMeters,
      },
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      return const LocationOutcome(verdict: LocationVerdict.unknown);
    }
    return LocationOutcome.fromJson(body);
  }

  @override
  Future<JoinTicket> issueJoinToken(String appointmentId) async {
    if (!_admitted.containsKey(appointmentId)) {
      // Not a network failure — a sequencing one. Asking for a capability before the
      // checks that authorise it is the ordering FR-VID-03 exists to enforce.
      throw FailureMapper.of(FailureKind.forbidden);
    }
    final Response<Object?> response = await _dio.post<Object?>(
      _admitted[appointmentId] == 'guest_signer'
          ? guestJoinTokenEndpoint
          : joinTokenEndpoint,
      data: <String, Object?>{'appointmentId': appointmentId},
    );
    final Object? body = response.data;
    final JoinTicket? ticket = body is Map<String, Object?>
        ? JoinTicket.fromJson(body)
        : null;
    // A token that cannot be read is not a session the app may pretend to have joined.
    if (ticket == null) throw FailureMapper.of(FailureKind.server);
    return ticket;
  }
}

/// Used where the server-side lobby must not be asked. Refuses.
class UnavailableSessionLobbyClient implements SessionLobbyClient {
  const UnavailableSessionLobbyClient();

  @override
  Future<LobbyDecision> lobbyCheck(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<LocationOutcome> locationStatus(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<VpnCheck> vpnCheck({String? publicIpv4}) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<LocationOutcome> verifyLocation({
    required String appointmentId,
    required double latitude,
    required double longitude,
    String? publicIpv4,
    double? accuracyMeters,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}
