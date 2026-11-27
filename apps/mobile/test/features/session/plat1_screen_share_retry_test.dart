import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/data/session_video.dart';

/// PLAT-1 fix 2 — Android 14+'s foreground-service race on `setScreenShare` (`WN-229`).
///
/// `flutter_background` 1.3.1's `enableBackgroundExecution` reports the media-projection
/// foreground service started as soon as it has *called*
/// `Context.startForegroundService`, not once `IsolateHolderService` has actually called
/// `startForeground` with the declared `mediaProjection` type — that transition happens on
/// the Android side, asynchronously, after the plugin call has already returned. A publish
/// issued in that gap is refused by `MediaProjectionManager` with a `SecurityException`
/// naming the type, observed on device as:
///
/// `Unable to getDisplayMedia: Media projections require a foreground service of type
/// ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION`
///
/// These tests exercise the bounded retry that reacts to *that* refusal only, through the
/// seams `LiveKitSessionVideo` exposes so the race can be reproduced without a device.
void main() {
  group('LiveKitSessionVideo.isForegroundServiceRace — matches precisely', () {
    test('matches the production message', () {
      expect(
        LiveKitSessionVideo.isForegroundServiceRace(
          'Unable to getDisplayMedia: Media projections require a foreground '
          'service of type ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION',
        ),
        isTrue,
      );
    });

    test('an unrelated failure does not match', () {
      expect(
        LiveKitSessionVideo.isForegroundServiceRace(
          'Unable to getDisplayMedia: NotAllowedError',
        ),
        isFalse,
      );
      expect(
        LiveKitSessionVideo.isForegroundServiceRace(Exception('network down')),
        isFalse,
        reason: 'a generic exception object must not be mistaken for the race',
      );
    });
  });

  group('setScreenShare(on: true) retries only the foreground-service race', () {
    const String fgsRaceMessage =
        'Unable to getDisplayMedia: Media projections require a foreground '
        'service of type ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION';

    test('two refusals then success: three attempts, share ends on', () async {
      int calls = 0;
      final List<String> serviceCalls = <String>[];
      final LiveKitSessionVideo video = LiveKitSessionVideo(
        requestCapturePermissionOverride: () async => true,
        startCaptureServiceOverride:
            ({required String title, required String body}) async {
              serviceCalls.add('start');
              return true;
            },
        stopCaptureServiceOverride: () async => serviceCalls.add('stop'),
        screenShareEnableOverride: (bool on) async {
          calls++;
          if (calls <= 2) throw fgsRaceMessage;
        },
        screenShareMaxAttempts: 5,
        screenShareRetryDelay: Duration.zero,
      );

      await video.setScreenShare(
        on: true,
        notificationTitle: 'Sharing your screen',
        notificationBody: 'Tap to return to the session',
      );

      expect(calls, 3, reason: 'two refusals plus the attempt that succeeded');
      expect(video.state.isSharingScreen, isTrue);
      expect(
        serviceCalls,
        <String>['start'],
        reason: 'a successful share never stops the service it just started',
      );
    });

    test('every attempt refused: share ends off, service is stopped', () async {
      int calls = 0;
      final List<String> serviceCalls = <String>[];
      final LiveKitSessionVideo video = LiveKitSessionVideo(
        requestCapturePermissionOverride: () async => true,
        startCaptureServiceOverride:
            ({required String title, required String body}) async {
              serviceCalls.add('start');
              return true;
            },
        stopCaptureServiceOverride: () async => serviceCalls.add('stop'),
        screenShareEnableOverride: (bool on) async {
          calls++;
          throw fgsRaceMessage;
        },
        screenShareMaxAttempts: 5,
        screenShareRetryDelay: Duration.zero,
      );

      await video.setScreenShare(
        on: true,
        notificationTitle: 'Sharing your screen',
        notificationBody: 'Tap to return to the session',
      );

      expect(calls, 5, reason: 'exhausts every configured attempt, never more');
      expect(video.state.isSharingScreen, isFalse);
      expect(
        serviceCalls,
        <String>['start', 'stop'],
        reason:
            'a service left running with no share happening is a permanent '
            'notification the user cannot dismiss',
      );
    });

    test(
      'an unrelated failure: exactly one attempt, off, service stopped',
      () async {
        int calls = 0;
        final List<String> serviceCalls = <String>[];
        final LiveKitSessionVideo video = LiveKitSessionVideo(
          requestCapturePermissionOverride: () async => true,
          startCaptureServiceOverride:
              ({required String title, required String body}) async {
                serviceCalls.add('start');
                return true;
              },
          stopCaptureServiceOverride: () async => serviceCalls.add('stop'),
          screenShareEnableOverride: (bool on) async {
            calls++;
            throw Exception('camera is in use by another app');
          },
          screenShareMaxAttempts: 5,
          screenShareRetryDelay: Duration.zero,
        );

        await video.setScreenShare(
          on: true,
          notificationTitle: 'Sharing your screen',
          notificationBody: 'Tap to return to the session',
        );

        expect(
          calls,
          1,
          reason:
              'a failure this retry does not recognise must stop immediately',
        );
        expect(video.state.isSharingScreen, isFalse);
        expect(serviceCalls, <String>['start', 'stop']);
      },
    );

    test(
      'consent declined: no service started, no publish attempted (unchanged)',
      () async {
        bool serviceStarted = false;
        bool published = false;
        final LiveKitSessionVideo video = LiveKitSessionVideo(
          requestCapturePermissionOverride: () async => false,
          startCaptureServiceOverride:
              ({required String title, required String body}) async {
                serviceStarted = true;
                return true;
              },
          screenShareEnableOverride: (bool on) async {
            published = true;
          },
          screenShareRetryDelay: Duration.zero,
        );

        await video.setScreenShare(
          on: true,
          notificationTitle: 'Sharing your screen',
          notificationBody: 'Tap to return to the session',
        );

        expect(serviceStarted, isFalse);
        expect(published, isFalse);
        expect(video.state.isSharingScreen, isFalse);
      },
    );
  });
}
