import 'dart:io';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/navigation/route_registry.dart';

import 'support/notario_screen_pack_capture.dart';
import 'support/notario_screen_pack_validation.dart';
import 'support/notario_screen_entry.dart';
import 'support/notario_screen_manifest.dart';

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

  test('configured output must not already exist', () {
    final Directory parent = Directory.systemTemp.createTempSync(
      'notarioph-output-contract-',
    );
    addTearDown(() => parent.deleteSync(recursive: true));
    final Directory existing = Directory('${parent.path}/pack')..createSync();

    expect(
      () => ScreenPackRunOutput.create(configuredPath: existing.path),
      throwsStateError,
    );
  });

  test(
    'different fresh paths cannot share a current-run evidence namespace',
    () {
      final Directory firstParent = Directory.systemTemp.createTempSync(
        'notarioph-output-first-',
      );
      final Directory secondParent = Directory.systemTemp.createTempSync(
        'notarioph-output-second-',
      );
      addTearDown(() => firstParent.deleteSync(recursive: true));
      addTearDown(() => secondParent.deleteSync(recursive: true));

      final ScreenPackRunOutput first = ScreenPackRunOutput.create(
        configuredPath: '${firstParent.path}/pack',
      );
      final ScreenPackRunOutput second = ScreenPackRunOutput.create(
        configuredPath: '${secondParent.path}/pack',
      );

      expect(first.runId, isNot(second.runId));
    },
  );

  testWidgets('screen pack exports exact English 2x PNG frames', (
    WidgetTester tester,
  ) async {
    final ScreenPackRunOutput output = ScreenPackRunOutput.create(
      configuredPath: Platform.environment['NOTARIO_SCREEN_PACK_DIR'],
    );
    addTearDown(output.disposeTemporary);
    final List<NotarioScreenEntry> screens = NotarioScreenManifest.screens(
      preferences,
    );

    for (final NotarioScreenEntry screen in screens) {
      await captureNotarioScreenPackEntry(
        tester,
        runId: output.runId,
        name: screen.fileName,
        outputDirectory: output.directory,
        builder: screen.builder,
      );
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    }
    final List<String> names = screens
        .map((NotarioScreenEntry screen) => screen.fileName)
        .toList();
    Future<void> validate() => validateNotarioScreenPack(
      tester,
      directory: output.directory,
      expectedNames: names,
    );
    await validate();

    final File first = File('${output.directory.path}/${names.first}');
    final File last = File('${output.directory.path}/${names.last}');
    final List<int> firstBytes = first.readAsBytesSync();
    final List<int> lastBytes = last.readAsBytesSync();

    final File unexpected = File('${output.directory.path}/unexpected.png');
    await _expectRejectedMutationRestored(
      mutate: () => unexpected.writeAsBytesSync(const <int>[]),
      restore: () {
        if (unexpected.existsSync()) unexpected.deleteSync();
      },
      validate: validate,
    );

    await _expectRejectedMutationRestored(
      mutate: last.deleteSync,
      restore: () => last.writeAsBytesSync(lastBytes),
      validate: validate,
    );

    await _expectRejectedMutationRestored(
      mutate: () => last.writeAsBytesSync(firstBytes),
      restore: () => last.writeAsBytesSync(lastBytes),
      validate: validate,
    );

    final List<int> nonRgba = List<int>.of(firstBytes)..[25] = 2;
    await _expectRejectedMutationRestored(
      mutate: () => first.writeAsBytesSync(nonRgba),
      restore: () => first.writeAsBytesSync(firstBytes),
      validate: validate,
    );

    await validate();
  });
}

Future<void> _expectRejectedMutationRestored({
  required VoidCallback mutate,
  required VoidCallback restore,
  required Future<void> Function() validate,
}) async {
  Object? rejectionFailure;
  StackTrace? rejectionStack;
  try {
    mutate();
    await expectLater(validate(), throwsStateError);
  } catch (error, stack) {
    rejectionFailure = error;
    rejectionStack = stack;
  } finally {
    restore();
  }

  await validate();
  if (rejectionFailure != null) {
    Error.throwWithStackTrace(rejectionFailure, rejectionStack!);
  }
}
