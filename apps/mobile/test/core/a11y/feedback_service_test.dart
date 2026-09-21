import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/services/storage/a11y_storage_service.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// SF-32 — user-controllable haptic and audio feedback.
void main() {
  Future<ProviderContainer> makeContainer([
    Map<String, Object> initial = const <String, Object>{},
  ]) async {
    SharedPreferences.setMockInitialValues(initial);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(container.dispose);
    return container;
  }

  setUp(TestWidgetsFlutterBinding.ensureInitialized);

  group('the moments SF-32 names', () {
    test('capture taken, step completed and error all exist', () {
      // SF-32 lists three by name. `selection` is the fourth, for the frequent, light
      // case — a step chosen, a destination tapped — which would be intrusive at the
      // weight the other three use.
      expect(FeedbackMoment.values, contains(FeedbackMoment.captureTaken));
      expect(FeedbackMoment.values, contains(FeedbackMoment.stepCompleted));
      expect(FeedbackMoment.values, contains(FeedbackMoment.error));
    });
  });

  group('the toggles gate both channels', () {
    test('both on: haptic and sound fire', () async {
      final RecordingFeedbackService service = RecordingFeedbackService();
      await service.fire(FeedbackMoment.captureTaken);

      expect(service.haptics, <FeedbackMoment>[FeedbackMoment.captureTaken]);
      expect(service.sounds, <FeedbackMoment>[FeedbackMoment.captureTaken]);
    });

    test('haptic off: nothing vibrates, sound still plays', () async {
      // The negative branch. A user who turned haptics off must not feel the app.
      final RecordingFeedbackService service = RecordingFeedbackService(
        hapticEnabled: false,
      );
      await service.fire(FeedbackMoment.error);

      expect(service.haptics, isEmpty);
      expect(service.sounds, <FeedbackMoment>[FeedbackMoment.error]);
    });

    test('sound off: nothing plays, haptic still fires', () async {
      final RecordingFeedbackService service = RecordingFeedbackService(
        soundEnabled: false,
      );
      await service.fire(FeedbackMoment.stepCompleted);

      expect(service.sounds, isEmpty);
      expect(service.haptics, <FeedbackMoment>[FeedbackMoment.stepCompleted]);
    });

    test('both off: the app is silent and still', () async {
      final RecordingFeedbackService service = RecordingFeedbackService(
        hapticEnabled: false,
        soundEnabled: false,
      );
      for (final FeedbackMoment moment in FeedbackMoment.values) {
        await service.fire(moment);
      }

      expect(service.haptics, isEmpty);
      expect(service.sounds, isEmpty);
    });
  });

  group('the toggles are persisted (FR-SET-03, surfaced by SET-1)', () {
    test('both default to on', () async {
      final ProviderContainer container = await makeContainer();

      expect(container.read(hapticEnabledProvider), isTrue);
      expect(container.read(soundEnabledProvider), isTrue);
    });

    test('turning one off persists it', () async {
      final ProviderContainer container = await makeContainer();
      await container.read(hapticEnabledProvider.notifier).set(enabled: false);

      expect(container.read(hapticEnabledProvider), isFalse);

      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getBool('feedback_haptic'), isFalse);
      // The other channel is untouched — they are two settings, not one.
      expect(prefs.getBool('feedback_sound'), isNull);
    });

    test('a stored choice survives the next launch', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'feedback_haptic': false,
        'feedback_sound': false,
      });

      expect(container.read(hapticEnabledProvider), isFalse);
      expect(container.read(soundEnabledProvider), isFalse);
    });

    test('turning sound off persists it independently', () async {
      final ProviderContainer container = await makeContainer();
      await container.read(soundEnabledProvider.notifier).set(enabled: false);

      expect(container.read(soundEnabledProvider), isFalse);
      expect(container.read(hapticEnabledProvider), isTrue);

      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getBool('feedback_sound'), isFalse);
    });

    test('clearing returns both to their defaults', () async {
      // The path SET-1's "reset preferences" row takes, and the one a support agent
      // walks a user through when the app feels wrong and nobody remembers why.
      SharedPreferences.setMockInitialValues(<String, Object>{
        'feedback_haptic': false,
        'feedback_sound': false,
      });
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      final A11yStorageService storage = A11yStorageService(prefs);

      expect(storage.getHapticEnabled(), isFalse);
      await storage.clear();

      expect(storage.getHapticEnabled(), isTrue);
      expect(storage.getSoundEnabled(), isTrue);
    });

    test('the service reflects the toggles', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'feedback_haptic': false,
      });
      final FeedbackService service = container.read(feedbackServiceProvider);

      expect(service.hapticEnabled, isFalse);
      expect(service.soundEnabled, isTrue);
    });

    test(
      'a change rebuilds the service, so a call site cannot cache a stale one',
      () async {
        final ProviderContainer container = await makeContainer();
        expect(container.read(feedbackServiceProvider).hapticEnabled, isTrue);

        await container
            .read(hapticEnabledProvider.notifier)
            .set(enabled: false);

        expect(container.read(feedbackServiceProvider).hapticEnabled, isFalse);
      },
    );
  });

  group('the real service reaches the platform', () {
    // `SystemChannels.platform` has no handler in a widget test, so `HapticFeedback` and
    // `SystemSound` await a reply that never arrives and the test hangs rather than
    // failing. Mocking the channel makes it terminate — and turns "it did not throw" into
    // "these exact platform calls were made", which is what SF-32 is actually about.
    late List<MethodCall> calls;

    setUp(() {
      calls = <MethodCall>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, (
            MethodCall call,
          ) async {
            calls.add(call);
            return null;
          });
    });

    tearDown(() {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null);
    });

    testWidgets('each moment maps to a distinct haptic weight', (
      WidgetTester tester,
    ) async {
      const FeedbackService service = FeedbackService(
        hapticEnabled: true,
        soundEnabled: false,
      );

      await service.fire(FeedbackMoment.captureTaken);
      await service.fire(FeedbackMoment.stepCompleted);
      await service.fire(FeedbackMoment.error);
      await service.fire(FeedbackMoment.selection);

      final List<String> arguments = calls
          .where((MethodCall call) => call.method == 'HapticFeedback.vibrate')
          .map((MethodCall call) => call.arguments as String)
          .toList();

      // A success and a failure that feel identical are worse than no feedback, so the
      // four weights are asserted to be four different weights.
      expect(arguments, <String>[
        'HapticFeedbackType.mediumImpact',
        'HapticFeedbackType.lightImpact',
        'HapticFeedbackType.heavyImpact',
        'HapticFeedbackType.selectionClick',
      ]);
      expect(arguments.toSet(), hasLength(4));
    });

    testWidgets('an error sounds the alert, not the click', (
      WidgetTester tester,
    ) async {
      const FeedbackService service = FeedbackService(
        hapticEnabled: false,
        soundEnabled: true,
      );

      await service.fire(FeedbackMoment.error);
      await service.fire(FeedbackMoment.stepCompleted);

      expect(calls.map((MethodCall call) => call.arguments).toList(), <String>[
        'SystemSoundType.alert',
        'SystemSoundType.click',
      ]);
    });

    testWidgets('with both toggles off nothing reaches the platform at all', (
      WidgetTester tester,
    ) async {
      // The negative branch, at the boundary that matters: not "we skipped the haptic"
      // but "no platform call was made". A user who turned feedback off gets silence.
      const FeedbackService service = FeedbackService(
        hapticEnabled: false,
        soundEnabled: false,
      );

      for (final FeedbackMoment moment in FeedbackMoment.values) {
        await service.fire(moment);
      }

      expect(calls, isEmpty);
    });
  });
}
