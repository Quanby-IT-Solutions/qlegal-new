import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/session/data/lobby_preview.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_sections.dart';

/// `WN-293` — the lobby's meter is attached to a microphone that is actually open.
///
/// **Reported from a device:** "the bar is not moving when i speak". `WN-280` gave
/// FR-VID-02's "can we hear you?" a real meter and wired it to a real track, and the
/// track was never started. `LocalAudioTrack.create()` builds an audio source; the
/// microphone opens in `start()` → `startCapture()`, the only call that reaches the
/// native `startLocalRecording` the audio device module waits for. Until the module is
/// recording, the analyser's sink sits on a track no sample passes through, so the bar
/// cannot move however loudly anyone speaks — and the camera hid it, because a capturer
/// does start with its track, leaving a live self-view beside a dead bar.
///
/// The start itself cannot be asserted here — there is no capture device on the machine
/// the suite runs on, and the SDK's track is not constructible without one. What is
/// pinned instead is the consequence the user actually saw: a bar that never moves no
/// longer stands there inviting speech. Frames arriving with every band at zero are a
/// quiet room; no frames arriving at all are a microphone the app could not read, and the
/// two now say different things.
void main() {
  group('WN293-T01 — a microphone that sends nothing does not claim to listen', () {
    test(
      'an open microphone with no frames stops reporting itself live',
      () async {
        final LiveKitLobbyPreview preview = LiveKitLobbyPreview(
          silenceGrace: const Duration(milliseconds: 20),
        );
        preview.handleMicrophoneOpened();
        expect(preview.state.hasMicrophone, isTrue);

        await Future<void>.delayed(const Duration(milliseconds: 60));

        expect(
          preview.state.hasMicrophone,
          isFalse,
          reason:
              'a bar the user is invited to speak at, which can never move, asks them to '
              'vouch for equipment the app has not read',
        );
        expect(preview.state.hasHeardVoice, isFalse);
      },
    );

    test('a quiet room is not a dead microphone', () async {
      final LiveKitLobbyPreview preview = LiveKitLobbyPreview(
        silenceGrace: const Duration(milliseconds: 20),
      );
      preview.handleMicrophoneOpened();
      // The native analyser emits a frame per audio buffer whether or not anyone speaks.
      preview.handleBands(<Object?>[0, 0, 0]);

      await Future<void>.delayed(const Duration(milliseconds: 60));

      expect(preview.state.hasMicrophone, isTrue);
      expect(preview.state.level, 0);
    });

    test('a frame the throttle discards still counts as proof', () async {
      final LiveKitLobbyPreview preview = LiveKitLobbyPreview(
        silenceGrace: const Duration(milliseconds: 20),
      );
      preview.handleMicrophoneOpened();
      // Two frames inside one meter interval: the second is held back from the screen,
      // and holding a frame back is not the same as not having one.
      preview.handleBands(<Object?>[0.01]);
      preview.handleBands(<Object?>[0.02]);

      await Future<void>.delayed(const Duration(milliseconds: 60));

      expect(preview.state.hasMicrophone, isTrue);
    });

    test(
      'stopping disarms the watch rather than reporting on a closed device',
      () async {
        final LiveKitLobbyPreview preview = LiveKitLobbyPreview(
          silenceGrace: const Duration(milliseconds: 20),
        );
        preview.handleMicrophoneOpened();
        await preview.stop();

        await Future<void>.delayed(const Duration(milliseconds: 60));

        expect(preview.state.phase, LobbyPreviewPhase.idle);
        expect(preview.state.hasMicrophone, isFalse);
      },
    );
  });

  group('WN293-T02 — and the card says which of the two it is', () {
    late AppL10n l10n;
    setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

    test('an unreadable microphone is reported, not left silent', () {
      const LobbyDeviceCheck unread = LobbyDeviceCheck(hasRun: true);
      expect(unread.audioNoteOf(l10n), l10n.vidAudioTestUnavailable);

      const LobbyDeviceCheck listening = LobbyDeviceCheck(
        hasRun: true,
        isMicrophoneLive: true,
      );
      expect(listening.audioNoteOf(l10n), l10n.vidAudioTestSpeak);
    });
  });
}
