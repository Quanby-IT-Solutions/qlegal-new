import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/domain/screen_share_support.dart';
import 'package:mobile/features/session/domain/session_state.dart';

/// `WN-229` — publishing this device's screen, and where the control may appear.
void main() {
  group('where the control is drawn', () {
    test('Android can share', () {
      expect(
        ScreenShareSupport.isAvailableFor(
          isAndroid: true,
          hasIosBroadcastExtension: false,
        ),
        isTrue,
        reason:
            'MediaProjection plus the foreground service declared in the manifest',
      );
    });

    test('iOS cannot until the broadcast extension exists', () {
      expect(
        ScreenShareSupport.isAvailableFor(
          isAndroid: false,
          hasIosBroadcastExtension: false,
        ),
        isFalse,
        reason:
            'setScreenShareEnabled has nothing to hand its frames to without the '
            'extension target, and a button that opens an empty picker is worse than none',
      );
    });

    test('iOS can once it does', () {
      expect(
        ScreenShareSupport.isAvailableFor(
          isAndroid: false,
          hasIosBroadcastExtension: true,
        ),
        isTrue,
      );
    });

    test('the shipped iOS answer is still no', () {
      // Flipped in the same change that adds the target — never before it.
      expect(ScreenShareSupport.hasIosBroadcastExtension, isFalse);
    });
  });

  group('the control reflects the share, not the request', () {
    test('a session starts not sharing', () {
      const NotarialSessionState state = NotarialSessionState();
      expect(state.isSharingScreen, isFalse);
      expect(state.isControlActive(SessionControl.screenShare), isFalse);
    });

    test('sharing makes the control active', () {
      const NotarialSessionState state = NotarialSessionState(
        isSharingScreen: true,
      );
      expect(state.isControlActive(SessionControl.screenShare), isTrue);
    });

    test('it survives a copyWith that changes something else', () {
      const NotarialSessionState state = NotarialSessionState(
        isSharingScreen: true,
      );
      expect(state.copyWith(isCameraOn: false).isSharingScreen, isTrue);
    });
  });
}
