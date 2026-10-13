import 'package:mobile/features/request/domain/notarial_act.dart';

/// How a signer appears in a hybrid session (`SignerAppearanceMode` on the contract).
enum SignerAppearance {
  inPerson('in_person'),
  remote('remote');

  const SignerAppearance(this.wireName);

  final String wireName;

  static SignerAppearance? fromWire(Object? value) {
    for (final SignerAppearance appearance in values) {
      if (appearance.wireName == value) return appearance;
    }
    return null;
  }
}

/// Where an appointment's signer is taken (IEN-1).
enum SessionPath {
  /// The in-person sign page (`/appointments/:id/ien-sign`). No camera, no microphone, no
  /// liveness lobby, no video room.
  inPerson,

  /// The video lobby.
  videoLobby,

  /// The appointment did not say which. Callers keep the lobby, the route every
  /// appointment used before the mode was read: a failed read never changes where a remote
  /// client goes, and the lobby re-asks.
  unknown,
}

/// Which path [sessionMode] and the viewer's [appearance] take.
///
/// **Transcribed from `signerUsesIenSigningPath`**
/// (`packages/contracts/src/modules/v1/appointments/session-mode.ts:29-35`): a pure
/// in-person session always, a hybrid one only for a signer whose appearance is in person.
/// A remote session never; an unstated hybrid appearance is video, as on web, where
/// `defaultSignerAppearance` gives anyone but the notary and the booking client `remote`.
SessionPath sessionPathFor(
  SessionMode? sessionMode, {
  SignerAppearance? appearance,
}) => switch (sessionMode) {
  null => SessionPath.unknown,
  SessionMode.inPerson => SessionPath.inPerson,
  SessionMode.remote => SessionPath.videoLobby,
  SessionMode.hybrid =>
    appearance == SignerAppearance.inPerson
        ? SessionPath.inPerson
        : SessionPath.videoLobby,
};
