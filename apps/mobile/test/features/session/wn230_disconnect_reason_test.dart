import 'package:flutter_test/flutter_test.dart';
import 'package:livekit_client/livekit_client.dart' show DisconnectReason;

import 'package:mobile/features/session/data/session_video.dart';

/// `WN-230` — thrown out of the room is not the same as the session being over.
///
/// Reported from a device as "can't join the meeting, it says session finished" — while
/// the server showed the appointment still `in_session` and the room not ended. The
/// disconnect reason was being discarded, so being displaced by the same account in a web
/// tab drew the same "finished" screen as the notary closing the session.
void main() {
  group('only an ending the server meant is an ending', () {
    test('the notary closing the room is an ending', () {
      expect(
        phaseForDisconnect(DisconnectReason.roomDeleted),
        VideoPhase.disconnected,
      );
    });

    test('our own hang-up is an ending', () {
      expect(
        phaseForDisconnect(DisconnectReason.clientInitiated),
        VideoPhase.disconnected,
      );
    });

    test('being removed by the notary is an ending', () {
      expect(
        phaseForDisconnect(DisconnectReason.participantRemoved),
        VideoPhase.disconnected,
      );
    });
  });

  group('everything else is a drop, which offers the way back in', () {
    test('displaced by the same account on another device', () {
      // The tester case: the web meeting tab and the phone share one identity, the join
      // token is minted per user, and whichever device connects second kicks the other.
      expect(
        phaseForDisconnect(DisconnectReason.duplicateIdentity),
        VideoPhase.dropped,
      );
    });

    test('a reason this build does not know is not declared an ending', () {
      // The same rule the status mappers follow everywhere: an unrecognised answer is
      // never read as the terminal one, because that is the reading nothing recovers from.
      expect(phaseForDisconnect(DisconnectReason.unknown), VideoPhase.dropped);
      expect(phaseForDisconnect(null), VideoPhase.dropped);
    });

    test('a server shutting down is not the act ending', () {
      expect(
        phaseForDisconnect(DisconnectReason.serverShutdown),
        VideoPhase.dropped,
      );
    });
  });
}
