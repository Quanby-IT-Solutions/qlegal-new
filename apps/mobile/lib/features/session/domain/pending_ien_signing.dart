import 'package:flutter/foundation.dart';

/// Which capacity a pending in-person signing is for (`signerRole` on the contract).
enum PendingSignerRole {
  principal('principal'),
  witness('witness');

  const PendingSignerRole(this.wireName);

  final String wireName;

  static PendingSignerRole? fromWire(Object? raw) {
    for (final PendingSignerRole role in values) {
      if (role.wireName == raw) return role;
    }
    return null;
  }
}

/// What a pending signing lets the signer do right now.
enum PendingSigningState {
  /// The notary has not sent this signer's signing link (`signingLinksSent` false).
  waitingForNotary,

  /// The link is sent and the schedule window opens later (`availableAt` still ahead).
  opensAt,

  /// The link is sent and the server says it is this signer's turn (`canSignNow`).
  signNow,

  /// The link is sent, no start time is pending, and it is not this signer's turn.
  waitingForTurn,
}

/// One in-person signing waiting for this user
/// (`PendingPrincipalIenQuicksignSchema`, `appointments.schema.ts:978-996`).
///
/// **Read from the contract, not from the web card.** The fields are exactly those of the
/// schema: `appointmentId`, `documentFileId`, `documentTitle`, `enpName`, `scheduledAt`,
/// `signerRole`, `signingLinksSent`, `canSignNow`, `availableAt` (nullable, optional) and
/// `appointmentStatus`. The decision of which button to show mirrors web's
/// `PrincipalIenSigningCard` (`canContinueSigning = signingLinksSent && canSignNow`).
@immutable
class PendingIenSigning {
  const PendingIenSigning({
    required this.appointmentId,
    required this.documentFileId,
    required this.documentTitle,
    required this.enpName,
    required this.role,
    required this.signingLinksSent,
    required this.canSignNow,
    this.scheduledAt,
    this.availableAt,
  });

  final String appointmentId;
  final String documentFileId;
  final String documentTitle;
  final String enpName;
  final PendingSignerRole role;
  final DateTime? scheduledAt;
  final bool signingLinksSent;
  final bool canSignNow;

  /// When the signing window opens, when the server named one.
  final DateTime? availableAt;

  /// What the card offers, given [now] (the clock is passed so a test controls it).
  PendingSigningState stateAt(DateTime now) {
    if (!signingLinksSent) return PendingSigningState.waitingForNotary;
    if (canSignNow) return PendingSigningState.signNow;
    final DateTime? opens = availableAt;
    if (opens != null && opens.isAfter(now)) return PendingSigningState.opensAt;
    return PendingSigningState.waitingForTurn;
  }

  /// A row the server sent that this build cannot use is dropped, never half-shown:
  /// without an appointment and a document there is nothing to open.
  static PendingIenSigning? fromJson(Map<String, Object?> json) {
    final String appointmentId = _text(json['appointmentId']);
    final String documentFileId = _text(json['documentFileId']);
    final PendingSignerRole? role = PendingSignerRole.fromWire(
      json['signerRole'],
    );
    if (appointmentId.isEmpty || documentFileId.isEmpty || role == null) {
      return null;
    }
    return PendingIenSigning(
      appointmentId: appointmentId,
      documentFileId: documentFileId,
      documentTitle: _text(json['documentTitle']),
      enpName: _text(json['enpName']),
      role: role,
      scheduledAt: _time(json['scheduledAt']),
      signingLinksSent: json['signingLinksSent'] == true,
      canSignNow: json['canSignNow'] == true,
      availableAt: _time(json['availableAt']),
    );
  }

  static String _text(Object? v) => v is String ? v.trim() : '';

  static DateTime? _time(Object? v) =>
      v is String ? DateTime.tryParse(v)?.toLocal() : null;
}
