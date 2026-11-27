import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';

/// MQA-6 (PAL-181), 10/29: after "Copy password", the keyboard's clipboard strip showed
/// the sealed document's password in plain text in the next field the user tapped. Android
/// 13 and up hide a clip's preview when it is marked sensitive; the app never marked it.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const MethodChannel channel = MethodChannel('ph.qlegal.mobile/clipboard');
  final TestDefaultBinaryMessenger messenger =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;

  late List<MethodCall> native;
  late List<String> plain;

  setUp(() {
    native = <MethodCall>[];
    plain = <String>[];
    messenger.setMockMethodCallHandler(SystemChannels.platform, (
      MethodCall call,
    ) async {
      if (call.method == 'Clipboard.setData') {
        plain.add((call.arguments as Map<Object?, Object?>)['text']! as String);
      }
      return null;
    });
  });

  tearDown(() {
    debugDefaultTargetPlatformOverride = null;
    messenger.setMockMethodCallHandler(channel, null);
    messenger.setMockMethodCallHandler(SystemChannels.platform, null);
  });

  test(
    'MQA6-S01 on Android a copy is marked sensitive, not left in plain view',
    () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      messenger.setMockMethodCallHandler(channel, (MethodCall call) async {
        native.add(call);
        return null;
      });

      await const SystemClipboardWriter().copy('pw-sealed');

      expect(native.single.method, 'copySensitive');
      expect(native.single.arguments, <String, Object?>{'text': 'pw-sealed'});
      expect(plain, isEmpty);
    },
  );

  test('MQA6-S02 an older build without the channel still copies', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    // No handler: the call answers MissingPluginException.

    await const SystemClipboardWriter().copy('pw-sealed');

    expect(plain, <String>['pw-sealed']);
  });

  test('MQA6-S03 on iOS the plain clipboard is used', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    messenger.setMockMethodCallHandler(channel, (MethodCall call) async {
      native.add(call);
      return null;
    });

    await const SystemClipboardWriter().copy('pw-sealed');

    expect(native, isEmpty);
    expect(plain, <String>['pw-sealed']);
  });
}
