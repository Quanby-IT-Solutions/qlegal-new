import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/navigation/route_registry.dart';

import '../support/snapshot_harness.dart';
import 'support/notario_screen_entry.dart';
import 'support/notario_screen_manifest.dart';

const Size _physicalViewport = Size(780, 1688);
const List<int> _pngSignature = <int>[
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
];

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late SharedPreferences preferences;

  setUpAll(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    preferences = await SharedPreferences.getInstance();
  });

  test('screen pack covers every published route', () {
    final List<NotarioScreenEntry> screens = NotarioScreenManifest.screens(
      preferences,
    );
    expect(
      screens.map((NotarioScreenEntry screen) => screen.routeName).toSet(),
      RouteRegistry.routes.map((AppRoute route) => route.name).toSet(),
    );
  });

  test('manifest filenames are continuously numbered and unique', () {
    final List<String> names = NotarioScreenManifest.screens(
      preferences,
    ).map((NotarioScreenEntry screen) => screen.fileName).toList();
    expect(names.toSet(), hasLength(names.length));
    for (int index = 0; index < names.length; index++) {
      expect(names[index], startsWith('${'${index + 1}'.padLeft(2, '0')}-'));
      expect(names[index], endsWith('-final.png'));
    }
  });

  testWidgets('screen pack exports exact English 2x PNG frames', (
    WidgetTester tester,
  ) async {
    final String configured =
        Platform.environment['NOTARIO_SCREEN_PACK_DIR'] ?? '';
    final Directory output = configured.isEmpty
        ? Directory.systemTemp.createTempSync('notarioph-screen-pack-')
        : Directory(configured);
    if (configured.isEmpty) {
      addTearDown(() => output.deleteSync(recursive: true));
    }
    output.createSync(recursive: true);

    for (final NotarioScreenEntry screen in NotarioScreenManifest.screens(
      preferences,
    )) {
      final File file = await SnapshotHarness.captureScreenPackEntry(
        tester,
        name: screen.fileName,
        outputDirectory: output.path,
        builder: screen.builder,
      );
      expect(
        file.readAsBytesSync().take(8),
        _pngSignature,
        reason: screen.fileName,
      );
      final ui.Codec? codec = await tester.runAsync(
        () => ui.instantiateImageCodec(file.readAsBytesSync()),
      );
      final ui.FrameInfo? frame = await tester.runAsync(codec!.getNextFrame);
      expect(
        Size(frame!.image.width.toDouble(), frame.image.height.toDouble()),
        _physicalViewport,
        reason: screen.fileName,
      );
      frame.image.dispose();
      codec.dispose();
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    }
    expect(output.listSync().whereType<File>(), hasLength(65));
  });
}
